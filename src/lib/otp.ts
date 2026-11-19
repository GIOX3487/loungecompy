// Accesso e registrazione con il codice ricevuto per e-mail (il progetto Supabase manda solo il codice, nessun link).

/** Solo le cifre: toglie spazi, trattini e ogni altro carattere incollato insieme al codice. */
export function normalizeOtp(input: string): string {
  return input.replace(/\D/g, '');
}

/** Cifre massime accettate dal campo: oltre non è mai un codice valido. */
export const OTP_MAX_DIGITS = 10;

/** Per il campo di testo: normalizza (anche un codice incollato con spazi) e limita a 10 cifre. */
export function normalizeOtpInput(input: string): string {
  return normalizeOtp(input).slice(0, OTP_MAX_DIGITS);
}

/** Secondi rimasti prima di poter chiedere un altro codice, dall'ultimo invio (`null` = mai inviato → 0). */
export function resendRemaining(lastSentAt: number | null, now: number, cooldownSec: number): number {
  if (lastSentAt === null) return 0;
  const left = Math.ceil((lastSentAt + cooldownSec * 1000 - now) / 1000);
  return Math.min(cooldownSec, Math.max(0, left));
}

/** Da 6 a 10 cifre: la lunghezza del codice la configura il progetto. Si aspetta un codice già normalizzato. */
export function validateOtp(code: string): 'tooShort' | 'tooLong' | null {
  if (code.length < 6) return 'tooShort';
  if (code.length > 10) return 'tooLong';
  return null;
}

export type OtpRequestOptions = { shouldCreateUser: false } | { shouldCreateUser: true; data: { full_name: string } };

/**
 * Opzioni di `supabase.auth.signInWithOtp`. PRIVACY, non «semplificare»:
 * - «Accedi» non deve MAI poter creare un utente (`shouldCreateUser: false`, nessun `data`): un utente creato senza
 *   `full_name` riceverebbe dal trigger del database, come nome pubblico, la parte prima della `@` dell'e-mail.
 * - «Registrati» invia sempre `full_name` = nome pubblico scelto (senza spazi ai lati); senza nome lancia.
 * Nessun `emailRedirectTo`: le e-mail del progetto contengono solo il codice.
 */
export function otpRequestOptions(mode: 'signIn' | 'signUp', nickname?: string): OtpRequestOptions {
  if (mode === 'signIn') return { shouldCreateUser: false };
  const fullName = (nickname ?? '').trim();
  if (fullName.length === 0) throw new Error('nicknameInvalid');
  return { shouldCreateUser: true, data: { full_name: fullName } };
}
