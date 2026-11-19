import { supabase, communityAvailable } from '@/lib/supabase';
import { validateComment, type Rating } from '@/domain/community';
import { mapComment, mapStats, type CommentRow, type StatsRow } from '@/domain/communityMap';
import type { CommunityComment, RatingStats } from '@/domain/communityTypes';

const PAGE_SIZE = 20;

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

/** Errori di rete (fetch fallita) → 'network'; gli altri → 'generic'. */
function isNetworkError(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : '';
  return /network request failed|failed to fetch|fetch failed|load failed/i.test(msg);
}

const OWN_CODES = ['network', 'generic', 'empty', 'tooLong', 'alreadyReported'];

function fail(error: unknown): never {
  if (error instanceof Error && OWN_CODES.includes(error.message)) throw error;
  throw new Error(isNetworkError(error) ? 'network' : 'generic');
}

async function myUserId(): Promise<string | null> {
  const { data } = await client().auth.getSession();
  return data.session?.user.id ?? null;
}

async function requireUserId(): Promise<string> {
  const id = await myUserId();
  if (!id) throw new Error('generic');
  return id;
}

export async function getRatingStats(loungeKey: string): Promise<RatingStats> {
  const sb = client();
  try {
    const { data, error } = await sb
      .from('lounge_rating_stats')
      .select('lounge_key,avg_rating,rating_count')
      .eq('lounge_key', loungeKey)
      .maybeSingle();
    if (error) fail(error);
    return mapStats(data as StatsRow | null, loungeKey);
  } catch (e) {
    return fail(e);
  }
}

export async function getRatingStatsMany(loungeKeys: string[]): Promise<Map<string, RatingStats>> {
  const sb = client();
  const result = new Map<string, RatingStats>();
  if (loungeKeys.length === 0) return result;
  try {
    const { data, error } = await sb
      .from('lounge_rating_stats')
      .select('lounge_key,avg_rating,rating_count')
      .in('lounge_key', loungeKeys);
    if (error) fail(error);
    const byKey = new Map((data as StatsRow[]).map((r) => [r.lounge_key, r]));
    for (const key of loungeKeys) result.set(key, mapStats(byKey.get(key) ?? null, key));
    return result;
  } catch (e) {
    return fail(e);
  }
}

/** Commenti di una lounge, più recenti prima, 20 per pagina (page parte da 0). */
export async function getComments(loungeKey: string, page: number): Promise<CommunityComment[]> {
  const sb = client();
  try {
    const me = await myUserId();
    const from = page * PAGE_SIZE;
    const { data, error } = await sb
      .from('lounge_comments')
      .select('id,lounge_key,body,created_at,hidden,user_id,comment_author_nickname')
      .eq('lounge_key', loungeKey)
      .order('created_at', { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (error) fail(error);
    return (data as CommentRow[]).map((r) => mapComment(r, me));
  } catch (e) {
    return fail(e);
  }
}

/** Il voto dell'utente corrente (la policy lascia leggere solo il proprio). */
export async function getMyRating(loungeKey: string): Promise<Rating | null> {
  const sb = client();
  try {
    const me = await myUserId();
    if (!me) return null;
    const { data, error } = await sb
      .from('lounge_ratings')
      .select('rating')
      .eq('lounge_key', loungeKey)
      .eq('user_id', me)
      .maybeSingle();
    if (error) fail(error);
    return data ? (data.rating as Rating) : null;
  } catch (e) {
    return fail(e);
  }
}

export async function setRating(loungeKey: string, rating: Rating): Promise<void> {
  const sb = client();
  try {
    const userId = await requireUserId();
    const { error } = await sb
      .from('lounge_ratings')
      .upsert({ lounge_key: loungeKey, user_id: userId, rating }, { onConflict: 'lounge_key,user_id' });
    if (error) fail(error);
  } catch (e) {
    fail(e);
  }
}

/** Pubblica o modifica il proprio commento. Lancia Error('empty' | 'tooLong') senza toccare la rete. */
export async function saveComment(loungeKey: string, body: string): Promise<void> {
  const sb = client();
  const invalid = validateComment(body);
  if (invalid) throw new Error(invalid);
  try {
    const userId = await requireUserId();
    const { error } = await sb
      .from('lounge_comments')
      .upsert({ lounge_key: loungeKey, user_id: userId, body: body.trim() }, { onConflict: 'lounge_key,user_id' });
    if (error) fail(error);
  } catch (e) {
    fail(e);
  }
}

/** Cancella voto e commento propri di una lounge. */
export async function deleteMyReview(loungeKey: string): Promise<void> {
  const sb = client();
  try {
    const userId = await requireUserId();
    const comment = await sb.from('lounge_comments').delete().eq('lounge_key', loungeKey).eq('user_id', userId);
    if (comment.error) fail(comment.error);
    const rating = await sb.from('lounge_ratings').delete().eq('lounge_key', loungeKey).eq('user_id', userId);
    if (rating.error) fail(rating.error);
  } catch (e) {
    fail(e);
  }
}

/** Segnala un commento (senza chiedere la riga indietro: la lettura non è permessa). */
export async function reportComment(commentId: string, reason?: string): Promise<void> {
  const sb = client();
  try {
    const { error } = await sb
      .from('review_reports')
      .insert({ comment_id: commentId, reason: reason?.trim() ? reason.trim() : null });
    if (error) {
      // 23505 = già segnalato; 42501 = commento nascosto/non segnalabile (RLS)
      if (error.code === '23505' || error.code === '42501') throw new Error('alreadyReported');
      fail(error);
    }
  } catch (e) {
    fail(e);
  }
}
