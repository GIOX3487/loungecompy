import { demoBlocksWrite } from '@/demo/mode';
import { supabase, communityAvailable } from '@/lib/supabase';
import { communityLoungeId, localLoungeKey } from '@/domain/communityIds';
import { mapDataError } from '@/domain/communityErrors';
import { mapFavoriteRows } from '@/domain/favorites';

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

async function myUserId(): Promise<string> {
  const { data } = await client().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('generic');
  return id;
}

/** I miei preferiti (tabella `favorites`, RLS «i miei»), come id lounge dell'app. */
export async function listMyFavorites(): Promise<string[]> {
  const sb = client();
  try {
    const { data, error } = await sb.from('favorites').select('lounge_id').order('created_at', { ascending: false });
    if (error) throw error;
    return mapFavoriteRows(data, localLoungeKey);
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}

/** Aggiunge (`on = true`) o toglie un preferito. Un doppione (23505) vale come riuscito. `user_id` ha già il valore predefinito auth.uid(). */
export async function setMyFavorite(localKey: string, on: boolean): Promise<void> {
  demoBlocksWrite();
  const sb = client();
  const id = communityLoungeId(localKey);
  if (!id) throw new Error('lounge-unavailable');
  try {
    const me = await myUserId();
    if (on) {
      const { error } = await sb.from('favorites').insert({ lounge_id: id });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await sb.from('favorites').delete().eq('lounge_id', id).eq('user_id', me);
      if (error) throw error;
    }
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}
