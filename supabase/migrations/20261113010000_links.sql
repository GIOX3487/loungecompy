-- Link esterni: niente API voli, niente contenuti di terzi copiati.
-- 1) Stato voli/gate: rimandiamo alla pagina partenze ufficiale dell'aeroporto.
-- 2) Recensioni, foto, articoli: solo link (con voto aggregato opzionale), mai testo o immagini copiate.
--    I fatti estratti da queste fonti vanno in `amenities` con il relativo source_id.

alter table airports add column flight_status_url text;

create type lounge_link_type as enum (
  'official',   -- pagina della lounge sul sito aeroporto/operatore
  'photos',     -- galleria foto ufficiale
  'review',     -- recensione editoriale (es. blog travel)
  'maps',       -- scheda Google Maps / simili
  'booking'     -- acquisto diretto dell'ingresso
);

create table lounge_links (
  id            uuid primary key default gen_random_uuid(),
  lounge_id     uuid not null references lounges(id) on delete cascade,
  type          lounge_link_type not null,
  url           text not null,
  publisher     text,            -- es. "Aeroporto di Catania", "The Flight Club", "Google"
  title         text,
  language      char(2),         -- lingua del contenuto linkato (ISO 639-1)
  -- voto aggregato mostrato SOLO con attribuzione al publisher (null = non mostrato)
  rating        numeric(2,1) check (rating is null or rating between 0 and 5),
  rating_count  integer check (rating_count is null or rating_count >= 0),
  checked_at    timestamptz not null default now(),
  unique (lounge_id, url)
);
create index on lounge_links (lounge_id);

alter table lounge_links enable row level security;
create policy "public read" on lounge_links for select using (true);
