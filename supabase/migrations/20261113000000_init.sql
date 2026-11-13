-- LoungeCompy — schema iniziale (Fase 0, da validare col pilota su FCO/MXP/BGY/NAP/FRA)
-- Principio: ogni dato di accesso e prezzo ha fonte e data di verifica.
-- Convenzione: NULL = dato non noto / non verificato. Mai inventare un valore.

create extension if not exists "pgcrypto";

-- ---------- enum ----------
create type lounge_area     as enum ('schengen', 'non_schengen', 'mixed');
create type lounge_side     as enum ('airside', 'landside');
create type lounge_status   as enum ('active', 'closed', 'temp_closed');
create type program_type    as enum ('card', 'bank_account', 'network', 'airline_status', 'direct');
create type program_network as enum ('priority_pass', 'loungekey', 'dragonpass', 'own', 'none');
create type source_type     as enum ('airport_site', 'operator_site', 'network', 'review', 'photo', 'blog');
create type occupancy_level as enum ('empty', 'normal', 'full');
create type food_level      as enum ('none', 'snacks', 'light', 'full');
create type quality_level   as enum ('poor', 'ok', 'good');
create type coffee_level    as enum ('none', 'machine', 'barista');

-- ---------- fonti ----------
create table sources (
  id          uuid primary key default gen_random_uuid(),
  type        source_type not null,
  url         text not null,
  fetched_at  timestamptz not null,
  note        text
);

-- ---------- aeroporti ----------
create table airports (
  iata      char(3) primary key,
  icao      char(4) not null unique,
  name      text not null,
  city      text not null,
  country   char(2) not null,            -- ISO 3166-1 alpha-2
  lat       double precision not null,
  lon       double precision not null,
  timezone  text not null                -- IANA, es. Europe/Rome
);

create table terminals (
  id            uuid primary key default gen_random_uuid(),
  airport_iata  char(3) not null references airports(iata) on delete cascade,
  code          text not null,           -- es. "T1", "T3"
  name          text,
  unique (airport_iata, code)
);

-- ---------- lounge ----------
create table lounges (
  id                uuid primary key default gen_random_uuid(),
  airport_iata      char(3) not null references airports(iata) on delete cascade,
  terminal_id       uuid references terminals(id) on delete set null,
  name              text not null,
  operator          text,
  area              lounge_area,
  side              lounge_side,
  location_note     text,
  opening_hours     jsonb,               -- vedi docs/pilot/README.md per il formato
  capacity_note     text,
  photos            text[] not null default '{}',
  status            lounge_status not null default 'active',
  last_verified_at  timestamptz,
  source_id         uuid references sources(id)
);
create index on lounges (airport_iata);

-- ---------- programmi (carte, conti, network, status, vendita diretta) ----------
create table programs (
  id       text primary key,             -- slug stabile, es. "revolut-ultra"
  type     program_type not null,
  name     text not null,
  issuer   text,
  network  program_network               -- NULL = da verificare
);

-- ---------- regole di accesso (cuore del motore) ----------
create table access_rules (
  id                        uuid primary key default gen_random_uuid(),
  lounge_id                 uuid not null references lounges(id) on delete cascade,
  program_id                text not null references programs(id) on delete cascade,
  cost_eur                  numeric(8,2) check (cost_eur is null or cost_eur >= 0), -- 0 = gratis, NULL = non noto
  cost_note                 text,
  -- [PROPOSTA pilota] ingressi inclusi/anno (es. N26 Metal = 1); NULL = illimitati o non applicabile
  included_visits_per_year  integer check (included_visits_per_year is null or included_visits_per_year >= 0),
  -- [PROPOSTA pilota] prezzo dopo aver esaurito gli ingressi inclusi
  cost_after_allowance_eur  numeric(8,2),
  guests_allowed            integer,     -- NULL = non noto
  guest_cost_eur            numeric(8,2),
  conditions                text[] not null default '{}',
  valid_from                date,
  valid_to                  date,
  source_id                 uuid not null references sources(id),
  verified_at               timestamptz not null
);
create index on access_rules (lounge_id);
create index on access_rules (program_id);

-- ---------- servizi (estratti da foto/recensioni) ----------
create table amenities (
  lounge_id       uuid primary key references lounges(id) on delete cascade,
  food_level      food_level,
  hot_food        boolean,
  sushi           boolean,
  pizza_snacks    boolean,
  bar_cocktails   boolean,
  draft_beer      boolean,
  wine            boolean,
  coffee_quality  coffee_level,
  showers         boolean,
  sleep_pods      boolean,
  quiet_zone      boolean,
  work_desks      boolean,
  power_per_seat  boolean,
  wifi_quality    quality_level,
  kids_area       boolean,
  view_runway     boolean,
  source_ids      uuid[] not null default '{}',
  extracted_at    timestamptz,
  verified_at     timestamptz
);

-- ---------- affollamento (micro-contributi) ----------
create table occupancy_reports (
  id             uuid primary key default gen_random_uuid(),
  lounge_id      uuid not null references lounges(id) on delete cascade,
  user_id        uuid not null references auth.users(id) on delete cascade default auth.uid(),
  level          occupancy_level not null,
  queue_minutes  integer check (queue_minutes is null or queue_minutes between 0 and 240),
  created_at     timestamptz not null default now()
);
create index on occupancy_reports (lounge_id, created_at desc);

-- ---------- RLS ----------
alter table sources            enable row level security;
alter table airports           enable row level security;
alter table terminals          enable row level security;
alter table lounges            enable row level security;
alter table programs           enable row level security;
alter table access_rules       enable row level security;
alter table amenities          enable row level security;
alter table occupancy_reports  enable row level security;

-- Directory pubblica in sola lettura; scritture solo da service role (pipeline).
create policy "public read" on sources      for select using (true);
create policy "public read" on airports     for select using (true);
create policy "public read" on terminals    for select using (true);
create policy "public read" on lounges      for select using (true);
create policy "public read" on programs     for select using (true);
create policy "public read" on access_rules for select using (true);
create policy "public read" on amenities    for select using (true);

-- Affollamento: ogni utente inserisce e vede solo i propri report grezzi.
create policy "insert own report" on occupancy_reports
  for insert to authenticated with check (user_id = auth.uid());
create policy "read own reports" on occupancy_reports
  for select to authenticated using (user_id = auth.uid());

-- "Chi contribuisce vede il dato live degli altri":
-- l'aggregato è visibile solo a chi ha inviato almeno un report nelle ultime 24h.
create or replace function live_occupancy(p_lounge_id uuid)
returns table (level occupancy_level, reports bigint, median_queue_minutes numeric)
language sql
security definer
set search_path = public
stable
as $$
  select r.level, count(*), percentile_cont(0.5) within group (order by r.queue_minutes)
  from occupancy_reports r
  where r.lounge_id = p_lounge_id
    and r.created_at > now() - interval '90 minutes'
    and exists (
      select 1 from occupancy_reports mine
      where mine.user_id = auth.uid()
        and mine.created_at > now() - interval '24 hours'
    )
  group by r.level;
$$;
revoke all on function live_occupancy(uuid) from public;
grant execute on function live_occupancy(uuid) to authenticated;
