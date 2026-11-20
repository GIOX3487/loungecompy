# Feed

Schermata `/feed` (voce in home subito sotto «La mia dashboard»). Tre sezioni, si scorre o si tocca:

- **Per te** — notizie, voti dal vivo e classifica della settimana. In cima ciò che riguarda chi legge: una carta del wallet (etichetta «Nel wallet») o uno scalo seguito («Scalo seguito»). Gli scali seguiti sono gli ultimi cercati più quelli delle lounge preferite: non c'è un elenco a parte.
- **Qui ora** — voti e foto delle ultime 12 ore nello scalo in cui ci si trova. Funziona solo entro 6 km dall'aeroporto (lo stesso raggio del check-in). La posizione si chiede al tocco e non si salva.
- **Classifica** — classifica della settimana sui voti verificati degli ultimi 7 giorni (media, poi numero di voti; la freccia confronta la posizione con i 7 giorni prima), seguita dalla classifica live già esistente.

## Da dove arrivano i dati

| Card | Fonte |
|---|---|
| Allerta accessi, Aperture e chiusure | `data/feed/events.json`, nel repository. Ogni riga ha fonte e data di verifica. |
| Sono qui | tabella `ratings` (voti non nascosti) e `photos` approvate, in sola lettura. Tre forme: «Nome su Lounge» con il commento tra virgolette, «Nome ha messo N aerei a Lounge», «Nome ha pubblicato una foto da Lounge». La foto di chi ha anche votato sta nella card del voto. |
| Classifica della settimana | tabella `ratings`, ultimi 14 giorni, calcolo nell'app (`weeklyRanking`) |
| Consiglio di viaggio | `data/feed/offers.json`. Oggi è vuoto: nessun partner, nessuna card. |

Nessuna tabella o funzione nuova sul database.

## Aggiungere una notizia

Una riga in `data/feed/events.json`. Campi comuni: `id` (unico), `airport` (IATA), `loungeId` (id dell'app), `date` (giorno della verifica), `source`. Poi, per tipo:

- `access` — `change`: `suspended` | `ended` | `confirmed`; `networks`: `priority_pass` | `loungekey` | `dragonpass`; `effectiveFrom` facoltativo
- `price` — `price` `{ amount, currency }`; `stayHours` ed `effectiveFrom` facoltativi
- `status` — `status`: `opened` | `reopened` | `closed` | `temp_closed`; `until` facoltativo
- `hours` — `hours` (testo degli orari)
- `renamed` — `oldName`, `newName`
- `new_airport` — `count` (senza `loungeId`)

Il testo della card si compone dai campi in tutte e sei le lingue: non c'è testo libero da tradurre. `npm test` controlla che ogni riga sia valida, che lounge e scalo esistano e che il numero di lounge dei nuovi scali sia quello vero.

## Card sponsorizzate

Regola fissa nel codice (`buildFeed`): al massimo una ogni cinque card, sempre con l'etichetta «Sponsorizzato» e il nome del partner. Compaiono solo in «Per te», mai nella scheda lounge, nei voti o nella classifica. Un'offerta si mostra solo se ha il testo nella lingua dell'app e un link `https`.
