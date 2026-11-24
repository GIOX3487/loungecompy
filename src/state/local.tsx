/**
 * Stato locale del dispositivo: wallet ospite + ultimi aeroporti cercati.
 * Il wallet ospite NON viene mai inviato al server (CLAUDE.md §9): carte, contatori e «Altra carta» restano qui.
 */
import { playSfx } from '@/lib/sound';
import { DEMO_RECENT_AIRPORTS, DEMO_WALLET } from '@/demo/fixtures';
import { DEMO } from '@/demo/mode';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { clampCounter, counterKey, localDay, type QuotaPeriod } from '@/domain/quota';
import { normalizeCustomCard, type CustomCard } from '@/domain/walletPrograms';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const WALLET_KEY = 'lc.wallet.v1';
const RECENT_KEY = 'lc.recentAirports.v1';
const USED_KEY = 'lc.quotaUsed.v1';
const CUSTOM_KEY = 'lc.customCards.v1';
const PRIMARY_KEY = 'lc.primaryProgram.v1';
const CHANGED_KEY = 'lc.walletChangedAt.v1';
const MAX_RECENT = 2;
export const MAX_CUSTOM = 10;

interface LocalState {
  ready: boolean;
  walletIds: string[];
  toggleProgram: (id: string) => void;
  /** ultima modifica locale dell'elenco dei programmi (ISO), per la sincronizzazione; null = mai modificato */
  walletChangedAt: string | null;
  /** sostituisce l'elenco con quello arrivato dall'account (non conta come modifica locale) */
  applyRemoteWallet: (ids: string[]) => void;
  recent: string[];
  pushRecent: (iata: string) => void;
  /** contatori manuali degli ingressi usati, solo su questo dispositivo: chiave «<programma>@<periodo>» */
  counters: Record<string, number>;
  adjustUsed: (programId: string, period: QuotaPeriod, delta: number) => void;
  /** «Altra carta» dell'utente (solo locale) */
  customCards: CustomCard[];
  /** aggiunge la carta e la mette nel wallet; null se si è al massimo */
  addCustomCard: (card: Omit<CustomCard, 'id'>) => string | null;
  removeCustomCard: (id: string) => void;
  /** «Il mio circuito»: il programma scelto da contare (null = scelta automatica) */
  primaryId: string | null;
  setPrimary: (id: string | null) => void;
}

const Ctx = createContext<LocalState | null>(null);

async function read(key: string): Promise<string[]> {
  if (DEMO) return key === WALLET_KEY ? [...DEMO_WALLET] : key === RECENT_KEY ? [...DEMO_RECENT_AIRPORTS] : [];
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

async function readJson(key: string): Promise<unknown> {
  if (DEMO) return null;
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readCounters(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (typeof v === 'object' && v !== null && !Array.isArray(v))
    for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[k] = clampCounter(n);
  return out;
}

function readCustom(v: unknown): CustomCard[] {
  return Array.isArray(v) ? v.map(normalizeCustomCard).filter((c): c is CustomCard => c !== null).slice(0, MAX_CUSTOM) : [];
}

function write(key: string, value: unknown) {
  if (DEMO) return; // la demo non tocca il wallet vero salvato sul dispositivo
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

export function LocalStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [walletIds, setWalletIds] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [counters, setCounters] = useState<Record<string, number>>({});
  const [customCards, setCustomCards] = useState<CustomCard[]>([]);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [walletChangedAt, setWalletChangedAt] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([read(WALLET_KEY), read(RECENT_KEY), readJson(USED_KEY), readJson(CUSTOM_KEY), readJson(PRIMARY_KEY), readJson(CHANGED_KEY)]).then(
      ([w, r, used, custom, primary, changed]) => {
        setWalletIds(w);
        setRecent(r);
        setCounters(readCounters(used));
        setCustomCards(readCustom(custom));
        setPrimaryId(typeof primary === 'string' ? primary : null);
        setWalletChangedAt(typeof changed === 'string' ? changed : null);
        setReady(true);
      },
    );
  }, []);

  const adjustUsed = useCallback((programId: string, period: QuotaPeriod, delta: number) => {
    const key = counterKey(programId, period, localDay());
    if (key === null) return;
    setCounters((prev) => {
      const next = { ...prev, [key]: clampCounter((prev[key] ?? 0) + delta) };
      write(USED_KEY, next);
      return next;
    });
  }, []);

  const addCustomCard = useCallback(
    (card: Omit<CustomCard, 'id'>) => {
      if (customCards.length >= MAX_CUSTOM) return null;
      const id = `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const next = [...customCards, { ...card, id }];
      setCustomCards(next);
      write(CUSTOM_KEY, next);
      setWalletIds((prev) => {
        const w = [...prev, id];
        write(WALLET_KEY, w);
        return w;
      });
      return id;
    },
    [customCards],
  );

  const removeCustomCard = useCallback((id: string) => {
    setCustomCards((prev) => {
      const next = prev.filter((c) => c.id !== id);
      write(CUSTOM_KEY, next);
      return next;
    });
    setWalletIds((prev) => {
      const next = prev.filter((x) => x !== id);
      write(WALLET_KEY, next);
      return next;
    });
    setPrimaryId((prev) => {
      if (prev === id) write(PRIMARY_KEY, null);
      return prev === id ? null : prev;
    });
  }, []);

  const setPrimary = useCallback((id: string | null) => {
    setPrimaryId(id);
    write(PRIMARY_KEY, id);
  }, []);

  const toggleProgram = useCallback((id: string) => {
    setWalletIds((prev) => {
      const adding = !prev.includes(id);
      if (adding) queueMicrotask(() => playSfx('chime'));
      const next = adding ? [...prev, id] : prev.filter((x) => x !== id);
      write(WALLET_KEY, next);
      return next;
    });
    // le carte personalizzate non si sincronizzano: la loro scelta non conta come modifica
    if (!id.startsWith('custom-')) {
      const now = new Date().toISOString();
      setWalletChangedAt(now);
      write(CHANGED_KEY, now);
    }
  }, []);

  const applyRemoteWallet = useCallback((ids: string[]) => {
    setWalletIds(ids);
    write(WALLET_KEY, ids);
  }, []);

  const pushRecent = useCallback((iata: string) => {
    setRecent((prev) => {
      const next = [iata, ...prev.filter((x) => x !== iata)].slice(0, MAX_RECENT);
      write(RECENT_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ ready, walletIds, toggleProgram, walletChangedAt, applyRemoteWallet, recent, pushRecent, counters, adjustUsed, customCards, addCustomCard, removeCustomCard, primaryId, setPrimary }),
    [ready, walletIds, toggleProgram, walletChangedAt, applyRemoteWallet, recent, pushRecent, counters, adjustUsed, customCards, addCustomCard, removeCustomCard, primaryId, setPrimary],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocalState() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useLocalState must be used inside LocalStateProvider');
  return ctx;
}
