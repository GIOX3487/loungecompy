/**
 * Pagine legali pubblicate dal sito (italiano/inglese nella stessa pagina): un'unica costante per gli URL.
 * Il sito non ha varianti per lingua (verificato: privacy-en.html non esiste), quindi la lingua non cambia l'indirizzo.
 */
export const LEGAL_URLS = {
  privacy: 'https://lounge-compy.com/privacy.html',
  terms: 'https://lounge-compy.com/termini.html',
} as const;

export type LegalKind = keyof typeof LEGAL_URLS;

export function legalUrl(kind: LegalKind, _lng?: string): string {
  return LEGAL_URLS[kind];
}
