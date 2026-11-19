// Mappa gli errori di Supabase Auth in codici stabili (la UI li traduce via i18n).
// I testi `nickname_taken` / `nickname_invalid` sono quelli sollevati dal trigger SQL
// della migrazione: tenerli allineati.

export type AuthErrorCode =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'userExists'
  | 'nicknameTaken'
  | 'nicknameInvalid'
  | 'weakPassword'
  | 'rateLimited'
  | 'network'
  | 'unknown';

export function mapAuthError(
  error: { message?: string; status?: number; code?: string } | null | undefined,
): AuthErrorCode {
  if (!error) return 'unknown';
  const message = (typeof error.message === 'string' ? error.message : '').toLowerCase();
  const code = (typeof error.code === 'string' ? error.code : '').toLowerCase();

  // Ordine = specificità decrescente: un messaggio che cita più cause (es. "Network
  // request failed: Invalid login credentials") vince la regola più specifica; rete e
  // "unknown" sono il ripiego e stanno in fondo.
  if (message.includes('nickname_taken') || message.includes('profiles_nickname')) return 'nicknameTaken';
  if (message.includes('nickname_invalid')) return 'nicknameInvalid';
  // Messaggio generico di Supabase quando il trigger sul nickname fallisce (gara dopo il pre-controllo).
  if (message.includes('database error saving new user')) return 'nicknameTaken';
  if (message.includes('invalid login credentials') || code === 'invalid_credentials') return 'invalidCredentials';
  if (message.includes('email not confirmed') || code === 'email_not_confirmed') return 'emailNotConfirmed';
  if (message.includes('user already registered') || code === 'user_already_exists') return 'userExists';
  if (message.includes('password should be') || code === 'weak_password') return 'weakPassword';
  if (error.status === 429 || code === 'over_request_rate_limit') return 'rateLimited';
  if (message.includes('failed to fetch') || message.includes('network')) return 'network';
  return 'unknown';
}
