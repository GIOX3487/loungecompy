# Community: come attivarla (Supabase)

Questa guida serve ad accendere account, voti e commenti. Senza questi passi l'app funziona lo stesso e nella scheda lounge mostra: "La community non è ancora attiva su questa installazione".

Non serve installare nulla sul computer: si fa tutto dal sito di Supabase. Tempo: circa 20 minuti.

## 1. Crea il progetto Supabase (gratuito)

1. Vai su <https://supabase.com> e accedi (va bene anche con GitHub).
2. Premi **New project**.
3. Scegli un nome (es. `loungecompy`), una password del database (salvala in un posto sicuro: non serve all'app) e la regione **Central EU (Frankfurt)** o la più vicina.
4. Lascia il piano **Free**. Non attivare servizi a pagamento.
5. Premi **Create new project** e aspetta che finisca (1–2 minuti).

## 2. Crea le tabelle (migrazioni)

Le migrazioni sono nella cartella `supabase/migrations/` del progetto. Vanno incollate **una alla volta e in quest'ordine**:

1. `20261113000000_init.sql`
2. `20261113010000_links.sql`
3. `20261119000000_community.sql`

Per ognuna:

1. Nella dashboard apri **SQL Editor** (menu a sinistra) → **New query**.
2. Apri il file con un editor di testo, copia **tutto** il contenuto e incollalo.
3. Premi **Run**. Deve comparire "Success. No rows returned".

Se un file era già stato applicato in passato, saltalo: rieseguirlo dà errore "already exists" (non rompe nulla, ma non serve).

**Come capire se un file è già stato applicato:** apri **Table Editor** (schema `public`).

- Ci sono `airports` e `lounges` → il file 1 è fatto.
- Ci sono `lounge_links` → il file 2 è fatto.
- C'è `lounge_comments` → il file 3 è fatto.
- **Attenzione:** se esiste già una tabella `profiles` con colonne diverse da `user_id`, `nickname` e `created_at` (cioè il progetto è già usato da un'altra app), **fermati** e crea un progetto Supabase nuovo solo per LoungeCompy: gli utenti registrati sono condivisi da tutto il progetto e le due app si darebbero fastidio.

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
| 1 | **Table Editor**: controlla le tabelle | Ci sono `profiles`, `lounge_ratings`, `lounge_comments`, `review_reports` (vuote) e la vista `lounge_rating_stats`. |
| 2 | Nell'app, senza account, apri una lounge | Si vedono "Nessun voto ancora" e l'invito "Accedi per votare". Nessun errore. |
| 3 | Registrati con email, password di 8+ caratteri e nickname (es. `Mario_88`) | Messaggio "Controlla la posta e conferma l'indirizzo". In **Authentication → Users** compare l'utente, non ancora confermato; in `profiles` compare il nickname. |
| 4 | Prova a registrarti con nickname `admin` o `ADMIN` | Registrazione rifiutata con messaggio sul nickname non valido. |
| 5 | Prova a registrarti con `mario_88` (stesso nickname, maiuscole diverse) | Registrazione rifiutata: nickname già preso. |
| 6 | Apri il link nell'email di conferma | Torni nell'app già collegato. |
| 7 | Dai 4 aerei e scrivi un commento, poi **Pubblica** | Il commento appare con il tuo nickname; media 4,0 con 1 voto. In `lounge_ratings` e `lounge_comments` c'è una riga. |
| 8 | Modifica il commento e il voto | Si aggiornano; nelle tabelle resta **una** riga per te (non due). L'app salva il commento con un "upsert" con `onConflict: 'lounge_key,user_id'`: se compaiono due righe, l'app non lo sta facendo. |
| 9 | Con altri **3 account diversi** premi "Segnala" sul commento | Dopo la terza segnalazione il testo non è più visibile agli altri; in `lounge_comments` la colonna `hidden` è `true`. L'autore lo vede ancora, ma **non può cancellarlo** (solo un moderatore dalla dashboard). La media dei voti **non** cambia. |
| 10 | Segnala due volte lo stesso commento con lo stesso account | La seconda volta non conta (l'app mostra "già segnalato"). Il proprio commento non si può segnalare. |
| 11 | Esci dall'account | Torni a vedere l'invito "Accedi per votare"; la media e i commenti visibili restano leggibili. I voti dei singoli non sono mai pubblici: si vede solo la media con il conteggio. |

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

Se qualcuno si è registrato ma non ha mai confermato l'email, il suo nickname resta occupato. Per liberarlo elimina l'utente da **Authentication** → **Users** (menu della riga → **Delete user**). Il profilo si cancella da solo.

**Utenti creati dalla dashboard**

Con il pulsante **Add user** della dashboard l'utente viene creato, ma senza nickname, quindi senza profilo: può accedere e votare ma **non può commentare**. È meglio che tutti si registrino dall'app, dove il nickname è obbligatorio.
