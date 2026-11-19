import { communityErrorKey } from './communityMessages.ts';
import { checkinErrorKey, checkinMessageKey } from './checkinMessages.ts';
import type { CheckinResult } from './communityTypes.ts';

export type Coords = { lat: number; lon: number };
export type Position = { coords: Coords } | { error: 'permission' | 'position' };

export type PublishPhase = 'verifying' | 'publishing';

export interface PublishDeps {
  /** Chiede il permesso e legge la posizione (solo qui, al tocco). */
  readPosition: () => Promise<Position>;
  /** `do_checkin` sul server: decide lui (6 km). Lancia Error(codice). */
  checkin: (coords: Coords) => Promise<CheckinResult>;
  /** Salva il voto. Lancia Error(codice). */
  saveRating: () => Promise<void>;
}

export type PublishResult =
  | { ok: true; checkedIn: true }
  | {
      ok: false;
      stage: 'position' | 'checkin' | 'rating';
      /** chiave i18n fissa, mai testo del server */
      errorKey: string;
      /** km arrotondati, solo per «troppo lontano» */
      km?: number;
      /** true se in questa lounge esiste un check-in (già prima o fatto ora): il tentativo successivo salta il check-in */
      checkedIn: boolean;
    };

/**
 * «Pubblica» in un solo tocco: check-in verificato dal server (se manca), poi il voto.
 * REGOLA: un voto si pubblica solo dopo un check-in riuscito sulla lounge; la posizione del dispositivo va SEMPRE a
 * `do_checkin` e decide il server (nessuna scorciatoia lato app, nemmeno per gli admin). Posizione negata/assente → blocco.
 * Un check-in «duplicato» (già fatto nelle ultime 2 ore) vale come riuscito.
 */
export async function runPublish(input: {
  alreadyCheckedIn: boolean;
  deps: PublishDeps;
  onPhase?: (p: PublishPhase) => void;
}): Promise<PublishResult> {
  const { deps, onPhase } = input;
  let checkedInNow = false;
  if (!input.alreadyCheckedIn) {
    onPhase?.('verifying');
    const position = await deps.readPosition();
    if (!('coords' in position)) return { ok: false, stage: 'position', errorKey: `checkin.error.${position.error}`, checkedIn: false };
    let result: CheckinResult;
    try {
      result = await deps.checkin(position.coords);
    } catch (e) {
      return { ok: false, stage: 'checkin', errorKey: checkinErrorKey(e instanceof Error ? e.message : 'generic'), checkedIn: false };
    }
    if (!result.ok && result.reason === 'far') {
      return {
        ok: false,
        stage: 'checkin',
        errorKey: checkinMessageKey(result),
        ...(result.km !== null ? { km: Math.round(result.km) } : {}),
        checkedIn: false,
      };
    }
    checkedInNow = true; // riuscito oppure duplicato (già registrato)
  }
  onPhase?.('publishing');
  try {
    await deps.saveRating();
  } catch (e) {
    const code = e instanceof Error ? e.message : 'generic';
    let errorKey = communityErrorKey(code);
    if (checkedInNow && code === 'network') errorKey = 'community.publishFlow.afterCheckinNetwork';
    else if (checkedInNow && errorKey === 'community.error.generic') errorKey = 'community.publishFlow.afterCheckinGeneric';
    return { ok: false, stage: 'rating', errorKey, checkedIn: true };
  }
  return { ok: true, checkedIn: true };
}
