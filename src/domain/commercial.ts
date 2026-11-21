/**
 * Calcoli per le sezioni commerciali («Pass e circuiti», «Ti manca la carta giusta»).
 * Funzioni pure sul motore d'accesso: nessun dato nuovo, nessun prezzo o canone inventato.
 * Quello che si mostra è solo ciò che le regole verificate già dicono (quali lounge apre un programma).
 */
import type { WalletState } from './access.ts';
import { loungeAccess, type LoungeOperatingStatus } from './loungeStatus.ts';
import type { Program } from './types.ts';
import { toWalletProgram } from './walletPrograms.ts';

type LoungeLike = { id: string; status: LoungeOperatingStatus; rules: Parameters<typeof loungeAccess>[0]['rules'] };

/** Wallet con un solo programma, mai usato: «cosa apre questo programma, da solo». */
export const soloWallet = (p: Program): WalletState => ({ programIds: [p.id], programs: [toWalletProgram(p)], used: {}, primaryId: p.id });

export interface Reach {
  /** lounge aperte in app dove si entra gratis con il solo programma */
  free: number;
  /** lounge aperte dove si entra pagando una tariffa nota tramite il programma */
  paid: number;
  /** lounge aperte considerate */
  total: number;
}

export function programReach(p: Program, lounges: LoungeLike[], today: string): Reach {
  const wallet = soloWallet(p);
  const open = lounges.filter((l) => l.status === 'active');
  let free = 0;
  let paid = 0;
  for (const l of open) {
    const r = loungeAccess(l, wallet, today);
    if (r.status === 'free' && r.viaProgramId === p.id) free++;
    else if (r.status === 'paid' && r.viaProgramId === p.id) paid++;
  }
  return { free, paid, total: open.length };
}

/**
 * «Ti manca la carta giusta»: programmi del catalogo che l'utente non ha e che da soli lo farebbero entrare gratis.
 * Vuoto se entra già gratis o se la lounge è chiusa. Prima i programmi con dati verificati, poi gli altri.
 */
export function missingPrograms(lounge: LoungeLike, wallet: WalletState, catalog: Program[], today: string, limit = 3): Program[] {
  if (lounge.status !== 'active') return [];
  if (loungeAccess(lounge, wallet, today).status === 'free') return [];
  const owned = new Set(wallet.programIds);
  const hits = catalog.filter((p) => {
    if (owned.has(p.id)) return false;
    const r = loungeAccess(lounge, soloWallet(p), today);
    return r.status === 'free' && r.viaProgramId === p.id;
  });
  const rank = (p: Program) => (p.dataStatus === 'to_reconfirm' || p.dataStatus === 'unverified' ? 1 : 0);
  return hits.sort((a, b) => rank(a) - rank(b)).slice(0, limit);
}

export type CatalogGroup = 'network' | 'card' | 'bank_account';
export const CATALOG_GROUPS: CatalogGroup[] = ['network', 'card', 'bank_account'];

/** Catalogo diviso per gruppo; dentro il gruppo, prima chi apre più lounge gratis (a pari merito, ordine del catalogo). */
export function groupCatalog(catalog: Program[], reach: Map<string, Reach>): Record<CatalogGroup, Program[]> {
  const out: Record<CatalogGroup, Program[]> = { network: [], card: [], bank_account: [] };
  catalog.forEach((p) => {
    if (p.type === 'network' || p.type === 'card' || p.type === 'bank_account') out[p.type].push(p);
  });
  for (const g of CATALOG_GROUPS) out[g] = out[g].map((p, i) => ({ p, i })).sort((a, b) => (reach.get(b.p.id)?.free ?? 0) - (reach.get(a.p.id)?.free ?? 0) || a.i - b.i).map((x) => x.p);
  return out;
}
