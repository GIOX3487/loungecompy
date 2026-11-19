/**
 * Ingressi verificati dell'anno (RPC `my_year_visits()`, solo lettura, riservata agli utenti collegati).
 * Forma della risposta nel backend: righe `{ net: 'pp'|'lk'|'dp'|'amex'|'diners', n: bigint }`,
 * una per circuito accettato dalle lounge in cui l'utente ha fatto check-in con geolocalizzazione verificata.
 * Mappatura difensiva: qualunque altra forma = nessun dato (mai un numero inventato).
 */
import type { NetworkId } from './access.ts';

export type YearVisits = Partial<Record<NetworkId, number>>;
export type VisitsErrorCode = 'network' | 'notAvailable' | 'generic';

const NET: Record<string, NetworkId> = { pp: 'priority_pass', lk: 'loungekey', dp: 'dragonpass' };

export function mapYearVisits(data: unknown): YearVisits {
  const out: YearVisits = {};
  if (!Array.isArray(data)) return out;
  for (const row of data) {
    if (typeof row !== 'object' || row === null) continue;
    const { net, n } = row as { net?: unknown; n?: unknown };
    const id = typeof net === 'string' ? NET[net] : undefined;
    if (!id) continue;
    const num = typeof n === 'number' ? n : typeof n === 'string' && /^\d+$/.test(n.trim()) ? Number(n) : Number.NaN;
    if (!Number.isFinite(num) || num < 0) continue;
    out[id] = Math.max(out[id] ?? 0, Math.floor(num));
  }
  return out;
}

/** Errore dell'RPC → codice fisso. `notAvailable` = funzione assente (PGRST202 / 404). */
export function mapVisitsError(e: unknown): VisitsErrorCode {
  if (typeof e !== 'object' || e === null) return 'generic';
  const { message, status, code } = e as { message?: unknown; status?: unknown; code?: unknown };
  if ((typeof code === 'string' && code.toUpperCase() === 'PGRST202') || status === 404) return 'notAvailable';
  return typeof message === 'string' && /network request failed|failed to fetch|fetch failed|load failed/i.test(message)
    ? 'network'
    : 'generic';
}
