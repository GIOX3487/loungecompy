// Mappa gli errori di Supabase Auth in codici stabili (la UI li traduce via i18n, mai testo del server).
// `nicknameInvalid` viene solo dalla validazione locale della registrazione: sul backend esistente i nomi pubblici
// non sono univoci e nessun trigger li controlla.

export type AuthErrorCode = 'invalidCode' | 'nicknameInvalid' | 'rateLimited' | 'network' | 'unknown';

export function mapAuthError(
  error: { message?: string; status?: number; code?: string } | null | undefined,
): AuthErrorCode {
  if (!error) return 'unknown';
  const message = (typeof error.message === 'string' ? error.message : '').toLowerCase();
  const code = (typeof error.code === 'string' ? error.code : '').toLowerCase();

  // Ordine = specificità decrescente; rete e «invalid/expired» generici sono ripieghi e stanno in fondo.
  // Il trigger di registrazione del backend è fallito: non è un nickname occupato (i nomi non sono univoci).
  if (message.includes('database error saving new user')) return 'unknown';
  // Codice sbagliato o scaduto (verifyOtp).
  if (message.includes('token has expired or is invalid') || code === 'otp_expired') return 'invalidCode';
  if (error.status === 429 || (code.startsWith('over_') && code.endsWith('_rate_limit'))) return 'rateLimited';
  if (message.includes('failed to fetch') || message.includes('network')) return 'network';
  // Altre formulazioni della verifica fallita (variano fra versioni del server).
  if (message.includes('invalid') || message.includes('expired')) return 'invalidCode';
  return 'unknown';
}

/**
 * Esito visibile della richiesta del codice (Accedi, Registrati, «Invia di nuovo»).
 * ANTI-ENUMERAZIONE, non «correggere»: «Accedi» con un indirizzo inesistente risponde con un errore
 * («Signups not allowed for otp» / `otp_disabled` / utente non trovato) e il limite di invio per indirizzo vale solo
 * per gli utenti esistenti; mostrarli rivelerebbe quali indirizzi sono registrati. Tutto quindi è «inviato»
 * tranne un vero errore di rete.
 */
export function codeRequestOutcome(code: string | null): 'sent' | 'network' {
  return code === 'network' ? 'network' : 'sent';
}

export type SignOutErrorCode = 'network' | 'unknown';

/** Errore di uscita → solo 'network' o 'unknown': «codice non valido» e «troppi tentativi» non hanno senso qui. */
export function mapSignOutError(error: { message?: string; status?: number; code?: string } | null | undefined): SignOutErrorCode {
  return mapAuthError(error) === 'network' ? 'network' : 'unknown';
}

export type DeleteAccountErrorCode = 'network' | 'notAvailable' | 'unknown';

/**
 * Errore di `rpc('delete_my_account')` → codice. `notAvailable` = la funzione non esiste sul server
 * (PostgREST PGRST202, oppure HTTP 404): non si mostra mai il testo del server.
 */
export function mapDeleteAccountError(
  error: { message?: string; status?: number; code?: string } | null | undefined,
): DeleteAccountErrorCode {
  if (!error) return 'unknown';
  const code = typeof error.code === 'string' ? error.code.toUpperCase() : '';
  if (code === 'PGRST202' || error.status === 404) return 'notAvailable';
  return mapAuthError(error) === 'network' ? 'network' : 'unknown';
}
