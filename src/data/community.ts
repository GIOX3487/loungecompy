import { demoPresence, demoRatings, demoStats } from '@/demo/fixtures';
import { DEMO, demoBlocksWrite } from '@/demo/mode';
import { supabase, communityAvailable } from '@/lib/supabase';
import { isRating, validateComment, type Rating } from '@/domain/community';
import { mapDataError } from '@/domain/communityErrors';
import { communityLoungeId, isUuid } from '@/domain/communityIds';
import { mapCheckin, mapRating, mapStats, type RatingRow, type StatsRow } from '@/domain/communityMap';
import { MAX_REPORT_REASON, PAGE_SIZE } from '@/domain/communityMessages';
import { mapPresence, presenceError } from '@/domain/presence';
import type { CheckinResult, CommunityRating, Occupancy, RatingStats } from '@/domain/communityTypes';

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

/** Id del database per una lounge dell'app; senza corrispondenza non si fa nessuna chiamata. */
function dbId(localKey: string): string {
  const id = communityLoungeId(localKey);
  if (!id) throw new Error('lounge-unavailable');
  return id;
}

function fail(error: unknown): never {
  throw new Error(mapDataError(error));
}

async function myUserId(): Promise<string | null> {
  const { data } = await client().auth.getSession();
  return data.session?.user.id ?? null;
}

const RATING_COLUMNS = 'user_id,lounge_id,stars,comment,hidden,created_at,profiles(display_name)';

/** Statistiche di tutte le lounge di un aeroporto con una sola chiamata; chiavi = id dell'app. */
export async function getAirportStats(
  airportIata: string,
  localKeys: string[],
): Promise<Map<string, RatingStats>> {
  if (DEMO) return new Map(localKeys.map((k) => [k, { loungeId: k, ...demoStats(k) }]));
  const sb = client();
  const wanted = new Map<string, string>(); // id database → id app
  for (const key of localKeys) {
    const id = communityLoungeId(key);
    if (id) wanted.set(id, key);
  }
  const result = new Map<string, RatingStats>();
  try {
    const { data, error } = await sb.rpc('lounge_stats', { p_airport: airportIata });
    if (error) fail(error);
    for (const row of (data ?? []) as StatsRow[]) {
      const localKey = wanted.get(row.lounge_id);
      if (localKey) result.set(localKey, mapStats(row));
    }
    return result;
  } catch (e) {
    return fail(e);
  }
}

/** Voti con commento non vuoto e non nascosti, più recenti prima, 20 per pagina (page parte da 0). */
export async function getRatings(localKey: string, page: number): Promise<CommunityRating[]> {
  if (DEMO)
    return page > 0
      ? []
      : demoRatings(localKey, Date.now())
          .filter((r) => r.comment)
          .map((r) => ({ loungeId: localKey, userId: r.userId, nickname: r.nickname, stars: r.stars as Rating, comment: r.comment, createdAt: r.createdAt, mine: false, hidden: false }));
  const sb = client();
  const id = dbId(localKey);
  try {
    const me = await myUserId();
    const from = page * PAGE_SIZE;
    const { data, error } = await sb
      .from('ratings')
      .select(RATING_COLUMNS)
      .eq('lounge_id', id)
      .eq('hidden', false)
      .not('comment', 'is', null)
      .neq('comment', '')
      .order('created_at', { ascending: false })
      .order('user_id', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) fail(error);
    return ((data ?? []) as unknown as RatingRow[]).map((r) => mapRating(r, me));
  } catch (e) {
    return fail(e);
  }
}

/** Il voto dell'utente corrente (anche se nascosto: l'autore lo vede). */
export async function getMyRating(localKey: string): Promise<CommunityRating | null> {
  if (DEMO) return null;
  const sb = client();
  const id = dbId(localKey);
  try {
    const me = await myUserId();
    if (!me) return null;
    const { data, error } = await sb
      .from('ratings')
      .select(RATING_COLUMNS)
      .eq('user_id', me)
      .eq('lounge_id', id)
      .maybeSingle();
    if (error) fail(error);
    return data ? mapRating(data as unknown as RatingRow, me) : null;
  } catch (e) {
    return fail(e);
  }
}

/** Salva (upsert) il proprio voto. Lancia 'empty' | 'tooLong' (senza rete) o 'needCheckin' (RLS 42501). */
export async function saveRating(localKey: string, stars: Rating, comment: string | null): Promise<void> {
  demoBlocksWrite();
  const sb = client();
  const id = dbId(localKey);
  if (!isRating(stars)) throw new Error('generic');
  const trimmed = comment?.trim() ?? '';
  if (trimmed.length > 0) {
    const invalid = validateComment(trimmed);
    if (invalid) throw new Error(invalid);
  }
  try {
    const { error } = await sb
      .from('ratings')
      .upsert(
        { lounge_id: id, stars, comment: trimmed.length > 0 ? trimmed : null },
        { onConflict: 'user_id,lounge_id' },
      );
    if (error) {
      if (error.code === '42501') throw new Error('needCheckin');
      fail(error);
    }
  } catch (e) {
    fail(e);
  }
}

export async function deleteMyRating(localKey: string): Promise<void> {
  demoBlocksWrite();
  const sb = client();
  const id = dbId(localKey);
  try {
    const me = await myUserId();
    if (!me) throw new Error('generic');
    const { error } = await sb.from('ratings').delete().eq('lounge_id', id).eq('user_id', me);
    if (error) fail(error);
  } catch (e) {
    fail(e);
  }
}

/** Segnala un voto altrui (senza chiedere la riga indietro: la lettura di `reports` non è permessa). */
export async function reportRating(localKey: string, ratedUserId: string, reason?: string): Promise<void> {
  demoBlocksWrite();
  // `target_ref` è '<uuid>|<lounge>': un id non valido non deve mai arrivare al database.
  if (!isUuid(ratedUserId)) throw new Error('generic');
  const sb = client();
  const id = dbId(localKey);
  const trimmed = reason?.trim() ?? '';
  if (Array.from(trimmed).length > MAX_REPORT_REASON) throw new Error('tooLong');
  try {
    const { error } = await sb.from('reports').insert({
      target_type: 'rating',
      target_ref: `${ratedUserId}|${id}`,
      reason: trimmed.length > 0 ? trimmed : null,
    });
    if (error) fail(error);
  } catch (e) {
    fail(e);
  }
}

/** Check-in «sono in lounge». Le coordinate sono obbligatorie (decide il server, 6 km) e non si registrano. */
export async function checkin(
  localKey: string,
  occupancy: Occupancy,
  coords: { lat: number; lon: number },
): Promise<CheckinResult> {
  demoBlocksWrite();
  const sb = client();
  const id = dbId(localKey);
  try {
    const { data, error } = await sb.rpc('do_checkin', {
      p_lounge_id: id,
      p_occupancy: occupancy,
      p_lat: coords.lat,
      p_lon: coords.lon,
    });
    if (error) fail(error);
    return mapCheckin(data);
  } catch (e) {
    return fail(e);
  }
}

/** Quanti check-in ho fatto in questa lounge (serve per sapere se posso votare). */
export async function myCheckinCount(localKey: string): Promise<number> {
  if (DEMO) return 0;
  const sb = client();
  const id = dbId(localKey);
  try {
    const { data, error } = await sb.rpc('my_checkins', { p_lounge: id });
    if (error) fail(error);
    return Number(data ?? 0);
  } catch (e) {
    return fail(e);
  }
}

/**
 * Viaggiatori presenti nelle ultime 3 ore (`live_occupancy`: solo conteggi aggregati, mai user_id). Il server risponde con
 * una riga solo a chi ha fatto un check-in nelle ultime 24 ore: per gli altri `null`. Senza la funzione → 'notAvailable'.
 */
export async function getPresence(localKey: string): Promise<number | null> {
  if (DEMO) return demoPresence(localKey);
  const sb = client();
  const id = dbId(localKey);
  try {
    const { data, error } = await sb.rpc('live_occupancy', { p_lounge: id });
    if (error) throw error;
    return mapPresence(data);
  } catch (e) {
    throw new Error(presenceError(e));
  }
}
