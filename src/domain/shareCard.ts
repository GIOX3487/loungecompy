/** Scheda da condividere per un voto: testo, estratto, nome del file ed evento `share` (come il vecchio sito). */
export const SHARE_URL = 'https://lounge-compy.com';

/** Estratto del commento: spazi compattati, taglio a parola con «…», contando i caratteri visibili. */
export function excerpt(comment: string | null | undefined, max = 110): string | null {
  const text = (comment ?? '').replace(/\s+/g, ' ').trim();
  if (text.length === 0) return null;
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const room = chars.slice(0, max - 1);
  const lastSpace = room.lastIndexOf(' ');
  const cut = lastSpace > max * 0.4 ? room.slice(0, lastSpace) : room;
  return `${cut.join('').trimEnd()}…`;
}

/** Messaggio di testo (fallback e didascalia): titolo già tradotto, estratto tra caporali, link. */
export function buildShareMessage(headline: string, comment: string | null): string {
  return [headline, comment ? `«${comment}»` : null, SHARE_URL].filter(Boolean).join('\n');
}

export function shareFileName(localKey: string): string {
  const slug = localKey
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `loungecompy-${slug || 'lounge'}.png`;
}

export type ShareEvent = { type: 'share'; ref: string; user_id: string | null; lang: string };

/**
 * Riga per `events`: stessa forma del vecchio sito (`type 'share'`, `ref` = id lounge del database, `user_id` proprio o null,
 * `lang`). La policy accetta ref ≤ 120 caratteri e user_id nullo o uguale a auth.uid().
 */
export function shareEvent(dbLoungeId: string, userId: string | null, language: string): ShareEvent {
  return { type: 'share', ref: dbLoungeId.slice(0, 120), user_id: userId, lang: language.slice(0, 2).toLowerCase() };
}

/** Antirimbalzo del vecchio `logEvent`: lo stesso evento si registra al massimo una volta al minuto. */
export function shouldLogShare(lastAt: number | undefined, now: number): boolean {
  return lastAt === undefined || now - lastAt >= 60_000;
}
