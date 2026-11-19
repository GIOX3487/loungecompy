import type { CheckinResult } from './communityTypes';

/** Chiave i18n per l'esito di un check-in (mai coordinate: al massimo i km arrotondati, passati a parte). */
export function checkinMessageKey(r: CheckinResult): string {
  if (r.ok) return r.verified ? 'checkin.ok' : 'checkin.okUnverified';
  if (r.reason === 'duplicate') return 'checkin.duplicate';
  return r.km === null ? 'checkin.farNoKm' : 'checkin.far';
}

/** Chiave i18n per un errore lanciato da `checkin` (codice nel messaggio). */
export function checkinErrorKey(code: string): string {
  if (code === 'network') return 'checkin.error.network';
  if (code === 'lounge-unavailable') return 'checkin.unavailableLounge';
  if (code === 'community-unavailable') return 'account.unavailable';
  return 'checkin.error.generic';
}
