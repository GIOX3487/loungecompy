/** Preferiti: ospite = solo locale (id lounge dell'app); collegato = tabella `favorites` (id lounge del database). */
export const MAX_LOCAL_FAVORITES = 200;

export function parseLocalFavorites(raw: string | null): string[] {
  try {
    const v: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(v)) return [];
    return [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0))].slice(0, MAX_LOCAL_FAVORITES);
  } catch {
    return [];
  }
}

/** Aggiunge in testa o toglie; non modifica l'elenco ricevuto. */
export function toggleId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
}

/** Righe `{lounge_id}` del database → id dell'app, senza sconosciuti né doppioni. */
export function mapFavoriteRows(data: unknown, toLocal: (dbId: string) => string | null): string[] {
  if (!Array.isArray(data)) return [];
  const out: string[] = [];
  for (const row of data) {
    const id = typeof row === 'object' && row !== null ? (row as { lounge_id?: unknown }).lounge_id : undefined;
    if (typeof id !== 'string') continue;
    const local = toLocal(id);
    if (local && !out.includes(local)) out.push(local);
  }
  return out;
}
