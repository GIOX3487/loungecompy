# Modalità demo

Serve a mostrare l'app a pieno uso (feed con foto e commenti, dashboard piena, wallet con contatori) senza inventare dati nel database vero.

- **Si apre** dalla voce «Prova la demo» in home (sotto il Feed) oppure con `https://lounge-compy.com/?demo=1`. Resta attiva anche riaprendo l'app installata sulla Home; si esce dalla fascia in alto («Esci dalla demo») o con `?demo=0`.
- **Una fascia fissa** su ogni schermata dice «Demo · dati di esempio, non reali». Le immagini sono disegni con l'etichetta DEMO, la card sponsorizzata è intestata a «Partner (esempio)».
- **Niente tocca il server**: in demo l'app non legge voti, foto, visite o preferiti dal database e non scrive nulla (voti, check-in, foto e preferiti sono bloccati). Il wallet vero salvato sul dispositivo non viene letto né modificato.
- **Cosa resta vero**: lounge, regole d'accesso, prezzi e notizie sono gli stessi dati dell'app normale.

I dati di esempio stanno in `src/demo/fixtures.ts`: persone di fantasia, commenti che sono solo opinioni generiche (mai fatti su servizi, orari o prezzi di una lounge vera), date relative ad adesso. `npm test` controlla che lounge, scali e carte citati esistano nei dati e che ogni immagine sia in `public/demo/`.

Fuori dal web (app iOS/Android) la demo non si attiva.
