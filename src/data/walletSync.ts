import { supabase, communityAvailable } from '@/lib/supabase';
import { mapDataError } from '@/domain/communityErrors';
import { parseWalletRow, syncableIds, type RemoteWallet } from '@/domain/walletSync';

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

/** Il proprio wallet sul server (filtro esplicito sul proprietario, oltre alla RLS «il mio wallet»); null se non esiste. Errori: codici fissi. */
export async function fetchRemoteWallet(userId: string): Promise<RemoteWallet | null> {
  const sb = client();
  try {
    const { data, error } = await sb.from('user_wallet').select('items, updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return parseWalletRow(data);
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}

/** Scrive (upsert) l'elenco dei programmi. `user_id` ha come predefinito `auth.uid()`: non si invia. */
export async function pushRemoteWallet(items: string[], at: string): Promise<void> {
  const sb = client();
  try {
    const { error } = await sb.from('user_wallet').upsert({ items: syncableIds(items), updated_at: at }, { onConflict: 'user_id' });
    if (error) throw error;
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}

/** Elimina la copia sul server di questo utente (il wallet sul dispositivo non si tocca). */
export async function deleteRemoteWallet(userId: string): Promise<void> {
  const sb = client();
  try {
    const { error } = await sb.from('user_wallet').delete().eq('user_id', userId);
    if (error) throw error;
  } catch (e) {
    throw new Error(mapDataError(e));
  }
}
