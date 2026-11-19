# Community sul backend esistente — piano di implementazione (v2)

> **Per chi esegue:** `superpowers:subagent-driven-development`. Continua il piano `2026-11-19-community-login-ratings.md`: i suoi Task 1, 2, 4, 5 sono già committati (da adattare qui); il suo Task 3 è sostituito dal V1; i suoi Task 6–10 sono sostituiti dai V4–V9.

**Obiettivo:** account, check-in «sono in lounge», voto 1–5 con gli aerei e commenti (≤ 280 caratteri) usando il backend già presente nel progetto Supabase LoungeCompy, senza modificarlo.

**Architettura:** `supabase-js` dall'app verso tabelle e funzioni esistenti (`ratings`, `profiles`, `reports`, `do_checkin`, `my_checkins`, `lounge_stats`). Le regole pure (validazione, mapper, corrispondenza degli id) stanno in `src/domain` e sono testate con `node:test`; la directory delle lounge resta locale.

**Spec:** `docs/superpowers/specs/2026-11-19-community-existing-backend-addendum.md` (contratto del backend e comportamento) e, per il resto, `2026-11-19-community-login-ratings-design.md`.

## Vincoli globali

- **Non modificare nulla nel progetto Supabase** (nessuna migrazione, nessuna scrittura di prova): l'app parla solo con ciò che esiste.
- Il wallet resta solo sul dispositivo: **non usare** la tabella `user_wallet`.
- 6 lingue (it, en, es, de, fr, pl); stesse chiavi (il test dei locali lo impone).
- Nessun dato inventato: zero voti = «Nessun voto ancora».
- Voto intero 1–5; commento facoltativo, 1–280 caratteri dopo il trim; nome pubblico 3–20 caratteri `[A-Za-z0-9_.-]` (il database accetta fino a 40).
- Id lounge: l'app usa `fco-primeclass`, il database `fco-5`; si converte con `communityLoungeId`; senza corrispondenza → «Non ancora disponibile per questa lounge», nessuna chiamata.
- Check-in: posizione chiesta **solo al tocco**, entro 6 km dall'aeroporto (admin ovunque), una volta ogni 2 ore per lounge; la posizione non si salva né si registra nei log.
- Segnalazione di un voto: `reports` con `target_type: 'rating'` e `target_ref: '<user_id>|<lounge_id del database>'`.
- Mai loggare token, email, password o coordinate.
- Design: palette oro `#A8812E` / navy `#0B2545`, font Jost, riuso di `Screen`, `Text`, `Button`, `Sheet`, `TopBar`.

## Review Focus

1. **Voto senza check-in** (insert negata con codice `42501`): messaggio chiaro «Fai prima il check-in» e il testo scritto non va perso.
2. **Check-in troppo lontano / doppio / senza permesso posizione / posizione non disponibile**: ogni caso ha un messaggio dedicato, nessuna schermata vuota, nessun doppio invio.
3. **Lounge senza corrispondenza** (16 locali) e **utente non collegato o con email non confermata**: stati distinti, nessun errore in console.
4. **Commento di soli spazi o emoji, oltre 280 caratteri**: rifiutato prima della rete.
5. **Segnalare il proprio voto o un voto già segnalato** e **voto nascosto dall'admin** (lo vede solo l'autore, «in revisione»).

---

### Task V1: Pulizia, corrispondenza degli id e guida

**Files:**
- Delete: `supabase/migrations/20261119000000_community.sql`, `docs/community-setup.md` (versione vecchia)
- Create: `data/community-lounge-ids.json` (mappa `{ "<id app>": "<id database>" }`, 123 voci), `src/domain/communityIds.ts`, `src/domain/communityIds.test.ts`, `docs/community-setup.md` (nuova)

**Interfaces:**
- Produces: `communityLoungeId(localKey: string): string | null`.

- [ ] **Step 1: Test che falliscono** in `communityIds.test.ts`: `communityLoungeId('fco-primeclass') === 'fco-5'`; una chiave sconosciuta (`'xxx-nope'`) e una delle 16 senza corrispondenza (`'mxp-lufthansa'`, `'fra-lh-welcome'`) → `null`; il JSON ha esattamente 123 voci; tutti i valori sono unici e rispettano `^[a-z]{3}-\d{1,2}$`; tutti i valori compaiono nell'elenco DB di riferimento: `['fco-1' … ]` non serve: basta l'unicità e il formato.
- [ ] **Step 2: Genera la mappa** con uno script usa-e-getta (non committarlo): per ogni lounge dei file `data/pilot/raw/*.json` abbina per aeroporto + nome normalizzato (minuscole, senza accenti, trattini uniformati) l'elenco DB salvato in `.superpowers/sdd/2026-11-19-community-login-ratings/db-lounges.txt` (formato `id|IATA|nome`, voci separate da ` ## `); atteso 123 abbinate, 16 senza corrispondenza, 0 ambigue.
- [ ] **Step 3: Implementa** `communityLoungeId` (import del JSON con `with { type: 'json' }` nei test e import normale in app).
- [ ] **Step 4: Elimina la migrazione e la vecchia guida; scrivi la nuova** `docs/community-setup.md` per un non esperto: usare il progetto esistente; `.env` con `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` (mai la chiave service_role); Authentication → Email: conferma email accesa (già), URL di ritorno consentiti `http://localhost:8081/**`, `loungecompy://**` e l'indirizzo pubblico futuro; come diventare admin per provare i check-in ovunque (inserire la propria email in `admin_invites` PRIMA di registrarsi; dalla dashboard); come funziona il check-in; moderazione dalla dashboard (`reports`, `ratings.hidden`); i rilievi di sicurezza dell'addendum da riferire al proprietario.
- [ ] **Step 5: Verifica** `npm test && npm run typecheck && npx expo lint`; **Commit** `feat(community): mappa id lounge app→database e guida per il progetto esistente`.

---

### Task V2: Regole e dati adattati al backend esistente

**Files:**
- Modify: `src/domain/community.ts` (+ test), `src/domain/communityTypes.ts`, `src/domain/communityMap.ts` (+ test), `src/data/community.ts`, `src/lib/authErrors.ts` (+ test)

**Interfaces:**
- Consumes: `communityLoungeId` (V1), `Rating`, `validateComment`, `supabase`, `communityAvailable`.
- Produces:
  - `MAX_COMMENT = 280`; rimuovi `LOUNGE_KEY_RE`, `RESERVED_NICKNAMES` solo se non più usati (altrimenti lasciali).
  - `RatingStats = { loungeId: string; average: number | null; count: number; visits30d: number }`
  - `CommunityRating = { loungeId: string; userId: string; nickname: string; stars: Rating; comment: string | null; createdAt: string; mine: boolean; hidden: boolean }`
  - `CheckinResult = { ok: true; verified: boolean; km: number | null } | { ok: false; reason: 'far'; km: number | null; airport: string } | { ok: false; reason: 'duplicate' }`
  - `mapStats(row: { lounge_id: string; avg_stars: number | null; n_ratings: number; visits_30d: number }): RatingStats`; `mapRating(row: { user_id: string; lounge_id: string; stars: number; comment: string | null; hidden: boolean; created_at: string; profiles: { display_name: string | null } | null }, myUserId: string | null): CommunityRating`; `mapCheckin(json: unknown): CheckinResult` (valori inattesi → errore `generic`).
  - `data/community.ts` (ogni funzione prende l'**id dell'app** e lo converte; senza corrispondenza lancia `Error('lounge-unavailable')`; con `!communityAvailable` lancia `Error('community-unavailable')`): `getAirportStats(airportIata: string, localKeys: string[]): Promise<Map<string /* id app */, RatingStats>>` (una sola chiamata `rpc('lounge_stats')`); `getRatings(localKey, page: number): Promise<CommunityRating[]>` (voti con commento non vuoto e non nascosti, `profiles(display_name)` incorporato, più recenti prima, 20 per pagina); `getMyRating(localKey): Promise<CommunityRating | null>`; `saveRating(localKey, stars: Rating, comment: string | null)` (upsert `onConflict: 'user_id,lounge_id'`; errore `42501` → `Error('needCheckin')`); `deleteMyRating(localKey)`; `reportRating(localKey, ratedUserId: string, reason?: string)` (`reports`, senza chiedere la riga indietro); `checkin(localKey, occupancy: 'empty' | 'normal' | 'full', coords: { lat: number; lon: number } | null): Promise<CheckinResult>`; `myCheckinCount(localKey): Promise<number>`.
  - Errori mappati: rete → `network`, altro → `generic`; i codici propri non si rimappano.

- [ ] **Step 1: Test che falliscono**: `validateComment('x'.repeat(281))==='tooLong'` e `('x'.repeat(280))===null`; `mapStats`: riga con `avg_stars: null, n_ratings: 0` → `{average:null,count:0}`; `mapRating` con `profiles: null` → `nickname:''`, `user_id===myUserId` → `mine:true`, `hidden` conservato; `mapCheckin({ok:true,verified:true,km:2})`, `({ok:false,km:12,ap:'FCO'})` → `far`, `({ok:false,dup:true})` → `duplicate`, `({})` → lancia `generic`.
- [ ] **Step 2: Esegui** `npm test` → FAIL.
- [ ] **Step 3: Implementa** i mapper, i tipi, `community.ts` e la modifica ai test esistenti (i vecchi test di `communityMap`/`community` sul vecchio schema si riscrivono); in `authErrors.ts` lascia i codici esistenti ma `nicknameTaken`/`nicknameInvalid` non devono più essere prodotti da altro che dal pre-controllo locale.
- [ ] **Step 4: Verifica** `npm test && npm run typecheck && npx expo lint`; **Commit** `feat(community): dati sul backend esistente (voti, check-in, segnalazioni, statistiche)`.

---

### Task V3: Account sul backend esistente

> **SUPERATO** nelle parti su password e link: l'accesso è solo con codice via e-mail (addendum, «Accesso con codice»).

**Files:**
- Modify: `src/state/auth.tsx`, `src/app/account.tsx`, `src/i18n/locales/*.json`

**Interfaces:**
- Consumes: Task 5 già fatto; `profiles`.
- Produces: `useAuth()` come ora, più `isAdmin: boolean`; `signUp(email, password, nickname)` passa i metadati **`full_name: nickname`** (il database lo usa come nome pubblico) e non chiama più `nickname_available`.

- [ ] **Step 1:** togli ogni uso di `member_profiles` e di `rpc('nickname_available')`; carica `profiles` con `.select('display_name, role').eq('id', userId).maybeSingle()` (colonne esplicite); `nickname = display_name`, `isAdmin = role === 'admin'`.
- [ ] **Step 2:** in `/account` (registrazione) mostra, prima del pulsante, il testo «Nome, voti e commenti sono pubblici» (chiave `account.publicNotice`, 6 lingue); l'errore `nicknameTaken` non si mostra più.
- [ ] **Step 3: Verifica** `npm test && npm run typecheck && npx expo lint`; browser (senza credenziali): `/account` mostra l'avviso «non attiva»; **Commit** `feat(community): account sul backend esistente (nome pubblico via full_name)`.

---

### Task V4: Check-in «sono in lounge»

**Files:**
- Create: `src/components/CheckinSheet.tsx`
- Modify: `src/app/lounge/[id].tsx` (rimuovi `CrowdReport`, il vecchio widget locale; aggiungi il pulsante e il pannello), `src/i18n/locales/*.json`

**Interfaces:**
- Consumes: `checkin`, `myCheckinCount`, `CheckinResult`, `useAuth`, `expo-location`.
- Produces: `CheckinSheet({ localKey, visible, onClose, onDone }: { localKey: string; visible: boolean; onClose: () => void; onDone: () => void })`.

- [ ] **Step 1:** `CheckinSheet`: scelta dell'affollamento (Vuota / Normale / Piena), nota «La posizione serve solo a verificare che sei in aeroporto: non viene salvata»; al tocco di «Conferma» chiede il permesso posizione (`Location.requestForegroundPermissionsAsync`), legge la posizione, chiama `checkin`; mostra l'esito: `ok` («Check-in registrato»; se `verified` false, «registrato come admin, posizione non verificata» solo per admin), `far` («Sei a N km dallo scalo: il check-in funziona entro 6 km»), `duplicate` («Hai già fatto il check-in qui nelle ultime 2 ore»), permesso negato / posizione non disponibile (per gli admin si invia `coords: null`), rete.
- [ ] **Step 2:** sulla scheda lounge: ospite → «Accedi per fare il check-in»; senza corrispondenza → «Non ancora disponibile»; collegato → pulsante «Sono in lounge».
- [ ] **Step 3:** chiavi i18n in 6 lingue (`checkin.*`); `npm test && npm run typecheck && npx expo lint`; verifica nel browser dei soli stati senza backend; **Commit** `feat(community): check-in nella lounge con posizione al tocco`.

---

### Task V5: Voti con gli aerei e commenti sulla scheda lounge

**Files:**
- Create: `src/components/PlaneRating.tsx`, `src/components/CommunitySection.tsx`
- Modify: `src/app/lounge/[id].tsx`, `src/i18n/locales/*.json`

**Interfaces:**
- Consumes: V2 (data), V4 (check-in), `useAuth`, `formatAverage`.
- Produces: `PlaneRating({ value, onChange?, size? })` (5 `airplane`/`airplane-outline` oro, accessibile); `CommunitySection({ localKey, airportIata }: { localKey: string; airportIata: string })`.

- [ ] **Step 1:** `PlaneRating` come nel piano originale. 
- [ ] **Step 2:** `CommunitySection` con gli stati: non configurato → «La community non è ancora attiva su questa installazione»; lounge senza corrispondenza → «Non ancora disponibile per questa lounge»; caricamento; zero voti → «Nessun voto ancora»; con voti → media (`formatAverage`) + aerei + conteggio; ospite → «Accedi per votare» verso `/account`; collegato senza check-in (`myCheckinCount === 0`) → «Fai prima il check-in per votare» che apre `CheckinSheet`; con check-in → modulo (aerei toccabili + testo con contatore `n/280` + «Pubblica»), errori di validazione/rete senza perdere il testo, pulsante disabilitato durante l'invio; elenco commenti (nickname, aerei, data, testo) con «Mostra altri».
- [ ] **Step 3:** inserisci `<CommunitySection …/>` in `lounge/[id].tsx` dopo i Servizi e prima dei Link utili; chiavi i18n in 6 lingue (`community.*` come nel piano originale, con `community.needCheckin`).
- [ ] **Step 4:** `npm test && npm run typecheck && npx expo lint`; browser (senza backend): avviso «non attiva», nessun errore in console; **Commit** `feat(community): voti con aerei e commenti sulla scheda lounge`.

---

### Task V6: Segnalazione, modifica, eliminazione e voto nascosto

**Files:** Modify: `src/components/CommunitySection.tsx`, `src/i18n/locales/*.json`

- [ ] **Step 1:** «Segnala» su ogni commento altrui (conferma in `Sheet`, motivo facoltativo ≤ 500 caratteri) → `reportRating`; mai sul proprio; dopo l'invio «Grazie, lo controlleremo».
- [ ] **Step 2:** sul proprio voto: «Modifica» (riempie il modulo) ed «Elimina» (conferma; `deleteMyRating`); se il proprio voto è `hidden`, mostra al solo autore «Il tuo voto è in revisione».
- [ ] **Step 3:** chiavi i18n (`community.report*`, `community.edit`, `community.delete*`, `community.inReview`) in 6 lingue; verifiche come sopra; **Commit** `feat(community): segnala, modifica ed elimina il proprio voto`.

---

### Task V7: Recupero password (fase eliminabile)

> **SUPERATO**: con l'accesso solo a codice non ci sono password né recupero (addendum, «Accesso con codice»).

Come il Task 8 del piano originale (`sendPasswordReset`, `updatePassword`, schermata «Nuova password», chiavi i18n); **Commit** `feat(community): recupero password`.

---

### Task V8: Media nell'elenco aeroporto (fase eliminabile)

**Files:** Modify: `src/app/airport/[iata].tsx`

- [ ] **Step 1:** una sola chiamata `getAirportStats(iata, lounges.map(l => l.id))` quando `communityAvailable`; sotto il nome di ogni lounge, se `count > 0`, aereo oro + media.
- [ ] **Step 2:** verifica che senza backend l'elenco sia identico a prima; **Commit** `feat(community): media voti nell'elenco lounge`.

---

### Task V9: Verifica finale e revisioni

- [ ] **Step 1:** `npm test`, `npm run typecheck`, `npx expo lint` (0 errori).
- [ ] **Step 2:** revisione di sicurezza (skill `ecc:security-review`) su `src/state/auth.tsx`, `src/data/community.ts`, `src/lib/authErrors.ts`, `src/components/CheckinSheet.tsx`: nessun segreto, nessuna coordinata o email nei log, input validati.
- [ ] **Step 3:** controllo nel browser senza credenziali (stati «non attiva» e «non disponibile»), mobile 375 px e desktop.
- [ ] **Step 4: checklist manuale con il backend reale** (da fare con Giovanni, account admin invitato prima): registrazione → email di conferma → rientro → check-in (admin ovunque) → voto con commento → compare in lista → modifica → segnala da un secondo account → l'admin la vede in `reports` → l'admin mette `hidden=true` → l'autore vede «in revisione», gli altri non lo vedono e la media non lo conta.
- [ ] **Step 5:** apri la pull request con `gh pr create`.

## Self-review (copertura)

Account → V3; id → V1; dati → V2; check-in → V4; voti/commenti → V5; segnalazione/modifica → V6; recupero password → V7; medie → V8; verifica → V9. Foto, preferiti, wallet, eventi: fuori scope (addendum).
