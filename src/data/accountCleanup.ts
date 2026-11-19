import { supabase } from '@/lib/supabase';
import { isOwnPhotoPath, PHOTO_BUCKET } from '@/domain/photos';

/**
 * Prima di `delete_my_account` il client toglie ciò che la funzione non può togliere (i file nel bucket) e, a
 * titolo prudenziale, le proprie righe (la RLS ammette solo le proprie): foto, preferiti, wallet sincronizzato.
 * Best effort: ogni passo è indipendente e un errore non blocca mai l'eliminazione (si ignora anche «non trovato»).
 */
export async function cleanupOwnData(userId: string): Promise<void> {
  const sb = supabase;
  if (!sb) return;

  // 1. File nella propria cartella del bucket (elenco a pagine, poi rimozione).
  try {
    const paths: string[] = [];
    for (let offset = 0; offset < 5000; offset += 100) {
      const { data, error } = await sb.storage.from(PHOTO_BUCKET).list(userId, { limit: 100, offset });
      if (error || !data || data.length === 0) break;
      for (const f of data) if (f.name) paths.push(`${userId}/${f.name}`);
      if (data.length < 100) break;
    }
    const own = paths.filter((p) => isOwnPhotoPath(p, userId));
    for (let i = 0; i < own.length; i += 100) await sb.storage.from(PHOTO_BUCKET).remove(own.slice(i, i + 100));
  } catch {
    // best effort
  }

  // 2. Le proprie righe, una tabella alla volta.
  for (const table of ['photos', 'favorites', 'user_wallet'] as const) {
    try {
      await sb.from(table).delete().eq('user_id', userId);
    } catch {
      // best effort
    }
  }
}
