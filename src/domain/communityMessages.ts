/** Chiave i18n per un errore lanciato dalle funzioni di voto/commenti (il codice è nel messaggio). */
export function communityErrorKey(code: string): string {
  switch (code) {
    case 'needCheckin':
      return 'community.needCheckin';
    case 'empty':
      return 'community.error.empty';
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
