/**
 * Pannello admin: funzioni pure (validazione, mappatura delle righe, patch delle lounge, codici di errore).
 * L'autorizzazione vera è sul server (RLS e controllo `is_admin()` dentro ogni funzione): qui non decide nulla.
 */
import { validateEmail } from './community.ts';
import type {
  AdminLogRow, AdminOverview, AdminPhoto, AdminReport, AdminRow, AdminStats, AdminUser,
  LoungeField, LoungeFields, ReportAction, ReportType,
} from './adminTypes.ts';

export type * from './adminTypes.ts';

const MAX_EMAIL = 254;

export function normalizeInviteEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function validateInviteEmail(input: string): 'invalid' | null {
  const e = input.trim();
  if (e.length === 0 || e.length > MAX_EMAIL) return 'invalid';
  return validateEmail(e);
}

// ---- Modifica lounge ----

export const LOUNGE_FIELDS: readonly LoungeField[] = [
  'price', 'stay', 'hours', 'pos', 'status', 'note', 'src_a', 'src_p', 'src_s',
];
/** '' = attiva (come nel vecchio pannello e nel database). */
export const LOUNGE_STATUSES: readonly string[] = ['', 'chiusa temporaneamente', 'chiusa'];
/** Campi «fonte»: il vecchio sito li mostra come link, quindi niente schemi diversi da http(s) (es. javascript:). */
const SOURCE_FIELDS: readonly LoungeField[] = ['src_a', 'src_p', 'src_s'];
const MAX_LEN: Record<LoungeField, number> = {
  price: 200, stay: 200, hours: 200, pos: 300, status: 40, note: 1000, src_a: 500, src_p: 500, src_s: 500,
};

export type PatchResult =
  | { ok: true; patch: Partial<LoungeFields> }
  | { ok: false; field: LoungeField; error: 'invalid' | 'tooLong' };

/** Patch con SOLO i campi in whitelist che sono davvero cambiati (testo ripulito); altri campi dell'input sono ignorati. */
export function buildLoungePatch(original: LoungeFields, draft: LoungeFields): PatchResult {
  const patch: Partial<LoungeFields> = {};
  for (const f of LOUNGE_FIELDS) {
    const raw = draft[f];
    if (typeof raw !== 'string') continue;
    const next = raw.trim();
    if (next === (original[f] ?? '').trim()) continue;
    if (f === 'status' && !LOUNGE_STATUSES.includes(next)) return { ok: false, field: f, error: 'invalid' };
    if (SOURCE_FIELDS.includes(f) && /^[a-z][a-z0-9+.-]*:/i.test(next) && !/^https?:\/\//i.test(next)) return { ok: false, field: f, error: 'invalid' };
    if (Array.from(next).length > MAX_LEN[f]) return { ok: false, field: f, error: 'tooLong' };
    patch[f] = next;
  }
  return { ok: true, patch };
}

// ---- Errori ----

const OWN_CODES = ['network', 'generic', 'notAdmin', 'ownRole', 'notAvailable', 'community-unavailable'];

function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'object' && e !== null && 'message' in e) return String((e as { message: unknown }).message);
  return '';
}

/** Errore qualsiasi → codice fisso. Il testo del server serve solo a riconoscere il caso e non viene mai mostrato. */
export function mapAdminError(e: unknown): string {
  if (e instanceof Error && OWN_CODES.includes(e.message)) return e.message;
  const msg = messageOf(e);
  const o = (typeof e === 'object' && e !== null ? e : {}) as { code?: unknown; status?: unknown };
  if (/network request failed|failed to fetch|fetch failed|load failed/i.test(msg)) return 'network';
  if (o.code === 'PGRST202' || o.status === 404) return 'notAvailable';
  if (/tuo ruolo/i.test(msg)) return 'ownRole';
  if (o.code === '42501' || /not admin/i.test(msg)) return 'notAdmin';
  return 'generic';
}

// ---- Foto ----

/** Percorso relativo semplice dentro il bucket pubblico: niente schemi, `..`, slash iniziali o spazi. */
export function isSafePhotoPath(p: string): boolean {
  return /^[A-Za-z0-9_\-.]+(\/[A-Za-z0-9_\-.]+)*$/.test(p) && !p.split('/').some((s) => s === '..' || s === '.');
}

// ---- Segnalazioni ----

export const REPORT_ACTIONS: readonly ReportAction[] = ['hide_rating', 'delete_photo', 'dismiss'];

export function allowedReportActions(type: ReportType): ReportAction[] {
  if (type === 'rating') return ['hide_rating', 'dismiss'];
  if (type === 'photo') return ['delete_photo', 'dismiss'];
  return ['dismiss'];
}

// ---- Mappatura delle righe (difensiva: il server è fuori dal nostro controllo) ----

type Row = Record<string, unknown>;
const isRow = (x: unknown): x is Row => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const num = (x: unknown): number => {
  const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) ? n : 0;
};
const list = (x: unknown): Row[] => (Array.isArray(x) ? x.filter(isRow) : []);

export function mapOverview(data: unknown): AdminOverview {
  const r = Array.isArray(data) ? (isRow(data[0]) ? data[0] : {}) : isRow(data) ? data : {};
  return {
    users: num(r.users), users7d: num(r.users_7d), checkins7d: num(r.checkins_7d), photosPending: num(r.photos_pending),
    reportsOpen: num(r.reports_open), ratings: num(r.ratings), admins: num(r.admins),
  };
}

export function mapStats(data: unknown): AdminStats {
  const r = isRow(data) ? data : {};
  return {
    active7d: num(r.active_7d), visitors7d: num(r.visitors_7d), installs: num(r.installs), shares30d: num(r.shares_30d),
    checkinsByDay: list(r.checkins_by_day).flatMap((x) => (str(x.d) ? [{ day: x.d as string, n: num(x.n) }] : [])),
    topViews: list(r.top_views).flatMap((x) =>
      str(x.name) ? [{ id: str(x.id) ?? '', name: x.name as string, airport: str(x.ap) ?? '', n: num(x.n) }] : [],
    ),
    topSearches: list(r.top_searches).flatMap((x) => (str(x.q) ? [{ q: x.q as string, n: num(x.n) }] : [])),
    emptySearches: list(r.empty_searches).flatMap((x) => (str(x.q) ? [{ q: x.q as string, n: num(x.n) }] : [])),
  };
}

export function mapReport(raw: unknown): AdminReport | null {
  if (!isRow(raw)) return null;
  const t = raw.target_type;
  if (t !== 'rating' && t !== 'photo' && t !== 'lounge_data') return null;
  if (typeof raw.id !== 'number' || !Number.isInteger(raw.id)) return null;
  return {
    id: raw.id, type: t, reason: str(raw.reason), reporter: str(raw.reporter), createdAt: str(raw.created_at) ?? '',
    detail: str(raw.detail), loungeId: str(raw.lounge_id),
  };
}

export function mapPhoto(raw: unknown): AdminPhoto | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  const path = str(raw.path);
  if (!id || !path || !isSafePhotoPath(path)) return null;
  return {
    id, path, loungeId: str(raw.lounge_id) ?? '', loungeName: str(raw.lounge_name) ?? '', airport: str(raw.airport_iata) ?? '',
    userName: str(raw.user_name) ?? '', userEmail: str(raw.user_email) ?? '', createdAt: str(raw.created_at) ?? '',
  };
}

export function mapUser(raw: unknown): AdminUser | null {
  if (!isRow(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  return {
    id, email: str(raw.email) ?? '', name: str(raw.display_name), isAdmin: raw.role === 'admin',
    createdAt: str(raw.created_at) ?? '', checkins: num(raw.checkins), ratings: num(raw.ratings),
  };
}

export function mapAdminRow(raw: unknown): AdminRow | null {
  if (!isRow(raw)) return null;
  const email = str(raw.email);
  if (!email) return null;
  return { id: str(raw.id), email, name: str(raw.display_name), createdAt: str(raw.created_at) ?? '', pending: raw.pending === true };
}

export function mapLogRow(raw: unknown): AdminLogRow | null {
  if (!isRow(raw)) return null;
  const action = str(raw.action);
  if (!action) return null;
  return { createdAt: str(raw.created_at) ?? '', admin: str(raw.admin), action, targetRef: str(raw.target_ref) };
}

export const mapRows = <T>(data: unknown, f: (r: unknown) => T | null): T[] =>
  (Array.isArray(data) ? data : []).flatMap((r) => {
    const m = f(r);
    return m ? [m] : [];
  });
