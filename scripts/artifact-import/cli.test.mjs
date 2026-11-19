// Test della CLI (Task 7): esegue `run()` (export di scripts/import-artifact-pilot.mjs) su una
// copia dei fixture reali in una directory temporanea, così un fallimento non corrompe lo stato
// vero del repo. Le asserzioni sui file generati riusano le stesse regole di
// src/domain/pilot.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { run } from '../import-artifact-pilot.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '../..');
// Stato del repo PRIMA dell'import (commit e813455), congelato: i file vivi data/pilot/raw/FCO.json,
// data/airports.json e data/programs.json sono ormai l'output dell'import stesso.
const preImportDir = path.join(here, '__fixtures__/pre-import');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// Prepara una directory temporanea con: una copia dei fixture dell'artefatto (Task 1), i due
// file di anagrafica reali (5 aeroporti / 6 programmi), e un solo raw file esistente di esempio
// (FCO.json, che nel dataset reale ha anche lounge nuove da aggiungere/unire: è il caso più
// interessante per verificare che il merge funzioni anche dentro al test della CLI).
function setupTmpRoot() {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-test-'));

  const srcFixtureDir = path.join(repoRoot, 'scripts/artifact-import/source');
  const tmpFixtureDir = path.join(tmpRoot, 'scripts/artifact-import/source');
  fs.mkdirSync(tmpFixtureDir, { recursive: true });
  for (const f of ['db.json', 'airports.json', 'programs.json']) {
    fs.copyFileSync(path.join(srcFixtureDir, f), path.join(tmpFixtureDir, f));
  }
  fs.copyFileSync(
    path.join(repoRoot, 'scripts/artifact-import/airport-metadata.json'),
    path.join(tmpRoot, 'scripts/artifact-import/airport-metadata.json'),
  );

  const tmpRawDir = path.join(tmpRoot, 'data/pilot/raw');
  fs.mkdirSync(tmpRawDir, { recursive: true });
  fs.copyFileSync(path.join(preImportDir, 'FCO.json'), path.join(tmpRawDir, 'FCO.json'));

  fs.copyFileSync(path.join(preImportDir, 'airports.json'), path.join(tmpRoot, 'data/airports.json'));
  fs.copyFileSync(path.join(preImportDir, 'programs.json'), path.join(tmpRoot, 'data/programs.json'));

  return tmpRoot;
}

const originalAirports = readJson(path.join(preImportDir, 'airports.json'));
const originalPrograms = readJson(path.join(preImportDir, 'programs.json'));

const tmpRoot = setupTmpRoot();
run({ rootDir: tmpRoot });

const tmpRawDir = path.join(tmpRoot, 'data/pilot/raw');

test('scrive un file per ognuno dei 31 aeroporti', () => {
  const files = fs.readdirSync(tmpRawDir).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 31);
});

test('ogni file scritto passa le stesse regole di src/domain/pilot.test.ts', () => {
  const AREAS = ['schengen', 'non_schengen', 'mixed', null];
  const SIDES = ['airside', 'landside', null];
  const STATUS = ['active', 'closed', 'temp_closed'];
  const SOURCE_TYPES = ['airport_site', 'operator_site', 'network', 'review', 'photo', 'blog'];
  const LINK_TYPES = ['official', 'photos', 'review', 'maps', 'booking'];

  const basePrograms = readJson(path.join(tmpRoot, 'data/programs.json'));
  const files = fs.readdirSync(tmpRawDir).filter((f) => f.endsWith('.json'));

  for (const f of files) {
    const raw = readJson(path.join(tmpRawDir, f));
    const iata = f.replace('.json', '');

    assert.equal(raw.airport, iata);
    assert.match(raw.fetched_on, /^\d{4}-\d{2}-\d{2}$/);

    const sources = new Map(raw.sources.map((s) => [s.key, s]));
    for (const s of sources.values()) {
      assert.match(s.url, /^https?:\/\//, `${iata}: URL non valido: ${s.url}`);
      assert.ok(SOURCE_TYPES.includes(s.type), `${iata}: tipo fonte non ammesso: ${s.type}`);
    }

    const keys = new Set();
    for (const l of raw.lounges) {
      assert.ok(!keys.has(l.key), `${iata}: chiave duplicata ${l.key}`);
      keys.add(l.key);
      assert.ok(l.name, `${iata}: lounge senza nome`);
      assert.ok(sources.has(l.source_key), `${iata}/${l.key}: fonte ${l.source_key} mancante`);
      assert.ok(AREAS.includes(l.area), `${iata}/${l.key}: area ${l.area}`);
      assert.ok(SIDES.includes(l.side), `${iata}/${l.key}: side ${l.side}`);
      assert.ok(STATUS.includes(l.status), `${iata}/${l.key}: status ${l.status}`);
    }

    const programs = new Set([...basePrograms.map((p) => p.id), ...(raw.new_programs ?? []).map((p) => p.id)]);
    for (const a of raw.access_rules) {
      assert.ok(keys.has(a.lounge_key), `${iata}: regola su lounge inesistente ${a.lounge_key}`);
      assert.ok(sources.has(a.source_key), `${iata}/${a.lounge_key}/${a.program_id}: fonte mancante`);
      assert.ok(programs.has(a.program_id), `${iata}: programma sconosciuto ${a.program_id}`);
      assert.ok(
        a.cost_eur === null || (typeof a.cost_eur === 'number' && a.cost_eur >= 0),
        `${iata}: costo non valido ${a.cost_eur}`,
      );
      if (a.cost_eur !== null && a.cost_eur > 0) {
        const t = sources.get(a.source_key).type;
        assert.ok(!['review', 'blog'].includes(t), `${iata}/${a.lounge_key}: prezzo da fonte non ufficiale (${t})`);
      }
    }

    for (const k of raw.links ?? []) {
      assert.ok(keys.has(k.lounge_key), `${iata}: link su lounge inesistente ${k.lounge_key}`);
      assert.ok(LINK_TYPES.includes(k.type), `${iata}: tipo link ${k.type}`);
      assert.match(k.url, /^https?:\/\//);
    }
  }
});

test('data/airports.json ha 31 entry, le 5 originali invariate', () => {
  const airports = readJson(path.join(tmpRoot, 'data/airports.json'));
  assert.equal(airports.length, 31);

  const byIata = new Map(airports.map((a) => [a.iata, a]));
  for (const orig of originalAirports) {
    assert.deepEqual(byIata.get(orig.iata), orig, `${orig.iata}: entry originale modificata`);
  }

  // Le 5 originali devono restare anche byte-identiche e nello stesso ordine in testa al file:
  // la CLI non deve riscrivere né riordinare quanto già presente, solo accodare.
  const originalText = fs.readFileSync(path.join(preImportDir, 'airports.json'), 'utf8');
  const updatedText = fs.readFileSync(path.join(tmpRoot, 'data/airports.json'), 'utf8');
  const originalHead = originalText.slice(0, originalText.lastIndexOf('}') + 1);
  assert.equal(updatedText.slice(0, originalHead.length), originalHead);

  const newIatas = airports.map((a) => a.iata).filter((i) => !originalAirports.some((o) => o.iata === i));
  assert.equal(newIatas.length, 26);
});

test('data/programs.json ha 8 entry, le 6 originali invariate, più amex-platinum e diners-club', () => {
  const programs = readJson(path.join(tmpRoot, 'data/programs.json'));
  assert.equal(programs.length, 8);

  const byId = new Map(programs.map((p) => [p.id, p]));
  for (const orig of originalPrograms) {
    assert.deepEqual(byId.get(orig.id), orig, `${orig.id}: entry originale modificata`);
  }

  const originalText = fs.readFileSync(path.join(preImportDir, 'programs.json'), 'utf8');
  const updatedText = fs.readFileSync(path.join(tmpRoot, 'data/programs.json'), 'utf8');
  const originalHead = originalText.slice(0, originalText.lastIndexOf('}') + 1);
  assert.equal(updatedText.slice(0, originalHead.length), originalHead);

  assert.deepEqual(byId.get('amex-platinum'), {
    id: 'amex-platinum',
    type: 'card',
    name: 'Amex Platinum',
    issuer: 'American Express',
    network: null,
  });
  assert.deepEqual(byId.get('diners-club'), {
    id: 'diners-club',
    type: 'card',
    name: 'Diners Club',
    issuer: 'Diners Club International',
    network: null,
  });
});

test('idempotenza: una seconda run su un output già importato non duplica nulla', () => {
  const before = {
    rawCounts: Object.fromEntries(
      fs.readdirSync(tmpRawDir).map((f) => [f, readJson(path.join(tmpRawDir, f)).lounges.length]),
    ),
    airports: readJson(path.join(tmpRoot, 'data/airports.json')).length,
    programs: readJson(path.join(tmpRoot, 'data/programs.json')).length,
  };

  run({ rootDir: tmpRoot });

  const after = {
    rawCounts: Object.fromEntries(
      fs.readdirSync(tmpRawDir).map((f) => [f, readJson(path.join(tmpRawDir, f)).lounges.length]),
    ),
    airports: readJson(path.join(tmpRoot, 'data/airports.json')).length,
    programs: readJson(path.join(tmpRoot, 'data/programs.json')).length,
  };

  assert.deepEqual(after, before);
});
