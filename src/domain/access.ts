/**
 * Motore di accesso: dato l'insieme di regole di una lounge e il wallet dell'utente,
 * risponde a "posso entrare?" e "quanto mi costa davvero?".
 *
 * Funzione pura, senza dipendenze: gira identica su app, web e (in futuro) server.
 * Nessun dato inventato: una regola con costo NULL non diventa mai "gratis".
 */

export type ProgramType = 'card' | 'bank_account' | 'network' | 'airline_status' | 'direct';

export interface AccessRule {
  programId: string;
  programType: ProgramType;
  /** 0 = gratis, null = non noto */
  costEur: number | null;
  /** ingressi inclusi/anno (null = illimitati o non applicabile) */
  includedVisitsPerYear: number | null;
  costAfterAllowanceEur: number | null;
  conditions: string[];
  validFrom: string | null;
  validTo: string | null;
  sourceId: string;
  verifiedAt: string;
}

export type AccessStatus =
  /** 🟢 entri gratis */
  | 'free'
  /** 🟡 entri pagando */
  | 'paid'
  /** 🔴 non entri */
  | 'none'
  /** dati insufficienti per rispondere */
  | 'unknown';

export interface AccessResult {
  status: AccessStatus;
  /** prezzo reale per l'ingresso; null se gratis/non noto/non entri */
  costEur: number | null;
  /** la regola che determina il risultato (fonte e data sempre accessibili in UI) */
  rule: AccessRule | null;
  /** ingressi gratuiti limitati (es. 1/anno): il verde vale finché non li hai usati */
  limitedVisits: number | null;
}

export interface WalletState {
  programIds: string[];
}

const isValidOn = (rule: AccessRule, day: string): boolean =>
  (rule.validFrom === null || rule.validFrom <= day) && (rule.validTo === null || rule.validTo >= day);

/** Preferisce la regola verificata più di recente a parità di risultato. */
const newest = (a: AccessRule, b: AccessRule) => (a.verifiedAt >= b.verifiedAt ? a : b);

export function computeAccess(
  rules: AccessRule[],
  wallet: WalletState,
  today: string = new Date().toISOString().slice(0, 10),
): AccessResult {
  const active = rules.filter((r) => isValidOn(r, today));
  if (active.length === 0) {
    return { status: 'unknown', costEur: null, rule: null, limitedVisits: null };
  }

  const owned = new Set(wallet.programIds);
  // La vendita diretta è aperta a chiunque: non serve averla nel wallet.
  const applicable = active.filter((r) => r.programType === 'direct' || owned.has(r.programId));

  const free = applicable.filter((r) => r.costEur === 0);
  if (free.length > 0) {
    // Gratis illimitato batte gratis limitato.
    const unlimited = free.filter((r) => r.includedVisitsPerYear === null);
    const pick = (unlimited.length > 0 ? unlimited : free).reduce(newest);
    return { status: 'free', costEur: 0, rule: pick, limitedVisits: pick.includedVisitsPerYear };
  }

  const priced = applicable.filter((r): r is AccessRule & { costEur: number } => r.costEur !== null);
  if (priced.length > 0) {
    const cheapest = priced.reduce((a, b) =>
      a.costEur < b.costEur || (a.costEur === b.costEur && a.verifiedAt >= b.verifiedAt) ? a : b,
    );
    return { status: 'paid', costEur: cheapest.costEur, rule: cheapest, limitedVisits: null };
  }

  if (applicable.length > 0) {
    // Hai un programma valido ma il prezzo non è verificato: non diciamo "gratis".
    return { status: 'unknown', costEur: null, rule: applicable.reduce(newest), limitedVisits: null };
  }

  return { status: 'none', costEur: null, rule: null, limitedVisits: null };
}
