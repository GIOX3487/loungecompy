# Community sul backend esistente — addendum al design (2026-11-19)

Stato: **bozza da approvare**. Sostituisce le parti del design `2026-11-19-community-login-ratings-design.md` che riguardano le tabelle e le regole del database. Il resto (voto con gli aerei, commenti, 6 lingue, nessun dato inventato, wallet sempre locale) resta valido. L'accesso **non** è più con email+password: vedi «Accesso con codice (decisione dell'utente)» più sotto.

## Perché cambia

Il progetto Supabase LoungeCompy (identificativo `yavlmzltdosimuzfksak`) **ha già un backend di community** costruito a mano: voti con commento, check-in, foto, segnalazioni, preferiti, amministratori. Giovanni ha scelto di **usare quello** invece di creare tabelle nostre. La migrazione `supabase/migrations/20261119000000_community.sql` e il design delle tabelle `member_profiles`/`lounge_ratings`/`lounge_comments`/`review_reports` **non si applicano più** e verranno eliminati.

## Contratto del backend (letto dal database in sola lettura)

**Tabelle** (schema `public`; l'id lounge del database è un testo tipo `fco-5`, `ams-1`):
- `profiles(id → auth.users, display_name ≤ 40, avatar_url, role 'user'|'admin', created_at)`. Un trigger su `auth.users` (`on_auth_user_created` → `handle_new_user`) la riempie alla registrazione: `display_name = full_name` dai metadati, altrimenti la parte prima della `@` dell'email; `role = 'admin'` se l'email è in `admin_invites`.
- `ratings(user_id, lounge_id → lounges.id, stars 1–5, comment ≤ 280, hidden, created_at, updated_at)`, chiave primaria `(user_id, lounge_id)`: un voto e un commento per persona per lounge. `user_id` ha anche una chiave verso `profiles`, quindi si può incorporare `profiles(display_name)`.
- `checkins(id, user_id, lounge_id, occupancy 'empty'|'normal'|'full', queue_minutes 0–180, geo_verified, created_at)`.
- `reports(id, user_id, target_type 'rating'|'photo'|'lounge_data', target_ref, reason ≤ 500, status 'open'|'resolved'|'dismissed', …)`; per un voto `target_ref = '<user_id>|<lounge_id>'`.
- Verificato: `ratings.user_id` e `reports.user_id` hanno il valore predefinito `auth.uid()` (letto dal database). Per questo `saveRating` e `reportRating` correttamente NON inviano `user_id`.
- `flights`, `push_subscriptions`, `admin_invites`, `admin_log`: **fuori da questo lavoro**. `photos`, `favorites` ed `events` sono ora usate dall'app (foto, preferiti, evento `share`). `user_wallet` è ora usato SOLO per la sincronizzazione facoltativa del wallet di chi è collegato (spenta di default, vedi `docs/community-setup.md` §11); il wallet dell'ospite resta solo sul dispositivo.

**Regole di sicurezza (RLS)**
- `ratings`: lettura di tutti i voti non nascosti (più i propri, e tutti per gli admin) — quindi `user_id` è pubblico; **insert solo se esiste un check-in dello stesso utente su quella lounge**; update/delete solo propri (l'update richiede `hidden = false`); gli admin possono nascondere.
- `checkins`: si leggono solo i propri (e gli admin tutti); si scrive **solo tramite la funzione** `do_checkin`.
- `reports`: insert con `user_id = auth.uid()`; solo gli admin leggono e chiudono.
- `profiles`: lettura pubblica di tutte le righe (anche del ruolo); aggiorna solo il proprio.

**Funzioni (RPC)**
- `do_checkin(p_lounge_id text, p_occupancy text, p_lat double, p_lon double) → jsonb`: richiede utente collegato; `occupancy` ∈ empty/normal/full; la posizione deve essere **entro 6 km** dall'aeroporto della lounge (gli admin ovunque); un solo check-in per utente e lounge ogni **2 ore**. Risposte: `{ok:true, verified, km}`, `{ok:false, km, ap}` (troppo lontano), `{ok:false, dup:true}`. La posizione non viene salvata (si salva solo `geo_verified`).
- `my_checkins(p_lounge text) → bigint`: quanti check-in ho fatto lì (serve per sapere se posso votare).
- `lounge_stats(p_airport text default null) → (lounge_id, visits_30d, visits_total, favorites, avg_stars, n_ratings)`: medie e conteggi, esclusi i voti nascosti.

**Corrispondenza degli id.** Le lounge dell'app hanno id come `fco-primeclass`; quelle del database `fco-5`. Si abbinano per aeroporto + nome: **123 su 123 abbinate senza ambiguità**; **16 lounge dell'app non esistono nel database** (Lufthansa di Francoforte e Malpensa): per loro la community non è disponibile.

## Comportamento del prodotto (cambia rispetto al design)

1. **Per votare serve il check-in** («sono in lounge», regola del backend): si fa dalla scheda lounge, con la posizione al tocco, scegliendo l'affollamento (vuota / normale / piena). Questo sostituisce il vecchio bottone di affollamento locale, che non inviava nulla.
2. Voto 1–5 con gli aerei e commento **facoltativo di massimo 280 caratteri** (non 500), uno per persona per lounge, modificabile e cancellabile dall'autore.
3. **Moderazione**: «Segnala» crea una riga in `reports`; la moderazione la fanno gli admin dal backend. **Non c'è nascondimento automatico** a 3 segnalazioni (era una nostra idea; il backend non lo ha). Un voto nascosto dall'admin lo vede ancora l'autore, con l'etichetta «in revisione».
4. **Nome pubblico** = `profiles.display_name` (≤ 40, non univoco). Alla registrazione l'app lo imposta con i metadati `full_name`; regole locali: 3–20 caratteri `[A-Za-z0-9_.-]`. Non esiste il controllo «nickname già preso».
5. **Voti e commenti sono pubblici, con il nome visibile**: la registrazione lo dice chiaramente.
6. **Posizione**: usata solo al momento del check-in per verificare che si è in aeroporto; l'informativa lo dice. Mai al server in altri momenti.
7. Le medie nell'elenco aeroporto vengono da `lounge_stats(airport)` con **una sola chiamata** per aeroporto.
8. Per le lounge senza controparte nel database la sezione community mostra «Non ancora disponibile per questa lounge».

## Accesso con codice (decisione dell'utente)

Decisione di Giovanni: **«Solo codice»**. Sostituisce tutto ciò che in questo addendum, nel design e nei piani riguarda password, link di conferma, link di accesso e recupero password.

- Il backend esistente è pensato così: le e-mail «Confirm sign up» e «Magic link or OTP» del progetto contengono **solo il codice** (`{{ .Token }}`, «Scrivilo nell'app entro un'ora»), nessun link. Solo «Reset password» è a link, ma senza password non serve.
- Un unico flusso: **e-mail → codice → collegato** (`signInWithOtp` + `verifyOtp` con tipo `email`). «Accedi» usa `shouldCreateUser: false` e non invia mai `data`; «Registrati» usa `shouldCreateUser: true` con `full_name` = nome pubblico (privacy: senza, il trigger pubblicherebbe la parte prima della `@` dell'e-mail).
- **Anti-enumerazione**: dopo «Invia il codice» la vista del codice compare sempre, con un testo neutro; solo un vero errore di rete è visibile.
- **Nessun link di accesso**: `detectSessionInUrl: false`, nessun gestore dei deep link con token. Spariscono così session fixation da link, PKCE, Redirect URLs e Site URL per l'app.
- Il codice vale un'ora; «Invia di nuovo il codice» dopo 60 secondi; i limiti di invio dipendono da Authentication → Rate Limits e dall'SMTP del progetto.
- **Superati** dove riguardano password o link: Task V3 (account con password) e V7 (recupero password) del piano `2026-11-19-community-existing-backend.md`, i ritocchi A1–A9 relativi a password, recupero e link di ritorno, e il Task 2 del piano originale (parsing dei link di ritorno).

## Eliminazione dell'account (requisito di pubblicazione)

Il backend non ha una funzione di eliminazione. L'app chiama `rpc('delete_my_account')` (errori solo come codici: `network`, `notAvailable` se la funzione manca — PGRST202/404 —, `unknown`); a successo esce in locale (`signOut({ scope: 'local' })`, anche se fallisce) e azzera lo stato. La migrazione per il proprietario è `docs/backend/delete-my-account.sql` (SECURITY DEFINER, solo `authenticated`; elimina `ratings`, `checkins`, `reports`, `profiles`, `auth.users` dell'utente; **non** `user_wallet`). **Va applicata prima della pubblicazione sugli store**; prova manuale in `docs/community-setup.md` §7. Il nome pubblico si può cambiare dalla schermata Account (aggiornamento della propria riga `profiles.display_name`, consentito dalla policy «aggiorna solo il proprio»).

## Non-obiettivi (invariati, più)

Foto (c'è già la tabella `photos`, con regole: dopo un check-in, massimo 10 al giorno, approvazione admin: sarà il passo successivo), preferiti, sincronizzazione del wallet, eventi, voli, notifiche, chat e incontri, login Google/Apple. Il recupero password non esiste più (non ci sono password: vedi «Accesso con codice»).

## Rilievi di sicurezza sul backend esistente (da riferire al proprietario, non modificati da noi)

- `profiles` è leggibile da chiunque abbia la chiave pubblica, **ruolo incluso**: si vedono i nomi degli admin.
- Per chi non passa `full_name`, `display_name` diventa la parte prima della `@` dell'email, quindi **pubblica un pezzo dell'email**: l'app passa sempre `full_name`.
- Le righe di `ratings` mostrano `user_id`: con i nomi pubblici si può ricostruire chi ha votato cosa e quando.
- Il check-in si fida delle coordinate inviate dal telefono: chi falsifica la posizione può votare senza essere in aeroporto (rischio accettato dal backend).

## Cosa cambia nel piano

Sono già fatti e restano: Task 1 (regole, da adattare: commento 280), Task 2 (errori; il parsing dei link è stato eliminato con l'accesso a codice), Task 4 (client e directory locale, **dati da riscrivere**), Task 5 (account, **da adattare**). Si elimina il Task 3. Nuovi task nel piano `2026-11-19-community-existing-backend.md`.
