import { supabase } from '@/lib/supabase';
import { communityLoungeId } from '@/domain/communityIds';
import { shareEvent, shouldLogShare } from '@/domain/shareCard';

const lastShare = new Map<string, number>();

/**
 * Registra l'evento `share` come il vecchio sito (tabella `events`, inserimento aperto a tutti con `ref` ≤ 120 e
 * `user_id` nullo o proprio; nessuna lettura: la select è solo admin). Davvero anonimo: `user_id` è sempre null, senza cookie; ogni errore si ignora:
 * le statistiche non devono mai disturbare l'utente. Al massimo un evento al minuto per lounge.
 */
export function logShare(localKey: string, language: string): void {
  const id = communityLoungeId(localKey);
  if (!supabase || !id) return;
  const now = Date.now();
  if (!shouldLogShare(lastShare.get(id), now)) return;
  lastShare.set(id, now);
  void Promise.resolve(supabase.from('events').insert(shareEvent(id, language))).catch(() => {});
}
