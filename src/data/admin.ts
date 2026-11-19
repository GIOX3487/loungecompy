/**
 * Pannello admin: chiamate al backend esistente (funzioni `admin_*`).
 * L'autorizzazione è del SERVER (RLS e `is_admin()` dentro ogni funzione): un non admin riceve errore comunque.
 * Il controllo lato app serve solo a non mostrare una schermata inutile. Gli errori escono solo come codici fissi.
 */
import { supabase, communityAvailable } from '@/lib/supabase';
import {
  LOUNGE_FIELDS, allowedReportActions, isSafePhotoPath, mapAdminError, mapAdminRow, mapLogRow, mapOverview,
  mapPhoto, mapReport, mapRows, mapStats, mapUser, normalizeInviteEmail, validateInviteEmail,
  type AdminLogRow, type AdminOverview, type AdminPhoto, type AdminReport, type AdminRow, type AdminStats,
  type AdminUser, type LoungeFields, type LoungeListItem, type LoungeRecord, type ReportAction,
} from '@/domain/admin';

const PHOTO_BUCKET = 'lounge-photos';

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

function fail(e: unknown): never {
  throw new Error(mapAdminError(e));
}

async function rpc(fn: string, args?: Record<string, unknown>): Promise<unknown> {
  const sb = client();
  try {
    const { data, error } = await sb.rpc(fn, args);
    if (error) fail(error);
    return data;
  } catch (e) {
    return fail(e);
  }
}

export async function adminOverviewAndStats(): Promise<{ overview: AdminOverview; stats: AdminStats }> {
  const [o, s] = await Promise.all([rpc('admin_overview'), rpc('admin_stats')]);
  return { overview: mapOverview(o), stats: mapStats(s) };
}

export async function adminReports(): Promise<AdminReport[]> {
  return mapRows(await rpc('admin_reports'), mapReport);
}

export async function adminPendingPhotos(): Promise<AdminPhoto[]> {
  return mapRows(await rpc('admin_pending_photos'), mapPhoto);
}

export async function adminUsers(limit = 50): Promise<AdminUser[]> {
  return mapRows(await rpc('admin_users', { p_limit: limit }), mapUser);
}

export async function adminList(): Promise<AdminRow[]> {
  return mapRows(await rpc('admin_list_admins'), mapAdminRow);
}

export async function adminLog(limit = 50): Promise<AdminLogRow[]> {
  return mapRows(await rpc('admin_recent_log', { p_limit: limit }), mapLogRow);
}

/** URL pubblico di una foto del bucket; null se il percorso non è sicuro o il client manca. */
export function photoUrl(path: string): string | null {
  if (!supabase || !isSafePhotoPath(path)) return null;
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Il file nel bucket va tolto a mano dopo che il database ha eliminato la riga; se fallisce non è un errore per l'admin. */
async function removePhotoFile(path: unknown): Promise<void> {
  if (typeof path !== 'string' || !isSafePhotoPath(path) || !supabase) return;
  try {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
  } catch {
    // best effort
  }
}

/** Approva o rifiuta una foto. Se rifiutata, toglie anche il file dal bucket (best effort). */
export async function moderatePhoto(id: string, approve: boolean): Promise<void> {
  const path = await rpc('admin_moderate_photo', { p_id: id, p_approve: approve });
  if (!approve) await removePhotoFile(path);
}

/** Chiude una segnalazione. 'hide_rating' nasconde il voto, 'delete_photo' elimina la foto (e il file), 'dismiss' ignora. */
export async function resolveReport(report: AdminReport, action: ReportAction): Promise<void> {
  if (!allowedReportActions(report.type).includes(action)) throw new Error('generic');
  const path = await rpc('admin_resolve_report', { p_id: report.id, p_action: action });
  if (action === 'delete_photo') await removePhotoFile(path);
}

/**
 * Imposta il ruolo di un'e-mail. Per 'admin' su un indirizzo non ancora registrato lascia un invito.
 * Ritorna true se un utente esistente è stato aggiornato, false se è stato solo lasciato/tolto un invito.
 */
export async function setRole(email: string, role: 'admin' | 'user'): Promise<boolean> {
  if (validateInviteEmail(email) !== null) throw new Error('generic');
  return (await rpc('admin_set_role', { p_email: normalizeInviteEmail(email), p_role: role })) === true;
}

const LOUNGE_COLUMNS = 'id,name,airport_iata,checked,' + LOUNGE_FIELDS.join(',');

/** Elenco leggero delle lounge del database per sceglierne una da modificare. */
export async function listLounges(): Promise<LoungeListItem[]> {
  const sb = client();
  try {
    const { data, error } = await sb.from('lounges').select('id,name,airport_iata').order('airport_iata').order('name');
    if (error) fail(error);
    return ((data ?? []) as { id?: unknown; name?: unknown; airport_iata?: unknown }[]).flatMap((r) =>
      typeof r.id === 'string' && typeof r.name === 'string'
        ? [{ id: r.id, name: r.name, airport: typeof r.airport_iata === 'string' ? r.airport_iata : '' }]
        : [],
    );
  } catch (e) {
    return fail(e);
  }
}

/** Valori attuali di una lounge (stringhe; null del database → ''). */
export async function getLounge(id: string): Promise<LoungeRecord | null> {
  const sb = client();
  try {
    const { data, error } = await sb.from('lounges').select(LOUNGE_COLUMNS).eq('id', id).maybeSingle();
    if (error) fail(error);
    if (!data) return null;
    const r = data as unknown as Record<string, unknown>;
    const s = (k: string) => (typeof r[k] === 'string' ? (r[k] as string) : '');
    const fields = Object.fromEntries(LOUNGE_FIELDS.map((f) => [f, s(f)])) as LoungeFields;
    return { id, name: s('name'), airport: s('airport_iata'), checked: s('checked') || null, fields };
  } catch (e) {
    return fail(e);
  }
}

/** Applica una patch (già costruita con `buildLoungePatch`); il server imposta da solo la data di verifica. */
export async function updateLounge(id: string, patch: Partial<LoungeFields>): Promise<void> {
  const keys = Object.keys(patch);
  if (keys.length === 0) return;
  // Difesa in profondità: nulla fuori dalla whitelist arriva alla funzione, anche se il chiamante sbaglia.
  if (!keys.every((k) => (LOUNGE_FIELDS as readonly string[]).includes(k))) throw new Error('generic');
  const ok = await rpc('admin_update_lounge', { p_id: id, p_patch: patch });
  if (ok !== true) throw new Error('generic');
}
