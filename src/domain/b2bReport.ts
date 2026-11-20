/**
 * Pulsante «Compra l'ingresso» e report B2B del pannello admin: funzioni pure.
 * Il report contiene SOLO numeri aggregati per lounge, mai identificativi, e-mail o commenti.
 */

/** Sotto questo numero di voti la media non si mostra né si esporta (k-anonimato: pochi voti = persone riconoscibili). */
export const MIN_RATINGS_FOR_AVERAGE = 3;
const WINDOW_DAYS = 30;
const DAY_MS = 86_400_000;

/**
 * URL ufficiale dell'operatore da aprire: solo https, host presente, niente credenziali nell'indirizzo né spazi.
 * Altri schemi (http, javascript:, data:…) → null.
 */
export function safeBuyUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  const u = url.trim();
  if (!/^https:\/\//i.test(u) || /\s/.test(u)) return null;
  const authority = u.slice('https://'.length).split(/[/?#]/, 1)[0];
  if (authority.length === 0 || authority.includes('@')) return null;
  return u;
}

/** Primo link di tipo `booking` con URL sicuro; null se non c'è (allora non si mostra nulla di nuovo). */
export function buyLink(links: readonly { type: string; url: string }[]): string | null {
  for (const l of links) {
    if (l.type !== 'booking') continue;
    const safe = safeBuyUrl(l.url);
    if (safe) return safe;
  }
  return null;
}

// ---- Report ----

export type ReportLounge = { id: string; name: string; airport: string };
export type ReportRating = { loungeId: string; stars: number };
export type ReportCheckin = { loungeId: string; createdAt: string };
export type ReportEvent = { type: string; ref: string | null; createdAt: string };

export type ReportRow = {
  id: string; name: string; airport: string;
  ratingsCount: number;
  /** null sotto `MIN_RATINGS_FOR_AVERAGE` voti */
  avgStars: number | null;
  checkins30d: number; shares30d: number; views30d: number;
};

function within30Days(iso: string, now: number): boolean {
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= now - WINDOW_DAYS * DAY_MS && t <= now + DAY_MS;
}

export function buildReportRows(input: {
  lounges: readonly ReportLounge[];
  ratings: readonly ReportRating[];
  checkins: readonly ReportCheckin[];
  events: readonly ReportEvent[];
  now: number;
}): ReportRow[] {
  const stars = new Map<string, { n: number; sum: number }>();
  for (const r of input.ratings) {
    if (!Number.isFinite(r.stars)) continue;
    const cur = stars.get(r.loungeId) ?? { n: 0, sum: 0 };
    cur.n += 1;
    cur.sum += r.stars;
    stars.set(r.loungeId, cur);
  }
  const count = (rows: readonly { key: string | null; at: string }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.key !== null && within30Days(r.at, input.now)) m.set(r.key, (m.get(r.key) ?? 0) + 1);
    return m;
  };
  const checkins = count(input.checkins.map((c) => ({ key: c.loungeId, at: c.createdAt })));
  const shares = count(input.events.filter((e) => e.type === 'share').map((e) => ({ key: e.ref, at: e.createdAt })));
  const views = count(input.events.filter((e) => e.type === 'view').map((e) => ({ key: e.ref, at: e.createdAt })));

  return input.lounges
    .map((l): ReportRow => {
      const s = stars.get(l.id) ?? { n: 0, sum: 0 };
      return {
        id: l.id, name: l.name, airport: l.airport,
        ratingsCount: s.n,
        avgStars: s.n >= MIN_RATINGS_FOR_AVERAGE ? Math.round((s.sum / s.n) * 10) / 10 : null,
        checkins30d: checkins.get(l.id) ?? 0,
        shares30d: shares.get(l.id) ?? 0,
        views30d: views.get(l.id) ?? 0,
      };
    })
    .sort((a, b) => a.airport.localeCompare(b.airport) || a.name.localeCompare(b.name));
}

export function filterByAirport(rows: readonly ReportRow[], airport: string | null): ReportRow[] {
  return airport ? rows.filter((r) => r.airport === airport) : [...rows];
}

// ---- CSV ----

/** Cella CSV: le formule (= + - @, tab, a capo iniziali) si neutralizzano con un apice; poi si quota se serve. */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let s = typeof value === 'number' ? String(value) : value;
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV del report (intestazioni già tradotte, 8 colonne nell'ordine di `ReportRow`), righe separate da CRLF. */
export function buildCsv(rows: readonly ReportRow[], headers: readonly string[]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [r.id, r.name, r.airport, r.ratingsCount, r.avgStars, r.checkins30d, r.shares30d, r.views30d].map(csvCell).join(','),
    );
  }
  return lines.join('\r\n');
}
