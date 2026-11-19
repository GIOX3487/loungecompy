-- delete_my_account(): eliminazione dell'account da parte dell'utente collegato.
--
-- DA REVISIONARE E APPLICARE A CURA DEL PROPRIETARIO DEL BACKEND.
-- Questo file NON è stato eseguito da noi: l'app non modifica il progetto Supabase condiviso.
-- Serve prima della pubblicazione sugli store (App Store 5.1.1(v), GDPR art. 17).
--
-- Nomi di tabelle e colonne presi dalle migrazioni del vecchio sito (db/001, 003, 007, 008):
-- ratings, checkins, reports, photos, favorites, user_wallet, flights, push_subscriptions (tutte con user_id)
-- ed events.user_id (senza chiave esterna), profiles.id. Non sono stati verificati sul progetto reale in
-- questa sessione: il proprietario li controlli prima di applicare.
--
-- NOTE:
--  * Se le chiavi esterne verso auth.users / profiles hanno ON DELETE CASCADE, alcune delete qui sotto
--    sono ridondanti (innocue). Se NON ce l'hanno, l'ordine (figli prima, auth.users per ultimo) è necessario.
--  * `reports.user_id` è l'autore della segnalazione. NON sono toccate le segnalazioni fatte da altri contro i
--    suoi voti (target_ref = '<user_id>|<lounge_id>'): sono testo libero, senza chiave esterna (da verificare).
--  * `user_wallet` (sincronizzazione facoltativa del wallet), `photos`, `favorites`, `flights` e
--    `push_subscriptions` sono cancellate qui in modo esplicito (nel vecchio schema hanno già ON DELETE CASCADE:
--    la delete esplicita è innocua e protegge se la chiave cambia).
--  * `events.user_id` NON ha chiave esterna: le righe restano ma vengono rese anonime (user_id = null).
--  * I FILE nel bucket `lounge-photos` (cartella `<uid>/`) NON si possono cancellare da SQL in modo sicuro
--    (le righe di storage.objects non rimuovono l'oggetto nel provider). L'app li elimina PRIMA di chiamare
--    questa funzione (elenco + remove sulla propria cartella, consentito dalla policy «cancello le mie»); è best effort.
--    Il proprietario può comunque verificare o ripulire a mano cartelle orfane con le API di storage.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  delete from public.ratings            where user_id = uid;
  delete from public.checkins           where user_id = uid;
  delete from public.reports            where user_id = uid;
  delete from public.photos             where user_id = uid;
  delete from public.favorites          where user_id = uid;
  delete from public.user_wallet        where user_id = uid;
  delete from public.flights            where user_id = uid;
  delete from public.push_subscriptions where user_id = uid;
  update public.events set user_id = null where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users      where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;
