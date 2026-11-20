/** Letture della dashboard: solo RPC esistenti, in sola lettura. Errori: codici fissi 'network' | 'notAvailable' | 'generic'. */
import { communityLoungeId } from '@/domain/communityIds';
import { DEMO_COUNTRIES, DEMO_FAVORITES, DEMO_MY_RATINGS, DEMO_RANKING, DEMO_VISITS } from '@/demo/fixtures';
import { DEMO } from '@/demo/mode';
import { supabase } from '@/lib/supabase';
import { findLounge } from './repository';
import { mapMyStats, mapRanking, mapRecent, type MyStats, type RankingRow, type RecentVisit } from '@/domain/dashboard';
import { mapVisitsError } from '@/domain/yearVisits';

async function rpc(name: string, args?: Record<string, unknown>): Promise<unknown> {
  if (!supabase) throw new Error('notAvailable');
  try {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
  } catch (e) {
    throw new Error(e instanceof Error && e.message === 'notAvailable' ? 'notAvailable' : mapVisitsError(e));
  }
}

/** Riga di esempio con nome e scalo veri della lounge; l'id è quello del database, come dal server. */
function demoRow(lounge: string) {
  const l = findLounge(lounge);
  const id = communityLoungeId(lounge);
  return l && id ? { loungeId: id, name: l.name, airport: l.airportIata } : null;
}

function demoRecent(): RecentVisit[] {
  const now = Date.now();
  return DEMO_VISITS.flatMap((v) => {
    const row = demoRow(v.lounge);
    return row ? [{ ...row, visits: v.visits, lastAt: new Date(now - v.ago).toISOString() }] : [];
  });
}

/** Le mie ultime visite (`my_recent`, max 20 lounge, solo collegati). */
export async function getMyRecent(): Promise<RecentVisit[]> {
  if (DEMO) return demoRecent();
  return mapRecent(await rpc('my_recent'));
}

/** I miei conteggi (`my_stats`); null se la risposta non è una riga valida. */
export async function getMyStats(): Promise<MyStats | null> {
  if (DEMO) {
    const recent = demoRecent();
    const top = recent[0] ?? null;
    return {
      checkins: recent.reduce((s, r) => s + r.visits, 0),
      lounges: recent.length,
      airports: new Set(recent.map((r) => r.airport)).size,
      countries: DEMO_COUNTRIES,
      ratings: DEMO_MY_RATINGS,
      favorites: DEMO_FAVORITES.length,
      top: top ? { id: top.loungeId, name: top.name, visits: top.visits } : null,
    };
  }
  return mapMyStats(await rpc('my_stats'));
}

/** Classifica pubblica (`lounge_ranking`): più visitate negli ultimi 30 giorni o più preferite. */
export async function getRanking(by: 'visits' | 'favorites', limit = 10): Promise<RankingRow[]> {
  if (DEMO)
    return DEMO_RANKING[by].slice(0, limit).flatMap((r) => {
      const row = demoRow(r.lounge);
      return row ? [{ ...row, score: r.score }] : [];
    });
  return mapRanking(await rpc('lounge_ranking', { p_by: by, p_limit: limit }));
}
