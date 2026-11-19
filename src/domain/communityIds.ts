import ids from '../../data/community-lounge-ids.json' with { type: 'json' };

const MAP: Record<string, string> = ids;

/** Converte l'id lounge dell'app (es. `fco-primeclass`) in quello del database (es. `fco-5`); null se non esiste. */
export function communityLoungeId(localKey: string): string | null {
  return Object.hasOwn(MAP, localKey) ? MAP[localKey] : null;
}
