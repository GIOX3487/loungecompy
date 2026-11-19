-- LoungeCompy — community: profili (nickname), voti 1–5, commenti, segnalazioni.
-- Spec: docs/superpowers/specs/2026-11-19-community-login-ratings-design.md
-- Principio: nessun dato inventato (niente seed di voti/commenti); il wallet ospite non arriva mai qui.
-- È autonoma: si incolla da sola nell'editor SQL di Supabase. Non dipende da init/links
-- (la directory delle lounge è nell'app; `lounge_key` è il suo id di testo).
-- Il progetto reale ha già tabelle fatte a mano (airports, lounges, profiles): qui non si
-- usano né si toccano. Per questo il profilo community si chiama `member_profiles` e il
-- trigger su auth.users ha un nome con prefisso (`lc_on_auth_user_created`).

-- ---------- regole del nickname (una sola definizione) ----------
-- Valida il nickname così com'è: 3–20 caratteri, solo [A-Za-z0-9_.-], non riservato
-- (confronto senza maiuscole). Stesse regole di validateNickname in src/domain/community.ts.
-- Non toglie spazi: i chiamanti fanno prima btrim(x, E' \t\r\n'), che per i casi comuni
-- (spazi, tab, a capo) si comporta come .trim() di JS.
create or replace function public.nickname_is_valid(p_nickname text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_nickname is not null
     and char_length(p_nickname) between 3 and 20
     and p_nickname ~ '^[A-Za-z0-9_.-]+$'
     and lower(p_nickname) <> all (array[
       'admin', 'administrator', 'moderator', 'mod', 'compy',
       'loungecompy', 'support', 'staff', 'lounge'
     ]);
$$;

-- ---------- profili community (member_profiles) ----------
create table member_profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  nickname    text not null check (public.nickname_is_valid(nickname)),
  created_at  timestamptz not null default now()
);
-- Unico senza distinzione maiuscole: "Mario" e "mario" sono lo stesso nickname.
create unique index member_profiles_nickname_lower_key on member_profiles (lower(nickname));

-- Crea il profilo alla registrazione leggendo il nickname dai metadati di signUp.
-- Senza chiave `nickname` nei metadati (utenti creati dalla dashboard, OAuth, anonimi…)
-- non fa nulla: l'utente esiste ma senza profilo non può commentare (vedi policy).
-- Se il nickname c'è ma non va bene, la registrazione fallisce con testo fisso
-- (lo riconosce il mapper TS): 'nickname_invalid', 'nickname_taken'.
-- Nota: il server Auth di solito risponde solo "Database error saving new user",
-- per questo l'app controlla prima con nickname_available().
create or replace function public.handle_new_user_member_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nickname text := btrim(new.raw_user_meta_data ->> 'nickname', E' \t\r\n');
begin
  if v_nickname is null then
    return new;
  end if;
  if not public.nickname_is_valid(v_nickname) then
    raise exception 'nickname_invalid';
  end if;
  begin
    insert into public.member_profiles (user_id, nickname) values (new.id, v_nickname);
  exception when unique_violation then
    raise exception 'nickname_taken';
  end;
  return new;
end;
$$;

drop trigger if exists lc_on_auth_user_created on auth.users;
create trigger lc_on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user_member_profile();

-- Controllo preventivo dall'app (anche da ospite) prima di signUp.
-- `false` significa "non valido OPPURE già preso": l'app valida prima in locale
-- (validateNickname) e quindi tratta `false` come "già preso".
create or replace function public.nickname_available(p_nickname text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select public.nickname_is_valid(btrim(p_nickname, E' \t\r\n'))
     and not exists (
       select 1 from public.member_profiles p
       where lower(p.nickname) = lower(btrim(p_nickname, E' \t\r\n'))
     );
$$;
revoke all on function public.nickname_available(text) from public;
grant execute on function public.nickname_available(text) to anon, authenticated;

-- ---------- timestamp ----------
-- created_at non si modifica dal client; updated_at = ora di ogni scrittura.
create or replace function public.set_timestamps()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------- voti (1–5 aerei) ----------
-- lounge_key = id di testo della lounge nell'app (es. "fco-primeclass"); l'importatore deve tenerlo stabile.
-- Voti: solo aggregato pubblico (lounge_rating_stats); il singolo voto lo vede solo l'autore.
create table lounge_ratings (
  lounge_key  text not null check (lounge_key ~ '^[a-z0-9-]{3,60}$'),
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rating      smallint not null check (rating between 1 and 5),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (lounge_key, user_id)   -- un voto per persona per lounge
);
create index on lounge_ratings (user_id);

drop trigger if exists lounge_ratings_timestamps on lounge_ratings;
create trigger lounge_ratings_timestamps
  before insert or update on lounge_ratings
  for each row execute function public.set_timestamps();

-- ---------- commenti ----------
-- Dall'app si scrive con upsert onConflict 'lounge_key,user_id' (un commento per persona per lounge).
create table lounge_comments (
  id          uuid primary key default gen_random_uuid(),
  lounge_key  text not null check (lounge_key ~ '^[a-z0-9-]{3,60}$'),
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  -- 1–500 caratteri (code point, come Array.from in TS) e non solo spazi
  body        text not null check (char_length(body) between 1 and 500 and body ~ '[^[:space:]]'),
  hidden      boolean not null default false,   -- lo gestisce solo il trigger delle segnalazioni (o la dashboard)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (lounge_key, user_id)        -- un commento per persona per lounge
);
create index on lounge_comments (lounge_key, created_at desc);
create index on lounge_comments (user_id);

drop trigger if exists lounge_comments_timestamps on lounge_comments;
create trigger lounge_comments_timestamps
  before insert or update on lounge_comments
  for each row execute function public.set_timestamps();

-- `hidden` non è scrivibile dai client (ruoli anon/authenticated):
-- in insert è sempre false, in update resta il valore precedente (anche via upsert).
-- Scelto un trigger invece di revoke per colonna: su Supabase i ruoli client hanno UPDATE
-- su tutta la tabella e il revoke di una sola colonna non lo toglie; il trigger vale
-- qualunque siano i grant. Il trigger delle segnalazioni (security definer) e la dashboard
-- girano come proprietario (postgres), quindi possono cambiare `hidden`.
create or replace function public.protect_comment_hidden()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.hidden := false;
    else
      new.hidden := old.hidden;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists lounge_comments_protect_hidden on lounge_comments;
create trigger lounge_comments_protect_hidden
  before insert or update on lounge_comments
  for each row execute function public.protect_comment_hidden();

-- Nickname dell'autore come campo calcolato per PostgREST:
-- select=id,body,created_at,user_id,comment_author_nickname
create or replace function public.comment_author_nickname(c public.lounge_comments)
returns text
language sql
stable
set search_path = public
as $$
  select p.nickname from public.member_profiles p where p.user_id = c.user_id;
$$;

-- ---------- segnalazioni ----------
create table review_reports (
  id          uuid primary key default gen_random_uuid(),
  comment_id  uuid not null references lounge_comments(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  reason      text check (reason is null or char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  unique (comment_id, user_id)        -- una segnalazione per persona per commento
);
create index on review_reports (user_id);

-- ≥ 3 segnalazioni da persone diverse nascondono il commento. Non si azzerano se l'autore
-- modifica il testo, e l'autore non può cancellare un commento nascosto (policy sotto);
-- torna visibile solo a mano (dashboard → lounge_comments.hidden = false).
create or replace function public.hide_reported_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Blocca la riga del commento: due segnalazioni simultanee non possono
  -- contarsi a vicenda "2" e lasciare il commento visibile. "no key update" e non
  -- "update": il vincolo FK della segnalazione tiene già un "key share" sulla stessa
  -- riga, e "for update" con due inserimenti simultanei andrebbe in deadlock.
  perform 1 from public.lounge_comments where id = new.comment_id for no key update;
  if (select count(distinct r.user_id) from public.review_reports r
      where r.comment_id = new.comment_id) >= 3 then
    update public.lounge_comments set hidden = true
    where id = new.comment_id and not hidden;
  end if;
  return new;
end;
$$;

drop trigger if exists review_reports_hide_comment on review_reports;
create trigger review_reports_hide_comment
  after insert on review_reports
  for each row execute function public.hide_reported_comment();

-- Le funzioni dei trigger non si chiamano dal client (i trigger scattano comunque:
-- il permesso EXECUTE si controlla solo quando si crea il trigger).
revoke execute on function public.handle_new_user_member_profile() from public, anon, authenticated;
revoke execute on function public.hide_reported_comment()   from public, anon, authenticated;
revoke execute on function public.protect_comment_hidden()  from public, anon, authenticated;
revoke execute on function public.set_timestamps()          from public, anon, authenticated;

-- ---------- media pubblica ----------
-- Unico accesso pubblico ai voti. Conta TUTTI i voti, anche di chi ha un commento nascosto
-- (le segnalazioni non toccano i voti). security_invoker = false: gira come proprietario
-- (postgres) e quindi vede tutte le righe anche se lounge_ratings è leggibile solo dall'autore.
create or replace view lounge_rating_stats
with (security_invoker = false) as
  select lounge_key,
         round(avg(rating), 2) as avg_rating,
         count(*)              as rating_count
  from lounge_ratings
  group by lounge_key;

revoke all on lounge_rating_stats from anon, authenticated;
grant select on lounge_rating_stats to anon, authenticated;

-- ---------- permessi di tabella espliciti ----------
-- Non si affida ai privilegi predefiniti di Supabase: ogni ruolo ha solo ciò che usa.
-- Le righe poi le filtra la RLS qui sotto.
revoke all on member_profiles from anon, authenticated;
grant select (user_id, nickname) on member_profiles to anon, authenticated;

revoke all on lounge_ratings from anon, authenticated;
grant select, insert, update, delete on lounge_ratings to authenticated;

revoke all on lounge_comments from anon, authenticated;
grant select on lounge_comments to anon, authenticated;
grant insert, update, delete on lounge_comments to authenticated;

revoke all on review_reports from anon, authenticated;
grant insert on review_reports to authenticated;

-- ---------- RLS ----------
alter table member_profiles  enable row level security;
alter table lounge_ratings   enable row level security;
alter table lounge_comments  enable row level security;
alter table review_reports   enable row level security;

-- member_profiles: pubblico solo il nickname (e user_id per collegarlo). Nessuna scrittura dal client:
-- il profilo lo crea il trigger su auth.users. L'email resta in auth.users, mai esposta.
-- Con i grant per colonna il client deve elencare le colonne (select=user_id,nickname, non *).
create policy "public read" on member_profiles for select using (true);

-- Voti: il singolo voto lo legge e lo scrive solo l'autore (niente elenco pubblico
-- "chi ha votato cosa e quando"); il pubblico vede solo lounge_rating_stats.
create policy "read own rating" on lounge_ratings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "insert own rating" on lounge_ratings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own rating" on lounge_ratings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "delete own rating" on lounge_ratings
  for delete to authenticated using (user_id = (select auth.uid()));

-- Commenti: visibili se non nascosti; l'autore vede sempre il proprio (anche nascosto).
create policy "read visible or own comments" on lounge_comments
  for select using (hidden = false or user_id = (select auth.uid()));
-- Per commentare serve un profilo (nickname): chi è stato creato senza nickname non commenta.
create policy "insert own comment" on lounge_comments
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.member_profiles p where p.user_id = (select auth.uid()))
  );
create policy "update own comment" on lounge_comments
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
-- Un commento nascosto non si cancella dal client: cancellarlo farebbe sparire anche le
-- segnalazioni (cascade) e ripubblicarlo lo renderebbe di nuovo visibile.
-- Lo rimuove solo un moderatore dalla dashboard.
create policy "delete own visible comment" on lounge_comments
  for delete to authenticated using (user_id = (select auth.uid()) and hidden = false);

-- Segnalazioni: solo insert a nome proprio, su un commento che si vede e non è proprio.
-- L'exists gira con la policy di lettura di chi segnala, quindi trova solo commenti
-- visibili (non nascosti): niente segnalazioni su commenti già nascosti né sondaggi via FK.
-- Nessuna lettura, modifica o cancellazione dal client
-- (l'app inserisce senza chiedere la riga indietro: return=minimal).
create policy "insert own report" on review_reports
  for insert to authenticated with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.lounge_comments c
      where c.id = review_reports.comment_id
        and c.user_id <> (select auth.uid())
    )
  );
