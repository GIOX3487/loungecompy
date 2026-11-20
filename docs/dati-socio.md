# Dati lounge del socio: da dove vengono e come aggiornarli

L'elenco delle lounge dell'app (`data/pilot/raw/<IATA>.json`, `data/airports.json`) si allinea al dataset curato dal socio
nel repository `nleone-p4b/loungecompy-web` (`data/lounges.json`, `airports.json`, `meta.json`).
I suoi id lounge (`fco-5`, `lhr-2`, …) sono gli id reali del database: `data/community-lounge-ids.json` li abbina alle chiavi lounge dell'app.

## Cosa aggiorna il task settimanale del socio

Ogni settimana il suo task controlla fino a 25 lounge (le più vecchie per «checked»): esistenza e stato, terminal, area, orari, prezzo e durata, circuiti.
Aggiorna `lounges.json` (campi `price`, `stay`, `hours`, `pos`, `status`, `acc` per circuito, fonti `srcA/srcP/srcS`, data `checked`) e il changelog in `meta.json`;
una volta al mese controlla anche i link «partenze» in `airports.json`. **Il task non tocca questo repository**: l'app resta com'è finché non si rilancia l'import.

## Aggiornare l'app

```bash
git -C <clone del socio> pull          # dati aggiornati
npm run import:socio -- <clone del socio>      # oppure: node scripts/import-socio-data.mjs <cartella> [--report report.json]
npm test && npm run test:import && npx tsc --noEmit
```

Lo script è idempotente: sugli stessi dati non cambia nulla. Stampa un riepilogo (aeroporti/lounge, nuove, campi aggiornati,
corrispondenze ambigue, lounge solo nostre, lounge senza id database, conflitti sugli id); `--report` salva i dettagli in JSON.
Rigenera anche `src/data/pilotData.ts` e scrive `data/pilot/socio-import.json` (data di aggiornamento del dataset importato).
Nuovi aeroporti: servono ICAO e fuso orario in `scripts/artifact-import/airport-metadata.json` (il dataset del socio ha solo le coordinate);
nuove citazioni di fonte (`srcA…`) vanno in `scripts/artifact-import/source-lookup.json` (citazione → tipo e URL), altrimenti l'import si ferma con un errore esplicito.

## Regole dell'import

- **Niente dati inventati.** Un campo ambiguo o mancante diventa `null`; il testo del socio resta in `cost_note` / `conditions`.
  Prezzi non in euro restano nella loro valuta (`cost_eur` = null, importo letto dalla nota); prezzi da rivenditori/blog/recensioni non diventano mai un prezzo esatto.
- **Fonte e data su tutto.** Ogni lounge e ogni regola ha una fonte e `verified_at` = la data «checked» del socio (non quella dell'import).
- **Lounge già nostre**: stessa chiave, link, ospiti e dettagli curati. Se la verifica del socio è più recente dell'ultima nostra
  (`verified_at` della lounge, altrimenti `fetched_on` del file), operatore, area, lato, posizione, orari, stato e prezzo diretto si aggiornano
  e le regole dei circuiti valutati dal socio sostituiscono le vecchie. Una chiusura dichiarata dal socio declassa sempre.
- **Abbinamenti**: prima per id database già mappato, poi per nome/alias. Più candidati = ambiguo: si segnala e il record non viene importato.
- **Lounge solo nostre** (non nel dataset del socio) restano e sono elencate nel riepilogo; non hanno id database finché il socio non le aggiunge.
- **Chiuse**: `closed` / `temp_closed` restano nell'elenco con l'etichetta «Chiusa» / «Chiusa temporaneamente» e l'accesso è sempre 🔴
  (`src/domain/loungeStatus.ts`).

`scripts/import-artifact-pilot.mjs` è l'import del 18/11 (artefatto, 123 lounge); resta come riferimento e per i suoi test, il dato corrente passa da `import-socio-data.mjs`.
Lo snapshot usato dai test è in `scripts/artifact-import/__fixtures__/socio-2026-11-19/`.
