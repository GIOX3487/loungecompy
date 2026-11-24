/**
 * Conversione valuta per la sola visualizzazione. Il prezzo vero resta quello della fonte, nella sua valuta:
 * il convertito si mostra sempre con «≈» e accanto all'originale, con la data dei tassi (BCE).
 */
import type { Money } from './money.ts';

/** Valute proposte nel menu: le più usate al mondo tra quelle con cambio di riferimento BCE (Frankfurter). */
export const CURRENCIES = [
  'EUR', 'USD', 'GBP', 'JPY', 'CNY', 'CHF', 'CAD', 'AUD', 'HKD', 'SGD', 'SEK', 'NOK',
  'DKK', 'PLN', 'CZK', 'HUF', 'KRW', 'INR', 'BRL', 'MXN', 'ZAR', 'TRY', 'NZD',
] as const;
export type Currency = (typeof CURRENCIES)[number];
/** «ORIG» = nessuna conversione: ogni prezzo nella valuta della fonte. */
export type CurrencyChoice = Currency | 'ORIG';

export interface Rates {
  /** valuta base dei tassi (BCE: EUR) */
  base: string;
  /** giorno di riferimento dei tassi, AAAA-MM-GG */
  date: string;
  /** 1 base = rates[X] unità di X; la base stessa vale 1 */
  rates: Record<string, number>;
}

export const isCurrencyChoice = (v: unknown): v is CurrencyChoice =>
  v === 'ORIG' || (typeof v === 'string' && (CURRENCIES as readonly string[]).includes(v));

const rateOf = (r: Rates, c: string): number | null => (c === r.base ? 1 : Number.isFinite(r.rates[c]) && r.rates[c] > 0 ? r.rates[c] : null);

/** Importo convertito nella valuta scelta, o null se non serve (stessa valuta, «originale») o se manca un tasso. */
export function convertMoney(m: Money, to: CurrencyChoice, rates: Rates | null): Money | null {
  if (to === 'ORIG' || !rates || m.currency === to) return null;
  const from = rateOf(rates, m.currency);
  const target = rateOf(rates, to);
  if (from === null || target === null) return null;
  const amount = (m.amount / from) * target;
  // arrotondamento da vetrina: unità intere sopra 20, altrimenti 2 decimali
  const rounded = amount >= 20 ? Math.round(amount) : Math.round(amount * 100) / 100;
  return { amount: rounded, currency: to, approx: true };
}

/** Lettura difensiva della risposta Frankfurter (/latest?from=EUR): null se il formato non torna. */
export function parseRates(json: unknown): Rates | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as { base?: unknown; date?: unknown; rates?: unknown };
  if (typeof o.base !== 'string' || typeof o.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return null;
  if (!o.rates || typeof o.rates !== 'object') return null;
  const rates: Record<string, number> = {};
  for (const [k, v] of Object.entries(o.rates as Record<string, unknown>)) if (typeof v === 'number' && v > 0) rates[k] = v;
  return Object.keys(rates).length ? { base: o.base, date: o.date, rates } : null;
}
