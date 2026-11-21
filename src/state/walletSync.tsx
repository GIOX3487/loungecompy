/**
 * Sincronizzazione del wallet con l'account (tabella `user_wallet`), solo per chi è collegato: ACCESA DA SOLA al login,
 * così le carte dichiarate restano legate all'account e non vanno rimesse a ogni accesso. Spenta solo se l'utente la spegne
 * (la scelta si ricorda per account e dispositivo in `lc.walletSync.off.v1`).
 * Ospite: il wallet resta SOLO sul dispositivo e non viene mai inviato (nessuna chiamata, nemmeno di lettura).
 * Si sincronizzano solo gli id dei programmi (`items`); contatori, «Altra carta» e circuito scelto restano locali.
 * La scelta è per account e per dispositivo (`lc.walletSync.v1` = { userId, lastSyncAt }): chi esce, o un altro account
 * sullo stesso dispositivo, non sincronizza. Regola di unione: `src/domain/walletSync.ts`. Errori: solo chiavi i18n fisse.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { deleteRemoteWallet, fetchRemoteWallet, pushRemoteWallet } from '@/data/walletSync';
import { mergeWallet, syncErrorKey } from '@/domain/walletSync';
import { communityAvailable } from '@/lib/supabase';
import { useAuth } from './auth';
import { useLocalState } from './local';

const SYNC_KEY = 'lc.walletSync.v1';
const OFF_KEY = 'lc.walletSync.off.v1';
const DEBOUNCE_MS = 800;

type Stored = { userId: string; lastSyncAt: string | null };
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'error';

interface WalletSyncState {
  /** la sincronizzazione si può offrire (community attiva e utente collegato) */
  available: boolean;
  enabled: boolean;
  status: SyncStatus;
  /** chiave i18n dell'ultimo errore (mai testo del server) */
  errorKey: string | null;
  /** Attiva: legge il server, unisce, scrive. Ritorna false (con `errorKey`) se non riesce: resta spenta. */
  enable: () => Promise<boolean>;
  /** Spegne e basta: il wallet locale e la copia sul server restano. */
  disable: () => void;
  /** Elimina la copia sul server. Errori: Error(chiave i18n). */
  deleteRemoteCopy: () => Promise<void>;
}

const Ctx = createContext<WalletSyncState | null>(null);

function parseStored(raw: string | null): Stored | null {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (typeof o.userId !== 'string' || o.userId === '') return null;
    return { userId: o.userId, lastSyncAt: typeof o.lastSyncAt === 'string' ? o.lastSyncAt : null };
  } catch {
    return null;
  }
}

export function WalletSyncProvider({ children }: { children: ReactNode }) {
  const { status: auth, userId } = useAuth();
  const { ready, walletIds, walletChangedAt, applyRemoteWallet } = useLocalState();
  const [stored, setStoredState] = useState<Stored | null>(null);
  const [loaded, setLoaded] = useState(false);
  /** account per cui l'utente ha spento la sincronizzazione su questo dispositivo */
  const [optedOut, setOptedOut] = useState<string[]>([]);
  const [status, setStatus] = useState<SyncStatus>('off');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const enabled = loaded && stored !== null && auth === 'in' && userId !== null && stored.userId === userId && communityAvailable;

  // Valori più recenti per le funzioni asincrone (niente chiusure vecchie).
  const latest = useRef({ walletIds, walletChangedAt, stored, userId });
  useEffect(() => {
    latest.current = { walletIds, walletChangedAt, stored, userId };
  }, [walletIds, walletChangedAt, stored, userId]);
  const syncRef = useRef<() => Promise<boolean>>(async () => false);
  const running = useRef(false);
  const again = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const setStored = useCallback((next: Stored | null) => {
    latest.current.stored = next;
    setStoredState(next);
    if (next) AsyncStorage.setItem(SYNC_KEY, JSON.stringify(next)).catch(() => {});
    else AsyncStorage.removeItem(SYNC_KEY).catch(() => {});
  }, []);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(SYNC_KEY), AsyncStorage.getItem(OFF_KEY)])
      .then(([raw, off]) => {
        setStoredState(parseStored(raw));
        try {
          const v: unknown = off ? JSON.parse(off) : [];
          setOptedOut(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
        } catch {
          setOptedOut([]);
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  const rememberOptOut = useCallback((uid: string, off: boolean) => {
    setOptedOut((prev) => {
      const next = off ? [...prev.filter((x) => x !== uid), uid] : prev.filter((x) => x !== uid);
      AsyncStorage.setItem(OFF_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  /** Un giro: legge il server, unisce, applica in locale e scrive se serve. true se riuscito. */
  const syncNow = useCallback(async (): Promise<boolean> => {
    const start = latest.current;
    if (!start.stored || !start.userId || start.stored.userId !== start.userId) return false;
    if (running.current) {
      again.current = true;
      return false;
    }
    running.current = true;
    const uid = start.userId;
    setStatus('syncing');
    setErrorKey(null);
    let ok = false;
    try {
      const remote = await fetchRemoteWallet(uid);
      const cur = latest.current; // valori aggiornati: l'utente può aver toccato il wallet durante la lettura
      if (cur.userId !== uid || !cur.stored) return false; // uscito o spento nel frattempo
      const r = mergeWallet({
        local: cur.walletIds,
        localChangedAt: cur.walletChangedAt,
        remote,
        lastSyncAt: cur.stored.lastSyncAt,
        now: new Date().toISOString(),
      });
      if (r.ids.length !== cur.walletIds.length || r.ids.some((id, i) => id !== cur.walletIds[i])) applyRemoteWallet(r.ids);
      if (r.push && r.syncedAt) await pushRemoteWallet(r.push, r.syncedAt);
      if (latest.current.userId === uid && latest.current.stored) setStored({ userId: uid, lastSyncAt: r.syncedAt });
      ok = true;
      if (alive.current) setStatus('ok');
    } catch (e) {
      if (alive.current) {
        setStatus('error');
        setErrorKey(syncErrorKey(e instanceof Error ? e.message : 'generic'));
      }
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        void syncRef.current();
      }
    }
    return ok;
  }, [applyRemoteWallet, setStored]);
  useEffect(() => {
    syncRef.current = syncNow;
  }, [syncNow]);

  // Ripresa all'avvio / al ritorno dell'utente: un giro di allineamento.
  useEffect(() => {
    if (enabled && ready) void syncNow();
  }, [enabled, ready, syncNow]);

  // Modifiche successive: invio con attesa (debounce) finché si è collegati e la sincronizzazione è attiva.
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setTimeout(() => void syncNow(), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [enabled, ready, walletChangedAt, syncNow]);

  const enable = useCallback(async () => {
    if (auth !== 'in' || !userId || !communityAvailable) {
      setErrorKey('walletSync.error.unavailable');
      return false;
    }
    rememberOptOut(userId, false);
    setStored({ userId, lastSyncAt: null }); // primo collegamento: unione
    const ok = await syncNow();
    if (!ok) setStored(null); // non riuscita: resta spenta, il wallet locale è intatto
    return ok;
  }, [auth, userId, setStored, syncNow, rememberOptOut]);

  const disable = useCallback(() => {
    if (latest.current.userId) rememberOptOut(latest.current.userId, true);
    setStored(null);
    setStatus('off');
    setErrorKey(null);
  }, [setStored, rememberOptOut]);

  // Accensione automatica al login: chi è collegato e non l'ha spenta ritrova le sue carte su ogni dispositivo.
  const autoTried = useRef<string | null>(null);
  useEffect(() => {
    if (!loaded || !ready || auth !== 'in' || !userId || !communityAvailable) return;
    if (stored?.userId === userId || optedOut.includes(userId) || autoTried.current === userId) return;
    autoTried.current = userId; // un tentativo per login: se la rete manca, resta il wallet locale
    void enable();
  }, [loaded, ready, auth, userId, stored, optedOut, enable]);

  const deleteRemoteCopy = useCallback(async () => {
    if (!userId) throw new Error('walletSync.error.unavailable');
    try {
      await deleteRemoteWallet(userId);
    } catch (e) {
      throw new Error(syncErrorKey(e instanceof Error ? e.message : 'generic'));
    }
  }, [userId]);

  const value = useMemo<WalletSyncState>(
    () => ({ available: communityAvailable && auth === 'in', enabled, status: enabled ? status : 'off', errorKey, enable, disable, deleteRemoteCopy }),
    [auth, enabled, status, errorKey, enable, disable, deleteRemoteCopy],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWalletSync(): WalletSyncState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWalletSync fuori da WalletSyncProvider');
  return v;
}
