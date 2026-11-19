// Accesso e registrazione con il codice ricevuto per e-mail (il progetto Supabase manda solo il codice, nessun link).

/** Solo le cifre: toglie spazi, trattini e ogni altro carattere incollato insieme al codice. */
export function normalizeOtp(input: string): string {
  return input.replace(/\D/g, '');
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
