/**
 * Wallet pronto per il motore d'accesso: programmi del catalogo + «Altra carta» + contatori.
 * Ospite: solo contatore manuale locale. Utente collegato: parte dagli ingressi verificati (`my_year_visits`),
 * fusi col manuale al massimo. Se la lettura fallisce si resta sul manuale e `visitsError` dice perché.
 */
import { DEMO } from '@/demo/mode';
import { useEffect, useMemo, useState } from 'react';
import { getMyYearVisits } from '@/data/quota';
import { programCatalog } from '@/data/repository';
import type { WalletState } from '@/domain/access';
import { localDay } from '@/domain/quota';
import type { Program } from '@/domain/types';
import { buildWalletState, customCardToProgram, resolvePrimary } from '@/domain/walletPrograms';
import type { VisitsErrorCode, YearVisits } from '@/domain/yearVisits';
import { useAuth } from './auth';
import { useLocalState } from './local';

export function useWallet(): {
  wallet: WalletState;
  /** catalogo + carte personalizzate */
  programs: Program[];
  /** programma contato in «Il mio circuito» (scelto o automatico) */
  primaryId: string | null;
  visitsError: VisitsErrorCode | null;
  verifiedVisits: YearVisits | null;
} {
  const { walletIds, counters, customCards, primaryId: chosen } = useLocalState();
  const { status, userId } = useAuth();
  const uid = DEMO ? 'demo' : status === 'in' ? userId : null; // in demo i contatori verificati sono di esempio
  const [loaded, setLoaded] = useState<{ uid: string; visits: YearVisits | null; error: VisitsErrorCode | null } | null>(null);

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    getMyYearVisits(uid).then(
      (visits) => alive && setLoaded({ uid, visits, error: null }),
      (e: Error) => alive && setLoaded({ uid, visits: null, error: (e.message as VisitsErrorCode) ?? 'generic' }),
    );
    return () => {
      alive = false;
    };
  }, [uid]);

  const current = uid && loaded?.uid === uid ? loaded : null;
  const catalog = programCatalog();
  const today = localDay();
  const primaryId = resolvePrimary(walletIds, catalog, customCards, chosen);
  const wallet = useMemo(
    () => buildWalletState({ walletIds, catalog, custom: customCards, counters, verified: current?.visits ?? null, primaryId, today }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [walletIds, customCards, counters, current, primaryId, today],
  );
  const programs = useMemo(() => [...catalog, ...customCards.map(customCardToProgram)], [catalog, customCards]);
  return { wallet, programs, primaryId, visitsError: current?.error ?? null, verifiedVisits: current?.visits ?? null };
}
