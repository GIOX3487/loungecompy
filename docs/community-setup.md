# Community: come attivarla (Supabase)

Questa guida serve ad accendere account, voti e commenti. Senza questi passi l'app funziona lo stesso e nella scheda lounge mostra: "La community non è ancora attiva su questa installazione".

Non serve installare nulla sul computer: si fa tutto dal sito di Supabase. Tempo: circa 20 minuti.

## 1. Il progetto Supabase

Se il progetto Supabase di LoungeCompy esiste già, aprilo e passa al punto 2. Altrimenti:

1. Vai su <https://supabase.com> e accedi (va bene anche con GitHub).
2. Premi **New project**.
3. Scegli un nome (es. `loungecompy`), una password del database (salvala in un posto sicuro: non serve all'app) e la regione **Central EU (Frankfurt)** o la più vicina.
4. Lascia il piano **Free**. Non attivare servizi a pagamento.
5. Premi **Create new project** e aspetta che finisca (1–2 minuti).

Le tabelle già presenti nel progetto (per esempio `airports`, `lounges`, `profiles`) **non vengono usate né toccate** da questa funzione: la community usa solo tabelle sue con nomi diversi.

## 2. Crea le tabelle della community (migrazione)

Va incollato **un solo file**: `supabase/migrations/20261119000000_community.sql`. Gli altri due file della cartella (`20261113000000_init.sql` e `20261113010000_links.sql`) **non servono e non vanno applicati**: l'elenco delle lounge è già dentro l'app.

**Prima di incollare, annota i trigger esistenti:**

1. Apri **Database** → **Triggers**, scegli lo schema `auth` e guarda la tabella `users`.
2. Scrivi da qualche parte il nome di ogni trigger già presente.
3. Se dopo la migrazione una registrazione di prova fallisce, questi trigger sono i primi sospettati (per esempio un trigger vecchio che prova a scrivere nella tabella `profiles` di prima). Il trigger aggiunto da questa migrazione si chiama `lc_on_auth_user_created`.

**Poi applica la migrazione:**

1. Nella dashboard apri **SQL Editor** (menu a sinistra) → **New query**.
2. Apri `20261119000000_community.sql` con un editor di testo, copia **tutto** il contenuto e incollalo.
3. Premi **Run**. Deve comparire "Success. No rows returned".

Se in **Table Editor** compare già `member_profiles`, questa migrazione è già stata applicata: non rieseguirla (darebbe errore "already exists").

## 3. Impostazioni di accesso (Authentication)

1. Apri **Authentication** → **Sign In / Providers** → **Email**:
   - **Enable Email provider**: acceso.
   - **Confirm email**: **acceso** (chi si registra deve confermare l'indirizzo prima di votare o commentare).
   - **Minimum password length**: **8**.
   - Salva.
2. Apri **Authentication** → **URL Configuration**:
   - **Site URL**: per ora `http://localhost:8081`. Quando la web app sarà pubblicata, mettici il suo indirizzo pubblico (es. `https://…`).
   - **Redirect URLs** → **Add URL**, aggiungi uno per volta:
     - `http://localhost:8081/**`
     - `loungecompy://**`
     - l'indirizzo pubblico della web app seguito da `/**` (solo quando esiste).
   - Salva.

Questi indirizzi sono quelli a cui il link nell'email di conferma (e di recupero password) riporta l'utente.

## 4. Collega l'app al progetto

1. Nella dashboard apri **Project Settings** → **API** (o **Data API**).
2. Copia **Project URL** e la chiave **anon public** (non usare mai la chiave `service_role` nell'app: è segreta).
3. Nella cartella del progetto copia `.env.example` in `.env` (se non c'è già) e compila:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJ...
   ```

4. Riavvia l'app (`npx expo start`), perché le variabili si leggono solo all'avvio.

## 5. Nota sulle email

Il mittente email integrato di Supabase (gratuito) invia **pochissime email all'ora**. Durante le prove la conferma o il recupero password possono quindi non arrivare subito: aspetta e riprova più tardi. Più avanti si può collegare un servizio SMTP proprio (ne esistono di gratuiti) in **Authentication** → **Emails** → **SMTP Settings**. È un servizio esterno: **chiedi prima al proprietario del progetto**. Prima di aprire l'app al pubblico serviranno anche un SMTP proprio e un controllo anti-bot (CAPTCHA). Il testo delle email si cambia da **Authentication** → **Emails** → **Templates**.

## 6. Verifica manuale

Fai i passi in ordine. Accanto a ognuno c'è il risultato atteso.

| # | Cosa fare | Risultato atteso |
|---|-----------|------------------|
| 1 | Registra un utente di prova dall'app (email, password di 8+ caratteri, nickname) | In **Authentication → Users** compare l'utente e in **Table Editor** → `member_profiles` compare una riga con il suo nickname. Se la registrazione fallisce, guarda i trigger annotati al punto 2. |
| 2 | **Table Editor**: controlla le tabelle | Ci sono `member_profiles`, `lounge_ratings`, `lounge_comments`, `review_reports` e la vista `lounge_rating_stats`. Le tabelle che c'erano prima sono invariate. |
| 3 | Nell'app, senza account, apri una lounge | Si vedono "Nessun voto ancora" e l'invito "Accedi per votare". Nessun errore. |
| 4 | Registrati con email, password di 8+ caratteri e nickname (es. `Mario_88`) | Messaggio "Controlla la posta e conferma l'indirizzo". In **Authentication → Users** compare l'utente, non ancora confermato; in `member_profiles` compare il nickname. |
| 5 | Prova a registrarti con nickname `admin` o `ADMIN` | Registrazione rifiutata con messaggio sul nickname non valido. |
| 6 | Prova a registrarti con `mario_88` (stesso nickname, maiuscole diverse) | Registrazione rifiutata: nickname già preso. |
| 7 | Apri il link nell'email di conferma | Torni nell'app già collegato. |
| 8 | Dai 4 aerei e scrivi un commento, poi **Pubblica** | Il commento appare con il tuo nickname; media 4,0 con 1 voto. In `lounge_ratings` e `lounge_comments` c'è una riga. |
| 9 | Modifica il commento e il voto | Si aggiornano; nelle tabelle resta **una** riga per te (non due). L'app salva il commento con un "upsert" con `onConflict: 'lounge_key,user_id'`: se compaiono due righe, l'app non lo sta facendo. |
| 10 | Con altri **3 account diversi** premi "Segnala" sul commento | Dopo la terza segnalazione il testo non è più visibile agli altri; in `lounge_comments` la colonna `hidden` è `true`. L'autore lo vede ancora, ma **non può cancellarlo** (solo un moderatore dalla dashboard). La media dei voti **non** cambia. |
| 11 | Segnala due volte lo stesso commento con lo stesso account | La seconda volta non conta (l'app mostra "già segnalato"). Il proprio commento non si può segnalare. |
| 12 | Esci dall'account | Torni a vedere l'invito "Accedi per votare"; la media e i commenti visibili restano leggibili. I voti dei singoli non sono mai pubblici: si vede solo la media con il conteggio. |

## 7. Moderazione dalla dashboard

**Nascondere o rendere di nuovo visibile un commento**

1. Apri **Table Editor** → `lounge_comments`.
2. Trova la riga (puoi filtrare per `lounge_key`).
3. Fai doppio clic sulla cella `hidden` e scegli `true` (nascosto) o `false` (visibile), poi salva.

Le segnalazioni restano in `review_reports`: se rendi visibile un commento che aveva già 3 segnalazioni, si nasconde di nuovo solo alla segnalazione successiva. Per ripartire da zero cancella anche le sue righe in `review_reports` (filtra per `comment_id`).

Un commento nascosto **non può essere cancellato dal suo autore** (altrimenti potrebbe ripubblicarlo e farlo tornare visibile). Se va tolto del tutto, cancellalo tu: **Table Editor** → `lounge_comments` → seleziona la riga → **Delete** (le sue segnalazioni si cancellano da sole).

**Reimpostare la password di un utente**

1. Apri **Authentication** → **Users** e trova l'utente (cerca per email).
2. Apri il menu della riga (i tre puntini) → **Send password recovery**. L'utente riceve un'email con il link per scegliere una nuova password.

**Liberare il nickname di un'iscrizione mai confermata**

Se qualcuno si è registrato ma non ha mai confermato l'email, il suo nickname resta occupato. Per liberarlo elimina l'utente da **Authentication** → **Users** (menu della riga → **Delete user**). Il suo profilo in `member_profiles` si cancella da solo.

**Utenti creati dalla dashboard**

Con il pulsante **Add user** della dashboard l'utente viene creato, ma senza nickname, quindi senza profilo: può accedere e votare ma **non può commentare**. È meglio che tutti si registrino dall'app, dove il nickname è obbligatorio.
