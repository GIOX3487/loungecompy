-- delete_my_account(): eliminazione dell'account da parte dell'utente collegato.
--
-- DA REVISIONARE E APPLICARE A CURA DEL PROPRIETARIO DEL BACKEND.
-- Questo file NON è stato eseguito da noi: l'app non modifica il progetto Supabase condiviso.
-- Serve prima della pubblicazione sugli store (App Store 5.1.1(v), GDPR art. 17).
--
-- Nomi di tabelle e colonne presi dal contratto in
-- docs/superpowers/specs/2026-11-19-community-existing-backend-addendum.md
-- (ratings.user_id, checkins.user_id, reports.user_id, profiles.id). Non li abbiamo verificati sullo schema
-- reale in questa sessione: il proprietario li controlli prima di applicare.
--
-- NOTE:
--  * Se le chiavi esterne verso auth.users / profiles hanno ON DELETE CASCADE, alcune delete qui sotto
--    sono ridondanti (innocue). Se NON ce l'hanno, l'ordine (figli prima, auth.users per ultimo) è necessario.
--  * `reports.user_id` è l'autore della segnalazione. NON sono toccate le segnalazioni fatte da altri contro i
--    suoi voti (target_ref = '<user_id>|<lounge_id>'): sono testo libero, senza chiave esterna (da verificare).
--  * `user_wallet` NON viene toccata (il wallet dell'app è solo locale, la tabella non è usata dall'app).
--    Se contiene righe con l'utente e ha chiavi senza cascade, l'ultima delete su auth.users fallirà: il
--    proprietario decida se aggiungerla qui.
--  * Altre tabelle con riferimento all'utente (photos, favorites, push_subscriptions, ...) sono fuori da questo
--    lavoro: verificare che abbiano ON DELETE CASCADE, altrimenti aggiungerle qui.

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

  delete from public.ratings  where user_id = uid;
  delete from public.checkins where user_id = uid;
  delete from public.reports  where user_id = uid;
  delete from public.profiles where id = uid;
  delete from auth.users      where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public;
revoke all on function public.delete_my_account() from anon;
grant execute on function public.delete_my_account() to authenticated;
