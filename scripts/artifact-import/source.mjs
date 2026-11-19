import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Tabella citazione → { type, url } caricata una volta a import del modulo.
// Voci con url: null sono citazioni non risolte (es. "AirConnect"): trattate come "—".
const LOOKUP = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'source-lookup.json'), 'utf8'),
);

// Risolve una citazione testuale in { type, url, note }.
// Ritorna null per "—" o per una voce non risolta (url: null).
// Lancia un errore se la chiave non esiste nella tabella: nessun dato inventato.
export function resolveSource(citation) {
  if (citation.trim() === '—') return null;

  const sep = citation.includes(' – ') ? ' – ' : citation.includes(' - ') ? ' - ' : null;
  const key = sep ? citation.slice(0, citation.indexOf(sep)).trim() : citation.trim();

  if (!Object.prototype.hasOwnProperty.call(LOOKUP, key)) {
    throw new Error('fonte non in source-lookup: ' + citation);
  }

  const { type, url } = LOOKUP[key];
  if (url === null) return null;

  return { type, url, note: citation };
}
