# Fase 0 — Pilota 5 scali

**Scali:** FCO · MXP · BGY · NAP · FRA
**Obiettivo:** fissare lo schema definitivo, mappare le fonti affidabili, misurare il costo reale per scheda.
**Regola d'oro:** se un dato manca → cella vuota (`NULL`) + nota sulla fonte mancante. Mai stimare un prezzo.

## Output attesi

| # | Output | File |
|---|---|---|
| 1 | Schema definitivo (campi + valori ammessi) | `supabase/migrations/*` aggiornato + sezione "Esito" qui sotto |
| 2 | Fonti affidabili / inaffidabili per scalo | `templates/sources.csv` + tabella "Affidabilità fonti" |
| 3 | Costo reale per scheda (tempo + chiamate LLM) | `templates/cost_log.csv` |

## Procedura per ogni scalo

1. **Struttura** (stadio 1 della pipeline) — una riga in `lounges.csv` per lounge.
   Fonti in ordine di priorità: sito aeroporto → sito operatore → network (Priority Pass, LoungeKey, DragonPass).
   Ogni URL consultato va in `sources.csv` con `fetched_at`.
2. **Accesso** — una riga in `access_rules.csv` per ogni coppia lounge × programma.
   `cost_eur`: `0` = gratis, vuoto = non noto. `source_id` e `verified_at` **obbligatori**.
   Vendita diretta dell'aeroporto (es. NAP, BGY) → `program_id = direct-<iata>` (aggiungere riga in `programs` con `type = direct`).
3. **Dettaglio** (stadio 2) — `amenities.csv`, estratto da foto/recensioni. Annotare il modello usato e i token in `cost_log.csv`.
4. **Link** — `lounge_links.csv`: pagina ufficiale, galleria foto, recensioni di blog, scheda Maps.
   Solo link (+ voto aggregato con attribuzione). **Mai copiare testi di recensioni o foto di terzi**: i fatti utili (doccia sì/no, birra alla spina…) vanno in `amenities.csv` con la fonte.
   Pagina partenze dell'aeroporto in `airports_links.csv` (BGY da compilare: il sito blocca le richieste automatiche).
5. Cronometrare ogni scheda (inizio/fine) in `cost_log.csv`.

## Formato `opening_hours`

```json
{ "mon": [["05:00", "22:00"]], "tue": [["05:00", "22:00"]], "...": [],
  "note": "chiusura anticipata in inverno", "source_id": "<uuid>" }
```
Giorno assente = non noto; array vuoto = chiuso.

## Domande che il pilota deve chiudere

- [ ] `area`/`side` bastano o serve anche il **gate/molo** (es. FCO area E) per il "cosa fare"?
- [ ] Ingressi inclusi/anno (N26 Metal) e prezzo oltre soglia: i campi proposti `included_visits_per_year` e `cost_after_allowance_eur` reggono?
- [ ] HYPE Premium: "accesso incluso" ma ~28-30 € a ingresso → è `cost_eur > 0` sul programma, verificare la fonte ufficiale.
- [ ] Revolut: passaggio DragonPass → LoungeKey — da quando? (`valid_from`/`valid_to`).
- [ ] Prezzi in valute non EUR (scali UK/CH, fase 4): aggiungere `price_currency`?
- [ ] Affidabilità delle pagine network rispetto ai siti aeroporto quando divergono.

## Esito prima raccolta (2026-11-13)

Raccolta automatica con la [specifica di ricerca](research-spec.md); dati in `data/pilot/raw/<IATA>.json`, validati da `npm test`.
Ogni file contiene anche `notes.open_questions` e `notes.blocked`: **sono la lista di lavoro per la verifica umana.**

| Scalo | Lounge | Regole accesso | Con prezzo € | Pagine lette | Note principali |
|---|---|---|---|---|---|
| FCO | 10 | 37 | 10 | ~30 | adr.it ottimo (prezzi per lounge); lounge ITA senza terminal |
| MXP | 7 | 12 | 0 | ~41 | prezzi SEA visibili solo dopo ricerca data/ora (serve browser); Monteverdi forse fuori da Priority Pass |
| BGY | 2 | 5 | 0 | ~25 | sito aeroporto blocca tutto (403): prezzi diretti e pagina partenze da fare a mano |
| NAP | 1 | 1 | 1 (scaduto) | 19 | prezzo 44 € valido "fino al 31/10/2026": va richiesto alla lounge |
| FRA | 19 | 14 | 3 | ~46 | lista Fraport caricata via JavaScript; 13 lounge Lufthansa senza regole |

## Affidabilità fonti

| Fonte | Esito |
|---|---|
| Siti aeroporto (adr.it, aeroportodinapoli.it, frankfurt-airport.com) | **Affidabili** per prezzi e posizione; a volte non aggiornati (NAP) |
| milanairports-shop.com (SEA) | Affidabile per orari/gate, prezzi solo via browser |
| milanbergamoairport.it | **Bloccato** (403) |
| prioritypass.com | Affidabile per appartenenza al network e condizioni (ore max, ospiti); a volte pagine solo JavaScript |
| dragonpass.com | Affidabile per appartenenza al network |
| loungekey.com / airport.mastercard.com | **Non accessibili** (404/403): LoungeKey va verificato a mano |
| Blog/terzi (LoungePair, airportloungelist, Milesopedia) | Solo note, mai prezzi |

## Lezioni per lo schema
- **Validità dei prezzi:** le fonti scrivono "fino al…" → usato `valid_to`; prezzo scaduto = "da verificare" in app.
- **Prezzi "a partire da" e promo** (FCO): servono un flag `price_is_from` e la durata (es. "70 € / 2 ore").
- **Valute non EUR** (Emirates FCO in USD): serve `price_currency`.
- **Priority Pass ≠ gratis per tutti:** dipende dal piano/carta; modellare carta → network → costo per visita.
- **Programmi minori** (Lounge Club, TAV, LoungeMe, HSBC…): decidere se modellarli; ora il wallet mostra solo quelli trovati con regole.
- **Wallet:** voci vaghe come "American Express (carte idonee non specificate)" vanno ripulite prima della beta.

## Prossimi passi (verifica umana)
1. Telefonare/scrivere a NAP Pearl Lounge e BGY per i prezzi attuali.
2. Prezzi SEA MXP dal sito shop con browser.
3. LoungeKey: verificare a mano le lounge dichiarate dagli aeroporti.
4. Rileggere `location_note`: alcune contengono ancora note di ricerca.
5. Ripetere la raccolta tra 30 giorni e misurare quante regole cambiano (costo di manutenzione).

## Esito (da compilare a fine pilota)

- Campi aggiunti / rimossi:
- Valori enum modificati:
- Costo medio per scheda: __ min + __ € LLM
- Go/no-go "cosa fare" (API voli + planimetrie):
