// Test della fix wave finale (review whole-branch) su mergeAirportFile, end-to-end sui dati REALI:
// entry di scripts/artifact-import/source/db.json → buildLoungeRecord → mergeAirportFile sui file
// curati com'erano PRIMA dell'import (__fixtures__/pre-import/, congelati: i file vivi in
// data/pilot/raw/ sono l'output dell'import stesso).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLoungeRecord } from './buildLounge.mjs';
import { mergeAirportFile } from './mergeAirport.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const db = readJson(path.join(here, 'source/db.json'));
const pre = (iata) => readJson(path.join(here, '__fixtures__/pre-import', `${iata}.json`));
const KEYS = { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass', amex: 'amex-platinum', diners: 'diners-club' };

// Merge dell'intero batch reale dell'aeroporto, come fa la CLI.
function mergeReal(iata) {
  const entries = db.filter((e) => e.ap === iata);
  const records = entries.map((e) => buildLoungeRecord(e, KEYS));
  const fetchedOn = entries.map((e) => e.checked).sort().at(-1);
  return mergeAirportFile(pre(iata), records, iata, fetchedOn);
}
const rulesOf = (raw, loungeKey, programId) =>
  raw.access_rules.filter((r) => r.lounge_key === loungeKey && (!programId || r.program_id === programId));

// --- Critical #1 -------------------------------------------------------------------------

test('fco-prima-vista-domus: artefatto pp/lk "No" → le regole curate gratuite PP e LK vengono rimosse', () => {
  const before = pre('FCO');
  assert.equal(rulesOf(before, 'fco-prima-vista-domus', 'priority-pass')[0].cost_eur, 0, 'precondizione: PP gratis curato');
  assert.equal(rulesOf(before, 'fco-prima-vista-domus', 'loungekey')[0].cost_eur, 0, 'precondizione: LK gratis curato');
  const out = mergeReal('FCO');
  assert.deepEqual(rulesOf(out, 'fco-prima-vista-domus', 'priority-pass'), []);
  assert.deepEqual(rulesOf(out, 'fco-prima-vista-domus', 'loungekey'), []);
});

test('fco-prima-vista-domus: artefatto dp/diners "Da verificare" → il "gratis" curato diventa incerto (cost_eur null), mai più 0', () => {
  const out = mergeReal('FCO');
  for (const pid of ['dragonpass', 'diners-club']) {
    const rules = rulesOf(out, 'fco-prima-vista-domus', pid);
    assert.equal(rules.length, 1, pid);
    assert.equal(rules[0].cost_eur, null, pid);
  }
});

test('regole fuori dai 5 programmi dell\'artefatto restano intatte (direct-FCO curato della domus, amex locale FCO)', () => {
  const before = pre('FCO');
  const out = mergeReal('FCO');
  assert.deepEqual(rulesOf(out, 'fco-prima-vista-domus', 'direct-FCO'), rulesOf(before, 'fco-prima-vista-domus', 'direct-FCO'));
  const amexBefore = before.access_rules.filter((r) => r.program_id === 'amex');
  assert.ok(amexBefore.length > 0, 'precondizione: FCO ha regole del programma locale "amex"');
  assert.deepEqual(out.access_rules.filter((r) => r.program_id === 'amex'), amexBefore);
});

test('artefatto e curato concordano su "gratis" → si tiene la regola curata col suo dettaglio (fco-prima-vista-portus PP: "solo voli extra-Schengen")', () => {
  const before = rulesOf(pre('FCO'), 'fco-prima-vista-portus', 'priority-pass');
  assert.ok(before[0].conditions.includes('solo voli extra-Schengen'), 'precondizione');
  const out = mergeReal('FCO');
  assert.deepEqual(rulesOf(out, 'fco-prima-vista-portus', 'priority-pass'), before);
});

test('una lounge esistente senza regola curata per un programma valutato riceve quella dell\'artefatto (fco-plaza-premium-t1 amex-platinum)', () => {
  assert.deepEqual(rulesOf(pre('FCO'), 'fco-plaza-premium-t1', 'amex-platinum'), [], 'precondizione');
  const out = mergeReal('FCO');
  const amex = rulesOf(out, 'fco-plaza-premium-t1', 'amex-platinum');
  assert.equal(amex.length, 1);
  assert.equal(amex[0].cost_eur, 0);
  // fco-1 non cita americanexpress.com in srcA → ricade sulla fonte primaria (prioritypass.com)
  assert.equal(out.sources.find((s) => s.key === amex[0].source_key).url, 'https://www.prioritypass.com');
});

test('direct-<IATA> curato non viene sovrascritto dal prezzo dell\'artefatto (Important #4 è una decisione di prodotto aperta)', () => {
  const before = rulesOf(pre('FCO'), 'fco-plaza-premium-t1', 'direct-FCO');
  assert.equal(before[0].cost_eur, 29, 'precondizione: €29 curato');
  assert.deepEqual(rulesOf(mergeReal('FCO'), 'fco-plaza-premium-t1', 'direct-FCO'), before);
});

// --- Critical #1: fetched_on -------------------------------------------------------------

test('fetched_on: un file esistente mantiene la sua data originale; un aeroporto nuovo prende la data dell\'artefatto', () => {
  assert.equal(pre('FCO').fetched_on, '2026-11-13', 'precondizione');
  assert.equal(mergeReal('FCO').fetched_on, '2026-11-13');
  const zrh = db.filter((e) => e.ap === 'ZRH');
  const out = mergeAirportFile(null, zrh.map((e) => buildLoungeRecord(e, KEYS)), 'ZRH', '2026-11-17');
  assert.equal(out.fetched_on, '2026-11-17');
});

// --- Important #1 ------------------------------------------------------------------------

test('nap-pearl-lounge: artefatto senza status → resta active (nessun declassamento)', () => {
  assert.equal(pre('NAP').lounges.find((l) => l.key === 'nap-pearl-lounge').status, 'active', 'precondizione');
  assert.equal(mergeReal('NAP').lounges.find((l) => l.key === 'nap-pearl-lounge').status, 'active');
});

test('fco-prima-vista-domus: status esplicito "da verificare" → temp_closed (il declassamento esplicito funziona ancora)', () => {
  assert.equal(mergeReal('FCO').lounges.find((l) => l.key === 'fco-prima-vista-domus').status, 'temp_closed');
});

test('lounge nuova senza status (DUS, VIE) → active; "chiusa temporaneamente" (AGP) → temp_closed', () => {
  for (const iata of ['DUS', 'VIE']) {
    const entries = db.filter((e) => e.ap === iata);
    assert.ok(entries.every((e) => e.status === undefined), `precondizione ${iata}`);
    const out = mergeAirportFile(null, entries.map((e) => buildLoungeRecord(e, KEYS)), iata, '2026-11-17');
    for (const l of out.lounges) assert.equal(l.status, 'active', `${iata} ${l.key}`);
  }
  const agp = db.filter((e) => e.ap === 'AGP');
  const out = mergeAirportFile(null, agp.map((e) => buildLoungeRecord(e, KEYS)), 'AGP', '2026-11-17');
  const agp2 = db.find((e) => e.id === 'agp-2');
  assert.equal(out.lounges.find((l) => l.name === agp2.name).status, 'temp_closed');
});

// --- Idempotenza con le nuove regole di sostituzione -------------------------------------

test('idempotenza: rimergiare lo stesso export sull\'output (FCO, BGY, MXP, NAP, FRA) non cambia un byte', () => {
  for (const iata of ['FCO', 'BGY', 'MXP', 'NAP', 'FRA']) {
    const entries = db.filter((e) => e.ap === iata);
    const fetchedOn = entries.map((e) => e.checked).sort().at(-1);
    const once = mergeReal(iata);
    const twice = mergeAirportFile(
      structuredClone(once),
      entries.map((e) => buildLoungeRecord(e, KEYS)),
      iata,
      fetchedOn,
    );
    assert.equal(JSON.stringify(twice), JSON.stringify(once), iata);
  }
});
