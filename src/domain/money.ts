/**
 * Importi nella valuta di origine. Nessuna conversione: non esistono tassi di cambio nell'app,
 * un prezzo in corone resta in corone (CLAUDE.md §9: niente dati inventati).
 */

export interface Money {
  amount: number;
  /** codice ISO 4217, es. EUR, SEK, DKK */
  currency: string;
}

export const sameMoney = (a: Money, b: Money): boolean => a.amount === b.amount && a.currency === b.currency;

/** Importo formattato con Intl nella lingua dell'utente (simbolo/codice corretto della valuta di origine). */
export function formatMoney(m: Money, lng: string): string {
  try {
    return new Intl.NumberFormat(lng, {
      style: 'currency',
      currency: m.currency,
      maximumFractionDigits: Number.isInteger(m.amount) ? 0 : 2,
      minimumFractionDigits: Number.isInteger(m.amount) ? 0 : 2,
    }).format(m.amount);
  } catch {
    // codice valuta o lingua non validi: mostriamo comunque cifra e codice, mai un errore
    return `${m.amount} ${m.currency}`;
  }
}

const CURRENCIES = ['EUR', 'CHF', 'DKK', 'SEK', 'NOK', 'CZK', 'PLN', 'HUF', 'GBP', 'USD', 'RON'];
const CUR = CURRENCIES.join('|');
const LEAD_RE = new RegExp(`^\\s*(≈)?\\s*(${CUR})\\s?(\\d+(?:[.,]\\d{1,2})?)(?![\\d.,]*\\d)`);
const NUM = (s: string) => Number(s.replace(',', '.'));

/**
 * Estrae il prezzo da una nota di fonte (`cost_note`) SOLO se la nota comincia con «<VALUTA> <importo>»
 * (con «≈» facoltativo) e non contiene un secondo importo diverso nella stessa valuta (nota ambigua → null).
 * È una lettura di ciò che la fonte già scrive, non una stima; la nota completa resta visibile in app.
 */
export function moneyFromNote(note: string | null | undefined): { price: Money; approx: boolean } | null {
  if (!note) return null;
  const lead = LEAD_RE.exec(note);
  if (!lead) return null;
  const currency = lead[2];
  const amount = NUM(lead[3]);
  if (!Number.isFinite(amount)) return null;

  const others = [
    ...[...note.matchAll(new RegExp(`${currency}\\s?(\\d+(?:[.,]\\d{1,2})?)`, 'g'))].map((m) => NUM(m[1])),
    ...[...note.matchAll(new RegExp(`(\\d+(?:[.,]\\d{1,2})?)\\s?${currency}`, 'g'))].map((m) => NUM(m[1])),
  ];
  if (others.some((v) => v !== amount)) return null;
  return { price: { amount, currency }, approx: lead[1] === '≈' };
}
