# LoungeCompy

App + web (un solo codice, Expo Router) che dice in quali lounge entri con ciò che hai in tasca e quanto paghi davvero.
Contesto completo e regole: [CLAUDE.md](CLAUDE.md).

## Avvio

```bash
npm install
npm run web      # web su http://localhost:8081
npm run ios      # Expo Go / simulatore iOS
npm run android
```

Senza `.env` l'app usa solo i dati di riferimento in `data/` (5 aeroporti pilota, programmi) e **non mostra lounge**: nessun dato inventato.
Per collegare Supabase copia `.env.example` in `.env` e applica `supabase/migrations/` + `supabase/seed.sql`.

## Controlli

```bash
npm test          # motore di accesso + parità chiavi i18n (node:test)
npm run typecheck
npx expo lint
```

## Struttura

| Percorso | Cosa |
|---|---|
| `src/domain/access.ts` | Motore di accesso 🟢🟡🔴 (puro, testato) |
| `src/app/` | Schermate (Expo Router): home, aeroporto, lounge, wallet, impostazioni |
| `src/components/`, `src/theme/` | Design system (blu notte `#0B2545`, ambra `#F0A202`, Montserrat) |
| `src/i18n/` | IT · EN · FR · DE · ES |
| `src/state/local.tsx` | Wallet ospite + ultimi 2 aeroporti — solo sul dispositivo |
| `src/data/` | Repository: Supabase se configurato, altrimenti `data/*.json` |
| `supabase/` | Schema (RLS inclusa) e seed anagrafico |
| `docs/pilot/` | Kit Fase 0: procedura, template CSV, log costi |
| `assets/brand/` | Da riempire con gli asset ufficiali del marchio |

## Pagine per motori di ricerca e assistenti AI

`npm run export:web` esporta l'app in `dist/` e poi lancia `scripts/build-seo.mjs`, che dagli stessi dati dell'app (`data/pilot/raw`, `data/programs.json`) genera:

- `index.html`: shell dell'app con meta, Open Graph, JSON-LD e una vetrina leggibile senza JavaScript; `404.html` resta la shell pulita per le rotte dell'app.
- `a/<IATA>.html`, `l/<id>.html`, `p/<id>.html`: schede aeroporto, lounge e programma, con fonte e data di verifica.
- `sitemap.xml`, `robots.txt`, `llms.txt` e i redirect dai vecchi indirizzi `l/<iata>-<n>.html` (`data/seo/legacy-lounge-ids.json`).

In pubblicazione vanno copiati anche `a/`, `l/`, `p/`, `404.html`, `sitemap.xml`, `robots.txt` e `llms.txt`.
