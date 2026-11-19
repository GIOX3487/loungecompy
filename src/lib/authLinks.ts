// Parsing dei link di ritorno di Supabase Auth (conferma email, recupero password).
// Senza dipendenze e senza `URL`: gli schemi custom (loungecompy://account#...) non
// sono affidabili con `new URL` su tutte le piattaforme.

export type AuthLink =
  | { kind: 'session'; accessToken: string; refreshToken: string; type: 'signup' | 'recovery' | 'other' }
  | { kind: 'error'; message: string }
  | null;

function decode(value: string): string {
  const spaced = value.replace(/\+/g, ' ');
  try {
    return decodeURIComponent(spaced);
  } catch {
    return spaced;
  }
}

function parseParams(part: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of part.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const key = decode(eq === -1 ? pair : pair.slice(0, eq));
    const value = eq === -1 ? '' : decode(pair.slice(eq + 1));
    if (!(key in out)) out[key] = value;
  }
  return out;
}

export function parseAuthUrl(url: string): AuthLink {
  const hashAt = url.indexOf('#');
  const beforeHash = hashAt === -1 ? url : url.slice(0, hashAt);
  const fragment = hashAt === -1 ? '' : url.slice(hashAt + 1);
  const queryAt = beforeHash.indexOf('?');
  const query = queryAt === -1 ? '' : beforeHash.slice(queryAt + 1);

  // Il frammento ha la precedenza sulla query.
  const params = { ...parseParams(query), ...parseParams(fragment) };

  const errorText = params.error_description || params.error;
  if (errorText) return { kind: 'error', message: errorText };

  const accessToken = params.access_token;
  const refreshToken = params.refresh_token;
  // Mai una sessione a metà: servono entrambi i token.
  if (!accessToken || !refreshToken) return null;

  const type = params.type === 'signup' || params.type === 'recovery' ? params.type : 'other';
  return { kind: 'session', accessToken, refreshToken, type };
}

/**
 * Cosa fare con un link di ritorno (decisione pura, vedi `handleAuthUrl`):
 * - `none`: niente da fare. Sul web il frammento con i token lo consuma Supabase (`detectSessionInUrl`): l'app non
 *   chiama mai `setSession`, così lo stesso refresh token non viene usato due volte.
 * - `error`: mostrare il testo fisso di link non valido (nessuna sessione).
 * - `ignore`: c'è già una sessione attiva e il link non è di recupero: non si sostituisce (anti session fixation).
 * - `session`: `setSession` con i token del link.
 * - `recovery`: `setSession` e, SOLO se riesce, la vista «Nuova password». È l'unico link che può sostituire una
 *   sessione attiva (azione voluta dall'utente).
 */
export function authLinkAction(
  link: AuthLink,
  ctx: { web: boolean; signedIn: boolean },
): 'none' | 'error' | 'ignore' | 'session' | 'recovery' {
  if (!link) return 'none';
  if (link.kind === 'error') return 'error';
  if (ctx.web) return 'none';
  if (link.type === 'recovery') return 'recovery';
  return ctx.signedIn ? 'ignore' : 'session';
}
