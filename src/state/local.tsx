/**
 * Stato locale del dispositivo: wallet ospite + ultimi aeroporti cercati.
 * Il wallet ospite NON viene mai inviato al server (CLAUDE.md §9).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const WALLET_KEY = 'lc.wallet.v1';
const RECENT_KEY = 'lc.recentAirports.v1';
const MAX_RECENT = 2;

interface LocalState {
  ready: boolean;
  walletIds: string[];
  toggleProgram: (id: string) => void;
  recent: string[];
  pushRecent: (iata: string) => void;
}

const Ctx = createContext<LocalState | null>(null);

async function read(key: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function write(key: string, value: string[]) {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

export function LocalStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [walletIds, setWalletIds] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([read(WALLET_KEY), read(RECENT_KEY)]).then(([w, r]) => {
      setWalletIds(w);
      setRecent(r);
      setReady(true);
    });
  }, []);

  const toggleProgram = useCallback((id: string) => {
    setWalletIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      write(WALLET_KEY, next);
      return next;
    });
  }, []);

  const pushRecent = useCallback((iata: string) => {
    setRecent((prev) => {
      const next = [iata, ...prev.filter((x) => x !== iata)].slice(0, MAX_RECENT);
      write(RECENT_KEY, next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ ready, walletIds, toggleProgram, recent, pushRecent }),
    [ready, walletIds, toggleProgram, recent, pushRecent],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocalState() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useLocalState must be used inside LocalStateProvider');
  return ctx;
}
