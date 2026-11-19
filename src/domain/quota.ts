/**
 * Quote d'ingresso dei programmi del wallet (es. «2 ingressi gratis l'anno», «2 a trimestre»).
 * Funzioni pure e senza dipendenze. Le date sono stringhe `YYYY-MM-DD` (come in `computeAccess`).
 * Nessun limite inventato: quota `null` = il dato non indica un limite → niente conteggio.
 */

export type QuotaPeriod = 'year' | 'quarter';

/** Quota di un programma: ingressi gratuiti per periodo. `entries: 0` = ogni ingresso è a pagamento. */
export interface QuotaSpec {
  entries: number;
  period: QuotaPeriod;
}

export const MAX_COUNTER = 99;

/** Giorno `YYYY-MM-DD` nel fuso locale (non UTC: a cavallo di mezzanotte il periodo della quota non deve sbagliare). */
export function localDay(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function parse(day: string): { y: number; m: number } | null {
  const hit = DATE_RE.exec(day);
  if (!hit) return null;
  const y = Number(hit[1]);
  const m = Number(hit[2]);
  const d = Number(hit[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Primo e ultimo giorno (inclusi) del periodo che contiene `day`; null se la data non è valida. */
export function periodBounds(period: QuotaPeriod, day: string): { start: string; end: string } | null {
  const p = parse(day);
  if (!p) return null;
  if (period === 'year') return { start: `${p.y}-01-01`, end: `${p.y}-12-31` };
  const q = Math.floor((p.m - 1) / 3);
  const first = q * 3 + 1;
  const last = first + 2;
  const lastDay = last === 3 || last === 12 ? 31 : 30;
  return { start: `${p.y}-${pad(first)}-01`, end: `${p.y}-${pad(last)}-${lastDay}` };
}

/** «2026» oppure «2026Q4»: cambia da solo al rollover, quindi il contatore del periodo nuovo riparte da zero. */
export function periodKey(period: QuotaPeriod, day: string): string | null {
  const p = parse(day);
  if (!p) return null;
  return period === 'year' ? String(p.y) : `${p.y}Q${Math.floor((p.m - 1) / 3) + 1}`;
}

/** Chiave del contatore manuale locale: «<programma>@<periodo>». */
export function counterKey(programId: string, period: QuotaPeriod, day: string): string | null {
  const k = periodKey(period, day);
  return k === null ? null : `${programId}@${k}`;
}

export const clampCounter = (n: number): number =>
  Number.isFinite(n) ? Math.min(MAX_COUNTER, Math.max(0, Math.floor(n))) : 0;

/** Ingressi usati nel periodo corrente dal contatore manuale; valori sporchi o assenti = 0. */
export function usedInPeriod(
  counters: Record<string, number>,
  programId: string,
  period: QuotaPeriod,
  day: string,
): number {
  const key = counterKey(programId, period, day);
  if (key === null) return 0;
  const v = counters[key];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

/**
 * Ingressi gratis rimasti. `null` quota → `null` (nessun limite nei dati). Mai sotto zero.
 */
export function remainingEntries(entries: number | null, used: number): number | null {
  if (entries === null) return null;
  return Math.max(0, entries - Math.max(0, used));
}

/**
 * Ingressi usati effettivi: il contatore manuale e quello dei check-in verificati si fondono col massimo
 * (stesso criterio del vecchio sito, così lo stesso ingresso non si conta due volte).
 * Il server conta solo l'anno solare: per i trimestri vale solo il contatore manuale.
 */
export function effectiveUsed(period: QuotaPeriod, manual: number, verified: number | null): number {
  return period === 'quarter' || verified === null ? manual : Math.max(manual, verified);
}
