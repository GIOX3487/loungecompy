// Test di scripts/import-socio-data.mjs: dataset sintetico per le regole (refresh, ambiguità, chiusure,
// mapping id) + lo snapshot reale del socio (19/11/2026) per i conteggi e l'idempotenza sui dati veri.
// Tutto gira in directory temporanee: i file del repo non si toccano.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { run, validateSocio } from './import-socio-data.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '..');
const snapshotDir = path.join(here, 'artifact-import/__fixtures__/socio-2026-11-19');  // contiene data/{lounges,airports,meta}.json
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, v) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
};
const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));

// ---------------------------------------------------------------------------------------------
// Dataset sintetico
// ---------------------------------------------------------------------------------------------

const L = (o) => ({
  id: 'zza-1',
  ap: 'ZZA',
  name: 'Test',
  ta: 'T1 · airside',
  area: 'schengen',
  side: 'airside',
  pos: 'n.d.',
  hours: '06:00-22:00',
  acc: { pp: 'Sì', lk: 'Da verificare', dp: 'No', amex: 'Via Priority Pass', diners: 'Da verificare' },
  price: '€40 online',
  stay: '3 h',
  food: 'n.d.',
  bar: 'n.d.',
  beer: 'n.d.',
  shower: 'n.d.',
  other: 'n.d.',
  note: '',
  srcA: 'prioritypass.com – letto 18/11/2026\naena.es – letto 18/11/2026',
  srcP: 'aena.es – letto 18/11/2026',
  srcS: '—',
  checked: '2026-11-18',
  aliases: [],
  operator: 'Operatore',
  status: 'aperta',
  contacts: { email: null, phone: null },
  ...o,
});

const AIRPORTS = [
  { iata: 'ZZA', city: 'Alfa', name: 'Alfa Intl', country: 'IT', departures: 'https://zza.example/dep', departures_checked: '2026-11-18', lat: 41.1, lon: 12.2 },
  { iata: 'ZZB', city: 'Beta', name: 'Beta Intl', country: 'DE', departures: null, departures_checked: '2026-11-18', lat: 50.0, lon: -8.5 },
];

const oldRule = (lounge_key, program_id, cost_eur, cost_note = null) => ({
  lounge_key,
  program_id,
  cost_eur,
  cost_note,
  guests_allowed: null,
  guest_cost_eur: null,
  conditions: [],
  valid_from: null,
  valid_to: null,
  source_key: 's1',
});
const oldLounge = (key, name, o = {}) => ({
  key,
  name,
  terminal_code: null,
  operator: 'Vecchio operatore',
  area: 'schengen',
  side: 'airside',
  location_note: 'vecchia posizione',
  opening_hours_note: '07:00-21:00',
  status: 'active',
  source_key: 's1',
  ...o,
});

function makeRoot() {
  const root = tmp('socio-root-');
  // una entry per riga, compatta: com'è data/airports.json
  fs.mkdirSync(path.join(root, 'data'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'data/airports.json'),
    '[\n  {"iata":"ZZA","icao":"ZZAA","name":"Alfa","city":"Alfa","country":"IT","lat":41.1,"lon":12.2,"timezone":"Europe/Rome","flight_status_url":null}\n]\n',
  );
  write(path.join(root, 'data/programs.json'), []);
  write(path.join(root, 'data/community-lounge-ids.json'), { 'zza-old-lounge': 'zza-1' });
  write(path.join(root, 'scripts/artifact-import/airport-metadata.json'), {
    ZZB: { icao: 'ZZBB', lat: 50.0, lon: -8.5, timezone: 'Europe/Berlin' },
  });
  write(path.join(root, 'data/pilot/raw/ZZA.json'), {
    airport: 'ZZA',
    fetched_on: '2026-11-10',
    sources: [{ key: 's1', type: 'airport_site', url: 'https://www.aena.es', note: null }],
    lounges: [
      oldLounge('zza-old-lounge', 'Old Lounge'),
      oldLounge('zza-sala-plaza-a', 'Sala Plaza A'),
      oldLounge('zza-sala-plaza-b', 'Sala Plaza B'),
      oldLounge('zza-solo-nostra', 'Solo Nostra'),
    ],
    access_rules: [oldRule('zza-old-lounge', 'priority-pass', 0), oldRule('zza-old-lounge', 'direct-ZZA', 30, '€30')],
    notes: {},
  });
  return root;
}

function makeSocio(lounges) {
  const dir = tmp('socio-data-');
  write(path.join(dir, 'data/lounges.json'), lounges);
  write(path.join(dir, 'data/airports.json'), AIRPORTS);
  write(path.join(dir, 'data/meta.json'), { updated: '2026-11-19', changelog: [] });
  return dir;
}

const rawOf = (root, iata) => readJson(path.join(root, `data/pilot/raw/${iata}.json`));
const loungeOf = (root, iata, key) => rawOf(root, iata).lounges.find((l) => l.key === key);

const BASE = () => [
  L({ id: 'zza-1', name: 'Old Lounge', hours: '05:00-23:00', status: 'chiusa', pos: 'nuova posizione', operator: 'Nuovo operatore' }),
  L({ id: 'zza-2', name: 'Brand New' }),
  L({ id: 'zza-3', name: 'Sala Plaza' }),
  L({ id: 'zzb-1', ap: 'ZZB', name: 'Beta Lounge', area: 'extra', side: 'landside', price: 'CHF 59 (sito aeroporto)' }),
];

test('lounge già nostra con verifica più recente: campi aggiornati, chiave e mapping invariati, data vera in verified_at', () => {
  const root = makeRoot();
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  const l = loungeOf(root, 'ZZA', 'zza-old-lounge');
  assert.equal(l.opening_hours_note, '05:00-23:00');
  assert.equal(l.operator, 'Nuovo operatore');
  assert.match(l.location_note, /nuova posizione/);
  assert.equal(l.status, 'closed');
  assert.equal(l.verified_at, '2026-11-18');
  const direct = rawOf(root, 'ZZA').access_rules.find((r) => r.lounge_key === 'zza-old-lounge' && r.program_id === 'direct-ZZA');
  assert.equal(direct.cost_eur, 40);
  assert.equal(direct.verified_at, '2026-11-18');
  assert.ok(report.refreshed.some((c) => c.key === 'zza-old-lounge' && c.field === 'status' && c.to === 'closed'));
  assert.equal(readJson(path.join(root, 'data/community-lounge-ids.json'))['zza-old-lounge'], 'zza-1');
});

test('verifica del socio non più recente della nostra: nessun campo sovrascritto', () => {
  const root = makeRoot();
  const lounges = BASE();
  lounges[0].checked = '2026-11-05'; // prima del nostro fetched_on (2026-11-10)
  lounges[0].status = 'aperta'; // (una chiusura dichiarata dal socio declassa comunque: vedi mergeAirportFile, regola (a))
  const report = run({ rootDir: root, socioDir: makeSocio(lounges) });
  const l = loungeOf(root, 'ZZA', 'zza-old-lounge');
  assert.equal(l.opening_hours_note, '07:00-21:00');
  assert.equal(l.operator, 'Vecchio operatore');
  assert.equal(l.status, 'active');
  assert.deepEqual(report.refreshed, []);
});

test('lounge nuova: aggiunta con fonte, data di verifica e id database; chiusa del socio = closed', () => {
  const root = makeRoot();
  const lounges = BASE();
  lounges.push(L({ id: 'zza-4', name: 'Chiusa Nuova', status: 'chiusa temporaneamente' }));
  const report = run({ rootDir: root, socioDir: makeSocio(lounges) });
  const added = loungeOf(root, 'ZZA', 'zza-brand-new');
  assert.ok(added);
  assert.equal(added.status, 'active');
  assert.equal(added.verified_at, '2026-11-18');
  assert.ok(rawOf(root, 'ZZA').sources.some((s) => s.key === added.source_key && /^https?:\/\//.test(s.url)));
  assert.equal(loungeOf(root, 'ZZA', 'zza-chiusa-nuova').status, 'temp_closed');
  const ids = readJson(path.join(root, 'data/community-lounge-ids.json'));
  assert.equal(ids['zza-brand-new'], 'zza-2');
  assert.equal(ids['zza-chiusa-nuova'], 'zza-4');
  assert.deepEqual(report.mappedAdded.map((m) => m.id).sort(), ['zza-2', 'zza-4', 'zzb-1']);
});

test('prezzo non in euro: cost_eur null e la nota originale resta (mai convertita)', () => {
  const root = makeRoot();
  run({ rootDir: root, socioDir: makeSocio(BASE()) });
  const rule = rawOf(root, 'ZZB').access_rules.find((r) => r.program_id === 'direct-ZZB');
  assert.equal(rule.cost_eur, null);
  assert.equal(rule.cost_note, 'CHF 59 (sito aeroporto)');
});

test('aeroporto nuovo: coordinate dal socio, ICAO e fuso da airport-metadata.json; i nostri non cambiano', () => {
  const root = makeRoot();
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  assert.deepEqual(report.newAirports, ['ZZB']);
  const airports = readJson(path.join(root, 'data/airports.json'));
  const zzb = airports.find((a) => a.iata === 'ZZB');
  assert.deepEqual(zzb, {
    iata: 'ZZB', icao: 'ZZBB', name: 'Beta Intl', city: 'Beta', country: 'DE', lat: 50, lon: -8.5,
    timezone: 'Europe/Berlin', flight_status_url: null,
  });
  // un campo null nostro si riempie dal socio, il resto non si tocca
  const zza = airports.find((a) => a.iata === 'ZZA');
  assert.equal(zza.flight_status_url, 'https://zza.example/dep');
  assert.equal(zza.name, 'Alfa');
});

test('corrispondenza ambigua (più lounge nostre candidate): non si fonde, si segnala', () => {
  const root = makeRoot();
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  assert.equal(report.ambiguous.length, 1);
  assert.equal(report.ambiguous[0].id, 'zza-3');
  assert.deepEqual(report.ambiguous[0].candidates.sort(), ['zza-sala-plaza-a', 'zza-sala-plaza-b']);
  assert.deepEqual(report.skipped, ['zza-3']);
  // niente lounge duplicata, e le due nostre non sono state toccate
  assert.equal(rawOf(root, 'ZZA').lounges.filter((l) => /plaza/.test(l.key)).length, 2);
  assert.equal(loungeOf(root, 'ZZA', 'zza-sala-plaza-a').opening_hours_note, '07:00-21:00');
});

test('lounge solo nostre: restano e sono elencate; senza id database sono elencate come non mappate', () => {
  const root = makeRoot();
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  assert.ok(loungeOf(root, 'ZZA', 'zza-solo-nostra'));
  assert.deepEqual(report.oursOnly, ['zza-sala-plaza-a', 'zza-sala-plaza-b', 'zza-solo-nostra']);
  assert.deepEqual(report.unmapped, ['zza-sala-plaza-a', 'zza-sala-plaza-b', 'zza-solo-nostra']);
});

test('idempotente: la seconda esecuzione non cambia nessun file e non aggiorna nulla', () => {
  const root = makeRoot();
  const socio = makeSocio(BASE());
  run({ rootDir: root, socioDir: socio });
  const snap = (dir) =>
    fs
      .readdirSync(dir, { recursive: true })
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]);
  const before = snap(path.join(root, 'data'));
  const again = run({ rootDir: root, socioDir: socio });
  assert.deepEqual(snap(path.join(root, 'data')), before);
  assert.equal(again.refreshed.length, 0);
  assert.equal(again.newLounges.length, 0);
});

test('mapping esistente in disaccordo con l\'id del socio: conflitto segnalato, mapping non riscritto', () => {
  const root = makeRoot();
  write(path.join(root, 'data/community-lounge-ids.json'), { 'zza-old-lounge': 'zza-9' });
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  // "Old Lounge" del socio è zza-1 ma noi l'avevamo mappata a zza-9: non si decide da soli
  assert.deepEqual(report.idConflicts, [{ id: 'zza-1', key: 'zza-old-lounge', mappedKey: null, mappedId: 'zza-9' }]);
  assert.equal(readJson(path.join(root, 'data/community-lounge-ids.json'))['zza-old-lounge'], 'zza-9');
});

test('id database già mappato: la corrispondenza è esplicita (niente euristica sul nome)', () => {
  const root = makeRoot();
  const ids = readJson(path.join(root, 'data/community-lounge-ids.json'));
  ids['zza-solo-nostra'] = 'zza-2'; // il socio chiama "Brand New" la nostra "Solo Nostra"
  write(path.join(root, 'data/community-lounge-ids.json'), ids);
  const report = run({ rootDir: root, socioDir: makeSocio(BASE()) });
  assert.ok(!rawOf(root, 'ZZA').lounges.some((l) => l.key === 'zza-brand-new'));
  assert.equal(loungeOf(root, 'ZZA', 'zza-solo-nostra').name, 'Brand New');
  assert.deepEqual(report.idConflicts, []);
});

test('dataset non valido (id duplicato, id/aeroporto incoerenti, data mancante, coordinate fuori range): errore, nulla scritto', () => {
  const root = makeRoot();
  const before = fs.readFileSync(path.join(root, 'data/pilot/raw/ZZA.json'), 'utf8');
  const bad = [L({ id: 'zza-1' }), L({ id: 'zza-1' }), L({ id: 'zzb-9', ap: 'ZZA' }), L({ id: 'zza-5', checked: '' })];
  assert.throws(() => run({ rootDir: root, socioDir: makeSocio(bad) }), /id lounge duplicato: zza-1/);
  assert.throws(
    () => validateSocio({ lounges: [], airports: [{ iata: 'ZZA', lat: 95, lon: 0 }] }),
    /coordinate non valide/,
  );
  assert.throws(() => validateSocio({ lounges: bad, airports: AIRPORTS }), /non corrisponde all'aeroporto|data "checked"/);
  assert.equal(fs.readFileSync(path.join(root, 'data/pilot/raw/ZZA.json'), 'utf8'), before);
});

// ---------------------------------------------------------------------------------------------
// Snapshot reale del socio (19/11/2026) sui dati veri del repo
// ---------------------------------------------------------------------------------------------

function copyRepoData() {
  const root = tmp('socio-real-');
  fs.cpSync(path.join(repoRoot, 'data'), path.join(root, 'data'), { recursive: true });
  fs.mkdirSync(path.join(root, 'scripts/artifact-import'), { recursive: true });
  fs.copyFileSync(
    path.join(repoRoot, 'scripts/artifact-import/airport-metadata.json'),
    path.join(root, 'scripts/artifact-import/airport-metadata.json'),
  );
  return root;
}

test('snapshot del socio: 37 aeroporti e 144 lounge del socio, tutte presenti nell\'app (+16 solo nostre)', () => {
  const socio = { lounges: readJson(path.join(snapshotDir, 'data/lounges.json')), airports: readJson(path.join(snapshotDir, 'data/airports.json')) };
  assert.equal(socio.airports.length, 37);
  assert.equal(socio.lounges.length, 144);
  validateSocio(socio);

  const root = copyRepoData();
  const report = run({ rootDir: root, socioDir: snapshotDir });
  assert.equal(report.airports, 37);
  assert.equal(report.lounges, 160);
  assert.equal(report.newLounges.length + report.matchedLounges, 144);
  assert.deepEqual(report.ambiguous, []);
  assert.deepEqual(report.idConflicts, []);
  assert.equal(report.oursOnly.length, 16);
  // il repo è già aggiornato a questo snapshot: rieseguire non deve cambiare nulla
  assert.equal(report.newLounges.length, 0);
  assert.equal(report.refreshed.length, 0);
  for (const f of ['data/airports.json', 'data/community-lounge-ids.json', 'data/pilot/raw/CPH.json', 'data/pilot/raw/LHR.json']) {
    assert.equal(fs.readFileSync(path.join(root, f), 'utf8'), fs.readFileSync(path.join(repoRoot, f), 'utf8'), f);
  }
});

test('snapshot del socio: ogni lounge del socio ha il suo id database mappato, uno a uno', () => {
  const lounges = readJson(path.join(snapshotDir, 'data/lounges.json'));
  const ids = readJson(path.join(repoRoot, 'data/community-lounge-ids.json'));
  const mapped = new Set(Object.values(ids));
  for (const l of lounges) assert.ok(mapped.has(l.id), `${l.id} (${l.name}) non è mappato`);
  assert.equal(mapped.size, Object.keys(ids).length);
});
