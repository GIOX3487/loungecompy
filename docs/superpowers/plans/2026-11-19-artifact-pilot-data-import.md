# Import dati pilota dall'artefatto del socio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portare i 31 aeroporti / 123 lounge del database del socio (artefatto Claude) in `data/pilot/raw/*.json`, mantenendo il rigore del motore di accesso esistente (nessun "gratis" inventato) e unendo — non sostituendo — i 5 aeroporti già presenti.

**Architecture:** Uno script di import (`scripts/import-artifact-pilot.mjs`) composto da funzioni pure testabili (parser prezzo, mapper accesso-programma, risolutore fonte, logica di merge), orchestrate da una CLI che legge i fixture estratti dall'artefatto e scrive/aggiorna `data/pilot/raw/<IATA>.json`, `data/airports.json`, `data/programs.json`. Il modello `Lounge` guadagna un campo opzionale `amenities` mostrato nella scheda lounge.

**Tech Stack:** Node 22 (`node --test` per i test, nessun framework esterno), TypeScript per il dominio app, JavaScript (`.mjs`) per lo script di import — stessa convenzione di `scripts/gen-pilot-index.mjs` già presente.

**Spec:** [docs/superpowers/specs/2026-11-19-artifact-pilot-data-import-design.md](../specs/2026-11-19-artifact-pilot-data-import-design.md)

## Global Constraints

- Nessun prezzo o stato "gratis" inventato: se la fonte non lo dice chiaramente, il valore è `null` (principio di `docs/pilot/research-spec.md`, verificato anche da `src/domain/pilot.test.ts`).
- Ogni fonte in `sources[]` deve avere `url` che inizia con `http://` o `https://` e `type` in `['airport_site','operator_site','network','review','photo','blog']` (vincolo già imposto da `src/domain/pilot.test.ts:26-27`).
- Un prezzo (`cost_eur > 0`) non può venire da una fonte `review`/`blog` (`src/domain/pilot.test.ts:46-49`).
- I 5 aeroporti già presenti (FCO, MXP, BGY, NAP, FRA) si **uniscono**, non si sostituiscono: le regole già curate (bambini, validità, Schengen/extra, fonti multiple) restano; si aggiungono solo lounge nuove e fatti che l'artefatto aggiorna davvero.
- I programmi esistenti (Priority Pass, LoungeKey, DragonPass, Revolut Ultra, N26 Metal, HYPE Premium) restano tutti: si aggiungono Amex Platinum e Diners Club, non si rimuove nulla.
- Nessuna modifica a `supabase/migrations`, palette/font/copy delle schermate, o lingua polacca (fuori scopo, fase 2 separata).
- `npm test` e `npm run typecheck` restano verdi a fine lavoro.

## Review Focus

- Un prezzo scritto in formato diverso da "€NN" (es. "45 CHF" senza importo in euro, o "48 €" con simbolo dopo il numero) deve risultare in `cost_eur: null`, mai in un numero indovinato — testato nel Task 2.
- Una lounge che l'artefatto segna come chiusa/sospesa in un aeroporto già presente nel repo (dove oggi risulta `active`) deve passare a `closed`/`temp_closed`: un utente non deve essere mandato a una lounge chiusa — testato nel Task 6.
- Due nomi quasi identici tra dato vecchio e nuovo (es. "Plaza Premium Lounge T3" vs "Plaza Premium Lounge (T3)") non devono generare una lounge duplicata nel merge — testato nel Task 6.
- Un valore in `acc` mai visto nei fixture (diverso da Sì/Sì (fonte secondaria)/Via X/No/Sospeso/Da verificare/n.d.) deve fermare l'import per quella singola regola con un avviso, non per tutto l'aeroporto, e non deve mai diventare silenziosamente "gratis" — testato nel Task 3.
- Eseguire lo script di import senza poi lanciare `npm run pilot:index` lascia l'app a leggere dati vecchi (perché `pilotData.ts` è generato): il Task 8 include questo passaggio esplicito come step di verifica, non solo come nota.

---

## Task 1: Fixture dei dati sorgente

**Files:**
- Create: `scripts/artifact-import/source/db.json`
- Create: `scripts/artifact-import/source/airports.json`
- Create: `scripts/artifact-import/source/programs.json`
- Create: `scripts/artifact-import/airport-metadata.json`
- Create: `scripts/artifact-import/source-lookup.json`
- Test: `scripts/artifact-import/fixtures.test.mjs`

**Interfaces:**
- Produce: i cinque file JSON sopra, consumati da tutti i task successivi. Forme:
  - `db.json`: array di oggetti lounge così come appaiono in `DB` nell'artefatto (stessi campi: `id, ap, name, ta, area, side, pos, hours, acc, price, stay, food, bar, beer, shower, other, note, srcA, srcP, srcS, checked, aliases, operator, status, contacts`).
  - `airports.json`: array con gli stessi campi di `AIRPORTS` nell'artefatto (`iata, city, name, country, departures, departures_checked`).
  - `programs.json`: array con gli stessi campi di `PROGRAMS` nell'artefatto (`id, g, name, sub`).
  - `airport-metadata.json`: `{ [iata: string]: { icao: string, lat: number, lon: number, timezone: string } }`.
  - `source-lookup.json`: `{ [citationName: string]: { type: 'airport_site'|'operator_site'|'network'|'review'|'blog', url: string } }`.

- [ ] **Step 1: Riestrarre i dati grezzi dall'artefatto**

L'artefatto (`https://claude.ai/artifact/AHnmeYpjGzGhrBPfqhbeDR`) è già stato letto in questa conversazione e salvato come HTML. Rileggerlo con il tool Artifact (`action: "read"`) per ottenere il percorso del file HTML salvato di sessione, poi estrarre le tre righe `<script>` che iniziano con `let DB=`, `let AIRPORTS=` e `const PROGRAMS=` (non per numero di riga, che può cambiare se l'artefatto è stato aggiornato — cercare con grep il pattern `^let DB=`/`^let AIRPORTS=`/`^const PROGRAMS=`).

- [ ] **Step 2: Convertire in JSON puro**

Per ciascuna delle tre righe: rimuovere il prefisso (`let DB=`, `let AIRPORTS=`, `const PROGRAMS=`) e il `;` finale, poi `JSON.parse` e riscrivere con `JSON.stringify(x, null, 1)` in `scripts/artifact-import/source/db.json`, `airports.json`, `programs.json`.

- [ ] **Step 3: Scrivere `airport-metadata.json`**

26 nuovi aeroporti (i 5 già in `data/airports.json` — FCO, MXP, BGY, NAP, FRA — non vanno qui). Valori esatti:

```json
{
  "AGP": {"icao":"LEMG","lat":36.6749,"lon":-4.4991,"timezone":"Europe/Madrid"},
  "ALC": {"icao":"LEAL","lat":38.2822,"lon":-0.5582,"timezone":"Europe/Madrid"},
  "AMS": {"icao":"EHAM","lat":52.3086,"lon":4.7639,"timezone":"Europe/Amsterdam"},
  "ARN": {"icao":"ESSA","lat":59.6519,"lon":17.9186,"timezone":"Europe/Stockholm"},
  "ATH": {"icao":"LGAV","lat":37.9364,"lon":23.9445,"timezone":"Europe/Athens"},
  "BCN": {"icao":"LEBL","lat":41.2971,"lon":2.0785,"timezone":"Europe/Madrid"},
  "BER": {"icao":"EDDB","lat":52.3667,"lon":13.5033,"timezone":"Europe/Berlin"},
  "BRU": {"icao":"EBBR","lat":50.9014,"lon":4.4844,"timezone":"Europe/Brussels"},
  "BUD": {"icao":"LHBP","lat":47.4298,"lon":19.2611,"timezone":"Europe/Budapest"},
  "CDG": {"icao":"LFPG","lat":49.0097,"lon":2.5479,"timezone":"Europe/Paris"},
  "CPH": {"icao":"EKCH","lat":55.6180,"lon":12.6508,"timezone":"Europe/Copenhagen"},
  "DUS": {"icao":"EDDL","lat":51.2895,"lon":6.7668,"timezone":"Europe/Berlin"},
  "GVA": {"icao":"LSGG","lat":46.2381,"lon":6.1089,"timezone":"Europe/Zurich"},
  "HEL": {"icao":"EFHK","lat":60.3172,"lon":24.9633,"timezone":"Europe/Helsinki"},
  "LIS": {"icao":"LPPT","lat":38.7813,"lon":-9.1359,"timezone":"Europe/Lisbon"},
  "MAD": {"icao":"LEMD","lat":40.4983,"lon":-3.5676,"timezone":"Europe/Madrid"},
  "MUC": {"icao":"EDDM","lat":48.3538,"lon":11.7861,"timezone":"Europe/Berlin"},
  "OPO": {"icao":"LPPR","lat":41.2481,"lon":-8.6814,"timezone":"Europe/Lisbon"},
  "ORY": {"icao":"LFPO","lat":48.7233,"lon":2.3794,"timezone":"Europe/Paris"},
  "OSL": {"icao":"ENGM","lat":60.1939,"lon":11.1004,"timezone":"Europe/Oslo"},
  "OTP": {"icao":"LROP","lat":44.5711,"lon":26.0850,"timezone":"Europe/Bucharest"},
  "PMI": {"icao":"LEPA","lat":39.5517,"lon":2.7388,"timezone":"Europe/Madrid"},
  "PRG": {"icao":"LKPR","lat":50.1008,"lon":14.2600,"timezone":"Europe/Prague"},
  "VIE": {"icao":"LOWW","lat":48.1103,"lon":16.5697,"timezone":"Europe/Vienna"},
  "WAW": {"icao":"EPWA","lat":52.1657,"lon":20.9671,"timezone":"Europe/Warsaw"},
  "ZRH": {"icao":"LSZH","lat":47.4647,"lon":8.5492,"timezone":"Europe/Zurich"}
}
```

- [ ] **Step 4: Scrivere `source-lookup.json`**

Tabella delle 89 citazioni testuali distinte trovate in `srcA`/`srcP`/`srcS` (dataset del socio) verso `{type, url}`. Costruirla così:
1. Per ogni citazione che è già un dominio nudo (es. `adr.it`, `prioritypass.com`), `url` = `https://` + il dominio, `type` secondo la tabella sotto.
2. Per le citazioni descrittive (non un dominio), usare l'URL del sito ufficiale a cui si riferiscono — vedi tabella sotto.
3. La citazione `"—"` (nessuna fonte) non va nel lookup: è gestita a parte nel Task 4 (nessuna regola creata).

| Citazione (o dominio) | type | url |
|---|---|---|
| adr.it | airport_site | https://www.adr.it |
| aena.es, serviciosvip.aena.es | airport_site | https://www.aena.es, https://serviciosvip.aena.es |
| milanbergamoairport.it, milanairports-shop.com | airport_site | https://www.milanbergamoairport.it, https://www.milanairports-shop.com |
| frankfurt-airport.com | airport_site | https://www.frankfurt-airport.com |
| munich-airport.com, munich-airport.de | airport_site | https://www.munich-airport.com, https://www.munich-airport.de |
| ber.berlin-airport.de, BER.Berlin-Airport.de | airport_site | https://ber.berlin-airport.de |
| brusselsairport.be | airport_site | https://www.brusselsairport.be |
| gva.ch | airport_site | https://www.gva.ch |
| flughafen-zuerich.ch | airport_site | https://www.flughafen-zuerich.ch |
| cph.dk | airport_site | https://www.cph.dk |
| avinor.no | airport_site | https://avinor.no |
| swedavia.com | airport_site | https://www.swedavia.com |
| finavia.fi | airport_site | https://www.finavia.fi |
| aia.gr | airport_site | https://www.aia.gr |
| prg.aero | airport_site | https://www.prg.aero |
| parkolo.bud.hu | airport_site | https://parkolo.bud.hu |
| extime.com | airport_site | https://www.extime.com |
| aeroportoporto.pt | airport_site | https://www.aeroportoporto.pt |
| dus.com, pagina lounge / pagina Emirates Lounge | airport_site | https://www.dus.com |
| Flughafen Wien AG, Business Lounges & Services | airport_site | https://www.viennaairport.com |
| prioritypass.com, Priority Pass, lista DUS, Priority Pass, lista VIE | network | https://www.prioritypass.com |
| dragonpass.com, DragonPass, elenco aeroporti Germania (DUS assente) | network | https://www.dragonpass.com |
| airport.mastercard.com, LoungeKey (airport.mastercard.com), lista DUS | network | https://airport.mastercard.com |
| americanexpress.com, Amex Platinum, Amex Platinum, lista DUS | network | https://www.americanexpress.com |
| americanexpress.ch, Amex Svizzera | network | https://www.americanexpress.ch |
| lufthansa.com, directory lounge e regole di accesso | operator_site | https://www.lufthansa.com |
| iberia.com | operator_site | https://www.iberia.com |
| ita-airways.com | operator_site | https://www.ita-airways.com |
| flycorsair.com | operator_site | https://www.flycorsair.com |
| plazapremiumlounge.com | operator_site | https://www.plazapremiumlounge.com |
| Menzies Aviation, Menzies Aviation, gestore della lounge | operator_site | https://www.menziesaviation.com |
| Emirates, comunicato stampa 19/12/2023 | operator_site | https://www.emirates.com |
| tutte le citazioni con suffisso "(fonte secondaria)" o "(rivenditore)", più LayoverIndex/layoverindex.com/layoverindex.pages.dev, LoungePair/loungepair.com, LoungeReview/loungereview.com/www2.loungereview.com, sleepinginairports.net, reisetopia.de, paliparan.com, awardwallet.com, insideflyer.com, meilenoptimieren.com, travelingformiles.com, passageirodeprimeira.com, borderlyai.com, bestekredittkortet.com, kredittkortlisten.no, routesonline.com, pressreader.com, internationalairportreview.com, varesenews.it, avvenire.it, theflightclub.it / The Flight Club (tornelli), wandernundmehr.at, finnoytravel.com, amsterdamtips.com, amsterdamtourism.org, race.es, airplus.com, airtravelgenius.com, kb.cz, "Barcelona.com su dati Aena", "Aeropuertos del Mundo" / aeropuertosdelmundo.net, expedia.com, lotusmileslounges.vietnamairlines.com, viplounges.com | review | url = `https://` + il dominio quando presente nel nome, altrimenti l'homepage nota della testata citata (es. "The Flight Club (tornelli)" → https://www.theflightclub.it; "Barcelona.com su dati Aena" → https://www.barcelona.com; "Aeropuertos del Mundo" → stesso url di aeropuertosdelmundo.net); mai usate per un prezzo (vincolo già in Global Constraints) |
| "AirConnect", "a.storyblok.com" | *(nessuna, vedi ruling sotto)* | **Ruling (preflight):** per queste 2 citazioni non c'è un sito ufficiale verificabile con sufficiente confidenza (la seconda è un indirizzo di CDN per asset, non una pagina leggibile) — inventare un URL violerebbe lo stesso principio "nessun dato inventato" applicato alle fonti. In `source-lookup.json` vanno marcate esplicitamente come **non risolte**: `{"type": null, "url": null}`. `resolveSource` (Task 4) tratta una voce con `url: null` esattamente come la citazione `"—"`: ritorna `null`, e chi la consuma (Task 5) non crea la regola/fatto che dipendeva solo da quella fonte, invece di far fallire l'intero import. Costo se la ruling è sbagliata: si perdono 1-2 fatti minori (accesso o permanenza di una singola lounge) che restano "dato non disponibile" invece che una regola con fonte — nessun rischio di dato inventato, solo un piccolo di dettaglio in meno. |

- [ ] **Step 5: Scrivere il test delle fixture**

```js
// scripts/artifact-import/fixtures.test.mjs
test('db.json ha 123 lounge su 31 aeroporti', () => { /* legge db.json, assert.equal(db.length, 123); assert.equal(new Set(db.map(l=>l.ap)).size, 31) */ });
test('airports.json ha 31 aeroporti', () => { /* assert.equal(airports.length, 31) */ });
test('programs.json ha 5 programmi con id pp,lk,dp,amex,diners', () => { /* ... */ });
test('airport-metadata.json copre esattamente i 26 IATA non già in data/airports.json', () => { /* confronta le chiavi con data/airports.json + AIRPORTS */ });
test('source-lookup.json copre ogni citazione distinta in db.json (tranne "—")', () => { /* estrae tutte le citazioni da srcA/srcP/srcS (split su righe e su " – "/" - "), assert che ognuna tranne "—" sia una chiave di source-lookup.json (le 2 voci non risolte — "AirConnect", "a.storyblok.com" — devono esserci come chiave con url:null, non mancare) */ });
```

- [ ] **Step 6: Eseguire e verificare**

Run: `node --test scripts/artifact-import/fixtures.test.mjs`
Expected: PASS su tutti e 5 i test (in particolare l'ultimo, che valida la copertura del lookup — se fallisce, mancano citazioni da aggiungere allo Step 4).

- [ ] **Step 7: Commit**

```bash
git add scripts/artifact-import/
git commit -m "data: fixture dei dati pilota dall'artefatto del socio"
```

---

## Task 2: Parser del prezzo diretto

**Files:**
- Create: `scripts/artifact-import/price.mjs`
- Test: `scripts/artifact-import/price.test.mjs`

**Interfaces:**
- Produce: `parseDirectPrice(text: string | null): { costEur: number | null, note: string | null }` — usata dal Task 5.

- [ ] **Step 1: Scrivere i test, con esempi reali dal dataset**

```js
import { parseDirectPrice } from './price.mjs';

test('prezzo pulito con testo aggiuntivo', () => {
  const r = parseDirectPrice('€48 online Aena; bambini 6–10 anni €22,20, sotto i 6 gratis. IVA non indicata');
  assert.equal(r.costEur, 48);
  assert.equal(r.note, '€48 online Aena; bambini 6–10 anni €22,20, sotto i 6 gratis. IVA non indicata');
});

test('prezzo con virgola decimale', () => {
  assert.equal(parseDirectPrice('€51,26 su aena.es').costEur, 51.26);
});

test('nessun importo in euro → null, testo comunque preservato in note', () => {
  const r = parseDirectPrice('45 CHF al banco, nessun prezzo in euro indicato');
  assert.equal(r.costEur, null);
  assert.equal(r.note, '45 CHF al banco, nessun prezzo in euro indicato');
});

test('n.d. o vuoto → entrambi null', () => {
  assert.deepEqual(parseDirectPrice('n.d.'), { costEur: null, note: null });
  assert.deepEqual(parseDirectPrice(null), { costEur: null, note: null });
});

test('due importi, prende il primo (il prezzo base, non quello bambini)', () => {
  assert.equal(parseDirectPrice('€69 adulti, bambini €49').costEur, 69);
});
```

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/price.test.mjs`
Expected: FAIL (`price.mjs` non esiste)

- [ ] **Step 3: Implementare `parseDirectPrice`**

Regex: cerca il primo match di `€\s?(\d+(?:[.,]\d+)?)` nel testo. Se trovato, `costEur` = quel numero (virgola → punto, `Number(...)`). Se il testo è `null`, vuoto o `'n.d.'` (case-insensitive, trim), entrambi i campi sono `null`. Altrimenti (testo presente ma nessun `€` trovato) `costEur: null`, `note` = testo originale.

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/price.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/artifact-import/price.mjs scripts/artifact-import/price.test.mjs
git commit -m "data: parser prezzo diretto per import pilota"
```

---

## Task 3: Mapper accesso-programma

**Files:**
- Create: `scripts/artifact-import/programAccess.mjs`
- Test: `scripts/artifact-import/programAccess.test.mjs`

**Interfaces:**
- Consuma: niente da task precedenti.
- Produce: `mapProgramAccess(acc: Record<string,string>, programIdByKey: Record<string,string>): { programId: string, costEur: number|null, conditions: string[] }[]` — usata dal Task 5. `programIdByKey` mappa le chiavi brevi dell'artefatto (`pp`,`lk`,`dp`,`amex`,`diners`) ai `program_id` del repo (`priority-pass`,`loungekey`,`dragonpass`,`amex-platinum`,`diners-club`).

- [ ] **Step 1: Scrivere i test**

```js
import { mapProgramAccess } from './programAccess.mjs';
const KEYS = { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass', amex: 'amex-platinum', diners: 'diners-club' };

test('"Sì" → regola gratis', () => {
  const r = mapProgramAccess({ pp: 'Sì' }, KEYS);
  assert.deepEqual(r, [{ programId: 'priority-pass', costEur: 0, conditions: [] }]);
});

test('"Sì (fonte secondaria)" → gratis ma con nota', () => {
  const r = mapProgramAccess({ lk: 'Sì (fonte secondaria)' }, KEYS);
  assert.equal(r[0].costEur, 0);
  assert.ok(r[0].conditions.some((c) => c.includes('fonte secondaria')));
});

test('"No" → nessuna regola', () => {
  assert.deepEqual(mapProgramAccess({ dp: 'No' }, KEYS), []);
});

test('"Via Priority Pass" → nessuna regola duplicata per quel programma', () => {
  assert.deepEqual(mapProgramAccess({ amex: 'Via Priority Pass' }, KEYS), []);
});

test('valore incerto ("Sospeso", "Da verificare", "n.d.") → regola con costo null, mai gratis', () => {
  for (const v of ['Sospeso', 'Da verificare', 'n.d.']) {
    const r = mapProgramAccess({ diners: v }, KEYS);
    assert.equal(r[0].costEur, null);
  }
});

test('valore mai visto → lancia un errore esplicito (non ignora, non inventa)', () => {
  assert.throws(() => mapProgramAccess({ pp: 'Boh' }, KEYS), /valore acc non riconosciuto/);
});

test('più programmi insieme', () => {
  const r = mapProgramAccess({ pp: 'Sì', lk: 'No', dp: 'Sospeso' }, KEYS);
  assert.equal(r.length, 2); // pp (gratis) + dp (incerto); lk non produce regola
});
```

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/programAccess.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implementare `mapProgramAccess`**

Per ogni chiave in `acc`: normalizzare il valore (trim). Se inizia con `"Sì"` → `costEur: 0`; se contiene `"(fonte secondaria)"` aggiungere quella frase (ripulita dalle parentesi) a `conditions`. Se è `"No"` o inizia con `"Via "` → non produrre regola (continue). Se è uno fra `"Sospeso"`, `"Da verificare"`, `"n.d."` → `costEur: null`. Qualsiasi altro valore → `throw new Error('valore acc non riconosciuto: ' + valore)`.

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/programAccess.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/artifact-import/programAccess.mjs scripts/artifact-import/programAccess.test.mjs
git commit -m "data: mapper accesso-programma per import pilota"
```

---

## Task 4: Risolutore fonte

**Files:**
- Create: `scripts/artifact-import/source.mjs`
- Test: `scripts/artifact-import/source.test.mjs`

**Interfaces:**
- Consuma: `scripts/artifact-import/source-lookup.json` (Task 1).
- Produce: `resolveSource(citation: string): { type: string, url: string, note: string } | null` — usata dal Task 5. Ritorna `null` per la citazione `"—"` (nessuna fonte).

- [ ] **Step 1: Scrivere i test**

```js
import { resolveSource } from './source.mjs';

test('dominio nudo noto → airport_site', () => {
  const r = resolveSource('adr.it');
  assert.deepEqual(r, { type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it' });
});

test('citazione con data allegata ("dominio – letto DATA") → stesso risultato del dominio puro', () => {
  const r = resolveSource('flughafen-zuerich.ch – letto 17/11/2026');
  assert.equal(r.type, 'airport_site');
  assert.equal(r.url, 'https://www.flughafen-zuerich.ch');
  assert.equal(r.note, 'flughafen-zuerich.ch – letto 17/11/2026');
});

test('citazione secondaria → type review, url valido', () => {
  const r = resolveSource('layoverindex.com (fonte secondaria)');
  assert.equal(r.type, 'review');
  assert.match(r.url, /^https:\/\//);
});

test('"—" → null (nessuna fonte, nessuna regola da creare)', () => {
  assert.equal(resolveSource('—'), null);
});

test('citazione presente in tabella ma segnata non risolta (url: null) → null, come "—"', () => {
  assert.equal(resolveSource('AirConnect'), null);
  assert.equal(resolveSource('a.storyblok.com'), null);
});

test('citazione non in tabella → lancia un errore esplicito', () => {
  assert.throws(() => resolveSource('Fonte Mai Vista Prima'), /fonte non in source-lookup/);
});
```

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/source.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implementare `resolveSource`**

Se `citation.trim() === '—'` → `null`. Altrimenti: prendere la parte prima di `" – "` o `" - "` come chiave di lookup (fallback: l'intera stringa se non c'è separatore); cercarla in `source-lookup.json` (caricato una volta a import del modulo). Se la chiave non esiste nella tabella → `throw new Error('fonte non in source-lookup: ' + citation)`. Se esiste ma ha `url: null` (voce non risolta, es. "AirConnect"/"a.storyblok.com") → `null`, stesso comportamento di `"—"`. Altrimenti ritornare `{ type, url, note: citation }`.

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/source.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/artifact-import/source.mjs scripts/artifact-import/source.test.mjs
git commit -m "data: risolutore fonte per import pilota"
```

---

## Task 5: Costruttore record lounge

**Files:**
- Create: `scripts/artifact-import/buildLounge.mjs`
- Test: `scripts/artifact-import/buildLounge.test.mjs`

**Interfaces:**
- Consuma: `parseDirectPrice` (Task 2), `mapProgramAccess` (Task 3), `resolveSource` (Task 4).
- Produce: `buildLoungeRecord(entry: DbEntry, programIdByKey: Record<string,string>): { lounge: object, sources: object[], access_rules: object[], notes: string[] }` nel formato di `RawPilot` (vedi `src/data/pilot.ts:9-42`) — usata dai Task 6/7. `lounge.key` = `${iata-lowercase}-${slug(name)}` (slug: minuscolo, spazi/accenti/punteggiatura → `-`, trim `-`). `lounge.aliases: string[]` è un campo **extra** rispetto al formato `RawPilot` standard (da `entry.aliases`, `[]` se assente): non usato da `pilot.ts` (che ignora i campi non dichiarati), serve solo al matching del Task 6 e resta nel JSON finale come informazione per chi cura i dati in futuro — così non si perdono gli alias, richiesto dall'anti-goal "mai perdere informazioni senza una casella pronta" dello spec. `notes` raccoglie `entry.note` (se non vuoto) e `entry.contacts` formattato (`"Tel: " + phone`, `"Email: " + email`, solo se non `null`) — stessa ragione, confluisce in `RawPilot.notes[lounge.key]` (Task 7). `entry.stay` (se presente e diverso da `"n.d."`/vuoto) è aggiunto in coda a `conditions` di **ogni** `access_rule` prodotta per quella lounge (programma e diretta): è un'informazione di permanenza valida per l'intera lounge nell'artefatto, non per singolo programma.

- [ ] **Step 1: Scrivere i test con 2 entry reali del dataset**

Usare due entry vere prese da `scripts/artifact-import/source/db.json` dopo il Task 1 (una da un aeroporto nuovo tipo ZRH, una da un aeroporto esistente tipo FCO), e asserire che:
- `lounge.key` è univoco e in formato slug (es. `zrh-aspire-lounge-e`).
- `lounge.area`/`lounge.side`/`lounge.status` sono nei valori ammessi da `src/domain/pilot.test.ts:11-13` (`schengen|non_schengen|mixed|null`, `airside|landside|null`, `active|closed|temp_closed`).
- `access_rules` include una entry per ogni programma con `acc` risolvibile (via Task 3) più, se `parseDirectPrice(entry.price).costEur !== null` o comunque il testo prezzo esiste, una entry con `program_id: 'direct-<IATA>'`.
- ogni `sources[]` generata ha `url` che combacia `/^https?:\/\//` e `type` ammesso.
- i campi `food`/`bar`/`beer`/`shower`/`other` dell'entry finiscono in un oggetto `amenities` allegato al lounge (usato dal Task 9).
- `lounge.aliases` combacia `entry.aliases` (es. per l'entry BGY "Check-in Lounge (ex Landside VIP Lounge)", `aliases` contiene `"Landside VIP Lounge"` e `"BGY Landside VIP Lounge"`).
- `notes` contiene `entry.note` quando non vuoto; se `entry.contacts.phone`/`entry.contacts.email` sono non-null, `notes` contiene anche quelle righe formattate.
- ogni `access_rules[i].conditions` contiene il testo di `entry.stay` in coda, quando presente e diverso da `"n.d."`.

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/buildLounge.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implementare `buildLoungeRecord`**

Mappare: `name`→`lounge.name`; `ta`/`pos`→`location_note` (concatenati, ripuliti); `hours`→`opening_hours_note`; `operator`→`operator`; `area`/`side` presi da `entry.area`/`entry.side` se già nei valori ammessi, altrimenti `null`; `status`: `"aperta"`→`active`, qualsiasi altro valore (`"chiusa"`, `"sospesa"`, ecc.)→`closed`/`temp_closed` (mappatura 1:1 da definire nel file, con un `default: 'temp_closed'` per valori non previsti — mai `active` di default); `aliases`→`lounge.aliases` (`entry.aliases ?? []`). Fonti: risolvere `srcA` (fonte accesso), `srcP` (fonte prezzo), `srcS` (fonte permanenza) con `resolveSource`, deduplicando per url; assegnare `source_key` alla lounge dalla fonte di `srcA` (o `srcS` se `srcA` è `null`). Regole: `mapProgramAccess(entry.acc, programIdByKey)` per le regole-programma (ognuna cita la fonte di `srcA`), più la regola `direct-<IATA>` da `parseDirectPrice(entry.price)` (cita la fonte di `srcP`; se `resolveSource(entry.srcP)` è `null` o di tipo `review`/`blog`, forzare quella regola a `cost_eur: null` per rispettare il vincolo "niente prezzi da fonti non ufficiali"). Permanenza: se `entry.stay` è presente e `!== 'n.d.'`, appenderlo a `conditions` di ogni regola appena costruita (programma e diretta). Note/contatti: costruire `notes = []`; se `entry.note` non è vuoto, `notes.push(entry.note)`; se `entry.contacts?.phone`, `notes.push('Tel: ' + entry.contacts.phone)`; se `entry.contacts?.email`, `notes.push('Email: ' + entry.contacts.email)`.

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/buildLounge.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/artifact-import/buildLounge.mjs scripts/artifact-import/buildLounge.test.mjs
git commit -m "data: costruttore record lounge per import pilota"
```

---

## Task 6: Merge per aeroporto

**Files:**
- Create: `scripts/artifact-import/mergeAirport.mjs`
- Test: `scripts/artifact-import/mergeAirport.test.mjs`

**Interfaces:**
- Consuma: `buildLoungeRecord` (Task 5), formato `RawPilot` (`src/data/pilot.ts:9-42`), incluso il campo `notes?: Record<string, string[]>` già previsto da quel formato (vedi `docs/pilot/research-spec.md`) e il campo extra `lounges[].aliases?: string[]` prodotto dal Task 5.
- Produce: `mergeAirportFile(existing: RawPilot | null, newRecords: ReturnType<typeof buildLoungeRecord>[], iata: string, fetchedOn: string): RawPilot` (con `notes[lounge.key]` aggiornate secondo la logica sotto) — usata dal Task 7.

- [ ] **Step 1: Scrivere i test**

```js
import { mergeAirportFile } from './mergeAirport.mjs';

test('aeroporto nuovo (existing=null): avvolge semplicemente i nuovi record', () => {
  const out = mergeAirportFile(null, newRecordsForZRH, 'ZRH', '2026-11-19');
  assert.equal(out.lounges.length, newRecordsForZRH.length);
});

test('aeroporto esistente: le lounge già presenti non perdono le loro access_rules originali', () => {
  const existingFCO = /* leggi data/pilot/raw/FCO.json reale */;
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const prima = existingFCO.access_rules.filter((r) => r.lounge_key === 'fco-prima-vista-portus');
  const dopo = out.access_rules.filter((r) => r.lounge_key === 'fco-prima-vista-portus');
  assert.ok(dopo.length >= prima.length); // mai di meno
  for (const r of prima) assert.ok(dopo.some((d) => d.program_id === r.program_id && d.cost_eur === r.cost_eur));
});

test('lounge nuove nell\'artefatto (assenti nel repo) vengono aggiunte', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  assert.ok(out.lounges.some((l) => l.name.includes('HelloSky')));
});

test('nomi quasi identici si riconoscono come la stessa lounge (match case/spazi/parentesi-insensitive)', () => {
  // esistente: "Plaza Premium Lounge T3", artefatto: "Plaza Premium Lounge (T3)"
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const key = 'fco-plaza-premium-t3';
  assert.equal(out.lounges.filter((l) => l.key === key).length, 1); // non duplicata
});

test('lounge rinominata: il nome esistente combacia con un alias del nuovo record (caso reale BGY)', () => {
  // esistente in data/pilot/raw/BGY.json: nome "Landside VIP Lounge" (o simile)
  // artefatto: name "Check-in Lounge (ex Landside VIP Lounge)", aliases ["Landside VIP Lounge", "BGY Landside VIP Lounge"]
  const existingBGY = /* leggi data/pilot/raw/BGY.json reale */;
  const newRecordsForBGY = [buildCheckInLoungeRecord /* fixture con aliases come sopra */];
  const out = mergeAirportFile(existingBGY, newRecordsForBGY, 'BGY', '2026-11-19');
  const landside = existingBGY.lounges.find((l) => /landside/i.test(l.name));
  // non deve comparire due volte (una volta come lounge vecchia intatta, una come nuova "Check-in Lounge")
  assert.equal(out.lounges.filter((l) => l.key === landside.key || /check-in lounge/i.test(l.name)).length, 1);
  // il nome aggiornato vince (è quello più recente, 2026-11-17 contro il fetch precedente)
  assert.match(out.lounges.find((l) => l.key === landside.key).name, /check-in lounge/i);
});

test('una lounge esistente segnata chiusa nell\'artefatto passa a closed', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const l = out.lounges.find((x) => x.key === 'fco-prima-vista-domus'); // l'artefatto la segna "status":"chiusa"
  assert.equal(l.status, 'closed');
});

test('lounge presenti solo nel repo (nessun corrispettivo nell\'artefatto) restano intatte', () => {
  const out = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  assert.ok(out.lounges.some((l) => l.key === 'una-lounge-solo-repo')); // fixture di test dedicata
});

test('idempotenza: unire due volte lo stesso export non duplica nulla', () => {
  const once = mergeAirportFile(existingFCO, newRecordsForFCO, 'FCO', '2026-11-19');
  const twice = mergeAirportFile(once, newRecordsForFCO, 'FCO', '2026-11-19');
  assert.equal(twice.lounges.length, once.lounges.length);
  assert.equal(twice.access_rules.length, once.access_rules.length);
});
```

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/mergeAirport.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implementare `mergeAirportFile`**

Normalizzare un nome/alias per il confronto: minuscolo, togliere parentesi/punteggiatura, collassare spazi. Per ogni nuovo record: cercare nell'esistente (se c'è) una lounge il cui nome normalizzato combacia col nome normalizzato **o con uno degli `aliases`** del nuovo record (match in entrambe le direzioni: nome-esistente↔nome-nuovo, nome-esistente↔alias-nuovo).
- Trovata → **non toccare** `access_rules[]` esistenti di quella lounge salvo: (a) se `newRecord.lounge.status !== 'active'` e l'esistente è `'active'`, aggiornare lo status; (b) aggiungere le `access_rules` del nuovo record il cui `program_id` **non esiste già** per quella `lounge_key` (confronto per `program_id`, non per valore — evita duplicati a ogni rerun); (c) unire le nuove `sources[]` referenziate, deduplicando per `url`; (d) se il nome del nuovo record è diverso da quello esistente (rinomina, es. caso BGY), aggiornare `lounge.name` al nome nuovo (è il più recente) mantenendo lo stesso `key`; (e) unire `notes[lounge.key]` esistenti con quelle nuove, deduplicando per testo uguale.
- Non trovata → aggiungere `lounge`/`access_rules`/`sources`/`notes` del nuovo record così come sono.
Le lounge esistenti senza corrispondenza in `newRecords` restano intatte. Unire gli array `sources` deduplicando per `url`, riassegnando `key` quando necessario per evitare collisioni.

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/mergeAirport.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add scripts/artifact-import/mergeAirport.mjs scripts/artifact-import/mergeAirport.test.mjs
git commit -m "data: logica di merge per import pilota"
```

---

## Task 7: CLI di import + aggiornamento anagrafiche

**Files:**
- Create: `scripts/import-artifact-pilot.mjs`
- Modify: `data/airports.json` (generato dalla CLI, non a mano)
- Modify: `data/programs.json` (generato dalla CLI, non a mano)
- Test: `scripts/artifact-import/cli.test.mjs`

**Interfaces:**
- Consuma: `buildLoungeRecord` (Task 5), `mergeAirportFile` (Task 6), fixture del Task 1.
- Produce: effetti collaterali su disco (`data/pilot/raw/<IATA>.json` per i 31 aeroporti, `data/airports.json` con 31 entry, `data/programs.json` con 8 entry) — consumati dal Task 8.

- [ ] **Step 1: Scrivere il test della CLI**

```js
// esegue la CLI in una directory temporanea con una copia dei fixture + 1 raw file esistente di esempio, poi verifica:
test('scrive un file per ognuno dei 31 aeroporti', () => { /* readdirSync(tmpRawDir).length === 31 */ });
test('ogni file scritto passa le stesse regole di src/domain/pilot.test.ts', () => { /* riusa gli stessi assert di quel file sui file generati */ });
test('data/airports.json ha 31 entry, le 5 originali invariate', () => { /* confronto per iata */ });
test('data/programs.json ha 8 entry, le 6 originali invariate, più amex-platinum e diners-club', () => { /* ... */ });
```

- [ ] **Step 2: Run per verificare che falliscano**

Run: `node --test scripts/artifact-import/cli.test.mjs`
Expected: FAIL

- [ ] **Step 3: Implementare la CLI**

`scripts/import-artifact-pilot.mjs`: carica i fixture (Task 1), costruisce `programIdByKey` da `programs.json` dell'artefatto (`pp→priority-pass` ecc., più `amex→amex-platinum`, `diners→diners-club`). Per ogni voce di `AIRPORTS`: raggruppa le entry di `db.json` per `ap`, le trasforma con `buildLoungeRecord`, legge l'eventuale `data/pilot/raw/<IATA>.json` esistente, chiama `mergeAirportFile`, scrive il risultato (pretty JSON) in `data/pilot/raw/<IATA>.json`. Poi aggiorna `data/airports.json`: per ogni IATA non già presente, aggiunge `{ iata, icao, name, city, country, lat, lon, timezone, flight_status_url }` usando `airports.json`(artefatto) per nome/città/paese/url e `airport-metadata.json` per icao/lat/lon/timezone; non tocca le 5 entry esistenti. Infine aggiunge a `data/programs.json` le entry `{"id":"amex-platinum","type":"card","name":"Amex Platinum","issuer":"American Express","network":null}` e `{"id":"diners-club","type":"card","name":"Diners Club","issuer":"Diners Club International","network":null}` se non già presenti (idempotenza).

- [ ] **Step 4: Run per verificare che passino**

Run: `node --test scripts/artifact-import/cli.test.mjs`
Expected: PASS

- [ ] **Step 5: Eseguire la CLI sul repo vero**

Run: `node scripts/import-artifact-pilot.mjs`
Expected: 31 file in `data/pilot/raw/`, `data/airports.json` con 31 voci, `data/programs.json` con 8 voci.

- [ ] **Step 6: Validare con la suite esistente**

Run: `npm test`
Expected: `src/domain/pilot.test.ts` passa per tutti e 31 i file generati (struttura, fonti, enum ammessi, niente prezzi da fonti non ufficiali).

- [ ] **Step 7: Commit**

```bash
git add scripts/import-artifact-pilot.mjs scripts/artifact-import/cli.test.mjs data/pilot/raw/ data/airports.json data/programs.json
git commit -m "data: importa 31 aeroporti / 123 lounge dall'artefatto del socio"
```

---

## Task 8: Rigenerare l'indice e verificare in locale

**Files:**
- Modify: `src/data/pilotData.ts` (generato, non a mano)

**Interfaces:**
- Consuma: `data/pilot/raw/*.json` (Task 7).
- Produce: `pilotData.ts` aggiornato, consumato da `src/data/repository.ts` (nessuna interfaccia nuova: già esistente).

- [ ] **Step 1: Rigenerare l'indice**

Run: `npm run pilot:index`
Expected: log `pilotData.ts: 31 scali (...)`.

- [ ] **Step 2: Typecheck e test**

Run: `npm run typecheck && npm test`
Expected: entrambi verdi.

- [ ] **Step 3: Avviare l'app e verificare a vista**

Avviare il server web (vedi `.claude/launch.json`, già configurato in questa sessione), aprire la home: deve mostrare più di 5 aeroporti. Aprire FCO: deve mostrare le lounge originali **più** HelloSky e ITA Airways Hangar. Aprire un aeroporto nuovo (es. ZRH): deve mostrare le sue lounge con badge di accesso coerenti (verde solo dove la fonte dice chiaramente gratis).

- [ ] **Step 4: Commit**

```bash
git add src/data/pilotData.ts
git commit -m "data: rigenera indice pilota (31 scali)"
```

---

## Task 9: Campo servizi (amenities) nel modello e nella UI

**Files:**
- Modify: `src/domain/types.ts`
- Modify: `src/data/pilot.ts`
- Modify: `src/data/repository.ts` (default `null` lato Supabase, schema non toccato in questa fase)
- Modify: `src/app/lounge/[id].tsx`
- Modify: `src/i18n/locales/it.json`, `en.json`, `fr.json`, `de.json`, `es.json`
- Test: `src/domain/pilot.test.ts` (estendere)

**Interfaces:**
- Produce: `Lounge.amenities?: { shower: string | null; bar: string | null; beer: string | null; food: string | null; other: string | null }`.

- [ ] **Step 1: Estendere il tipo `Lounge`**

In `src/domain/types.ts`, aggiungere a `Lounge` (dopo `links`):
```ts
amenities?: { shower: string | null; bar: string | null; beer: string | null; food: string | null; other: string | null };
```

- [ ] **Step 2: Scrivere il test di round-trip**

In `src/domain/pilot.test.ts` (o un nuovo file accanto), un test che: prende un `RawPilot` di fixture con un campo lounge-level `amenities` (da aggiungere anche al tipo `RawPilot['lounges'][number]` in `src/data/pilot.ts:14-25`), chiama `pilotLounges(...)`, e verifica che `amenities` compaia intatto sull'oggetto `Lounge` risultante.

- [ ] **Step 3: Run per verificare che fallisca**

Run: `node --test src/domain/*.test.ts`
Expected: FAIL

- [ ] **Step 4: Implementare il passaggio dati**

`RawPilot['lounges'][number]` guadagna `amenities?: {...} | null` (stesso formato). `pilotLounges` (`src/data/pilot.ts:58-93`) lo copia su `Lounge.amenities`. `scripts/artifact-import/buildLounge.mjs` (Task 5) valorizza questo campo da `entry.food/bar/beer/shower/other` (`null` se il valore originale è `"n.d."`). In `src/data/repository.ts`, `mapLounge` (riga 69) imposta `amenities: undefined` (Supabase non ha questi dati finché lo schema non cambia, fuori scopo di questa fase).

- [ ] **Step 5: Run per verificare che passi**

Run: `node --test src/domain/*.test.ts`
Expected: PASS

- [ ] **Step 6: Mostrare i servizi nella scheda lounge**

In `src/app/lounge/[id].tsx`, dopo la sezione `lounge.accessTitle` (dopo riga 87), se `lounge.amenities` esiste e almeno un campo non è `null`: nuova `<SectionTitle>{t('lounge.amenitiesTitle')}</SectionTitle>` con una `<Card>` che elenca le voci non-null (etichetta + testo libero), stesso pattern di `Info` già presente nel file (righe 137-146).

- [ ] **Step 7: Aggiungere le chiavi i18n**

In `it.json`: `"lounge.amenitiesTitle": "Servizi"`, più etichette `"lounge.amenity.shower": "Doccia"`, `.bar`, `.beer`, `.food`, `.other` (testi coerenti con lo stile esistente del file). Stesse chiavi tradotte in `en.json`/`fr.json`/`de.json`/`es.json` (il test `src/domain/locales.test.ts` verifica la parità delle chiavi fra lingue — farlo passare è la verifica).

- [ ] **Step 8: Verificare parità i18n**

Run: `node --test src/domain/*.test.ts`
Expected: PASS (incluso `locales.test.ts`)

- [ ] **Step 9: Verifica a vista**

Aprire nel browser una lounge con servizi noti (es. una con doccia confermata) e controllare che la sezione "Servizi" compaia con i testi giusti; aprire una lounge senza amenities e verificare che la sezione non compaia.

- [ ] **Step 10: Commit**

```bash
git add src/domain/types.ts src/data/pilot.ts src/data/repository.ts src/app/lounge/\[id\].tsx src/i18n/locales/ src/domain/pilot.test.ts scripts/artifact-import/buildLounge.mjs
git commit -m "feat: mostra i servizi lounge (doccia, bar, birra, cibo) nella scheda"
```

---

## Task 10: Verifica finale e push

**Files:** nessuno (solo verifica ed esecuzione comandi)

- [ ] **Step 1: Suite completa**

Run: `npm test && npm run typecheck && npx expo lint`
Expected: tutti verdi.

- [ ] **Step 2: Giro a vista nell'app**

Home → almeno un aeroporto per ciascuna delle 5 regioni rappresentate (IT, DE/AT/CH, FR/BE/NL, ES/PT, resto) → una lounge con regole esistenti (FCO) e una nuova (es. ZRH) → wallet (selezionare Priority Pass, verificare che le lounge che lo accettano diventino verdi).

- [ ] **Step 3: Riepilogo delle modifiche**

Run: `git log --oneline main..HEAD` e `git status`
Expected: una serie di commit coerenti, nessuna modifica non committata.

- [ ] **Step 4: Push**

Giovanni ha già confermato la pubblicazione su GitHub di questi dati (conversazione del 2026-11-19). Chiedere comunque una conferma finale puntuale prima di `git push` mostrando il riepilogo dei commit, poi:
```bash
git push origin main
```
