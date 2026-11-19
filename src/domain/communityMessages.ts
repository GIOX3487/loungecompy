import { formatAverage } from './community.ts';

/** Unica fonte di questi limiti: li usano il livello dati (`src/data/community.ts`) e i componenti. */
export const MAX_REPORT_REASON = 500;
/** Commenti per pagina (lettura dei voti e «Mostra altri»). */
export const PAGE_SIZE = 20;

/** Chiave i18n per un errore lanciato dalle funzioni di voto/commenti (il codice è nel messaggio). */
export function communityErrorKey(code: string): string {
  switch (code) {
    case 'needCheckin':
      return 'community.needCheckin';
    case 'tooLong':
      return 'community.error.tooLong';
    case 'network':
      return 'community.error.network';
    case 'lounge-unavailable':
      return 'checkin.unavailableLounge';
    case 'community-unavailable':
      return 'account.unavailable';
    default:
      return 'community.error.generic';
  }
}

/** true se l'errore mostrato richiede di fare il check-in: il modulo offre allora il pulsante «Sono in lounge». */
export function needsCheckinAction(errorKey: string | null): boolean {
  return errorKey === 'community.needCheckin';
}

/** Il voto si può modificare solo se non è stato nascosto: il database rifiuta l'UPDATE di una riga `hidden` (42501). */
export function canEditRating(mine: { hidden: boolean } | null): boolean {
  return mine === null || !mine.hidden;
}

/** Il motivo della segnalazione è facoltativo; conta i caratteri visibili dopo il trim, come `validateComment`. */
export function reportReasonError(text: string): 'tooLong' | null {
  return Array.from(text.trim()).length > MAX_REPORT_REASON ? 'tooLong' : null;
}

/** Chiave i18n per un errore di segnalazione: «troppo lungo» riguarda il motivo, non il commento. */
export function reportErrorKey(code: string): string {
  return code === 'tooLong' ? 'community.error.reasonTooLong' : communityErrorKey(code);
}

/** Valore per «n su 5» negli aerei di sola lettura: intero senza decimali, media con `formatAverage`. */
export function planeLabelValue(value: number, lng: string): string {
  return Number.isInteger(value) ? String(value) : formatAverage(value, lng);
}

/** Prima pagina + pagine successive, senza autori ripetuti (un solo voto per utente). */
export function mergeComments<T extends { userId: string }>(first: T[] | null, extra: T[]): T[] {
  const seen = new Set<string>();
  return [...(first ?? []), ...extra].filter((r) => (seen.has(r.userId) ? false : (seen.add(r.userId), true)));
}

/** Chiave i18n per un errore di eliminazione del voto (nessun testo da conservare). */
export function deleteErrorKey(code: string): string {
  if (code === 'network') return 'community.error.networkAction';
  if (code === 'community-unavailable' || code === 'lounge-unavailable') return communityErrorKey(code);
  return 'community.error.genericAction';
}
