/**
 * Indirizzo del progetto Supabase accettato dall'app: `https:` con qualunque host, oppure `http:` solo verso
 * `localhost` / `127.0.0.1` esatti (sviluppo locale). Un segnaposto o un host come `localhost.evil.com` danno false:
 * l'app resta senza community invece di parlare con un server sbagliato o in chiaro.
 */
export function isAllowedSupabaseUrl(raw: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.toLowerCase();
  if (host === '') return false;
  if (protocol === 'https:') return true;
  return protocol === 'http:' && (host === 'localhost' || host === '127.0.0.1');
}
