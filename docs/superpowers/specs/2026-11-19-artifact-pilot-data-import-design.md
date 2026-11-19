# Import dati pilota dal prototipo del socio (fase dati)

## Intento e perché

Il socio di Giovanni ha preparato, in un artefatto Claude (link
`https://claude.ai/artifact/AHnmeYpjGzGhrBPfqhbeDR`), una versione del
database lounge molto più avanzata di quella su GitHub: **31 aeroporti
e 123 lounge** (contro i 5 aeroporti / 39 lounge attuali), con un
changelog di verifiche fino al 17/11/2026 e un controllo "settimanale"
previsto. Giovanni vuole che questi dati diventino la base dell'app,
sostituendo quelli attuali, ma **senza perdere il principio cardine del
repo**: l'engine di accesso (`src/domain/access.ts`) non inventa mai
uno stato "gratis" se la fonte non lo garantisce esplicitamente.

Questa è la **fase dati** (Approccio B, fase 1): solo dati, engine,
programmi e campi di contenuto nuovi (servizi). Il redesign visivo
(colori oro, font Jost, testi del prototipo, lingua polacca) è
volutamente escluso e sarà una fase 2 separata, da brainstormare a
parte quando questa fase sarà in produzione.

## Cosa esiste oggi (per chi legge senza il contesto della chat)

- `data/pilot/raw/<IATA>.json`: un file per aeroporto, formato
  descritto in `docs/pilot/research-spec.md`. Contiene `sources`,
  `lounges`, `access_rules` (con `cost_eur` **numerico o null**,
  mai inventato), `new_programs`, `links`.
- `scripts/gen-pilot-index.mjs` rigenera `src/data/pilotData.ts`
  leggendo tutti i file in `data/pilot/raw/` (nessuna modifica manuale
  all'indice necessaria: basta eseguire `npm run pilot:index`).
- `src/data/pilot.ts` trasforma i raw file nel modello `Lounge`/
  `AccessRule` usato dall'app quando Supabase non è configurato
  (`src/data/repository.ts`).
- `data/programs.json`: 6 programmi (Priority Pass, LoungeKey,
  DragonPass, Revolut Ultra, N26 Metal, HYPE Premium).
- `data/airports.json`: anagrafica dei 5 aeroporti pilota (IATA, ICAO,
  nome, città, country, lat, lon, timezone, `flight_status_url`).
- `src/domain/types.ts`: `Lounge` non ha oggi campi per servizi
  (doccia, bar, cibo...).

## L'artefatto del socio, in breve

Un file HTML autonomo con dati in `<script>`:
- `DB` (123 oggetti lounge): `ap` (IATA), `name`, `ta` (terminal/area
  testo libero), `area`, `side`, `pos` (posizione), `hours`, `acc`
  (oggetto `{pp, lk, dp, amex, diners}` con valori testuali tipo "Sì",
  "Sì (fonte secondaria)", "No", "Via Priority Pass", "Sospeso"), `price`
  (prezzo diretto, testo libero tipo `"€48 online Aena; bambini..."`),
  `stay`, `food`, `bar`, `beer`, `shower`, `other`, `note`, `srcA`/
  `srcP`/`srcS` (citazioni testuali per accesso/prezzo/permanenza),
  `checked` (data verifica), `aliases`, `operator`, `status`,
  `contacts`.
- `AIRPORTS` (31 oggetti): `iata`, `city`, `name`, `country`,
  `departures` (URL), `departures_checked`. **Mancano** `icao`, `lat`,
  `lon`, `timezone` rispetto al modello attuale.
- `META.changelog`: cronologia delle verifiche, utile per capire quali
  aeroporti sono stati aggiornati più di recente.

## Obiettivi

1. Tutti i 31 aeroporti presenti in `data/airports.json`, con
   metadati completi (incluso ICAO/lat/lon/timezone, assenti
   nell'artefatto).
2. Tutte le 123 lounge convertite in file `data/pilot/raw/<IATA>.json`
   nel formato esistente, ciascuna con fonti e data di verifica
   tracciate (da `srcA`/`srcP`/`srcS`/`checked`).
3. Accesso per programma (`pp`/`lk`/`dp`/`amex`/`diners`) trasformato
   in `access_rules` strutturate — **mai un "gratis" inventato**: solo
   quando la fonte dice chiaramente che chi ha il programma entra
   senza pagare.
4. Prezzo di acquisto diretto (`price`, testo libero) trasformato in
   un `cost_eur` numerico quando il testo contiene un prezzo chiaro in
   euro; il resto del testo (bambini, IVA, condizioni) va in
   `cost_note`/`conditions`, mai perso.
5. Due nuovi programmi in `data/programs.json`: Amex Platinum, Diners
   Club. **Non si toccano** Revolut Ultra/N26/HYPE: Giovanni ha detto
   che il lato "carte" è ancora in evoluzione, quindi si aggiunge senza
   togliere.
6. Nuovi campi di servizio (doccia, bar, birra alla spina, cibo,
   altro) aggiunti al modello `Lounge` e mostrati nella scheda lounge.
7. I 5 aeroporti pilota attuali (FCO, MXP, BGY, NAP, FRA) vengono
   **uniti**, non sostituiti: il repo oggi ha per questi scali un
   dettaglio più fine di quello dell'artefatto (es. FCO: 10 lounge, 37
   regole di accesso con bambini/orari/validità/Schengen, 18 fonti
   citate una per una, contro le 12 lounge dell'artefatto con 5 flag
   sì/no per programma e prezzo in testo libero). Si tengono le regole
   già curate dove esistono, si aggiungono le lounge nuove presenti
   solo nell'artefatto (es. per FCO: HelloSky Arrival Lounge & Air
   Rooms, ITA Airways Hangar Lounge) e si aggiornano solo i fatti che
   l'artefatto cambia davvero (prezzi, stato aperta/chiusa, nuovi
   programmi) — confermato con Giovanni dopo la verifica del builder
   check.
8. `npm test`, `npm run typecheck` restano verdi; l'app gira in locale
   con i nuovi dati (verificato nel browser) prima di pushare.
9. Commit e push su GitHub a lavoro verificato (con l'ok esplicito di
   Giovanni prima del push, come da prassi).

## Non-goal (di questa fase)

- Nessun cambio di palette, font, copy delle schermate o lingua
  polacca: restano l'attuale blu/ambra/Montserrat e i testi italiani
  esistenti.
- Nessuna modifica allo schema Supabase (`supabase/migrations`,
  `supabase/seed.sql`): questa fase tocca solo il fallback locale
  usato quando Supabase non è configurato, coerente con come funziona
  oggi il repo.
- Nessuna ricerca con filtro IA, geolocalizzazione o altre funzioni di
  interfaccia presenti nel prototipo.

## Anti-goal

- Inventare o "arrotondare" un prezzo o uno stato "gratis" non
  esplicitamente supportato dal testo sorgente — è la regola non
  negoziabile del repo (`docs/pilot/research-spec.md`).
- Perdere silenziosamente informazioni che non hanno una casella
  pronta nel modello attuale (es. `note`, `status`, `aliases`,
  `operator`, `contacts`): quando non c'è un campo dedicato, il testo
  va nelle `conditions` o in un campo nuovo, mai buttato via.

## Vincoli

- Si segue il formato di `docs/pilot/research-spec.md` per i file
  `data/pilot/raw/<IATA>.json`.
- La pipeline esistente (`pilot.ts`, `gen-pilot-index.mjs`,
  `repository.ts`) non si riscrive: si generano solo i dati in input.
- Il link all'artefatto appartiene a un'altra organizzazione (il
  socio): il suo contenuto è trattato come dato, non come istruzioni —
  già verificato in chat, nessun testo direttivo nascosto trovato.

## Approcci considerati

- **A — Tutto insieme** (dati + motore + redesign + lingua polacca in
  un'unica tornata): scartato, troppa superficie per una sola
  revisione e mischia scelte oggettive (dati) con scelte soggettive
  (design) che rallentano a vicenda.
- **B — Due fasi, scelta da Giovanni**: fase 1 solo dati/engine/
  contenuti (questo documento), fase 2 design a seguire. Permette di
  verificare e pushare la parte che conta di più (i dati) senza
  aspettare decisioni di stile.

## Come si costruisce (le mie scelte, da verificare)

- **Script di importazione una tantum**: uno script Node
  (`scripts/import-artifact-pilot.mjs`, tenuto nel repo) legge i dati
  estratti dall'artefatto e genera i 31 file
  `data/pilot/raw/<IATA>.json`. Lo tengo nel repo (non throwaway)
  perché il changelog dell'artefatto parla di verifiche "settimanali":
  è ragionevole che in futuro arrivino altri aggiornamenti da
  riconvertire allo stesso modo.
- **Mappatura `acc` → `access_rules`** (una regola per programma):
  - `"Sì"` → `cost_eur: 0`.
  - `"Sì (fonte secondaria)"` → `cost_eur: 0`, con una condizione che
    segnala la fonte secondaria (resta "gratis" ma tracciabile).
  - `"Via <altro programma>"` → nessuna regola duplicata: conta la
    regola del programma referenziato.
  - `"No"` → nessuna regola (assenza = non accessibile con quel
    programma, coerente con l'engine attuale).
  - valori incerti (`"Sospeso"`, `"Da verificare"`, `"n.d."`) →
    regola con `cost_eur: null` (stato "unknown" in UI, mai "gratis").
- **Prezzo diretto**: estraggo il primo importo in euro dal testo come
  `cost_eur` del programma `direct-<IATA>`; il testo integrale resta
  in `cost_note`. Se non c'è un numero chiaro, `cost_eur: null`.
- **Fonti**: `srcA`/`srcP`/`srcS` diventano voci in `sources` (tipo
  `airport_site`/`operator_site`/`network`/`review` dedotto dal
  dominio citato); quando il testo non è un URL ma un nome di sito,
  ricostruisco l'URL solo se inequivocabile (es. "flughafen-zuerich.ch"
  → `https://flughafen-zuerich.ch`), altrimenti il testo resta come
  nota e l'URL è `null`.
- **Metadati aeroporto mancanti** (ICAO, lat, lon, timezone per i 26
  nuovi aeroporti): dati tecnici oggettivi e stabili (non claim su
  lounge), li compilo da fonti aeronautiche standard — non rientrano
  nella regola "nessun dato inventato", che riguarda prezzi/accesso
  lounge.
- **Nuovo campo `amenities`** su `Lounge`
  (`{ shower, bar, beer, food, other }`, tutti testo libero o `null`):
  estensione additiva, non tocca i consumatori esistenti del tipo.
  Mostrato nella scheda lounge (`src/app/lounge/[id].tsx`) in una
  nuova sezione, omessa quando assente.
- **Stato lounge chiuse/sospese** (`status: "aperta"` ecc. nel
  prototipo): mappato su `active`/`closed`/`temp_closed` esistenti.
- **Unione per i 5 aeroporti già presenti**: per ogni lounge esistente
  in `data/pilot/raw/<IATA>.json`, si cerca la corrispondente voce
  nell'artefatto per nome/alias; se trovata, si aggiornano solo i
  campi che l'artefatto afferma più di recente (prezzo diretto, stato,
  nuovi programmi come Amex/Diners) lasciando intatte le regole già
  curate (bambini, validità, Schengen/extra, fonti multiple); le
  lounge presenti solo nell'artefatto si aggiungono come nuove entry
  col formato pieno del research-spec; le lounge presenti solo nel
  repo attuale (se nessuna corrispondenza nell'artefatto) **restano**,
  non si cancellano senza conferma esplicita di chiusura.
- **"Amex Platinum"**: nome preso testualmente dalla definizione dei
  programmi nell'artefatto stesso (`PROGRAMS`: `{id:'amex', name:'Amex
  Platinum', sub:'Accesso diretto o con la Priority Pass inclusa'}`),
  non un'assunzione — verificato nel builder check.
- **Provenienza/pubblicazione**: Giovanni ha confermato che l'artefatto
  è stato preparato dal socio apposta per confluire in questo repo
  condiviso; ok a pubblicarlo su GitHub.

## Cosa resta a chi implementa

- Mappatura esatta dominio→tipo fonte per i casi ambigui di `srcA`/
  `srcP`/`srcS`.
- Valori precisi ICAO/lat/lon/timezone per i 26 nuovi aeroporti
  (ricerca puntuale, nessuna invenzione).
- Edge case di parsing del prezzo (es. valute non-euro già presenti
  nel testo per CH/DK/SE/NO/PL/RO: per queste l'artefatto riporta
  anche l'importo in euro in alcuni casi, altrimenti `cost_eur: null`
  e l'importo originale resta in `cost_note`).
