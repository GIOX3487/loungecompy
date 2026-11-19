/**
 * Dal catalogo dei programmi + stato locale dell'utente al `WalletState` del motore d'accesso.
 * Funzioni pure. Il wallet ospite resta sul dispositivo: qui non c'è nessuna rete.
 */
import type { NetworkId, WalletProgram, WalletState } from './access.ts';
import { effectiveUsed, usedInPeriod, type QuotaPeriod } from './quota.ts';
import type { Program } from './types.ts';
import type { YearVisits } from './yearVisits.ts';

/** «Altra carta»: l'utente sceglie il circuito e gli ingressi gratis per periodo che la sua banca include. */
export interface CustomCard {
  id: string;
  network: NetworkId;
  entries: number;
  period: QuotaPeriod;
}

export const MAX_CUSTOM_ENTRIES = 50;
const NETWORKS: NetworkId[] = ['priority_pass', 'loungekey', 'dragonpass'];

const asNetwork = (n: Program['network']): NetworkId | null => (NETWORKS as string[]).includes(n ?? '') ? (n as NetworkId) : null;

export function toWalletProgram(p: Program): WalletProgram {
  return {
    id: p.id,
    network: asNetwork(p.network),
    quota: p.quota ?? null,
    afterQuota: p.afterQuota ?? null,
    reconfirm: p.dataStatus === 'to_reconfirm' || p.dataStatus === 'unverified',
    unlimited: p.unlimited === true,
  };
}

/** Programma sintetico per una carta personalizzata: nessuna fonte, dati dichiarati dall'utente. */
export function customCardToProgram(c: CustomCard): Program {
  return {
    id: c.id,
    type: 'card',
    name: '',
    issuer: null,
    network: c.network,
    quota: { entries: c.entries, period: c.period },
    afterQuota: null,
    dataStatus: 'unverified',
  };
}

/** Valida una carta letta dal disco: qualunque forma inattesa → null. */
export function normalizeCustomCard(raw: unknown): CustomCard | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { id, network, entries, period } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || id === '') return null;
  if (typeof network !== 'string' || !(NETWORKS as string[]).includes(network)) return null;
  if (typeof entries !== 'number' || !Number.isInteger(entries) || entries < 0 || entries > MAX_CUSTOM_ENTRIES) return null;
  if (period !== 'year' && period !== 'quarter') return null;
  return { id, network: network as NetworkId, entries, period };
}

export function buildWalletState(input: {
  walletIds: string[];
  catalog: Program[];
  custom: CustomCard[];
  /** contatori manuali locali, chiave «<programma>@<periodo>» */
  counters: Record<string, number>;
  /** ingressi verificati dell'anno (utente collegato); null = ospite o non disponibile */
  verified: YearVisits | null;
  primaryId: string | null;
  today: string;
}): WalletState {
  const byId = new Map<string, Program>([...input.catalog, ...input.custom.map(customCardToProgram)].map((p) => [p.id, p]));
  const programs: WalletProgram[] = [];
  const used: Record<string, number> = {};
  for (const id of input.walletIds) {
    const p = byId.get(id);
    if (!p) continue;
    const wp = toWalletProgram(p);
    programs.push(wp);
    if (wp.quota) {
      const manual = usedInPeriod(input.counters, id, wp.quota.period, input.today);
      const verified = wp.network && input.verified ? (input.verified[wp.network] ?? null) : null;
      used[id] = effectiveUsed(wp.quota.period, manual, verified);
    }
  }
  return { programIds: input.walletIds, programs, used, primaryId: input.primaryId };
}

/**
 * «Il mio circuito»: quando l'utente ha più programmi equivalenti (es. Amex Oro, Platino e Nexi sullo stesso
 * circuito) ne sceglie UNO da contare e mostrare per primo. Regola del vecchio sito: vale la scelta se il programma
 * è ancora nel wallet, altrimenti il primo con una quota, altrimenti il primo. Senza wallet → null.
 */
export function resolvePrimary(walletIds: string[], catalog: Program[], custom: CustomCard[], chosen: string | null): string | null {
  if (walletIds.length === 0) return null;
  if (chosen && walletIds.includes(chosen)) return chosen;
  const byId = new Map<string, Program>([...catalog, ...custom.map(customCardToProgram)].map((p) => [p.id, p]));
  return walletIds.find((id) => byId.get(id)?.quota) ?? walletIds[0];
}
