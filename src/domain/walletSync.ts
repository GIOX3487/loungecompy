/**
 * Sincronizzazione del wallet con l'account (tabella `user_wallet`, solo l'elenco dei programmi scelti).
 * Contatori, «Altra carta» e «Il mio circuito» restano locali: non entrano mai in `items`.
 *
 * Regola di unione (`mergeWallet`), con `lastSyncAt` = istante dell'ultima sincronizzazione riuscita di questo dispositivo
 * con questo account e `localChangedAt` = ultima modifica locale dell'elenco:
 *  - nessuna riga sul server → vale il locale;
 *  - mai sincronizzato (`lastSyncAt` nullo) → UNIONE (non si perde nulla);
 *  - cambiato solo il server dopo `lastSyncAt` → vince il server (arrivano anche le rimozioni);
 *  - cambiato solo il locale → vince il locale (partono anche le rimozioni);
 *  - cambiati entrambi → UNIONE; nulla di nuovo → niente.
 * Gli orari sono ISO; il confronto assume orologi dei dispositivi ragionevolmente allineati (limite noto).
 */
import { mapDataError } from './communityErrors.ts';

export const CUSTOM_PREFIX = 'custom-';
const MAX_ITEMS = 200;
const MAX_ID_LENGTH = 64;

/** Id sincronizzabili: stringhe non vuote e brevi, senza carte personalizzate né doppioni. */
export function syncableIds(ids: readonly string[]): string[] {
  const out: string[] = [];
  for (const raw of ids) {
    const id = typeof raw === 'string' ? raw.trim() : '';
    if (id === '' || id.length > MAX_ID_LENGTH || id.startsWith(CUSTOM_PREFIX) || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

export type RemoteWallet = { items: string[]; updatedAt: string | null };

/** Riga di `user_wallet` → forma interna; qualunque forma inattesa non rompe nulla. */
export function parseWalletRow(row: unknown): RemoteWallet | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;
  const items = Array.isArray(r.items) ? syncableIds(r.items.filter((x): x is string => typeof x === 'string')) : [];
  const at = typeof r.updated_at === 'string' && !Number.isNaN(Date.parse(r.updated_at)) ? r.updated_at : null;
  return { items, updatedAt: at };
}

const ms = (iso: string | null): number | null => (iso === null ? null : Date.parse(iso));

export type MergeResult = {
  /** elenco locale finale (le carte personalizzate locali restano) */
  ids: string[];
  /** elenco da scrivere sul server, o null se non serve scrivere */
  push: string[] | null;
  /** nuovo `lastSyncAt` da salvare */
  syncedAt: string | null;
};

function union(a: string[], b: string[]): string[] {
  return [...a, ...b.filter((x) => !a.includes(x))];
}

export function mergeWallet(input: {
  local: string[];
  localChangedAt: string | null;
  remote: RemoteWallet | null;
  lastSyncAt: string | null;
  now: string;
}): MergeResult {
  const localSync = syncableIds(input.local);
  const withCustom = (sync: string[]): string[] => {
    // l'ordine locale resta: custom dove stavano, i nuovi in coda
    const kept = input.local.filter((x) => x.startsWith(CUSTOM_PREFIX) || sync.includes(x));
    return [...kept, ...sync.filter((x) => !kept.includes(x))];
  };

  if (input.remote === null) return { ids: input.local, push: localSync, syncedAt: input.now };
  const remoteItems = syncableIds(input.remote.items);

  if (input.lastSyncAt === null) {
    const merged = union(localSync, remoteItems);
    const same = merged.length === remoteItems.length;
    return { ids: withCustom(merged), push: same ? null : merged, syncedAt: same ? (input.remote.updatedAt ?? input.now) : input.now };
  }

  const last = ms(input.lastSyncAt) ?? 0;
  const remoteAt = ms(input.remote.updatedAt);
  const localAt = ms(input.localChangedAt);
  const remoteChanged = remoteAt !== null && remoteAt > last;
  const localChanged = localAt !== null && localAt > last;

  if (remoteChanged && localChanged) {
    const merged = union(localSync, remoteItems);
    return { ids: withCustom(merged), push: merged, syncedAt: input.now };
  }
  if (remoteChanged) return { ids: withCustom(remoteItems), push: null, syncedAt: input.remote.updatedAt };
  if (localChanged) return { ids: input.local, push: localSync, syncedAt: input.now };
  return { ids: input.local, push: null, syncedAt: input.lastSyncAt };
}

/** Codice d'errore → chiave i18n (mai testo del server). */
export function syncErrorKey(code: string): string {
  const c = mapDataError(new Error(code));
  if (c === 'network') return 'walletSync.error.network';
  if (c === 'community-unavailable') return 'walletSync.error.unavailable';
  return 'walletSync.error.generic';
}
