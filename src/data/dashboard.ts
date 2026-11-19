/** Letture della dashboard: solo RPC esistenti, in sola lettura. Errori: codici fissi 'network' | 'notAvailable' | 'generic'. */
import { supabase } from '@/lib/supabase';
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

/** Le mie ultime visite (`my_recent`, max 20 lounge, solo collegati). */
export async function getMyRecent(): Promise<RecentVisit[]> {
  return mapRecent(await rpc('my_recent'));
}

/** I miei conteggi (`my_stats`); null se la risposta non è una riga valida. */
export async function getMyStats(): Promise<MyStats | null> {
  return mapMyStats(await rpc('my_stats'));
}

/** Classifica pubblica (`lounge_ranking`): più visitate negli ultimi 30 giorni o più preferite. */
export async function getRanking(by: 'visits' | 'favorites', limit = 10): Promise<RankingRow[]> {
  return mapRanking(await rpc('lounge_ranking', { p_by: by, p_limit: limit }));
}
