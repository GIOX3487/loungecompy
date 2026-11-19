# Community — account, voti con gli aerei e commenti (design)

> **SUPERATO in parte** dall'addendum `2026-11-19-community-existing-backend-addendum.md` e dal piano `2026-11-19-community-existing-backend.md`: le tabelle proprie (`member_profiles`, `lounge_ratings`, …) non si usano più.
>
> **SUPERATO** anche in tutto ciò che riguarda email+password, conferma con link, link di ritorno e recupero password: l'accesso è solo con codice via e-mail (addendum, sezione «Accesso con codice (decisione dell'utente)»).

Data: 2026-11-19 · Stato: **bozza da approvare** · Prima di questo: Fase 2 (redesign) è su `main`.

## Intento e perché

Giovanni vuole far nascere una community di "Compy": persone che amano le lounge e si scambiano pareri su quelle migliori, con l'idea di arrivare, più avanti, a foto, a segnalare "sono in lounge" e perfino a incontrarsi. Questa prima parte è la base: **accedere, dare un voto da 1 a 5 (rappresentato da aerei) e scrivere un commento breve** sulla scheda di ogni lounge.

Perché ha senso: la directory è commodity, il differenziatore è l'accesso calcolato; il parere di chi c'è stato risponde alla seconda domanda del prodotto ("quale scelgo?") e dà un motivo per tornare. `CLAUDE.md` §3 dice che la registrazione è "un premio, non un pedaggio": per questo la lettura resta aperta a tutti.

## Obiettivi

1. Registrazione e accesso con **email + password + nickname**. Il nickname è l'unico nome pubblico; l'email non viene mai mostrata.
2. **Chiunque legge** voti e commenti, anche senza account.
3. Chi ha un account può dare **un voto 1–5** (aerei) e un **commento facoltativo** (max 500 caratteri) per ogni lounge. Un solo voto/commento per persona per lounge; si può modificare e cancellare.
4. Sulla scheda lounge: media dei voti (aerei pieni/vuoti + numero), elenco commenti più recenti, modulo per votare.
5. Nell'elenco lounge di un aeroporto: media piccola accanto al verdetto di accesso, **solo se ci sono voti** (mia scelta, può slittare se allunga il lavoro).
6. **Segnala** un commento. Un commento con almeno 3 segnalazioni da persone diverse viene nascosto automaticamente in attesa di revisione manuale (mia scelta).
7. Tutto tradotto nelle 6 lingue (IT, EN, ES, DE, FR, PL), come il resto dell'app.
8. Se Supabase non è configurato l'app funziona come oggi; la sezione community mostra un avviso ("La community non è ancora attiva su questa installazione") invece di sparire, così si capisce cosa manca (mia scelta).

## Non-obiettivi (per ora)

Foto, "sono in lounge", affollamento live, chat, profili pubblici oltre al nickname, incontri/eventi, risposte ai commenti, "mi piace", notifiche, accesso con Google/Apple, recensioni lunghe, modifica del nickname dopo la registrazione.

## Anti-obiettivi (sarebbe un fallimento anche se "funziona")

- **Dati inventati**: nessun voto o commento finto in seed, demo o test visibile all'utente. Zero voti = "nessun voto ancora", non una media inventata.
- **Il wallet ospite non va mai al server**, nemmeno da loggati (`CLAUDE.md` §9).
- Rendere l'account obbligatorio per consultare l'app.
- Esporre email o dati personali ad altri utenti.
- Rompere l'app quando il backend non c'è.

## Vincoli

- Stack esistente: Expo universale (iOS/Android/web, Expo Router) + Supabase. Nessun servizio a pagamento nuovo (`CLAUDE.md` §9): serve un progetto Supabase gratuito, che crea Giovanni.
- Le lounge reali (123, 31 scali) vivono nei file locali `data/pilot/raw/*.json` con id di testo (es. `fco-primeclass`); la tabella Postgres `lounges` ha id numerici e **non contiene questi dati**. Voti e commenti quindi **non possono avere una chiave esterna verso `lounges`**: si collegano alla lounge con l'id di testo dell'app.
- 5 lingue → 6 con il polacco; ogni stringa UI passa da i18n.
- Privacy: le email stanno su Supabase (servizio esterno). Serve un testo di informativa prima di aprire a utenti reali.
- Esiste già la tabella `occupancy_reports` (affollamento), con regole di accesso a livello di riga: lo stile delle regole nuove deve essere coerente.

## Approcci considerati

- **A. Supabase direttamente dall'app (scelta).** Supabase Auth + 3 tabelle nuove con RLS, letture/scritture da `supabase-js`. Pro: stesso stack, nessun server da mantenere, regole di sicurezza nel database. Contro: la logica "nascondi dopo 3 segnalazioni" sta in SQL.
- **B. Server nostro (API) davanti al DB.** Più controllo su moderazione e rate limit, ma un servizio in più da costruire, ospitare e pagare. Scartato: sproporzionato a questa scala.
- **C. Widget di commenti di terzi.** Veloce, ma niente controllo su dati, lingue, stile e moderazione. Scartato.

Scelta dell'utente: A; sul metodo di accesso Giovanni ha scelto email + password (scartati link magico e accesso social, che si possono aggiungere dopo; Apple impone "Accedi con Apple" se si offre Google su iOS).

## Decisioni di design (mie, da correggere)

**Dati** (migrazione `supabase/migrations/20261119000000_community.sql`):

- `member_profiles(user_id pk → auth.users on delete cascade, nickname text not null unique ignorando maiuscole, created_at)`. Nickname 3–20 caratteri, solo lettere/numeri/`_`/`.`/`-`. Un trigger su `auth.users` crea il profilo leggendo il nickname dai metadati di registrazione; se il nickname non è valido o è già preso, la registrazione fallisce con un errore comprensibile.
- **Voti e commenti in due tabelle separate**, perché le regole di sicurezza a livello di riga non nascondono una colonna sola (scelta mia, dalla revisione):
  - `lounge_ratings(lounge_key text not null, user_id → auth.users default auth.uid(), rating smallint 1..5, created_at, updated_at, primary key (lounge_key, user_id))`. Lettura pubblica.
  - `lounge_comments(id, lounge_key text not null, user_id → auth.users default auth.uid(), body text 1..500 caratteri, hidden boolean not null default false, created_at, updated_at, unique(lounge_key, user_id))`. Un commento per persona per lounge. Lettura pubblica **solo se `hidden = false`**, oppure se è il proprio.
  - `lounge_key` ha un vincolo di formato (`^[a-z0-9-]{3,60}$`); nessuna lista di chiavi valide nel database (scelta mia). L'importatore dei dati deve mantenere stabili gli id delle lounge: va scritto come vincolo.
- `review_reports(id, comment_id → lounge_comments on delete cascade, user_id default auth.uid(), reason text null max 200, created_at, unique(comment_id, user_id))`. Insert solo da utenti autenticati, nessuna lettura.
- **`hidden` è mantenuto da un trigger** sulle segnalazioni: a ≥ 3 segnalazioni da persone diverse passa a `true`. Il commento resta nascosto anche se l'autore lo modifica (le segnalazioni non si azzerano alla modifica); torna visibile solo per intervento manuale. Cancellare e ripubblicare crea un commento nuovo: rischio accettato nel pilota (scelta mia).
- Vista pubblica `lounge_rating_stats(lounge_key, avg_rating, rating_count)` sui soli `lounge_ratings`: conta **tutti** i voti, anche quelli di chi ha un commento nascosto, così le segnalazioni non servono ad abbassare o cancellare voti.
- `member_profiles(user_id pk, nickname, created_at)` come sopra, con lettura pubblica del solo nickname.
- **Nickname riservati** (scelta mia): `admin`, `administrator`, `moderator`, `mod`, `compy`, `loungecompy`, `support`, `staff`, `lounge` — rifiutati dal trigger, confronto senza maiuscole.
- Revisione manuale dalla dashboard Supabase; nessun pannello admin in questa fase.

**App:**

- `src/lib/supabase.ts`: sessione persistente (AsyncStorage), auto-refresh del token.
- `src/state/auth.tsx`: provider con sessione/profilo, `signUp`, `signIn`, `signOut`.
- Schermata `/account`: modulo accedi/registrati (email, password ≥ 8, nickname solo in registrazione), messaggio "controlla la posta" dopo la registrazione, gestione del ritorno dal link, uscita, recupero password (fase separata).
- Icona account in home e nelle barre superiori (profilo); badge se loggato.
- Scheda lounge: sezione "Voti e commenti" con `PlaneRating` (5 aerei, pieni = oro), media e conteggio, modulo (aerei toccabili + testo + "Pubblica"), elenco commenti (nickname, data, testo, "Segnala", "Modifica/Elimina" sui propri). Ospite: invito "Accedi per votare" che porta a `/account`.
- Nuovo modulo dati `src/data/community.ts` (lettura, upsert, delete, segnalazione) con tipi in `src/domain/`.
- Regole pure testabili in `src/domain/community.ts`: validazione nickname/commento/voto, formattazione media.

**Cosa succede senza backend:** nessuna chiamata di rete, sezione con avviso; l'elenco aeroporto non mostra medie.

**Test:** unit test sulle regole pure e sul parser dei risultati (node:test, come il resto); controllo nel browser degli stati (ospite, non configurato, form); i flussi veri (registrazione, voto, commento, segnalazione) si provano solo con un progetto Supabase reale: vanno in una checklist manuale.

## Decisioni dalla revisione (mie, da correggere)

- **Progetto Supabase:** non esiste ancora; lo crea Giovanni (gratuito). Le migrazioni si incollano nell'editor SQL della dashboard (niente CLI nel pilota); `src/lib/supabase.ts` esiste già e va esteso (sessione persistente), le variabili `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` stanno nel `.env` (vedi `.env.example`).
- **Conferma email: accesa** (decisione dell'utente). `signUp` non restituisce una sessione: l'app mostra "Controlla la posta e conferma l'indirizzo" e, quando l'utente torna dal link, entra già collegato. Finché non conferma non può votare né commentare; può comunque leggere.
- **Link di ritorno** (mia scelta): `emailRedirectTo` è l'origine della web app su web (`window.location.origin`, in locale `http://localhost:8081`) e `loungecompy://account` nell'app (lo schema `loungecompy` è già in `app.json`). Il client Supabase legge i token di ritorno: su web con `detectSessionInUrl`, in app dall'URL ricevuto tramite `expo-linking`. Nel progetto Supabase vanno inseriti negli URL di reindirizzamento consentiti: `http://localhost:8081/**`, `loungecompy://**` e l'indirizzo pubblico della web app (da aggiungere quando si pubblica).
- **Recupero password: dentro, ma come fase separata** del piano (eliminabile). Con i link di ritorno già pronti costa poco: "Ho dimenticato la password" invia il link, e una schermata permette di impostare la nuova password.
- **Email di Supabase:** il mittente integrato gratuito invia pochissime email all'ora, quindi provare conferma e recupero può rallentare. Per prove serie conviene collegare un SMTP proprio (esistono piani gratuiti); è un servizio esterno e la scelta resta a Giovanni (`CLAUDE.md` §9). Il testo delle email si personalizza dalla dashboard, non dal codice.
- **Limiti di frequenza:** valori predefiniti di Supabase; prima di aprire al pubblico servono un controllo anti-bot (CAPTCHA) e un SMTP proprio.
- **Media nell'elenco aeroporto (obiettivo 5):** una sola chiamata che raggruppa le lounge dell'aeroporto; nel piano è una fase a parte, eliminabile.

- **Rettifiche emerse durante l'esecuzione (mie, da correggere):** (a) i voti singoli non sono pubblici: la tabella `lounge_ratings` è leggibile riga per riga solo dall'autore, la media pubblica passa dalla vista `lounge_rating_stats`; per questo i commenti mostrano nickname, data e testo ma **non** gli aerei di chi commenta; (b) la tabella dei nickname si chiama `member_profiles` e il trigger di registrazione `lc_on_auth_user_created`; senza nickname nei metadati la registrazione passa ma senza profilo, e per commentare serve il profilo; (c) i commenti puntano a `auth.users`, quindi il nickname dell'autore si legge con il campo calcolato `comment_author_nickname` (non con un join); (d) un commento nascosto non può essere cancellato dall'autore e non si possono segnalare i propri commenti; (e) **la directory (aeroporti, lounge, programmi) resta sempre quella locale in `data/pilot`**: Supabase serve solo alla community, e `src/data/repository.ts` non legge più dal database; (f) il progetto Supabase deve essere dedicato a LoungeCompy (un progetto già usato da un'altra applicazione non va riusato).

## Lasciato al costruttore

Struttura esatta dei componenti, copy esatto delle stringhe nelle 6 lingue, stile visivo (stesso design system gold/Jost), gestione degli errori di rete, paginazione dei commenti (propongo i 20 più recenti con "mostra altri").

## Questioni aperte (per l'approvazione)

1. **Conferma email: accesa** (decisa dall'utente). Costo: link di ritorno da gestire su web e in app, e il limite di email del mittente gratuito di Supabase può rallentare le prove; un SMTP proprio lo risolve.
2. **Voti e segnalazioni.** Nascondere un commento non nasconde il suo voto dalla media — risolto sopra. Il costo è che un voto "da troll" resta finché non lo rimuove un moderatore.
2. **Moderazione manuale** da dashboard Supabase: va bene a regime iniziale, non scala. Da rivedere prima di aprire a molti utenti.
3. **Informativa privacy**: va scritta (e pubblicata) prima dell'apertura al pubblico; non fa parte di questo lavoro.
