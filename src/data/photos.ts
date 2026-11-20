import { demoPhotos } from '@/demo/fixtures';
import { DEMO, demoBlocksWrite } from '@/demo/mode';
import { supabase, communityAvailable } from '@/lib/supabase';
import { communityLoungeId } from '@/domain/communityIds';
import { isOwnPhotoPath, mapPhoto, mapPhotoError, orderPhotos, PHOTO_BUCKET, photoPath, type LoungePhoto, type PhotoRow } from '@/domain/photos';

function client() {
  if (!communityAvailable || !supabase) throw new Error('community-unavailable');
  return supabase;
}

function dbId(localKey: string): string {
  const id = communityLoungeId(localKey);
  if (!id) throw new Error('lounge-unavailable');
  return id;
}

function fail(e: unknown): never {
  throw new Error(mapPhotoError(e));
}

async function myUserId(): Promise<string | null> {
  const { data } = await client().auth.getSession();
  return data.session?.user.id ?? null;
}

/** Foto approvate più le proprie in attesa (lo decide la RLS di `photos`): ultime 24, più recenti prima. */
export async function listPhotos(localKey: string): Promise<LoungePhoto[]> {
  if (DEMO) return demoPhotos(localKey, Date.now()).map((p) => ({ ...p, approved: true, mine: false }));
  const sb = client();
  const id = dbId(localKey);
  try {
    const me = await myUserId();
    const { data, error } = await sb
      .from('photos')
      .select('id,path,user_id,approved,created_at')
      .eq('lounge_id', id)
      .order('created_at', { ascending: false })
      .limit(24);
    if (error) fail(error);
    return orderPhotos(((data ?? []) as PhotoRow[]).map((r) => mapPhoto(r, me)));
  } catch (e) {
    return fail(e);
  }
}

/** Indirizzo pubblico di un file del bucket (la lettura del bucket è pubblica). */
export function photoUrl(path: string): string | null {
  if (path.startsWith('demo/')) return `/${path}`; // immagini di esempio servite dal sito, non dal bucket
  if (!supabase) return null;
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Carica una foto GIÀ ricodificata (JPEG, senza EXIF) nella propria cartella del bucket e inserisce la riga `photos`
 * con `approved=false` (nessun campo `approved` inviato: il valore predefinito è falso e la RLS lo esige).
 * Se l'inserimento fallisce (check-in mancante, limite di 10 al giorno) il file appena caricato viene tolto.
 */
export async function uploadPhoto(localKey: string, bytes: ArrayBuffer): Promise<void> {
  demoBlocksWrite();
  const sb = client();
  const id = dbId(localKey);
  try {
    const me = await myUserId();
    if (!me) throw new Error('denied');
    const path = photoPath(me, id, Date.now());
    if (!path) throw new Error('generic');
    const up = await sb.storage.from(PHOTO_BUCKET).upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    if (up.error) fail(up.error);
    const { error } = await sb.from('photos').insert({ lounge_id: id, path });
    if (error) {
      await sb.storage.from(PHOTO_BUCKET).remove([path]).catch(() => {});
      fail(error);
    }
  } catch (e) {
    fail(e);
  }
}

/** Elimina una propria foto: riga (la RLS ammette solo le proprie), poi il file nel bucket (se fallisce non è un errore). */
export async function deleteMyPhoto(photo: LoungePhoto): Promise<void> {
  demoBlocksWrite();
  const sb = client();
  try {
    const me = await myUserId();
    if (!me || !photo.mine || photo.userId !== me) throw new Error('denied');
    const { error } = await sb.from('photos').delete().eq('id', photo.id).eq('user_id', me);
    if (error) fail(error);
    if (isOwnPhotoPath(photo.path, me)) await sb.storage.from(PHOTO_BUCKET).remove([photo.path]).catch(() => {});
  } catch (e) {
    fail(e);
  }
}
