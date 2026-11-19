/**
 * Motore di accesso: dato l'insieme di regole di una lounge e il wallet dell'utente,
 * risponde a "posso entrare?" e "quanto mi costa davvero?".
 *
 * Funzione pura, senza dipendenze: gira identica su app, web e (in futuro) server.
 * Nessun dato inventato: una regola con costo NULL non diventa mai "gratis".
 */

import type { Money } from './money.ts';
import { remainingEntries, type QuotaSpec } from './quota.ts';

export type ProgramType = 'card' | 'bank_account' | 'network' | 'airline_status' | 'direct';

export interface AccessRule {
  programId: string;
  programType: ProgramType;
  /** 0 = gratis, null = non noto */
  costEur: number | null;
  /** ingressi inclusi/anno (null = illimitati o non applicabile) */
  includedVisitsPerYear: number | null;
  costAfterAllowanceEur: number | null;
  /**
   * Prezzo nella valuta di origine (es. DKK, SEK) quando `costEur` è null perché la fonte non è in euro.
   * Facoltativo: assente = come prima, solo `costEur`. Mai convertito.
   */
  price?: Money | null;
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
  /** prezzo nella valuta di origine (anche non EUR); null se gratis/non noto/non entri */
  price: Money | null;
  /** programma del wallet che dà l'accesso (null = vendita diretta o nessuno) */
  viaProgramId: string | null;
  /** true: l'ingresso sarebbe gratuito ma la quota del periodo è finita (o è 0) → si paga */
  quotaExhausted: boolean;
  /** stato della quota del programma usato; null se non ha quota nei dati */
  quota: QuotaState | null;
  /** il programma usato ha dati «da riconfermare» */
  reconfirm: boolean;
}

export type NetworkId = 'priority_pass' | 'loungekey' | 'dragonpass';

/** Id del programma-network usato nelle regole di accesso. */
export const NETWORK_PROGRAM: Record<NetworkId, string> = {
  priority_pass: 'priority-pass',
  loungekey: 'loungekey',
  dragonpass: 'dragonpass',
};

/** Programma del wallet con i dati utili al calcolo (quota, circuito, tariffa dopo la quota). */
export interface WalletProgram {
  id: string;
  /** network che dà l'accesso (es. N26 Metal → dragonpass); null = le regole citano direttamente il programma */
  network: NetworkId | null;
  /** null = nessun limite nei dati (non inventiamo un tetto) */
  quota: QuotaSpec | null;
  /** tariffa per ingresso a quota finita; null = non verificata */
  afterQuota: Money | null;
  /** dati del programma «da riconfermare» */
  reconfirm: boolean;
  /** true solo se la fonte dice che gli ingressi sono illimitati. `quota: null` da solo = «non noto», mai illimitato. */
  unlimited?: boolean;
}

export interface QuotaState {
  programId: string;
  entries: number;
  period: QuotaSpec['period'];
  used: number;
  remaining: number;
}

export interface WalletState {
  programIds: string[];
  /** dettagli dei programmi (quota, network); gli id senza dettaglio contano come programmi semplici */
  programs?: WalletProgram[];
  /** ingressi già usati nel periodo corrente, per id programma (contatore manuale + check-in verificati) */
  used?: Record<string, number>;
  /** circuito scelto dall'utente: a parità di esito vince il suo programma */
  primaryId?: string | null;
}

const isValidOn = (rule: AccessRule, day: string): boolean =>
  (rule.validFrom === null || rule.validFrom <= day) && (rule.validTo === null || rule.validTo >= day);

/** Preferisce la regola verificata più di recente a parità di risultato. */
const newest = (a: AccessRule, b: AccessRule) => (a.verifiedAt >= b.verifiedAt ? a : b);

interface Candidate {
  rule: AccessRule;
  owner: WalletProgram | null;
  kind: 'free' | 'paid' | 'unknown';
  price: Money | null;
  /** null = illimitato */
  remaining: number | null;
  exhausted: boolean;
  quota: QuotaState | null;
}

const eur = (n: number): Money => ({ amount: n, currency: 'EUR' });

function ruleMatches(rule: AccessRule, wp: WalletProgram): boolean {
  return wp.id === rule.programId || (wp.network !== null && NETWORK_PROGRAM[wp.network] === rule.programId);
}

function evaluate(rule: AccessRule, owner: WalletProgram | null, used: Record<string, number>): Candidate {
  const rulePrice: Money | null = rule.costEur !== null && rule.costEur > 0 ? eur(rule.costEur) : (rule.price ?? null);
  if (rule.costEur === 0) {
    const q = owner?.quota ?? null;
    if (owner && q) {
      const u = Math.max(0, Math.floor(used[owner.id] ?? 0));
      const remaining = remainingEntries(q.entries, u) as number;
      const state: QuotaState = { programId: owner.id, entries: q.entries, period: q.period, used: u, remaining };
      if (remaining > 0) return { rule, owner, kind: 'free', price: null, remaining, exhausted: false, quota: state };
      // Quota finita (o a zero): l'ingresso si paga. Prezzo solo se noto, altrimenti null — mai inventato.
      const after = owner.afterQuota ?? (rule.costAfterAllowanceEur !== null ? eur(rule.costAfterAllowanceEur) : null);
      return { rule, owner, kind: 'paid', price: after, remaining: 0, exhausted: true, quota: state };
    }
    // Quota non pubblicata e dato da riconfermare, senza dichiarazione esplicita di «illimitato»: non è verde.
    if (owner && !q && owner.reconfirm && owner.unlimited !== true) {
      return { rule, owner, kind: 'unknown', price: null, remaining: null, exhausted: false, quota: null };
    }
    return { rule, owner, kind: 'free', price: null, remaining: rule.includedVisitsPerYear, exhausted: false, quota: null };
  }
  if (rulePrice) return { rule, owner, kind: 'paid', price: rulePrice, remaining: null, exhausted: false, quota: null };
  return { rule, owner, kind: 'unknown', price: null, remaining: null, exhausted: false, quota: null };
}

/**
 * Tra più candidati a pagamento: i prezzi si confrontano solo nella stessa valuta (nessun cambio).
 * Se c'è almeno un prezzo in EUR si sceglie il più basso in EUR; altrimenti la valuta del prezzo più recente.
 * Candidati senza prezzo noto vengono scelti solo se non ce n'è nessuno con prezzo.
 */
function pickPaid(paid: Candidate[]): Candidate {
  const known = paid.filter((c): c is Candidate & { price: Money } => c.price !== null);
  if (known.length === 0) return paid.reduce((a, b) => (newest(a.rule, b.rule) === a.rule ? a : b));
  const byRecent = [...known].sort((a, b) => (a.rule.verifiedAt < b.rule.verifiedAt ? 1 : -1));
  const eurs = known.filter((c) => c.price.currency === 'EUR');
  const pool = eurs.length > 0 ? eurs : byRecent.filter((c) => c.price.currency === byRecent[0].price.currency);
  return pool.reduce((a, b) =>
    a.price.amount < b.price.amount || (a.price.amount === b.price.amount && a.rule.verifiedAt >= b.rule.verifiedAt) ? a : b,
  );
}

function toResult(c: Candidate): AccessResult {
  const price = c.kind === 'paid' ? c.price : null;
  return {
    status: c.kind === 'free' ? 'free' : c.kind === 'paid' ? 'paid' : 'unknown',
    costEur: c.kind === 'free' ? 0 : price && price.currency === 'EUR' ? price.amount : null,
    rule: c.rule,
    limitedVisits: c.kind === 'free' ? c.remaining : null,
    price,
    viaProgramId: c.owner?.id ?? null,
    quotaExhausted: c.exhausted,
    quota: c.quota,
    reconfirm: c.owner?.reconfirm === true,
  };
}

const EMPTY = (status: AccessStatus): AccessResult => ({
  status,
  costEur: null,
  rule: null,
  limitedVisits: null,
  price: null,
  viaProgramId: null,
  quotaExhausted: false,
  quota: null,
  reconfirm: false,
});

/**
 * Esito d'accesso per una lounge dato il wallet.
 * Regole: gratis illimitato > gratis con ingressi rimasti (a parità vince il circuito scelto, poi chi ne ha di più)
 * > a pagamento (anche quota finita) > da verificare > non entri. Un programma con quota che ha finito gli ingressi
 * del periodo (anno solare o trimestre) trasforma il verde in giallo col prezzo reale, se noto.
 */
export function computeAccess(
  rules: AccessRule[],
  wallet: WalletState,
  today: string = new Date().toISOString().slice(0, 10),
): AccessResult {
  const active = rules.filter((r) => isValidOn(r, today));
  if (active.length === 0) return EMPTY('unknown');

  const details = new Map((wallet.programs ?? []).map((p) => [p.id, p]));
  const owned: WalletProgram[] = [...new Set(wallet.programIds)].map(
    (id) => details.get(id) ?? { id, network: null, quota: null, afterQuota: null, reconfirm: false },
  );
  const used = wallet.used ?? {};

  const cands: Candidate[] = [];
  for (const r of active) {
    // La vendita diretta è aperta a chiunque: non serve averla nel wallet.
    if (r.programType === 'direct') cands.push(evaluate(r, null, used));
    else for (const wp of owned) if (ruleMatches(r, wp)) cands.push(evaluate(r, wp, used));
  }

  const isPrimary = (c: Candidate) => (c.owner !== null && c.owner.id === wallet.primaryId ? 1 : 0);
  const free = cands.filter((c) => c.kind === 'free');
  if (free.length > 0) {
    const unlimited = free.filter((c) => c.remaining === null);
    const pool = unlimited.length > 0 ? unlimited : free;
    const best = pool.reduce((a, b) => {
      if (isPrimary(a) !== isPrimary(b)) return isPrimary(a) > isPrimary(b) ? a : b;
      if ((a.remaining ?? Infinity) !== (b.remaining ?? Infinity)) return (a.remaining ?? Infinity) > (b.remaining ?? Infinity) ? a : b;
      return newest(a.rule, b.rule) === a.rule ? a : b;
    });
    return toResult(best);
  }

  const paid = cands.filter((c) => c.kind === 'paid');
  if (paid.length > 0) return toResult(pickPaid(paid));

  const unknown = cands.filter((c) => c.kind === 'unknown');
  // Hai un programma valido ma il prezzo non è verificato: non diciamo "gratis".
  if (unknown.length > 0) return toResult(unknown.reduce((a, b) => (newest(a.rule, b.rule) === a.rule ? a : b)));

  return EMPTY('none');
}
