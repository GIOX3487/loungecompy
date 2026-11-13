-- Seed di riferimento: solo dati anagrafici fattuali (aeroporti pilota + programmi citati nel brief).
-- Nessuna lounge, prezzo o regola di accesso: quelli entrano solo dal pilota, con fonte e verified_at.
-- Tenere allineato con data/airports.json e data/programs.json (usati dall'app senza backend).

insert into airports (iata, icao, name, city, country, lat, lon, timezone) values
  ('FCO', 'LIRF', 'Roma Fiumicino "Leonardo da Vinci"', 'Roma',      'IT', 41.8003, 12.2389, 'Europe/Rome'),
  ('MXP', 'LIMC', 'Milano Malpensa',                     'Milano',    'IT', 45.6306,  8.7281, 'Europe/Rome'),
  ('BGY', 'LIME', 'Milano Bergamo "Il Caravaggio"',      'Bergamo',   'IT', 45.6739,  9.7042, 'Europe/Rome'),
  ('NAP', 'LIRN', 'Napoli Capodichino',                  'Napoli',    'IT', 40.8860, 14.2908, 'Europe/Rome'),
  ('FRA', 'EDDF', 'Frankfurt am Main',                   'Frankfurt', 'DE', 50.0333,  8.5706, 'Europe/Berlin')
on conflict (iata) do nothing;

-- network NULL = rete di appoggio da verificare nel pilota
insert into programs (id, type, name, issuer, network) values
  ('priority-pass', 'network',      'Priority Pass', 'Collinson',  'priority_pass'),
  ('loungekey',     'network',      'LoungeKey',     'Collinson',  'loungekey'),
  ('dragonpass',    'network',      'DragonPass',    'DragonPass', 'dragonpass'),
  ('revolut-ultra', 'bank_account', 'Revolut Ultra', 'Revolut',    null),
  ('n26-metal',     'bank_account', 'N26 Metal',     'N26',        null),
  ('hype-premium',  'bank_account', 'HYPE Premium',  'HYPE',       null)
on conflict (id) do nothing;

-- Pagine partenze ufficiali (verificate 2026-11-13). BGY: da compilare nel pilota (il sito blocca le richieste automatiche).
update airports set flight_status_url = 'https://www.adr.it/pax-fco-voli-in-tempo-reale' where iata = 'FCO';
update airports set flight_status_url = 'https://www.milanomalpensa-airport.com/it/voli/partenze' where iata = 'MXP';
update airports set flight_status_url = 'https://www.aeroportodinapoli.it/it/partenze' where iata = 'NAP';
update airports set flight_status_url = 'https://www.frankfurt-airport.com/en/flights-and-transfer/departures.html' where iata = 'FRA';
