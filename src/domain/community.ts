export type Rating = 1 | 2 | 3 | 4 | 5;

export const MAX_COMMENT = 280;

export const RESERVED_NICKNAMES: readonly string[] = [
  'admin',
  'administrator',
  'moderator',
  'mod',
  'compy',
  'loungecompy',
  'support',
  'staff',
  'lounge',
];

const NICKNAME_CHARS_RE = /^[A-Za-z0-9_.-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NicknameError = 'length' | 'chars' | 'reserved';

export function validateNickname(input: string): NicknameError | null {
  const nick = input.trim();
  if (nick.length < 3 || nick.length > 20) return 'length';
  if (!NICKNAME_CHARS_RE.test(nick)) return 'chars';
  if (RESERVED_NICKNAMES.includes(nick.toLowerCase())) return 'reserved';
  return null;
}

export type CommentError = 'empty' | 'tooLong';

export function validateComment(input: string): CommentError | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return 'empty';
  if (Array.from(trimmed).length > MAX_COMMENT) return 'tooLong';
  return null;
}

export function isRating(n: unknown): n is Rating {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5;
}

export function validatePassword(input: string): 'tooShort' | null {
  return input.length < 8 ? 'tooShort' : null;
}

/** Nuova password dopo il recupero: lunghezza minima e conferma identica. */
export function validateNewPassword(password: string, confirm: string): 'tooShort' | 'mismatch' | null {
  if (validatePassword(password) !== null) return 'tooShort';
  return password === confirm ? null : 'mismatch';
}

export function validateEmail(input: string): 'invalid' | null {
  return EMAIL_RE.test(input.trim()) ? null : 'invalid';
}

export function formatAverage(avg: number | null, lng: string): string {
  if (avg === null) return '';
  return new Intl.NumberFormat(lng, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(avg);
}

/** Media da mostrare nell'elenco: solo con almeno un voto e una media valida, altrimenti nulla (mai «0»). */
export function listRating(s: { average: number | null; count: number } | undefined): { average: number; count: number } | null {
  if (!s || s.count <= 0 || s.average === null || !Number.isFinite(s.average)) return null;
  return { average: s.average, count: s.count };
}
