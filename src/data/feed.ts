/**
 * Dati del feed. Le notizie sono locali (data/feed/events.json, ognuna con fonte e data); voti e foto arrivano da Supabase
 * in sola lettura, con le stesse tabelle pubbliche della scheda lounge. Errori: codici di `mapDataError`.
 */
import eventsJson from '../../data/feed/events.json';
import offersJson from '../../data/feed/offers.json';
import { mapDataError } from '@/domain/communityErrors';
import { communityLoungeId, localLoungeKey } from '@/domain/communityIds';
import { airportOfLoungeKey, parseEvents, parseOffers, type FeedEvent, type FeedOffer, type FeedPost, type WeeklyVote } from '@/domain/feed';
import { DEMO_OFFERS, demoPosts, demoVotes } from '@/demo/fixtures';
import { DEMO } from '@/demo/mode';
import { communityAvailable, supabase } from '@/lib/supabase';

const events = parseEvents(eventsJson);
const offers = parseOffers(offersJson);

export const getFeedEvents = (): FeedEvent[] => events;
export const getFeedOffers = (): FeedOffer[] => (DEMO ? [...DEMO_OFFERS, ...offers] : offers);

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

type PostRow = { user_id: string; lounge_id: string; stars: number; comment: string | null; created_at: string; profiles: { display_name: string | null } | null };
type PhotoRow = { user_id: string; lounge_id: string; path: string; created_at: string; profiles: { display_name: string | null } | null };

const POST_COLUMNS = 'user_id,lounge_id,stars,comment,created_at,profiles(display_name)';
const PHOTO_COLUMNS = 'user_id,lounge_id,path,created_at,profiles(display_name)';
const POSTS_LIMIT = 40;

/** Foto approvate, più recenti prima: una per «utente|lounge» (la più nuova). Se la lettura fallisce, niente foto. */
async function latestPhotos(loungeDbIds?: string[], since?: string): Promise<Map<string, PhotoRow>> {
  const out = new Map<string, PhotoRow>();
  try {
    let q = client().from('photos').select(PHOTO_COLUMNS).eq('approved', true);
    if (loungeDbIds) q = q.in('lounge_id', loungeDbIds);
    if (since) q = q.gte('created_at', since);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(80);
    if (error) return out;
    for (const p of (data ?? []) as unknown as PhotoRow[]) {
      const key = `${p.user_id}|${p.lounge_id}`;
      if (!out.has(key)) out.set(key, p);
    }
  } catch {
    // le foto sono un di più: il feed resta leggibile senza
  }
  return out;
}

/**
 * Voti e foto diventano card: un voto con commento, un voto senza parole, una foto di chi non ha (ancora) votato.
 * La foto di chi ha votato sta dentro la card del voto, non in una card a parte.
 */
function toPosts(rows: PostRow[], photos: Map<string, PhotoRow>): FeedPost[] {
  const out: FeedPost[] = [];
  const used = new Set<string>();
  const place = (dbId: string) => {
    const loungeId = localLoungeKey(dbId);
    const airport = loungeId ? airportOfLoungeKey(loungeId) : null;
    return loungeId && airport ? { loungeId, airport } : null; // lounge che l'app non conosce: non si può aprire, non si mostra
  };
  for (const r of rows) {
    const where = place(r.lounge_id);
    if (!where) continue;
    const key = `${r.user_id}|${r.lounge_id}`;
    used.add(key);
    const comment = r.comment?.trim() ? r.comment.trim() : null;
    out.push({ kind: comment ? 'comment' : 'rating', userId: r.user_id, ...where, nickname: r.profiles?.display_name ?? '', stars: r.stars, comment, createdAt: r.created_at, photoPath: photos.get(key)?.path ?? null });
  }
  for (const [key, p] of photos) {
    const where = place(p.lounge_id);
    if (used.has(key) || !where) continue;
    out.push({ kind: 'photo', userId: p.user_id, ...where, nickname: p.profiles?.display_name ?? '', stars: 0, comment: null, createdAt: p.created_at, photoPath: p.path });
  }
  return out;
}

/** Ultimi voti, commenti e foto pubblici, da tutti gli scali. */
export async function getRecentPosts(): Promise<FeedPost[]> {
  if (DEMO) return demoPosts(Date.now());
  try {
    const sb = client();
    const [{ data, error }, photos] = await Promise.all([
      sb.from('ratings').select(POST_COLUMNS).eq('hidden', false).order('created_at', { ascending: false }).limit(POSTS_LIMIT),
      latestPhotos(),
    ]);
    if (error) throw error;
    return toPosts((data ?? []) as unknown as PostRow[], photos);
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}

/** Voti delle ultime `hours` ore nelle lounge indicate (id dell'app): è «Qui ora» per lo scalo in cui ci si trova. */
export async function getAirportPosts(loungeKeys: string[], hours: number, now = Date.now()): Promise<FeedPost[]> {
  if (DEMO) return demoPosts(now, loungeKeys[0] ? (airportOfLoungeKey(loungeKeys[0]) ?? undefined) : undefined).filter((p) => Date.parse(p.createdAt) >= now - hours * 3600 * 1000);
  const ids = loungeKeys.map(communityLoungeId).filter((x): x is string => x !== null);
  if (ids.length === 0) return [];
  try {
    const sb = client();
    const since = new Date(now - hours * 3600 * 1000).toISOString();
    const [{ data, error }, photos] = await Promise.all([
      sb.from('ratings').select(POST_COLUMNS).eq('hidden', false).in('lounge_id', ids).gte('created_at', since).order('created_at', { ascending: false }).limit(POSTS_LIMIT),
      latestPhotos(ids, since),
    ]);
    if (error) throw error;
    return toPosts((data ?? []) as unknown as PostRow[], photos);
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}

/** Voti pubblici degli ultimi 14 giorni (questa settimana e la precedente) per la classifica; id dell'app. */
export async function getWeeklyVotes(now = Date.now()): Promise<WeeklyVote[]> {
  if (DEMO) return demoVotes(now);
  try {
    const since = new Date(now - 14 * 24 * 3600 * 1000).toISOString();
    const { data, error } = await client().from('ratings').select('lounge_id,stars,created_at').eq('hidden', false).gte('created_at', since).order('created_at', { ascending: false }).limit(1000);
    if (error) throw error;
    const out: WeeklyVote[] = [];
    for (const r of (data ?? []) as { lounge_id: string; stars: number; created_at: string }[]) {
      const loungeId = localLoungeKey(r.lounge_id);
      if (loungeId) out.push({ loungeId, stars: r.stars, createdAt: r.created_at });
    }
    return out;
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}
