// Mappa gli errori di Supabase Auth in codici stabili (la UI li traduce via i18n).
// `nicknameTaken` / `nicknameInvalid` restano nel tipo ma la UI non li mostra: sul backend esistente
// i nomi pubblici non sono univoci.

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
  // Il trigger di registrazione del backend è fallito: non è un nickname occupato (i nomi non sono univoci).
  // Riconosciuto esplicitamente perché non ricada su 'network'.
  if (message.includes('database error saving new user')) return 'unknown';
  if (message.includes('invalid login credentials') || code === 'invalid_credentials') return 'invalidCredentials';
  if (message.includes('email not confirmed') || code === 'email_not_confirmed') return 'emailNotConfirmed';
  if (message.includes('user already registered') || code === 'user_already_exists') return 'userExists';
  if (message.includes('password should be') || code === 'weak_password') return 'weakPassword';
  if (error.status === 429 || code === 'over_request_rate_limit') return 'rateLimited';
  if (message.includes('failed to fetch') || message.includes('network')) return 'network';
  return 'unknown';
}

/**
 * Esito visibile di una richiesta di recupero password o di un nuovo invio della conferma.
 * ANTI-ENUMERAZIONE, non «correggere»: Supabase applica il limite per indirizzo solo agli utenti
 * esistenti, quindi mostrare «troppi tentativi» rivelerebbe che l'indirizzo è registrato.
 * Limite di richieste, utente inesistente e ogni altro errore sono quindi trattati come invio riuscito;
 * solo un vero errore di rete resta visibile.
 */
export function resetRequestOutcome(code: string | null): 'sent' | 'network' {
  return code === 'network' ? 'network' : 'sent';
}

/**
 * Esito visibile di una registrazione fallita. ANTI-ENUMERAZIONE: «utente già registrato» mostra lo stesso
 * «controlla la posta» di una registrazione riuscita, così il modulo non rivela quali indirizzi esistono.
 */
export function signUpErrorOutcome(code: AuthErrorCode): 'checkMail' | AuthErrorCode {
  return code === 'userExists' ? 'checkMail' : code;
}
