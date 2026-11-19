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

## 2. Impostazioni di accesso

1. **Authentication → Providers → Email**: **Confirm email** deve essere acceso (lo è già).
2. **Authentication → URL Configuration → Redirect URLs**: controlla che siano presenti
   - `http://localhost:8081/**` (web in sviluppo). L'app chiede di tornare a `http://localhost:8081/` dopo la conferma della registrazione e a `http://localhost:8081/account` dopo il recupero password: entrambi corrispondono a questa regola.
   - `loungecompy://**` (app su telefono: `loungecompy://account`).
   - l'indirizzo pubblico del sito web con `/**`, quando ci sarà.
3. **Authentication → URL Configuration → Site URL**: è l'indirizzo usato quando quello richiesto dall'app non è nella lista sopra. Deve essere un indirizzo del progetto (per esempio il sito pubblico, o `http://localhost:8081` in sviluppo), mai un dominio di terzi: se le e-mail portano a una pagina inattesa, controlla prima questa voce e la lista sopra.

## 3. Diventare admin per provare i check-in ovunque

Il check-in normale funziona solo entro 6 km dall'aeroporto. Gli admin possono farlo da qualsiasi posto, utile per i test.

1. Su Supabase apri **Table Editor → `admin_invites`**.
2. Inserisci una riga con l'email di chi deve provare, **prima** che quella persona si registri nell'app.
3. La persona si registra e conferma l'email: il suo ruolo diventa `admin` automaticamente.

Se si è già registrata prima dell'inserimento, la riga non ha effetto.

## 4. Come funzionano i voti

1. Dalla scheda lounge si fa il **check-in** ("sono in lounge"): l'app chiede la posizione solo in quel momento e si sceglie l'affollamento (vuota / normale / piena).
2. Il check-in vale solo entro **6 km** dall'aeroporto e **uno ogni 2 ore** per lounge. La posizione non viene salvata.
3. Dopo il check-in si può votare da **1 a 5** con un commento facoltativo di **massimo 280 caratteri**. Un voto per persona per lounge, modificabile e cancellabile.
4. Voti e commenti sono **pubblici con il nome visibile**.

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
