# Community — account, voti con gli aerei e commenti: piano di implementazione

> **SUPERATO in parte** dall'addendum `2026-11-19-community-existing-backend-addendum.md` e dal piano `2026-11-19-community-existing-backend.md`: le tabelle proprie (`member_profiles`, `lounge_ratings`, …) non si usano più.
>
> **SUPERATO** anche in tutto ciò che riguarda email+password, conferma con link, link di ritorno e recupero password: l'accesso è solo con codice via e-mail (addendum, sezione «Accesso con codice (decisione dell'utente)»).

> **Per chi esegue:** usa `superpowers:subagent-driven-development` (consigliato) o `superpowers:executing-plans`. I passi usano checkbox (`- [ ]`).

**Obiettivo:** registrazione/accesso (email + password + nickname) e, sulla scheda di ogni lounge, voto 1–5 con aerei e commento breve, con segnalazione e moderazione automatica.

**Architettura:** Supabase Auth + 3 tabelle nuove con RLS, lette/scritte da `supabase-js`. Regole pure (validazione, mapper, parsing dei link di ritorno) in `src/domain` e `src/lib`, testate con `node:test`; UI in componenti separati che le usano. Senza Supabase l'app funziona come oggi e la sezione mostra un avviso.

**Stack:** Expo universale (Expo Router), React Native 0.88, `@supabase/supabase-js`, `expo-linking`, `i18next`. Test: `npm test` (`node --test src/domain/*.test.ts` — vedi Task 1 per estendere il glob a `src/lib`).

**Spec:** `docs/superpowers/specs/2026-11-19-community-login-ratings-design.md`

## Vincoli globali

- Stack esistente Expo + Supabase; **nessun servizio a pagamento nuovo** (chiedere prima).
- Tutte le stringhe UI in i18n, **6 lingue**: `it`, `en`, `es`, `de`, `fr`, `pl` (il test `src/domain/locales.test.ts` impone le stesse chiavi).
- **Nessun dato inventato**: zero voti = "Nessun voto ancora"; niente seed o demo di voti/commenti.
- **Il wallet ospite non va mai al server** (anche da loggati).
- Commento: 1–500 caratteri (dopo `trim`); voto: intero 1–5; un voto e un commento per persona per lounge.
- Nickname: 3–20 caratteri `[A-Za-z0-9_.-]`, unico senza distinzione maiuscole; riservati: `admin`, `administrator`, `moderator`, `mod`, `compy`, `loungecompy`, `support`, `staff`, `lounge`.
- Password: almeno 8 caratteri. Conferma email **accesa**.
- `lounge_key`: `^[a-z0-9-]{3,60}$`, è l'id di testo della lounge nell'app (es. `fco-primeclass`).
- ≥ 3 segnalazioni da persone diverse nascondono il **testo** del commento; il voto resta nella media.
- Design: palette `colors.gold` `#A8812E` / `colors.navy` `#0B2545`, font Jost, riuso di `Screen`, `Text`, `Button`, `Sheet` da `src/components/ui.tsx`.
- Testo di avviso quando non configurato: "La community non è ancora attiva su questa installazione".

## Review Focus (casi che la spec implica e nessun task "naturale" testa)

1. **Commento fatto di soli spazi o di emoji molto lunghe**: gli spazi vengono rifiutati come vuoti; il limite di 500 conta i caratteri visibili (code point), non i byte → test in Task 1.
2. **Nickname `Admin`, ` admin `, `ADMIN` o con spazi/caratteri strani**: stesso esito del riservato (case-insensitive dopo `trim`) → test in Task 1.
3. **Rete assente o errore del server mentre si pubblica**: il testo digitato non si perde, il pulsante si riabilita, nessun doppio invio → test sul mapper degli errori (Task 2) e verifica manuale (Task 7).
4. **Link di ritorno scaduto o con errore** (`error_description` nell'URL): messaggio chiaro, nessuna schermata vuota → test in Task 2.
5. **Utente con email non ancora confermata che prova ad accedere**: messaggio dedicato e pulsante "Invia di nuovo l'email di conferma" → test in Task 2, UI in Task 5.

---

### Task 1: Regole pure della community

**Files:**
- Create: `src/domain/community.ts`
- Test: `src/domain/community.test.ts`
- Modify: `package.json` (script `test`: `node --test src/domain/*.test.ts src/lib/*.test.ts`)

**Interfaces:**
- Produces:
  - `export type Rating = 1 | 2 | 3 | 4 | 5`
  - `export const MAX_COMMENT = 500`, `export const RESERVED_NICKNAMES: readonly string[]`, `export const LOUNGE_KEY_RE: RegExp`
  - `export type NicknameError = 'length' | 'chars' | 'reserved'`; `validateNickname(input: string): NicknameError | null`
  - `export type CommentError = 'empty' | 'tooLong'`; `validateComment(input: string): CommentError | null`
  - `isRating(n: unknown): n is Rating`
  - `validatePassword(input: string): 'tooShort' | null`; `validateEmail(input: string): 'invalid' | null`
  - `formatAverage(avg: number | null, lng: string): string` (una cifra decimale con `Intl.NumberFormat`; `null` → `''`)

- [ ] **Step 1: Test che falliscono** in `community.test.ts`: `validateNickname('ab')==='length'`, `('a'.repeat(21))==='length'`, `('mario rossi')==='chars'`, `('Admin')==='reserved'`, `(' admin ')==='reserved'`, `('ADMIN')==='reserved'`, `('Mario_88')===null`; `validateComment('   ')==='empty'`, `('x'.repeat(501))==='tooLong'`, `('x'.repeat(500))===null`, `('😀'.repeat(500))===null` e `('😀'.repeat(501))==='tooLong'`; `isRating(3)`, `!isRating(0)`, `!isRating(5.5)`, `!isRating('4')`; `validatePassword('1234567')==='tooShort'`, `('12345678')===null`; `validateEmail('a@b')==='invalid'`, `('a@b.it')===null`; `formatAverage(4.25,'it')==='4,3'`, `(4.25,'en')==='4.3'`, `(null,'it')===''`.
- [ ] **Step 2: Esegui** `npm test` → FAIL (modulo mancante).
- [ ] **Step 3: Implementa** `src/domain/community.ts` con le firme sopra (nickname: `trim`, poi lunghezza, poi caratteri, poi riservati in minuscolo; conteggio commento con `Array.from(trimmed).length`).
- [ ] **Step 4: Esegui** `npm test` → tutti PASS.
- [ ] **Step 5: Commit** `git add src/domain/community.ts src/domain/community.test.ts package.json && git commit -m "feat(community): regole pure di validazione"`

---

### Task 2: Link di ritorno e errori di autenticazione (funzioni pure)

**Files:**
- Create: `src/lib/authLinks.ts`, `src/lib/authErrors.ts`
- Test: `src/lib/authLinks.test.ts`, `src/lib/authErrors.test.ts`

**Interfaces:**
- Consumes: niente.
- Produces:
  - `export type AuthLink = { kind: 'session'; accessToken: string; refreshToken: string; type: 'signup' | 'recovery' | 'other' } | { kind: 'error'; message: string } | null`
  - `parseAuthUrl(url: string): AuthLink` — legge i parametri nel frammento (`#access_token=…&refresh_token=…&type=…`) o nella query; `error_description` → `kind: 'error'`; URL senza parametri di autenticazione → `null`.
  - `export type AuthErrorCode = 'invalidCredentials' | 'emailNotConfirmed' | 'userExists' | 'nicknameTaken' | 'nicknameInvalid' | 'weakPassword' | 'rateLimited' | 'network' | 'unknown'`
  - `mapAuthError(error: { message?: string; status?: number; code?: string } | null | undefined): AuthErrorCode`

- [ ] **Step 1: Test che falliscono.** `authLinks.test.ts`: `parseAuthUrl('loungecompy://account#access_token=a&refresh_token=r&type=signup')` → `{kind:'session', accessToken:'a', refreshToken:'r', type:'signup'}`; `type=recovery` → `'recovery'`; `'http://localhost:8081/#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'` → `{kind:'error', message:'Email link is invalid or has expired'}`; `'http://localhost:8081/'` → `null`. `authErrors.test.ts`: `'Invalid login credentials'` → `invalidCredentials`; `'Email not confirmed'` → `emailNotConfirmed`; `'User already registered'` → `userExists`; messaggio contenente `profiles_nickname` o `nickname_taken` → `nicknameTaken`; contenente `nickname_invalid` → `nicknameInvalid`; `status 429` → `rateLimited`; `'Failed to fetch'` / `'Network request failed'` → `network`; `undefined` → `unknown`.
- [ ] **Step 2: Esegui** `npm test` → FAIL.
- [ ] **Step 3: Implementa** i due file con le firme sopra (i testi `nickname_taken` / `nickname_invalid` sono quelli sollevati dal trigger SQL del Task 3: tenerli allineati).
- [ ] **Step 4: Esegui** `npm test` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(community): parsing link di ritorno e mappa errori auth"`

---

### Task 3: Migrazione Supabase e guida di configurazione

**Files:**
- Create: `supabase/migrations/20261119000000_community.sql`, `docs/community-setup.md`

**Interfaces:**
- Produces (nel database): tabelle `member_profiles`, `lounge_ratings`, `lounge_comments`, `review_reports`; vista `lounge_rating_stats(lounge_key, avg_rating numeric, rating_count bigint)`; funzione `public.comment_author_nickname`; i nomi di errore `nickname_taken` e `nickname_invalid` sollevati dal trigger.

- [ ] **Step 1: Scrivi la migrazione** con: `member_profiles(user_id pk → auth.users on delete cascade, nickname text not null, created_at)` + indice unico su `lower(nickname)`; trigger `after insert on auth.users` che legge `raw_user_meta_data->>'nickname'`, valida lunghezza 3–20, regex `^[A-Za-z0-9_.-]+$`, lista riservata → `raise exception 'nickname_invalid'`; duplicato → `raise exception 'nickname_taken'`; `lounge_ratings`, `lounge_comments` (`hidden boolean not null default false`, `unique(lounge_key,user_id)`, check su `lounge_key` con `^[a-z0-9-]{3,60}$` e su `char_length(body) between 1 and 500`), `review_reports(unique(comment_id,user_id))`, trigger su `review_reports` che imposta `hidden = true` quando le segnalazioni distinte del commento sono ≥ 3 (security definer, `search_path = public`), trigger `updated_at`. RLS abilitata ovunque: `member_profiles` select pubblico di `user_id, nickname`; `lounge_ratings` select pubblico, insert/update/delete solo `user_id = auth.uid()`; `lounge_comments` select se `hidden = false or user_id = auth.uid()`, insert/update/delete solo propri e **mai** modifica di `hidden` da parte del client (colonna non aggiornabile: `revoke update (hidden)` o trigger che la ripristina); `review_reports` solo insert autenticato con `user_id = auth.uid()`, nessuna select. Vista `lounge_rating_stats` con `security_invoker = false` e `grant select` ad `anon, authenticated`.
- [ ] **Step 2: Scrivi `docs/community-setup.md`**: creare il progetto Supabase, incollare la migrazione nell'editor SQL (prima `20261113000000_init.sql` e `…links.sql` se non già applicate), Auth → impostazioni: **Confirm email = on**, lunghezza minima password 8, Site URL e URL di ritorno consentiti (`http://localhost:8081/**`, `loungecompy://**`, indirizzo pubblico della web app quando c'è), copiare `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env`, nota sul limite delle email del mittente gratuito.
- [ ] **Step 3: Revisione del database** con l'agente `ecc:database-reviewer` su `supabase/migrations/20261119000000_community.sql`; correggi ogni problema di RLS, indici o privilegi che segnala. Atteso: nessun rilievo bloccante aperto.
- [ ] **Step 4: Commit** `git commit -m "feat(community): migrazione Supabase (profili, voti, commenti, segnalazioni) e guida di setup"`

---

### Task 4: Client Supabase e livello dati

**Files:**
- Modify: `src/lib/supabase.ts`
- Create: `src/data/community.ts`, `src/domain/communityTypes.ts`
- Create: `src/domain/communityMap.ts` (mapper puri)
- Modify: `src/data/repository.ts` (directory sempre locale)
- Test: `src/domain/communityMap.test.ts`

**Interfaces:**
- Consumes: `Rating` (Task 1), `supabase: SupabaseClient | null` esistente.
- Produces:
  - `src/lib/supabase.ts`: `export const communityAvailable: boolean`; client con `auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: Platform.OS === 'web' }`.
  - `communityTypes.ts`: `RatingStats = { loungeKey: string; average: number | null; count: number }`, `CommunityComment = { id: string; loungeKey: string; nickname: string; body: string; createdAt: string; mine: boolean; hidden: boolean }`.
  - `communityMap.ts`: `mapComment(row: { id: string; lounge_key: string; body: string; created_at: string; hidden: boolean; user_id: string; comment_author_nickname: string | null }, myUserId: string | null): CommunityComment` (nickname assente → `''`, mai l'email) e `mapStats(row: { lounge_key: string; avg_rating: number | null; rating_count: number } | null, loungeKey: string): RatingStats` (nessuna riga → `{average:null,count:0}`).
  - `data/community.ts`: `getRatingStats(loungeKey)`, `getRatingStatsMany(loungeKeys: string[]): Promise<Map<string, RatingStats>>`, `getComments(loungeKey, page: number): Promise<CommunityComment[]>` (20 per pagina, più recenti prima), `getMyRating(loungeKey): Promise<Rating | null>`, `setRating(loungeKey, rating: Rating)` (upsert), `saveComment(loungeKey, body: string)` (upsert dopo `validateComment`), `deleteMyReview(loungeKey)` (cancella voto e commento propri), `reportComment(commentId: string, reason?: string)`. Tutte lanciano `Error('community-unavailable')` se `!communityAvailable`.

- [ ] **Step 1: Test che falliscono** in `communityMap.test.ts`: `mapStats(null,'fco-x')` → `{loungeKey:'fco-x',average:null,count:0}`; `mapStats({lounge_key:'fco-x',avg_rating:4.5,rating_count:2},'fco-x')` → `{…average:4.5,count:2}`; `mapComment` con `user_id === myUserId` → `mine:true`, con `myUserId = null` → `mine:false`; `comment_author_nickname: null` → `nickname:''`.
- [ ] **Step 2: Esegui** `npm test` → FAIL.
- [ ] **Step 3: Implementa** i mapper, i tipi, la modifica a `supabase.ts` e `data/community.ts` (le query selezionano solo colonne pubbliche; `getComments` seleziona `id,lounge_key,body,created_at,hidden,user_id,comment_author_nickname` — campo calcolato SQL, perché i commenti puntano a `auth.users` e non c'è relazione da incorporare; `saveComment` fa upsert con `onConflict: 'lounge_key,user_id'`; `getMyRating` legge solo il proprio voto (policy "read own rating"); le medie vengono dalla vista `lounge_rating_stats`; `reportComment` non chiede la riga indietro e tratta gli errori `23505` e `42501` come "già segnalato / non disponibile"). **Disaccoppia la directory**: `src/data/repository.ts` legge sempre i dati locali (`data/pilot`), senza più il ramo Supabase (aeroporti, programmi, lounge); rimuovi il codice remoto che resta inutilizzato (incl. `mapLounge`), così `npx expo lint` resta a 0 errori e l'elenco lounge funziona anche con `.env` impostato.
- [ ] **Step 4: Esegui** `npm test && npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(community): client persistente e livello dati"`

---

### Task 5: Stato di autenticazione e schermata account

**Files:**
- Create: `src/state/auth.tsx`, `src/app/account.tsx`
- Modify: `src/lib/authErrors.ts` e test `src/lib/authErrors.test.ts` (il messaggio generico `database error saving new user`, che Supabase restituisce quando il trigger sul nickname fallisce per una gara dopo il pre-controllo, si mappa a `nicknameTaken`; aggiungi il test)
- Modify: `src/app/_layout.tsx` (aggiungere `AuthProvider` dentro `LocalStateProvider` e `<Stack.Screen name="account" />`), `src/app/index.tsx` (icona account accanto al portafoglio), `src/i18n/locales/{it,en,es,de,fr,pl}.json`

**Interfaces:**
- Consumes: `supabase`, `communityAvailable`; `mapAuthError`, `AuthErrorCode`; `parseAuthUrl`; `validateNickname`, `validateEmail`, `validatePassword`.
- Produces: `useAuth(): { status: 'loading' | 'out' | 'in'; userId: string | null; nickname: string | null; signUp(email: string, password: string, nickname: string): Promise<{ needsConfirmation: boolean }>; signIn(email: string, password: string): Promise<void>; signOut(): Promise<void>; resendConfirmation(email: string): Promise<void>; handleAuthUrl(url: string): Promise<AuthLink> }`. Le funzioni lanciano `Error` il cui `message` è un `AuthErrorCode`.

- [ ] **Step 1: Implementa `AuthProvider`/`useAuth`** in `src/state/auth.tsx`: legge la sessione all'avvio (`supabase.auth.getSession`) e ascolta `onAuthStateChange`; carica il nickname da `member_profiles` (`select('nickname')` con `eq('user_id', id)`: colonne esplicite, mai `*`); **prima di `signUp`**, dopo la validazione locale del Task 1, chiama `supabase.rpc('nickname_available', { p_nickname })` e se risponde `false` lancia `nicknameTaken` (la funzione risponde `false` sia per nickname non valido sia per occupato, per questo si valida prima in locale); `signUp` passa `options: { data: { nickname }, emailRedirectTo }` dove `emailRedirectTo` è `window.location.origin` su web e `Linking.createURL('account')` in app; se `data.session` è `null` → `needsConfirmation: true`. Ascolta `Linking.addEventListener('url')` e l'URL iniziale, e li passa a `handleAuthUrl` (imposta la sessione con `setSession`). Se `!communityAvailable`: `status: 'out'` e le azioni lanciano `'unknown'`.
- [ ] **Step 2: Implementa `src/app/account.tsx`**: `TopBar`; se non configurato mostra "La community non è ancora attiva su questa installazione"; ospite: schede "Accedi" / "Registrati" (email, password, nickname solo in registrazione) con validazione inline usando le funzioni del Task 1 e messaggi per ogni `AuthErrorCode`; dopo la registrazione mostra "Controlla la posta e conferma l'indirizzo" e un pulsante "Invia di nuovo l'email"; con `emailNotConfirmed` offre lo stesso pulsante; loggato: nickname, e-mail (solo a sé stesso), "Esci". Il pulsante di invio è disabilitato durante la richiesta (nessun doppio invio). Per un link di ritorno con errore mostra sempre il testo fisso `account.linkError`, **mai** il testo che arriva nel link (un link costruito ad arte non deve poter mostrare testo arbitrario).
- [ ] **Step 3: Aggiungi le chiavi i18n** in tutte e 6 le lingue: `nav.account`, `account.title`, `account.signIn`, `account.signUp`, `account.email`, `account.password`, `account.nickname`, `account.submitSignIn`, `account.submitSignUp`, `account.signOut`, `account.checkMail`, `account.resend`, `account.resent`, `account.unavailable` (testo fisso: "La community non è ancora attiva su questa installazione" e traduzioni), `account.linkError`, e `account.error.<AuthErrorCode>` per ogni codice del Task 2, più `account.nicknameError.<NicknameError>` e `account.passwordError.tooShort`.
- [ ] **Step 4: Verifica** `npm test` (il test sulle chiavi passa), `npm run typecheck`, `npx expo lint`; nel browser su `/account` senza `.env`: compare l'avviso "non attiva", nessun errore in console.
- [ ] **Step 5: Commit** `git commit -m "feat(community): stato auth e schermata account"`

---

### Task 6: Aerei per il voto e sezione "Voti e commenti"

**Files:**
- Create: `src/components/PlaneRating.tsx`, `src/components/CommunitySection.tsx`
- Modify: `src/app/lounge/[id].tsx`, `src/i18n/locales/*.json`

**Interfaces:**
- Consumes: `useAuth`, `getRatingStats`, `getComments`, `getMyRating`, `setRating`, `saveComment`, `formatAverage`, `validateComment`, `communityAvailable`.
- Produces: `PlaneRating({ value, onChange?, size? }: { value: number; onChange?: (r: Rating) => void; size?: number })` — 5 `Ionicons` `airplane` (pieni oro per i valori raggiunti, `airplane-outline` per gli altri), accessibile (`accessibilityRole="adjustable"` in input, etichetta "n su 5"); `CommunitySection({ loungeKey }: { loungeKey: string })`.

- [ ] **Step 1: Implementa `PlaneRating`** con valore decimale arrotondato al più vicino per la sola visualizzazione.
- [ ] **Step 2: Implementa `CommunitySection`** con gli stati: non configurato → "La community non è ancora attiva su questa installazione"; caricamento; zero voti → "Nessun voto ancora" (mai una media inventata); con voti → media (`formatAverage`) + aerei + conteggio; ospite → pulsante "Accedi per votare" verso `/account`; loggato → modulo (aerei toccabili + campo testo con contatore `n/500` + "Pubblica"), errori di validazione e di rete senza perdere il testo, pulsante disabilitato durante l'invio; elenco dei commenti (nickname, aerei del loro voto non richiesti: solo testo e data) con "Mostra altri" per la pagina successiva.
- [ ] **Step 3: Inserisci** `<CommunitySection loungeKey={lounge.id} />` in `src/app/lounge/[id].tsx` dopo i Servizi e prima dei Link utili (sostituisce il segnaposto di affollamento solo per la parte community, non per `CrowdReport`).
- [ ] **Step 4: Chiavi i18n** (6 lingue): `community.title`, `community.noRatings`, `community.ratingCount_one/_other` (e `_few/_many` in polacco), `community.signInToVote`, `community.yourRating`, `community.commentPlaceholder`, `community.publish`, `community.published`, `community.charCount`, `community.showMore`, `community.noComments`, `community.error.empty`, `community.error.tooLong`, `community.error.network`, `community.error.generic`.
- [ ] **Step 5: Verifica** `npm test && npm run typecheck && npx expo lint`; nel browser (senza `.env`): scheda lounge con avviso "non attiva", nessun errore.
- [ ] **Step 6: Commit** `git commit -m "feat(community): voto con aerei e commenti sulla scheda lounge"`

---

### Task 7: Segnalazione, modifica e cancellazione

**Files:**
- Modify: `src/components/CommunitySection.tsx`, `src/i18n/locales/*.json`

**Interfaces:**
- Consumes: `reportComment`, `deleteMyReview`, `CommunityComment.mine`, `.hidden`.

- [ ] **Step 1: Aggiungi "Segnala"** a ogni commento altrui (conferma con `Sheet`, motivo facoltativo ≤ 200 caratteri); dopo l'invio mostra "Grazie, lo controlleremo"; ospite → rimanda a `/account`; una seconda segnalazione dello stesso commento mostra "Hai già segnalato questo commento" (errore di unicità mappato).
- [ ] **Step 2: Sul proprio commento**: "Modifica" (riempie il modulo) e "Elimina" (conferma; cancella voto e commento). Se `hidden` è vero, mostra al solo autore "Il tuo commento è in revisione" e non lo mostra agli altri (già filtrato dalla query).
- [ ] **Step 3: Chiavi i18n** (6 lingue): `community.report`, `community.reportThanks`, `community.reportAlready`, `community.reportReason`, `community.edit`, `community.delete`, `community.deleteConfirm`, `community.inReview`.
- [ ] **Step 4: Verifica** `npm test && npm run typecheck && npx expo lint`.
- [ ] **Step 5: Commit** `git commit -m "feat(community): segnalazione, modifica ed eliminazione"`

---

### Task 8: Recupero password (fase eliminabile)

**Files:**
- Modify: `src/state/auth.tsx`, `src/app/account.tsx`, `src/i18n/locales/*.json`

**Interfaces:**
- Produces: `useAuth().sendPasswordReset(email: string): Promise<void>` e `updatePassword(newPassword: string): Promise<void>`.

- [ ] **Step 1:** "Ho dimenticato la password" in `/account` invia `resetPasswordForEmail(email, { redirectTo })` (stessa logica di ritorno del Task 5).
- [ ] **Step 2:** Quando `handleAuthUrl` restituisce `type: 'recovery'`, `/account` mostra il modulo "Nuova password" (≥ 8 caratteri) e chiama `updatePassword`.
- [ ] **Step 3:** Chiavi i18n in 6 lingue (`account.forgot`, `account.resetSent`, `account.newPassword`, `account.passwordUpdated`).
- [ ] **Step 4:** `npm test && npm run typecheck && npx expo lint` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(community): recupero password"`

---

### Task 9: Media nell'elenco aeroporto (fase eliminabile)

**Files:**
- Modify: `src/app/airport/[iata].tsx`

**Interfaces:**
- Consumes: `getRatingStatsMany(keys: string[])`, `formatAverage`.

- [ ] **Step 1:** Dopo il caricamento delle lounge, una sola chiamata `getRatingStatsMany(lounges.map(l => l.id))`; se `!communityAvailable` non si chiama nulla.
- [ ] **Step 2:** Sotto il nome di ogni lounge, se `count > 0`, mostra un aereo oro e la media (`formatAverage`), altrimenti nulla.
- [ ] **Step 3:** Verifica `npm run typecheck && npx expo lint` e nel browser che senza `.env` l'elenco sia identico a prima.
- [ ] **Step 4: Commit** `git commit -m "feat(community): media voti nell'elenco lounge"`

---

### Task 10: Verifica finale e revisioni

**Files:** nessuno nuovo (eventuali correzioni).

- [ ] **Step 1:** `npm test` (tutti PASS), `npm run typecheck` (nessun errore), `npx expo lint` (0 errori).
- [ ] **Step 2: Revisione di sicurezza** con la skill `ecc:security-review` su `supabase/migrations/20261119000000_community.sql`, `src/state/auth.tsx`, `src/data/community.ts`, `src/lib/authLinks.ts`: nessun segreto nel client oltre alla chiave anon, nessuna e-mail esposta ad altri, nessun URL di ritorno non controllato; correggi i rilievi.
- [ ] **Step 3: Controllo nel browser** (senza `.env`): home con icona account, `/account`, scheda lounge e lista aeroporto mostrano l'avviso "non attiva" e nessun errore in console; in dark/mobile il layout regge (390 px).
- [ ] **Step 4: Checklist manuale con un progetto Supabase reale** (da fare con Giovanni, dopo `docs/community-setup.md`): registrazione → arriva l'email → il link riporta nell'app/web già collegati; accesso con email non confermata → messaggio + reinvio; voto e commento compaiono e si modificano; stesso nickname con maiuscole diverse è rifiutato; `Admin` è rifiutato; 3 segnalazioni da 3 account nascondono il testo e lasciano il voto; un secondo commento dello stesso utente sulla stessa lounge aggiorna il primo.
- [ ] **Step 5: Commit** eventuali correzioni e apri la pull request con `gh pr create` (descrizione senza righe di attribuzione).

---

## Self-review (copertura della spec)

- Accesso email+password+nickname, conferma accesa, link web/app → Task 2, 3, 5. Recupero password → Task 8.
- Lettura pubblica, un voto e un commento per persona, 500 caratteri, modifica/elimina → Task 1, 3, 4, 6, 7.
- Media sulla scheda e (opzionale) nell'elenco → Task 6, 9. Segnalazioni e nascondi a 3 → Task 3 (trigger), 7 (UI).
- 6 lingue, avviso se non configurato, nessun dato inventato → Task 5–7 e Review Focus.
- Nickname riservati/unici/limiti → Task 1 e 3. Chiave `lounge_key` e vincolo → Task 3 e 4.
- Fuori scope (foto, "sono in lounge", chat, social login) non compaiono. Il wallet non viene mai inviato: nessun task lo tocca.
