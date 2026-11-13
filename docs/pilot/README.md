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

## Affidabilità fonti (da compilare)

| Scalo | Affidabili | Inaffidabili / obsolete | Note |
|---|---|---|---|
| FCO | | | |
| MXP | | | |
| BGY | | | |
| NAP | | | |
| FRA | | | |

## Esito (da compilare a fine pilota)

- Campi aggiunti / rimossi:
- Valori enum modificati:
- Costo medio per scheda: __ min + __ € LLM
- Go/no-go "cosa fare" (API voli + planimetrie):
