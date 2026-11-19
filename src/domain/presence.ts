/**
 * Presenza in lounge: «N viaggiatori presenti nelle ultime 3 ore», dai check-in.
 * Fonte: RPC `live_occupancy(p_lounge)` (SECURITY DEFINER, solo `authenticated`): restituisce SOLO conteggi aggregati
 * (mai user_id) e solo a chi ha fatto un check-in nelle ultime 24 ore; agli altri nessuna riga.
 * Nota: `reports` conta i check-in con affollamento delle ultime 3 ore (uno per utente ogni 2 ore al massimo), quindi
 * è un'approssimazione dei viaggiatori, non un conteggio di persone distinte.
 */
export const PRESENCE_WINDOW_HOURS = 3;

/** Numero di check-in nella finestra; null se la funzione non ha restituito righe valide (non contribuisci, assente, forma inattesa). */
export function mapPresence(data: unknown): number | null {
  if (!Array.isArray(data) || data.length === 0) return null;
  const row = data[0];
  if (typeof row !== 'object' || row === null) return null;
  const v = (row as { reports?: unknown }).reports;
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

export type PresenceErrorCode = 'network' | 'notAvailable' | 'generic';

export function presenceError(e: unknown): PresenceErrorCode {
  if (typeof e !== 'object' || e === null) return 'generic';
  const { message, status, code } = e as { message?: unknown; status?: unknown; code?: unknown };
  if ((typeof code === 'string' && code.toUpperCase() === 'PGRST202') || status === 404) return 'notAvailable';
  return typeof message === 'string' && /network request failed|failed to fetch|fetch failed|load failed/i.test(message) ? 'network' : 'generic';
}
