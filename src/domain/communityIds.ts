import ids from '../../data/community-lounge-ids.json' with { type: 'json' };

const MAP: Record<string, string> = ids;

/** Converte l'id lounge dell'app (es. `fco-primeclass`) in quello del database (es. `fco-5`); null se non esiste. */
export function communityLoungeId(localKey: string): string | null {
  return Object.hasOwn(MAP, localKey) ? MAP[localKey] : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** true solo per un uuid canonico (8-4-4-4-12 esadecimali): protegge il formato di `reports.target_ref`. */
export function isUuid(x: string): boolean {
  return UUID_RE.test(x);
}

const REVERSE: Record<string, string> = Object.fromEntries(Object.entries(MAP).map(([local, db]) => [db, local]));

/** Percorso inverso: id del database (es. `fco-5`) → id lounge dell'app; null se non ha corrispondenza. */
export function localLoungeKey(dbId: string): string | null {
  return Object.hasOwn(REVERSE, dbId) ? REVERSE[dbId] : null;
}
