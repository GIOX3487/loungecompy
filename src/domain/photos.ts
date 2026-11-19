/**
 * Foto delle lounge (tabella `photos`, bucket pubblico `lounge-photos`). Regole del backend esistente:
 * bucket solo `image/jpeg`, 3 MB; scrittura solo nella propria cartella `<user_id>/`; riga con `approved=false`
 * inseribile solo dopo un check-in sulla lounge e al massimo 10 al giorno; si vede ciò che è approvato più le proprie.
 */
export const PHOTO_BUCKET = 'lounge-photos';
export const MAX_LONG_SIDE = 1600;
/** Qualità JPEG dei tentativi, dal più fedele al più leggero. */
export const QUALITY_STEPS = [0.8, 0.65, 0.5] as const;
/** Peso obiettivo (1,5 MB) e tetto del bucket (3 MB). */
export const TARGET_BYTES = 1_500_000;
export const HARD_LIMIT_BYTES = 3_145_728;
export const MAX_PHOTOS_PER_DAY = 10;

export type AllowedImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const BY_EXT: Record<string, AllowedImageType> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Tipo ammesso (jpeg/png/webp) dal mime; senza mime, dall'estensione del nome. Altro (heic, gif, pdf…) = null. */
export function detectImageType(mime: string | null | undefined, name: string | null | undefined): AllowedImageType | null {
  const m = (mime ?? '').trim().toLowerCase();
  if (m) {
    if (m === 'image/jpg' || m === 'image/jpeg') return 'image/jpeg';
    return m === 'image/png' || m === 'image/webp' ? m : null;
  }
  const ext = (name ?? '').split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return (name ?? '').includes('.') ? (BY_EXT[ext] ?? null) : null;
}

/** Ridimensionamento del lato lungo a `max`; null se già entro il limite (non si ingrandisce mai). */
export function planResize(width: number, height: number, max: number = MAX_LONG_SIDE): { width: number } | { height: number } | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  if (Math.max(width, height) <= max) return null;
  return width >= height ? { width: max } : { height: max };
}

/** Esito di un tentativo di codifica: accetta entro il peso obiettivo; ritenta con qualità minore; all'ultimo, tetto del bucket. */
export function acceptEncoding(bytes: number, isLastStep: boolean): 'accept' | 'retry' | 'reject' {
  if (!(bytes > 0)) return 'reject';
  if (bytes <= TARGET_BYTES) return 'accept';
  if (!isLastStep) return 'retry';
  return bytes <= HARD_LIMIT_BYTES ? 'accept' : 'reject';
}

const UID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOUNGE_RE = /^[a-z0-9-]{1,40}$/;

/** Percorso nel bucket, come il vecchio sito: `<uid>/<lounge>-<ms>.jpg`. null se un id non è valido. */
export function photoPath(userId: string, dbLoungeId: string, nowMs: number): string | null {
  if (!UID_RE.test(userId) || !LOUNGE_RE.test(dbLoungeId) || !Number.isFinite(nowMs)) return null;
  return `${userId}/${dbLoungeId}-${Math.trunc(nowMs)}.jpg`;
}

/** true solo per un file dentro la propria cartella (mai risalite): protegge l'eliminazione dal bucket. */
export function isOwnPhotoPath(path: string, userId: string): boolean {
  if (!UID_RE.test(userId) || !path.startsWith(`${userId}/`)) return false;
  const rest = path.slice(userId.length + 1);
  return rest.length > 0 && !rest.includes('..') && !rest.includes('/');
}

export type PhotoRow = { id: string; path: string; user_id: string; approved: boolean; created_at: string };
export type LoungePhoto = { id: string; path: string; userId: string; approved: boolean; createdAt: string; mine: boolean };

export function mapPhoto(row: PhotoRow, myUserId: string | null): LoungePhoto {
  return {
    id: row.id,
    path: row.path,
    userId: row.user_id,
    approved: row.approved,
    createdAt: row.created_at,
    mine: myUserId !== null && row.user_id === myUserId,
  };
}

/** Le mie in attesa per prime, poi le approvate (più recenti prima). Le non approvate altrui non si mostrano mai. */
export function orderPhotos(photos: LoungePhoto[]): LoungePhoto[] {
  const byDate = (a: LoungePhoto, b: LoungePhoto) => b.createdAt.localeCompare(a.createdAt);
  const pending = photos.filter((p) => !p.approved && p.mine).sort(byDate);
  const approved = photos.filter((p) => p.approved).sort(byDate);
  return [...pending, ...approved];
}

/** Chiave i18n per un errore di caricamento/eliminazione (codice fisso, mai testo del server). */
export function photoErrorKey(code: string): string {
  switch (code) {
    case 'type':
    case 'tooLarge':
    case 'denied':
      return `photos.error.${code}`;
    case 'network':
      return 'checkin.error.network';
    case 'lounge-unavailable':
      return 'checkin.unavailableLounge';
    case 'community-unavailable':
      return 'account.unavailable';
    default:
      return 'checkin.error.generic';
  }
}

const PHOTO_CODES = ['type', 'tooLarge', 'denied', 'network', 'generic', 'lounge-unavailable', 'community-unavailable'];

/** Errore di storage/database/rete → codice fisso (mai il testo del server). RLS 42501 o 401/403 = `denied` (check-in mancante o limite giornaliero). */
export function mapPhotoError(e: unknown): string {
  if (e instanceof Error && PHOTO_CODES.includes(e.message)) return e.message;
  if (typeof e !== 'object' || e === null) return 'generic';
  const { message, status, statusCode, code } = e as { message?: unknown; status?: unknown; statusCode?: unknown; code?: unknown };
  const st = Number(status ?? statusCode);
  const msg = typeof message === 'string' ? message : '';
  if (code === '42501' || st === 401 || st === 403 || /row-level security|unauthorized/i.test(msg)) return 'denied';
  if (st === 413 || /too large|exceeded the maximum/i.test(msg)) return 'tooLarge';
  return /network request failed|failed to fetch|fetch failed|load failed/i.test(msg) ? 'network' : 'generic';
}
