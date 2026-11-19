# Passaggio di consegne — Fase 2 (redesign visivo)

Questo documento serve a una nuova sessione Claude (anche su un altro account) per riprendere il lavoro su LoungeCompy senza dover rileggere tutta la chat precedente. Leggilo tutto prima di iniziare.

## Dove siamo

**Fase 1 (dati) è completa e già su `main`, pushata su GitHub.** Ha portato nel repo 31 aeroporti e 123 lounge reali (prima erano 5/39), unendoli con cura ai dati già curati senza perdere dettaglio, aggiunto Amex Platinum/Diners Club come programmi, e una sezione "Servizi" (doccia, bar, birra, cibo) nella scheda lounge. Lo strumento che ha fatto l'import (`scripts/import-artifact-pilot.mjs` + `scripts/artifact-import/*.mjs`) resta nel repo apposta: va rilanciato ogni volta che Giovanni o il suo socio hanno nuovi dati (email, siti, ecc. — vedi `docs/pilot/research-spec.md` per il formato se si aggiorna a mano).

Per i dettagli di cosa è stato deciso e perché in Fase 1 (molte scelte tecniche su come trattare prezzi/accesso non inventati), vedi:
- `docs/superpowers/specs/2026-11-19-artifact-pilot-data-import-design.md` (il design)
- `docs/superpowers/plans/2026-11-19-artifact-pilot-data-import.md` (il piano eseguito, 10 task)
- commit `97f078a..4f89b0e` su `main` per lo storico completo

Due piccole cose rimaste in sospeso da Fase 1, **non bloccanti, non legate alla Fase 2**:
- A Francoforte (FRA) due lounge "Air France" potrebbero essere la stessa sala fisica, non riconosciute come tali dal matching automatico.
- 5 lounge unite non hanno ereditato l'area Schengen/extra-Schengen dall'artefatto quando il dato curato era già vuoto (il merge aggiorna solo i valori già presenti, non riempie i vuoti).

## Cos'è la Fase 2

**Obiettivo:** applicare il redesign visivo che il socio di Giovanni ha preparato in un secondo artefatto Claude, senza toccare dati, motore di accesso o architettura (quelli sono a posto, Fase 1).

**Fonte del design:** un artefatto Claude condiviso dal socio — stesso tipo di link usato in Fase 1 (`https://claude.ai/artifact/...`). **Giovanni deve fornire il link esatto** del prototipo di design (potrebbe essere lo stesso già usato in Fase 1, `AHnmeYpjGzGhrBPfqhbeDR`, che in realtà conteneva sia dati che un mockup di una schermata — ricontrollare, potrebbe bastare quello, o essercene uno più completo e recente da chiedere).

### Cosa si sa già del design del prototipo (da un'ispezione fatta in Fase 1, potrebbe essere superato da una versione più recente)

Il prototipo era una pagina HTML autonoma con 4 schermate (`v-home`, `v-airport`, `v-lounge`, `v-wallet`), in italiano, con:

- **Palette:** `--navy:#0B2545` (uguale all'app attuale), `--gold:#A8812E` (al posto dell'attuale ambra `#F0A202`), `--gold-soft:#F6F0E3`, più colori semantici per gli stati di accesso (`--free:#2F7A57`, `--pay:#A8812E`, `--no:#A5433F`).
- **Font:** Jost (Google Font, pesi 200-500, anche corsivo) al posto di Montserrat.
- **Tagline:** "Dove entri. *Cosa* trovi." (gioco di parole, corsivo su "Cosa" in oro) — diversa dall'attuale "In quale lounge puoi entrare?".
- **Ricerca:** placeholder "Aeroporto, città o IATA", pulsante "Usa la mia posizione".
- **Wallet:** descritto come 100% locale, "nessun account, nulla arriva ai nostri server" (messaggio già presente anche nell'app attuale, verificare coerenza).
- **Lingue:** 6 invece delle attuali 5 — aggiunge il **polacco**. L'oggetto `I18N` del prototipo aveva già le traduzioni EN complete da cui si può partire anche per le altre lingue se mancano chiavi.
- **Altri dettagli:** ricerca con filtro IA (placeholder, "arriva con la beta" — già presente anche nell'app attuale su `airport/[iata].tsx`), icone amenity (doccia, birra alla spina, cocktail, cucina calda, zona quiet), frasi di esempio per la ricerca IA in tutte le lingue.

Questo è tutto quello che si sapeva alla fine di Fase 1: **vanno riletti il/i link artefatto forniti da Giovanni per avere il quadro aggiornato e completo**, specialmente se il socio ha preparato qualcosa di più recente o più esteso solo per il design.

### File dell'app attuale da toccare (riferimento)

- `src/theme/tokens.ts` — unica fonte di colori/spaziature/tipografia (`brand.navy`, `brand.amber`, `font.*` basato su `@expo-google-fonts/montserrat`).
- `src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/airport/[iata].tsx`, `src/app/lounge/[id].tsx`, `src/app/wallet.tsx`, `src/app/settings.tsx` — le schermate.
- `src/i18n/locales/{it,en,fr,de,es}.json` — da estendere con `pl.json` se si aggiunge il polacco.
- `src/components/ui` — componenti condivisi (Card, Button, Text, ecc.) da cui passa quasi tutto lo stile.

### Cosa NON cambia in Fase 2

- Il motore di accesso (`src/domain/access.ts`), i dati (`data/`), lo schema Supabase: tutti già a posto, non toccare.
- Il principio "nessun dato inventato": vale anche per i testi, non solo per i prezzi — se il prototipo ha una copy diversa, è solo stile/UX, non deve cambiare cosa viene mostrato come vero.

## Come procedere consigliato

Questa è una fase di **design**, non solo di dati: usare la skill `superpowers:brainstorming` all'inizio (come fatto in Fase 1) per allineare con Giovanni su quanto del redesign applicare in un colpo solo vs. a pezzi, prima di scrivere codice. Il pattern Fase 1 → worktree isolato (`superpowers:using-git-worktrees`) → piano (`superpowers:writing-plans`) → esecuzione (`superpowers:subagent-driven-development`) ha funzionato bene ed è replicabile.

## Setup rapido dell'ambiente

- Repo: `/Users/giox3487/Desktop/loungecompy` (clone locale, `git@github.com:GIOX3487/loungecompy.git` / `https://github.com/GIOX3487/loungecompy`).
- **Node di sistema è troppo vecchio** (v20, serve ≥22 per Expo). Un Node 22.23.5 è già installato in locale in `~/.local-tools/node22/bin` — aggiungilo al PATH prima di ogni comando npm/node: `export PATH="$HOME/.local-tools/node22/bin:$PATH"`.
- Avvio dev server web: `npx expo start --web --port 8081` (o altra porta se occupata).
- Test: `npm test` (motore + i18n), `npm run typecheck`, `npx expo lint`.
- `gh` CLI è già installato e autenticato come GIOX3487 su questo Mac, se serve per PR/issue.
