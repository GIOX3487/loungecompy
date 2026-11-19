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
