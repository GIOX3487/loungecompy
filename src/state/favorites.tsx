/**
 * Preferiti. Ospite: solo su questo dispositivo (id lounge dell'app in AsyncStorage), MAI inviati al server.
 * Collegato: tabella `favorites` dell'account (solo lounge con corrispondenza nel database). I due elenchi sono separati:
 * uscendo dall'account si torna a quello locale; i preferiti locali non vengono caricati sull'account.
 */
import { DEMO_FAVORITES } from '@/demo/fixtures';
import { DEMO } from '@/demo/mode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { listMyFavorites, setMyFavorite } from '@/data/favorites';
import { communityLoungeId } from '@/domain/communityIds';
import { MAX_LOCAL_FAVORITES, parseLocalFavorites, toggleId } from '@/domain/favorites';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from './auth';

const KEY = 'lc.favorites.v1';

interface FavoritesState {
  /** id lounge dell'app, più recenti prima */
  ids: string[];
  /** true dopo il primo caricamento dell'elenco corrente */
  ready: boolean;
  /** true se l'elenco è quello dell'account (collegato), false se è locale */
  synced: boolean;
  isFavorite: (localKey: string) => boolean;
  /** ospite: sempre; collegato: solo lounge con corrispondenza nel database */
  canFavorite: (localKey: string) => boolean;
  /** aggiunge/toglie; lancia Error(codice) se il salvataggio sul server fallisce (l'elenco torna com'era) */
  toggle: (localKey: string) => Promise<void>;
  reload: () => void;
}

const Ctx = createContext<FavoritesState | null>(null);

const NONE: string[] = [];

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { status, userId } = useAuth();
  const signedIn = !DEMO && status === 'in' && communityAvailable; // in demo i preferiti sono di esempio e restano in memoria
  const [tick, setTick] = useState(0);
  // Identità dell'elenco corrente: cambia con utente, modalità e «ricarica»; null finché l'accesso non è deciso.
  const key = status === 'loading' ? null : `${signedIn ? 'acct' : 'local'}|${userId ?? ''}|${tick}`;
  const [loaded, setLoaded] = useState<{ key: string; ids: string[] } | null>(null);
  const ready = key !== null && loaded?.key === key;
  const ids = ready ? loaded.ids : NONE;
  const pending = useRef(new Set<string>()); // guardia contro il doppio tocco, per lounge

  useEffect(() => {
    if (key === null) return;
    let alive = true; // scarta le risposte arrivate dopo un cambio di utente
    const done = (list: string[]) => alive && setLoaded({ key, ids: list });
    if (DEMO) done([...DEMO_FAVORITES]);
    else if (signedIn) listMyFavorites().then(done, () => done([]));
    else AsyncStorage.getItem(KEY).then((raw) => done(parseLocalFavorites(raw)), () => done([]));
    return () => {
      alive = false;
    };
  }, [key, signedIn]);

  const canFavorite = useCallback((localKey: string) => !signedIn || communityLoungeId(localKey) !== null, [signedIn]);

  const toggle = useCallback(
    async (localKey: string) => {
      if (!ready || key === null || pending.current.has(localKey) || !canFavorite(localKey)) return;
      const on = !ids.includes(localKey);
      if (on && !signedIn && ids.length >= MAX_LOCAL_FAVORITES) return;
      pending.current.add(localKey);
      const flip = () => setLoaded((p) => (p && p.key === key ? { key, ids: toggleId(p.ids, localKey) } : p));
      try {
        flip();
        if (!signedIn) {
          // Scrittura dentro l'aggiornamento funzionale: due tocchi ravvicinati non perdono una modifica su disco.
          setLoaded((p) => {
            if (p && p.key === key && !DEMO) AsyncStorage.setItem(KEY, JSON.stringify(p.ids)).catch(() => {});
            return p;
          });
          return;
        }
        try {
          await setMyFavorite(localKey, on);
        } catch (e) {
          flip(); // torna com'era (solo questa lounge)
          throw e;
        }
      } finally {
        pending.current.delete(localKey);
      }
    },
    [ready, key, ids, signedIn, canFavorite],
  );

  const value = useMemo<FavoritesState>(
    () => ({
      ids,
      ready,
      synced: signedIn,
      isFavorite: (k) => ids.includes(k),
      canFavorite,
      toggle,
      reload: () => setTick((n) => n + 1),
    }),
    [ids, ready, signedIn, canFavorite, toggle],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFavorites(): FavoritesState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useFavorites must be used inside FavoritesProvider');
  return ctx;
}
