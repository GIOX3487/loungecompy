/** Codici di errore propri dell'app: passano senza essere rimappati. */
const OWN_CODES = [
  'network',
  'generic',
  'empty',
  'tooLong',
  'needCheckin',
  'lounge-unavailable',
  'community-unavailable',
];

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'object' && e !== null && 'message' in e) return String((e as { message: unknown }).message);
  return '';
}

/** Errore qualsiasi → codice: codici propri conservati, fetch fallita → 'network', altro → 'generic'. */
export function mapDataError(e: unknown): string {
  if (e instanceof Error && OWN_CODES.includes(e.message)) return e.message;
  return /network request failed|failed to fetch|fetch failed|load failed/i.test(messageOf(e)) ? 'network' : 'generic';
}
