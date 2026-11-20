# Community: come attivarla (progetto Supabase esistente)

La community (account, check-in, voti e commenti) usa il progetto Supabase LoungeCompy che esiste già. **Non si crea nulla e non si modifica nulla nel database**: l'app parla solo con ciò che c'è. Senza questi passi l'app funziona lo stesso e nella scheda lounge mostra "La community non è ancora attiva su questa installazione".

## 1. Collegare l'app al progetto

1. Apri il progetto LoungeCompy su supabase.com → **Project Settings → API**.
2. Copia **Project URL** e la chiave **anon / public**.
3. Nella cartella del progetto crea il file `.env` (è già ignorato da git, non finisce mai nel repository):

```
EXPO_PUBLIC_SUPABASE_URL=https://<il-tuo-progetto>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<chiave anon>
```

Usa **solo** la chiave anon/public. Mai la `service_role`: darebbe pieno accesso al database.

4. Riavvia l'app (`npx expo start`).

## 2. Accesso con codice via e-mail

L'app non usa password né link: si accede e ci si registra **solo con il codice** che arriva per e-mail.

1. Nella scheda **Accedi** si scrive l'e-mail; nella scheda **Registrati** l'e-mail e il nome pubblico (3–20 caratteri: lettere, numeri, `.`, `_`, `-`). Poi «Invia il codice».
2. Arriva un'e-mail con il codice (template del progetto: «Confirm sign up» per chi si registra, «Magic link or OTP» per chi accede). Il codice **vale un'ora**.
3. Si scrive il codice nell'app e si è collegati. «Invia di nuovo il codice» è disponibile dopo 60 secondi.

Per l'app **non c'è niente da configurare** in Authentication → URL Configuration (né Redirect URLs né Site URL) e non serve toccare **Confirm email**: l'app non apre link di ritorno e non legge mai token dall'indirizzo (`detectSessionInUrl: false`). «Accedi» non crea mai un utente: un indirizzo sconosciuto riceve la stessa risposta neutra («Se l'indirizzo è registrato, ti abbiamo mandato un codice»), così il modulo non rivela chi è registrato.

Da verificare su Supabase (sola lettura), checklist:

- [ ] **Allow new users to sign up** deve essere **attivo** (Authentication → Sign In / Providers): senza, «Registrati» non crea nessun utente.
- [ ] **Email OTP Length**: consigliato **8** cifre (l'app accetta da 6 a 10).
- [ ] **Email OTP Expiration**: consigliata breve, per esempio **10 minuti** (l'app dice «entro un'ora» solo se resta il valore predefinito: aggiornare il testo se si cambia).
- [ ] **Rate Limits → Token verifications**: limite dei tentativi di verifica del codice, per frenare chi prova i codici a caso.
- [ ] **Authentication → Rate Limits** e **SMTP Settings**: vedi sotto.

**Authentication → Rate Limits** (quante e-mail all'ora il progetto può inviare) e **Authentication → SMTP Settings**. Con il server e-mail predefinito di Supabase il limite è molto basso e i codici possono non arrivare durante le prove: per l'uso reale serve un SMTP proprio.

## 3. Diventare admin per provare i check-in ovunque

Il check-in normale funziona solo entro 6 km dall'aeroporto. Gli admin possono farlo da qualsiasi posto **se lo decide il server**: l'app non ha nessuna scorciatoia e invia sempre la posizione del dispositivo (senza posizione non si fa né check-in né voto, nemmeno da admin).

1. Su Supabase apri **Table Editor → `admin_invites`**.
2. Inserisci una riga con l'email di chi deve provare, **prima** che quella persona si registri nell'app.
3. La persona si registra nell'app e scrive il codice ricevuto: il suo ruolo diventa `admin` automaticamente.

Se si è già registrata prima dell'inserimento, la riga non ha effetto.

## 4. Come funzionano i voti

Chi è collegato vede **subito il modulo di voto** (aerei, commento facoltativo di **massimo 280 caratteri**, un voto per persona per lounge, modificabile e cancellabile). Voti e commenti sono **pubblici con il nome visibile**.

**«Pubblica» in un solo tocco.** Se l'utente non ha ancora un check-in su quella lounge (`my_checkins(p_lounge)` = 0) il modulo chiede anche l'affollamento (vuota / normale / piena) e «Pubblica» fa, in ordine:

1. «Verifico la posizione…»: permesso di posizione (chiesto solo qui, al tocco) e lettura della posizione;
2. `do_checkin` con **le coordinate del dispositivo**: decide il **server** (entro **6 km** dall'aeroporto, **uno ogni 2 ore** per lounge; la posizione non viene salvata);
3. «Invio…»: salvataggio del voto (`ratings`, la cui RLS richiede un check-in dello stesso utente).

**Regola, senza scorciatoie lato app:** un voto si pubblica solo dopo un check-in riuscito sulla lounge. Le coordinate vanno **sempre** a `do_checkin` e l'app non ha eccezioni per nessuno (admin compresi: se il server li lascia entrare ovunque, lo decide lui). Con la posizione negata o non leggibile **si blocca la pubblicazione** con un messaggio chiaro. Se il check-in c'è già, «Pubblica» salta i passi 1–2.

Esiti e messaggi (codici fissi, mai il testo del server):

| Situazione | Messaggio | Cosa succede |
|---|---|---|
| Posizione negata / non leggibile | «Serve il permesso di posizione…» / «Non riesco a leggere la tua posizione…» | niente check-in né voto; il testo resta nel modulo |
| Troppo lontano | «Sei a N km dallo scalo: il check-in funziona entro 6 km» | niente voto |
| Check-in già fatto nelle ultime 2 ore (duplicato) | nessuno | vale come riuscito, si salva il voto |
| Rete / errore nel check-in | «Connessione assente…» / «Qualcosa non ha funzionato…» | niente voto |
| Check-in riuscito ma voto non salvato | «Check-in fatto, ma il voto non è stato salvato. Riprova: il check-in non sarà ripetuto.» | il tentativo successivo salta il check-in e rinvia solo il voto |

Il «Sono in lounge» **senza voto** resta disponibile (pulsante sotto il modulo). Logica pura e testata in `src/domain/publishFlow.ts`; gli aerei restano a tocco (nessun cursore trascinabile). **Non verificato dal vivo** (serve un accesso e la posizione vera): l'intero flusso contro il backend reale.

## 5. Moderazione

Dalla dashboard Supabase:

1. **Table Editor → `reports`**: guarda le righe con `status = open`. Per un voto, `target_ref` è `<user_id>|<id lounge del database>`.
2. Per nascondere un voto, apri **`ratings`**, trova la riga e imposta `hidden = true`. L'autore lo vede ancora, con l'etichetta "in revisione".
3. Segna la segnalazione come `resolved` o `dismissed`.

Non c'è nascondimento automatico.

## 6. Lounge senza community

16 lounge dell'app non hanno controparte nel database e mostrano "Non ancora disponibile per questa lounge": le lounge Lufthansa di Francoforte (FRA), Air France/KLM e Primeclass di Francoforte, e la Lufthansa di Malpensa (MXP). Le altre 123 sono abbinate (mappa in `data/community-lounge-ids.json`).

## Da riferire al proprietario del backend

Non li abbiamo toccati; sono osservazioni sul progetto esistente:

1. **`profiles` è leggibile da chiunque abbia la chiave pubblica, ruolo incluso**: si vedono i nomi degli admin.
2. **Il nome pubblico predefinito è la parte prima della `@` dell'email**, quindi può rivelare parte dell'email. L'app passa sempre un nome scelto dall'utente.
3. **Le righe di `ratings` mostrano `user_id`**: con i nomi pubblici si può ricostruire chi ha votato cosa e quando.
4. **Il check-in si fida delle coordinate inviate dal telefono**: chi falsifica la posizione può votare senza essere in aeroporto.
5. **La policy di UPDATE su `profiles` («aggiorna solo il proprio») potrebbe permettere a un utente di cambiare il proprio `role`** (per esempio `update profiles set role = 'admin' where id = <me>`), diventando admin. Da verificare e, se serve, limitare le colonne aggiornabili (permesso di colonna solo su `display_name`/`avatar_url`, oppure un trigger che rifiuta i cambi di `role`). Verificare anche che l'autore non possa impostare `hidden` sui propri voti.
6. **I `WITH CHECK` di `ratings` e `reports` dovrebbero fissare `user_id = auth.uid()`**. Le colonne `ratings.user_id` e `reports.user_id` hanno già come valore predefinito `auth.uid()` (l'app non invia `user_id`), ma un controllo esplicito impedisce di scrivere a nome di altri.
7. **`reports` non ha né vincolo di unicità né limite di frequenza**: la stessa persona può segnalare lo stesso voto all'infinito. Consigliati un vincolo unico su `(user_id, target_type, target_ref)` e un limite di segnalazioni per utente.
8. **Non esiste una funzione per eliminare l'account**. È **obbligatoria prima della pubblicazione sull'App Store** (linea guida 5.1.1(v): chi può creare un account deve poterlo eliminare dall'app) ed è richiesta dal GDPR (diritto alla cancellazione). Vedi «Eliminazione dell'account» qui sotto: la migrazione pronta è `docs/backend/delete-my-account.sql`.
9. **Squatting del nome pubblico**: «Registrati» accetta qualunque indirizzo e-mail e il nome pubblico non è univoco, quindi si può registrare l'e-mail di un'altra persona (o scegliere il nome di un altro) per occupare un nome. Mitigazione consigliata: codici a **8 cifre** e scadenza breve, più il limite sulle verifiche.
10. **I vecchi file `supabase/migrations/20261113*` e `supabase/seed.sql` nel repository non sono usati e non vanno applicati al progetto condiviso** (niente `supabase db push` / `db reset` verso questo progetto): descrivono un database diverso da quello esistente.

## 7. Eliminazione dell'account

L'app ha «Elimina account» (schermata Account, da collegati) che chiama la funzione `public.delete_my_account()` sul server. La funzione **non esiste ancora** sul progetto: è pronta in `docs/backend/delete-my-account.sql`, da **revisionare e applicare a cura del proprietario del backend** (noi non modifichiamo il progetto condiviso). Elimina i voti, i check-in, le segnalazioni, le foto, i preferiti, il wallet sincronizzato (`user_wallet`), i voli e le iscrizioni push dell'utente, rende anonimi gli eventi (`events.user_id` = null), poi il profilo e l'utente di autenticazione. I **file** nel bucket `lounge-photos` non si cancellano da SQL: prima di chiamare la funzione l'app elimina i file della cartella `<user-id>/` del bucket e le proprie righe di `photos`, `favorites` e `user_wallet` (best effort: un errore in questi passi non blocca l'eliminazione; se la funzione stessa fallisce, l'utente vede l'errore e l'account resta). La migrazione non è applicata da noi.

**Va applicata prima della pubblicazione sugli store** (App Store 5.1.1(v), GDPR). Finché manca, l'app risponde «Funzione non ancora attiva sul server.» e non elimina nulla.

Prova manuale (dopo l'applicazione, su un utente di prova):
1. Registrati con un'e-mail di prova, fai un check-in e un voto con commento.
2. Account → **Elimina account** → conferma. L'app torna alla vista «ospite».
3. Su Supabase verifica che sparisca la riga in `auth.users`, `profiles`, `ratings`, `checkins`, `reports` per quell'utente.
4. Prova «Accedi» con la stessa e-mail: non deve più entrare (risposta neutra) e il vecchio nome non compare più nei voti.
5. Senza la funzione applicata: il pulsante deve mostrare «Funzione non ancora attiva sul server.» e l'utente restare collegato.

## 8. Pannello admin

Su web è raggiungibile a `/admin`; nell'app si apre da **Account → Pannello admin** (il pulsante compare solo agli admin). Ricrea il pannello del vecchio sito (che stava in `index.html` sotto `#admin`) sul backend esistente: **nessuna modifica al database**, solo chiamate alle funzioni `admin_*` già presenti.

**Sicurezza.** L'autorizzazione è del server: ogni funzione `admin_*` e ogni policy RLS controllano `is_admin()`. Il controllo nell'app (`isAdmin`) è solo UX: chi non è admin, o non ha fatto l'accesso, vede una schermata fissa «Non autorizzato» e non parte nessuna chiamata.

**Sezioni** (funzione usata):
- Panoramica: `admin_overview`, `admin_stats`.
- Segnalazioni: `admin_reports`; chiusura con `admin_resolve_report(p_id, p_action)` con azioni `hide_rating` (nasconde il commento), `delete_photo`, `dismiss`. Sempre dietro un foglio di conferma. Non c'è «mostra di nuovo» per un commento nascosto: il vecchio pannello non lo aveva.
- Foto da moderare: `admin_pending_photos`, `admin_moderate_photo(p_id, p_approve)`. Anteprima dal bucket pubblico `lounge-photos`; se la foto è rifiutata o eliminata l'app toglie anche il file dal bucket (best effort, come il vecchio sito).
- Utenti: `admin_users(p_limit)`.
- Admin: `admin_list_admins`, `admin_set_role(p_email, p_role)` per invitare o rimuovere (con convalida dell'e-mail e conferma). Non si può cambiare il proprio ruolo (lo rifiuta il server).
- Registro: `admin_recent_log(p_limit)`.
- Report (B2B): vedi la sezione 16.
- Lounge: si sceglie una lounge del database e si modificano **solo** prezzo, permanenza, orari, posizione, stato, nota e le tre fonti, con `admin_update_lounge(p_id, p_patch)`; la patch contiene solo i campi cambiati. Nome, terminal e accessi per rete, che il vecchio pannello permetteva, per ora non si toccano da qui. La data di verifica (`checked`) la imposta il server al salvataggio.

**Come si crea un admin.** Mai dall'interfaccia dell'app, a parte un admin già esistente. Il primo si crea nel database: una riga in `admin_invites` con l'e-mail (minuscola) e poi la registrazione con quell'e-mail (il trigger `handle_new_user` crea il profilo con `role = 'admin'`); se l'utente esiste già, si imposta `profiles.role = 'admin'`. Un admin esistente può poi invitare altri dalla sezione «Admin».

**Da fare in una fase successiva:** «Importa dati» (`admin_import_lounges`, che il vecchio pannello usava per portare nel database il JSON settimanale delle lounge) non è stato ricreato.

**Pubblicazione del sito.** Il vecchio sito aveva `admin/index.html` che rimandava a `/#admin`: nella pubblicazione va **rimosso**, così `/admin` cade sulla pagina dell'app (404.html → SPA).

## 9. Pagine legali

Privacy e Termini sono le pagine già pubblicate dal sito: `https://lounge-compy.com/privacy.html` e `https://lounge-compy.com/termini.html` (italiano e inglese nella stessa pagina; non esistono varianti per lingua, verificato). Gli indirizzi stanno in un'unica costante, `src/lib/legalLinks.ts`. I link «Privacy» e «Termini» compaiono nella schermata Account (collegato e ospite) e, nel modulo «Registrati», sotto la riga «Registrandoti accetti…»; si aprono con `Linking.openURL` (su web in una nuova scheda).

## 10. Forma di cortesia (Tu/Lei)

- Solo per italiano, spagnolo, tedesco e francese (tu/Lei, tú/usted, du/Sie, tu/vous); inglese e polacco la ignorano.
- Predefinito: **francese formale (vous)**, le altre lingue informali (come erano scritte). La scelta si fa nel pannello della lingua (pulsante «IT» in alto), sotto l'elenco delle lingue, ed è salvata **solo su questo dispositivo** (`lc.formality.v1`, una scelta per lingua).
- Nei file `src/i18n/locales/*.json` la chiave `x` è la forma **informale** e `x_formal` la variante formale (convenzione del contesto di i18next; plurali `x_formal_one`). Solo le frasi che si rivolgono direttamente all'utente hanno la variante, e **in it/es/de/fr le hanno tutte**: dove una lingua è già neutra la variante formale è uguale alla base. I test (`src/domain/formality.test.ts`) verificano parità tra le quattro lingue, assenza di varianti orfane o in en/pl, stessi segnaposto e francese formale di default.
- Deviazione dichiarata: invece di passare `context` a ogni `t()`, `applyFormality` ricostruisce il bundle della lingua (le varianti prendono il posto delle chiavi base) e lo ricarica al cambio di scelta: nessun punto d'uso deve cambiare. Per aggiungere una frase rivolta all'utente: scrivere la base informale e, in tutte e quattro le lingue, la `_formal`.

## 11. Sincronizzazione del wallet con l'account

Usa la tabella esistente `public.user_wallet` (`user_id` con predefinito `auth.uid()`, `items text[]`, `updated_at`; RLS «il mio wallet»: solo la propria riga). **Non si crea né modifica nulla nel database.** La riga sparisce con l'account: l'app la cancella prima dell'eliminazione e `delete_my_account` la cancella comunque (vedi «Eliminazione dell'account»).

**Privacy.**
- **Ospite: il wallet resta solo sul dispositivo e non viene mai inviato** (nessuna chiamata a `user_wallet`, nemmeno in lettura).
- Per chi è collegato la sincronizzazione è un **interruttore facoltativo, spento di default** (Account → «Sincronizza il wallet con l'account»), con la nota «Spenta: il wallet resta solo su questo dispositivo…». La scelta è per account e per dispositivo (`lc.walletSync.v1`); non si attiva da sola dopo l'accesso.
- Si sincronizzano **solo gli id dei programmi** scelti (`items`). **Carte personalizzate («Altra carta»), contatori degli ingressi usati e «Il mio circuito» restano solo locali**: non rientrano pulitamente in `items text[]` (le carte personalizzate hanno id locali e parametri propri), quindi non vengono inviati. Nella schermata Wallet, con la sincronizzazione attiva, la nota dice che carte sincronizzate e contatori/altre carte locali sono cose distinte.

**Regola di unione** (`src/domain/walletSync.ts`, testata): all'attivazione e a ogni riavvio con l'interruttore acceso si legge la riga e si decide con `lastSyncAt` (ultima sincronizzazione riuscita di questo dispositivo) e l'ultima modifica locale (`lc.walletChangedAt.v1`):

| Situazione | Risultato |
|---|---|
| nessuna riga sul server | vale il locale, si crea la riga |
| mai sincronizzato su questo dispositivo | **unione** degli id (non si perde nulla) |
| cambiato solo il server dopo `lastSyncAt` | vince il server (arrivano anche le rimozioni) |
| cambiato solo il locale | vince il locale (partono anche le rimozioni) |
| cambiati entrambi | **unione** |

Le modifiche successive partono con attesa di 0,8 s (debounce) con `upsert` su `user_id`; ogni giro rilegge il server, quindi un'altra sessione non viene sovrascritta alla cieca. Limite noto: il confronto usa gli orari dei dispositivi, che si assumono ragionevolmente allineati. Id sconosciuti all'app (per esempio scritti dal vecchio sito) si conservano e si ignorano nel calcolo.

**Uscita, spegnimento, eliminazione.** Uscendo dall'account la copia locale resta e la sincronizzazione si ferma (anche se un altro account usa lo stesso dispositivo: l'interruttore vale per l'account che l'ha acceso). Spegnendo l'interruttore la sincronizzazione si ferma subito e un foglio di conferma propone «Elimina la copia» sull'account o «Tieni la copia»; il wallet sul dispositivo non si tocca mai.

**Errori:** solo codici fissi → messaggi tradotti (`walletSync.error.network|generic|unavailable`), mai il testo del server. Senza backend configurato (`.env`) l'interruttore non compare e non parte nessuna chiamata. Se l'attivazione fallisce l'interruttore resta spento e il wallet locale è intatto.

**Non verificato dal vivo** (serve un account): lettura/scrittura reali di `user_wallet`, la cancellazione della copia e il comportamento fra due dispositivi.

## 12. Foto con moderazione

Usa la tabella `photos` e il bucket pubblico `lounge-photos` del backend esistente (nessuna modifica al database).

**Chi può.** Solo chi è collegato **e** ha un check-in su quella lounge (lo esige la RLS di `photos`: l'inserimento richiede una riga in `checkins` dello stesso utente), **al massimo 10 foto al giorno**. Gli ospiti vedono la galleria in sola lettura e un invito ad accedere; chi non ha il check-in vede «serve prima un check-in».

**Flusso.**
1. «Aggiungi una foto»: galleria su iOS/Android (`expo-image-picker`), selettore file sul web.
2. **Tipo**: ammessi JPEG, PNG, WebP (dal tipo MIME, o dall'estensione se manca); altro → «Formato non supportato».
3. **Ridimensionamento e compressione** sul dispositivo (`expo-image-manipulator`): lato lungo massimo **1600 px**, JPEG qualità **0,8**; se pesa più di 1,5 MB si ritenta con 0,65 e poi 0,5; dopo l'ultimo tentativo il tetto è 3 MB (limite del bucket), oltre → «troppo pesante».
4. **Privacy, EXIF e GPS**: la foto è **ricodificata da zero** (bitmap → nuovo JPEG), quindi i metadati dell'originale (EXIF, posizione GPS, modello del telefono) non finiscono nel file caricato; il picker non li richiede (`exif: false`). Su iOS i file HEIC vengono convertiti dal sistema in JPEG compatibile prima.
5. **Caricamento** in `lounge-photos/<user_id>/<id lounge del database>-<millisecondi>.jpg` (stessa convenzione del vecchio sito; la policy del bucket permette di scrivere solo nella propria cartella e solo `image/jpeg`, 3 MB), poi `insert` in `photos` con `lounge_id` e `path`: `approved` resta `false` (valore predefinito, e la RLS lo esige). Se l'inserimento fallisce (check-in mancante o limite giornaliero) il file appena caricato viene tolto dal bucket.
6. **Moderazione**: la foto resta invisibile agli altri finché un admin non la approva (pannello admin → «Foto da moderare», `admin_moderate_photo`; se rifiutata il file viene tolto dal bucket). L'autore la vede subito con l'etichetta «In attesa di approvazione».
7. **Eliminare**: l'autore può eliminare le proprie foto (riga con RLS «cancello le mie foto», poi file nel proprio percorso, controllato prima di chiamare il bucket).

Errori (codici fissi, mai il testo del server): formato, troppo pesante, «non caricata: serve un check-in in questa lounge e il limite è di 10 foto al giorno» (RLS 42501 / 401 / 403: l'app non distingue i due casi), rete, generico.

**Segnalare una foto.** Non è possibile dall'app: `reports` accetta `target_type = 'photo'` ma il backend non ha una tabella/funzione pensata per gli utenti che permetta di ritrovare la foto in modo sicuro, e non vogliamo inventarne. **Le segnalazioni di foto passano solo dalla moderazione degli admin**: ogni foto è pubblicata solo dopo approvazione, e un admin può eliminare in seguito una foto già pubblicata (`admin_resolve_report` con `delete_photo`).

**Non verificato dal vivo** (serve un accesso e un check-in): carico reale nel bucket, inserimento in `photos`, eliminazione, e il comportamento del picker/manipolatore su un dispositivo reale. La sola lettura della galleria (foto approvate) è stata provata in lettura sul progetto.

## 13. Scheda da condividere

Dopo aver pubblicato (e per il proprio voto non nascosto) il riquadro «Il tuo voto» ha **Condividi**. Si apre un foglio con l'anteprima della scheda: nome della lounge, aeroporto (codice IATA), gli aerei, un estratto del commento (al massimo ~110 caratteri, tagliato a parola), il marchio LoungeCompy e il link `https://lounge-compy.com`.

- **iOS/Android**: la scheda diventa un PNG con `react-native-view-shot` e si apre il foglio di sistema con `expo-sharing` (Instagram, LinkedIn…). Se l'immagine non si può creare o condividere si ripiega sul testo (titolo + estratto + link) con la condivisione nativa.
- **Web**: la scheda è disegnata su canvas e condivisa con la **Web Share API** (con il file se il browser lo consente); senza file, solo testo + link; senza Web Share (tipicamente desktop) **il testo con il link si copia negli appunti**. Nota: sul web l'immagine condivisa è disegnata dal codice (non catturata dall'anteprima), quindi può differire di qualche dettaglio tipografico.
- **Evento `share`**: come il vecchio sito, a ogni tocco su «Condividi» si inserisce una riga in `events` con `type = 'share'`, `ref` = id lounge del database, `user_id` = utente collegato (o nullo), `lang` = prime due lettere della lingua; al massimo uno al minuto per lounge. La policy («tutti registrano eventi») ammette l'inserimento anche anonimo e solo gli admin leggono: il pannello admin mostra il conteggio nella statistica «Condivisioni» (`shares_30d`). Ogni errore dell'evento è ignorato (le statistiche non disturbano l'utente).

**Non verificato dal vivo**: l'apertura del foglio di condivisione su dispositivo reale, la cattura PNG di view-shot, la Web Share con file, l'inserimento dell'evento.

## 14. Presenza («N viaggiatori presenti nelle ultime 3 ore»)

Sulla scheda lounge, per chi è collegato, compare una riga dalla funzione esistente `live_occupancy(p_lounge)`: **solo conteggi aggregati, mai identificativi**. Il server risponde con una riga solo a chi ha fatto **un check-in con affollamento nelle ultime 24 ore** («chi contribuisce vede il dato live»); agli altri nessuna riga e l'app mostra «Il dato è visibile a chi ha fatto un check-in nelle ultime 24 ore». Con una riga a 0: «Nessun viaggiatore registrato nelle ultime 3 ore». Se la funzione manca o c'è un errore, non si mostra nulla. La riga si rilegge dopo un check-in.

**Scostamenti dichiarati.** (1) `reports` conta i check-in con affollamento delle ultime 3 ore, **anche non verificati** (admin) e fino a due per utente (la regola è un check-in ogni 2 ore per lounge): è un'approssimazione dei viaggiatori, non persone distinte. (2) Non esiste una lettura pubblica per gli ospiti: per mostrarla a tutti servirebbe una funzione `SECURITY DEFINER` (per esempio `lounge_presence(p_lounge text) → bigint`) che conti i `checkins` delle ultime 3 ore con `geo_verified` **senza** il controllo «hai contribuito»; **non l'abbiamo inventata**. (3) Il selettore «vuota / normale / piena» resta solo come campo del check-in (`do_checkin` lo richiede): non si mostra più alcuna sintesi di affollamento.

## 15. Dashboard (Account → «Visite, preferiti e statistiche», rotta `/dashboard`)

Quattro sezioni in un pager orizzontale: si scorre con lo swipe oppure con i pulsanti in alto (quindi anche con il solo mouse sul web). Solo letture; nessuna modifica al database.

| Sezione | Chi | Fonte |
|---|---|---|
| Visite | collegati | `my_recent()` (ultime 20 lounge con numero di visite e data) e `my_year_visits()` (ingressi verificati dell'anno per circuito: Priority Pass, LoungeKey, DragonPass) |
| Preferiti | tutti | ospite: **solo sul dispositivo** (`lc.favorites.v1`, id lounge dell'app, mai inviati); collegato: tabella `favorites` (RLS «i miei preferiti») |
| Classifica live | tutti | `lounge_ranking(p_by, p_limit)`, pubblica: «più visitate» (check-in degli ultimi 30 giorni) e «più amate» (preferiti); solo punteggi > 0 |
| Statistiche | collegati | `my_stats()` (visite, lounge, aeroporti, paesi, voti, preferiti, lounge più visitata) e, per «lounge visitate quest'anno», `my_recent()` |

- **Preferiti**: il cuore compare nella scheda lounge e nelle righe dell'elenco aeroporto. Da collegati i preferiti sono quelli dell'account e solo per le 123 lounge con corrispondenza nel database (le altre 16 non mostrano il cuore); da ospiti qualunque lounge, in locale. **I due elenchi sono separati: all'accesso i preferiti locali non vengono caricati sull'account.** Ogni salvataggio ha guardia anti doppio tocco e, se il server fallisce, l'elenco torna com'era con un messaggio.
- **Statistiche**: se `my_stats` non è disponibile si ricade su un riepilogo parziale dalle ultime 20 lounge (numeri col «+»). «Lounge visitate quest'anno» è un **minimo** quando l'elenco è al limite di 20 righe, tutte dell'anno (il backend non espone altro): il numero porta «+» con una nota. Il numero di *visite* dell'anno non è esposto dal backend (`my_recent` dà il totale per lounge), quindi non lo mostriamo.
- Gli ospiti vedono Preferiti (locali) e Classifica; per Visite e Statistiche un invito ad accedere.
- La logica (mappature, conteggi, pagina dallo scorrimento) è pura e testata in `src/domain/dashboard.ts`, `favorites.ts`.

**Non verificato dal vivo** (serve un accesso): Visite, Statistiche, preferiti dell'account. Verificati in sola lettura da ospite: la classifica (`lounge_ranking`), la galleria foto vuota e i preferiti locali nel browser.

## 16. «Compra l'ingresso» e Report B2B (admin)

**Pulsante «Compra l'ingresso».** Nella scheda lounge, sotto l'elenco degli accessi (prezzi con la data di verifica già mostrata), compare un pulsante principale **solo se** la lounge ha nei dati un link di tipo `booking` (lo stesso che prima era l'ultima riga di «Link utili», ora tolta da lì per non duplicarlo). Apre il sito ufficiale dell'operatore: **nessun pagamento né checkout in app**, l'acquisto avviene sul sito dell'operatore. L'indirizzo passa da `safeBuyUrl` (testato): solo `https`, host presente, niente credenziali né spazi; `http`, `javascript:`, `data:` ecc. vengono scartati e senza URL valido non si mostra nulla. Nessun pulsante nelle righe dell'elenco aeroporto (non a costo basso: la riga è già un link alla scheda). Nessun dato di lounge nuovo: se il link non è nei dati, non c'è pulsante.

**Conteggio dei tocchi: NON implementato.** La tabella `events` ha il vincolo `type in ('search','search_empty','view','ai','share','install')` (db/008): un tipo `buy_click` verrebbe rifiutato dal server, e riusare un tipo esistente (`view`, `share`) falserebbe le statistiche di quei tipi. Non modifichiamo il progetto Supabase da qui. Per attivarlo serve una migrazione che aggiunga `'buy_click'` al `check`; poi basta un `logShare`-gemello (anonimo, `ref` = id lounge del database, antirimbalzo 60 s, errori ignorati) e una colonna in più nel report.

**Report B2B** (Pannello admin → «Report»). Per ogni lounge del database, filtrabile per aeroporto: voti (numero e media), check-in negli ultimi 30 giorni, condivisioni 30 giorni (`events.type = 'share'`) e viste 30 giorni (`events.type = 'view'`). I dati si leggono con le policy RLS già esistenti («admin vede tutti i voti», «admin vede i check-in», «admin legge eventi»): solo admin, il server rifiuta gli altri. Si richiedono **solo colonne non personali** (id lounge, stelle, data, tipo, ref): `user_id`, e-mail e commenti non vengono letti né esportati. I voti nascosti dalla moderazione sono esclusi. L'aggregazione è nell'app (`src/domain/b2bReport.ts`) perché non esiste una funzione per-lounge; le letture sono paginate (1000 righe, fino a 30 pagine) e, se si arriva al tetto, il pannello avvisa che i conteggi possono essere sottostimati.

- **Limiti di privacy (k-anonimato).** Solo numeri aggregati. La **media dei voti si nasconde (vuota nel CSV) sotto i 3 voti** (`MIN_RATINGS_FOR_AVERAGE`, testato); il numero di voti resta visibile. Altre soglie sui conteggi di check-in non ci sono: sono numeri senza attributi.
- **Esporta CSV.** Costruito nell'app (`buildCsv`, testato): intestazioni tradotte nella lingua dell'admin, righe CRLF; ogni cella di testo che inizia con `=`, `+`, `-`, `@`, tab o a capo viene preceduta da un apice (protezione dalle formule di Excel/Sheets) e quotata se contiene virgole, virgolette o a capo. Web: download di un file (con BOM UTF-8); iOS/Android: file temporaneo e foglio di condivisione con `expo-sharing` + `expo-file-system` (già nel progetto).
- **Colonne lasciate fuori** perché servirebbero funzioni backend inesistenti: clic su «Compra l'ingresso», vendite/commissioni, confronto tra scali con medie di settore, serie temporali.
- **Non verificato dal vivo**: lettura reale con un account admin (volumi, paginazione, RLS), download su browser, foglio di condivisione su dispositivo, apertura del link in un browser reale.
