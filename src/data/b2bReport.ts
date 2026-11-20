/**
 * Report B2B (solo admin): legge con le policy RLS già esistenti («admin vede tutti i voti», «admin vede i check-in»,
 * «admin legge eventi») soltanto colonne NON personali (id lounge, stelle, data, tipo, ref): `user_id`, e-mail e
 * commenti non vengono nemmeno richiesti. L'aggregazione è lato app (`buildReportRows`). Se l'utente non è admin
 * il server restituisce zero righe o errore: nessuna autorizzazione si decide qui.
 */
import { supabase, communityAvailable } from '@/lib/supabase';
import { mapAdminError, type LoungeListItem } from '@/domain/admin';
import { buildReportRows, type ReportCheckin, type ReportEvent, type ReportRating, type ReportRow } from '@/domain/b2bReport';
import { listLounges } from './admin';

const PAGE = 1000;
const MAX_PAGES = 30;
const DAY_MS = 86_400_000;

type Page = { data: unknown[] | null; error: unknown };

async function readAll(page: (from: number, to: number) => PromiseLike<Page>): Promise<{ rows: Record<string, unknown>[]; truncated: boolean }> {
  const rows: Record<string, unknown>[] = [];
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await page(i * PAGE, i * PAGE + PAGE - 1);
    if (error) throw new Error(mapAdminError(error));
    const got = (data ?? []) as Record<string, unknown>[];
    rows.push(...got);
    if (got.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

const str = (v: unknown) => (typeof v === 'string' ? v : null);

export type B2bReport = { rows: ReportRow[]; airports: string[]; truncated: boolean };

export async function loadB2bReport(): Promise<B2bReport> {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  const sb = supabase;
  const since = new Date(Date.now() - 31 * DAY_MS).toISOString();
  try {
    const [lounges, ratings, checkins, events] = await Promise.all([
      listLounges() as Promise<LoungeListItem[]>,
      readAll((a, b) => sb.from('ratings').select('lounge_id,stars').eq('hidden', false).order('lounge_id').range(a, b)),
      readAll((a, b) => sb.from('checkins').select('id,lounge_id,created_at').gte('created_at', since).order('id').range(a, b)),
      readAll((a, b) => sb.from('events').select('id,type,ref,created_at').in('type', ['share', 'view']).gte('created_at', since).order('id').range(a, b)),
    ]);
    const rRows: ReportRating[] = ratings.rows.flatMap((r) =>
      str(r.lounge_id) && typeof r.stars === 'number' ? [{ loungeId: r.lounge_id as string, stars: r.stars }] : [],
    );
    const cRows: ReportCheckin[] = checkins.rows.flatMap((r) =>
      str(r.lounge_id) && str(r.created_at) ? [{ loungeId: r.lounge_id as string, createdAt: r.created_at as string }] : [],
    );
    const eRows: ReportEvent[] = events.rows.flatMap((r) =>
      str(r.type) && str(r.created_at) ? [{ type: r.type as string, ref: str(r.ref), createdAt: r.created_at as string }] : [],
    );
    const rows = buildReportRows({ lounges, ratings: rRows, checkins: cRows, events: eRows, now: Date.now() });
    return {
      rows,
      airports: [...new Set(rows.map((r) => r.airport).filter(Boolean))].sort(),
      truncated: ratings.truncated || checkins.truncated || events.truncated,
    };
  } catch (e) {
    throw new Error(mapAdminError(e));
  }
}
