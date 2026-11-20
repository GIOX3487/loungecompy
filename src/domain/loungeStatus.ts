/**
 * Stato operativo della lounge (aperta / chiusa / chiusa temporaneamente) e il suo effetto sull'accesso.
 * Una lounge chiusa non si può usare con nessun programma: l'esito è sempre 🔴, qualunque cosa dicano
 * le regole (che restano nei dati, con fonte e data, ma non fanno promesse su una porta chiusa).
 */
import { computeAccess, type AccessResult, type WalletState } from './access.ts';

export type LoungeOperatingStatus = 'active' | 'closed' | 'temp_closed';

export const isLoungeOpen = (lounge: { status: LoungeOperatingStatus }): boolean => lounge.status === 'active';

/** Esito d'accesso tenendo conto dello stato: lounge chiusa → «non entri» (nessun prezzo, nessuna regola citata). */
export function loungeAccess(
  lounge: { status: LoungeOperatingStatus; rules: Parameters<typeof computeAccess>[0] },
  wallet: WalletState,
  today?: string,
): AccessResult {
  const result = computeAccess(lounge.rules, wallet, today);
  if (isLoungeOpen(lounge)) return result;
  return {
    status: 'none',
    costEur: null,
    rule: null,
    limitedVisits: null,
    price: null,
    viaProgramId: null,
    quotaExhausted: false,
    quota: null,
    reconfirm: false,
  };
}
