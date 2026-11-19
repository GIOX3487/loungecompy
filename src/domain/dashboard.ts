/**
 * Dashboard: sezioni e mappature difensive delle RPC esistenti (solo lettura):
 * `my_recent()` (ultime 20 lounge visitate), `my_stats()` (conteggi personali), `lounge_ranking(p_by, p_limit)` (pubblica).
 */
export const DASHBOARD_SECTIONS = ['visits', 'favorites', 'ranking', 'stats'] as const;
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];
export const RECENT_LIMIT = 20; // la RPC `my_recent` restituisce al massimo 20 righe

export function clampPage(i: number): number {
  if (!Number.isFinite(i)) return 0;
  return Math.min(DASHBOARD_SECTIONS.length - 1, Math.max(0, Math.round(i)));
}

/** Pagina corrente dallo scorrimento orizzontale. */
export function pageFromOffset(offsetX: number, width: number): number {
  return width > 0 ? clampPage(offsetX / width) : 0;
}

const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v) : Number.NaN);
const obj = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : null);

export type MyStats = {
  checkins: number;
  lounges: number;
  airports: number;
  countries: number;
  ratings: number;
  favorites: number;
  top: { id: string; name: string; visits: number } | null;
};

export function mapMyStats(data: unknown): MyStats | null {
  const row = Array.isArray(data) ? obj(data[0]) : null;
  if (!row) return null;
  const n = {
    checkins: num(row.checkins),
    lounges: num(row.lounges),
    airports: num(row.airports),
    countries: num(row.countries),
    ratings: num(row.ratings),
    favorites: num(row.favorites),
  };
  if (Object.values(n).some((x) => !Number.isFinite(x) || x < 0)) return null;
  const visits = num(row.top_lounge_visits);
  const top =
    typeof row.top_lounge_id === 'string' && typeof row.top_lounge_name === 'string' && Number.isFinite(visits)
      ? { id: row.top_lounge_id, name: row.top_lounge_name, visits }
      : null;
  return { ...n, top };
}

export type RecentVisit = { loungeId: string; name: string; airport: string; visits: number; lastAt: string };

export function mapRecent(data: unknown): RecentVisit[] {
  if (!Array.isArray(data)) return [];
  const out: RecentVisit[] = [];
  for (const raw of data) {
    const r = obj(raw);
    if (!r) continue;
    const visits = num(r.visits);
    if (typeof r.lounge_id !== 'string' || typeof r.name !== 'string' || typeof r.airport_iata !== 'string' || typeof r.last_at !== 'string' || Number.isNaN(Date.parse(r.last_at)) || !Number.isFinite(visits)) continue;
    out.push({ loungeId: r.lounge_id, name: r.name, airport: r.airport_iata, visits, lastAt: r.last_at });
  }
  return out;
}

export type RankingRow = { loungeId: string; name: string; airport: string; score: number };

/** Classifica: ordine del server, solo punteggi > 0 (come il vecchio sito). */
export function mapRanking(data: unknown): RankingRow[] {
  if (!Array.isArray(data)) return [];
  const out: RankingRow[] = [];
  for (const raw of data) {
    const r = obj(raw);
    if (!r) continue;
    const score = num(r.score);
    if (typeof r.lounge_id !== 'string' || typeof r.name !== 'string' || typeof r.airport_iata !== 'string' || !(score > 0)) continue;
    out.push({ loungeId: r.lounge_id, name: r.name, airport: r.airport_iata, score });
  }
  return out;
}

/**
 * Lounge con ultima visita nell'anno in corso, dalle ultime visite. `complete=false` se l'elenco è al limite (20) e
 * tutte le righe sono dell'anno: ce ne potrebbero essere altre non lette (il numero è allora un minimo).
 */
export function visitsThisYear(recent: RecentVisit[], now: Date): { count: number; complete: boolean } {
  const year = now.getUTCFullYear();
  const count = recent.filter((r) => new Date(r.lastAt).getUTCFullYear() === year).length;
  return { count, complete: !(recent.length >= RECENT_LIMIT && count === recent.length) };
}

/** Riepilogo parziale dalle sole ultime visite (se `my_stats` non è disponibile). */
export function statsFromRecent(recent: RecentVisit[]): { checkins: number; lounges: number; airports: number } {
  return {
    checkins: recent.reduce((s, r) => s + r.visits, 0),
    lounges: new Set(recent.map((r) => r.loungeId)).size,
    airports: new Set(recent.map((r) => r.airport)).size,
  };
}
