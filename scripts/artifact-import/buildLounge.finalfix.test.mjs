// Test della fix wave finale (review whole-branch) su buildLoungeRecord, eseguiti su entry REALI
// di scripts/artifact-import/source/db.json (fixture statica dell'artefatto, non output
// dell'import), lette per id. Ogni test verifica prima la precondizione sul dato reale, così se
// l'artefatto cambia il test lo dice esplicitamente invece di passare per il motivo sbagliato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLoungeRecord } from './buildLounge.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const db = JSON.parse(fs.readFileSync(path.join(here, 'source/db.json'), 'utf8'));
const KEYS = { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass', amex: 'amex-platinum', diners: 'diners-club' };
const entry = (id) => {
  const e = db.find((x) => x.id === id);
  assert.ok(e, `precondizione: db.json deve contenere l'id ${id}`);
  return e;
};
const directOf = (rec) => rec.access_rules.find((r) => r.program_id.startsWith('direct-'));
const sourceOf = (rec, rule) => rec.sources.find((s) => s.key === rule.source_key);

// --- Important #2: area -------------------------------------------------------------------

test('area: i valori reali extra/both/schengen/na → non_schengen/mixed/schengen/null', () => {
  const byArea = (a) => db.find((e) => e.area === a);
  assert.equal(buildLoungeRecord(byArea('extra'), KEYS).lounge.area, 'non_schengen');
  assert.equal(buildLoungeRecord(byArea('both'), KEYS).lounge.area, 'mixed');
  assert.equal(buildLoungeRecord(byArea('schengen'), KEYS).lounge.area, 'schengen');
  assert.equal(buildLoungeRecord(byArea('na'), KEYS).lounge.area, null);
  assert.equal(buildLoungeRecord({ ...byArea('na'), area: 'boh' }, KEYS).lounge.area, null);
});

test('area: su tutte le 123 entry reali, null solo dove l\'artefatto dice "na"', () => {
  for (const e of db) {
    const { area } = buildLoungeRecord(e, KEYS).lounge;
    assert.equal(area === null, e.area === 'na', `${e.id}: area ${e.area} → ${area}`);
  }
});

// --- Important #1: status -----------------------------------------------------------------

test('status: campo assente (nap-1, caso reale) → null, non temp_closed', () => {
  const e = entry('nap-1');
  assert.equal(e.status, undefined, 'precondizione: nap-1 non ha status');
  assert.equal(buildLoungeRecord(e, KEYS).lounge.status, null);
});

test('status: "chiusa temporaneamente" (agp-2) e "da verificare" (fco-4) → temp_closed; "aperta" → active; valore ignoto → temp_closed', () => {
  assert.equal(buildLoungeRecord(entry('agp-2'), KEYS).lounge.status, 'temp_closed');
  assert.equal(buildLoungeRecord(entry('fco-4'), KEYS).lounge.status, 'temp_closed');
  assert.equal(buildLoungeRecord(entry('fco-1'), KEYS).lounge.status, 'active');
  assert.equal(buildLoungeRecord({ ...entry('fco-1'), status: 'boh' }, KEYS).lounge.status, 'temp_closed');
  assert.equal(buildLoungeRecord({ ...entry('fco-1'), status: '' }, KEYS).lounge.status, null);
});

// --- Important #3: fonte per programma ----------------------------------------------------

test('fonti per programma (lis-1 ANA Lounge, reale): PP→prioritypass, LK→mastercard, Amex→americanexpress', () => {
  const rec = buildLoungeRecord(entry('lis-1'), KEYS);
  const url = (pid) => sourceOf(rec, rec.access_rules.find((r) => r.program_id === pid)).url;
  assert.equal(url('priority-pass'), 'https://www.prioritypass.com');
  assert.equal(url('loungekey'), 'https://airport.mastercard.com');
  assert.equal(url('amex-platinum'), 'https://www.americanexpress.com');
  // diners: nessuna fonte dedicata → fonte primaria (prima riga risolta di srcA)
  assert.equal(rec.access_rules.find((r) => r.program_id === 'diners-club').source_key, rec.lounge.source_key);
  // dragonpass: nessuna riga dragonpass.com in srcA → fonte primaria
  assert.equal(rec.access_rules.find((r) => r.program_id === 'dragonpass').source_key, rec.lounge.source_key);
});

test('fonti per programma: alias della tabella (dus-1 "LoungeKey (airport.mastercard.com), lista DUS") e americanexpress.ch (muc-1)', () => {
  const dus = buildLoungeRecord(entry('dus-1'), KEYS);
  const lk = dus.access_rules.find((r) => r.program_id === 'loungekey');
  assert.equal(sourceOf(dus, lk).url, 'https://airport.mastercard.com');
  const muc = buildLoungeRecord(entry('muc-1'), KEYS);
  const amex = muc.access_rules.find((r) => r.program_id === 'amex-platinum');
  assert.equal(sourceOf(muc, amex).url, 'https://www.americanexpress.ch');
});

// --- Critical #2: prezzi non ufficiali ----------------------------------------------------

test('prezzo: srcP multi-riga con un rivenditore nella SECONDA riga (bgy-1 HelloSky) → cost_eur null, testo intatto', () => {
  const e = entry('bgy-1');
  assert.match(e.srcP, /^milanbergamoairport\.it.*\nloungepair\.com \(rivenditore\)/s, 'precondizione srcP');
  const d = directOf(buildLoungeRecord(e, KEYS));
  assert.equal(d.cost_eur, null);
  assert.equal(d.cost_note, e.price);
});

test('prezzo: srcP multi-riga ufficiale + rivenditore anche con prezzo pulito (fco-5 Primeclass, €49) → null', () => {
  const e = entry('fco-5');
  assert.match(e.srcP, /\nloungepair\.com/, 'precondizione srcP');
  assert.equal(directOf(buildLoungeRecord(e, KEYS)).cost_eur, null);
});

test('prezzo: marcatori nel testo con fonte ufficiale → null (fco-9 "≈ €49 (rivenditore)", bgy-2 "non riconfermato", fco-3 "≈ €40")', () => {
  for (const id of ['fco-9', 'bgy-2', 'fco-3']) {
    const e = entry(id);
    const rec = buildLoungeRecord(e, KEYS);
    const d = directOf(rec);
    assert.ok(!['review', 'blog'].includes(sourceOf(rec, d).type), `precondizione ${id}: fonte prezzo ufficiale`);
    assert.equal(d.cost_eur, null, `${id}: ${e.price}`);
    assert.equal(d.cost_note, e.price);
  }
});

test('prezzo: "fonte secondaria" nel testo → null anche con fonte ufficiale (sintetico)', () => {
  const e = { ...entry('fco-1'), price: '€30 alla porta (fonte secondaria)' };
  assert.equal(directOf(buildLoungeRecord(e, KEYS)).cost_eur, null);
});

test('prezzo: un listino ufficiale seguito da un confronto con i rivenditori in un\'altra clausola resta (fco-1 €44, muc-1 €72, bru €39)', () => {
  const bru = db.find((x) => x.ap === 'BRU' && /^€39/.test(x.price));
  assert.ok(bru, 'precondizione: entry BRU con "€39 ...; rivenditori"');
  for (const [e, want] of [[entry('fco-1'), 44], [entry('muc-1'), 72], [bru, 39]]) {
    assert.match(e.price, /;\s*rivenditori/, `precondizione ${e.id}`);
    assert.equal(directOf(buildLoungeRecord(e, KEYS)).cost_eur, want, e.price);
  }
});

test('prezzo: su tutte le 123 entry reali, nessun cost_eur numerico da un testo con marcatore nella clausola del prezzo o da una citazione con rivenditore', () => {
  for (const e of db) {
    const rec = buildLoungeRecord(e, KEYS);
    const d = directOf(rec);
    if (!d || d.cost_eur === null) continue;
    const clause = String(e.price).split(/;|\.\s+/).find((c) => /€\s?\d/.test(c));
    assert.doesNotMatch(clause, /≈|rivendit|non riconfermat|fonte secondaria/i, `${e.id}: ${e.price}`);
    assert.doesNotMatch(String(e.srcP), /rivenditore|fonte secondaria|LayoverIndex|LoungePair|LoungeReview/, `${e.id}: ${e.srcP}`);
  }
});

// --- Critical #2.3: price "No" ------------------------------------------------------------

test('prezzo "No" (11 entry reali, es. mxp-6 Lufthansa) → nessuna regola direct-<IATA>', () => {
  const noPrice = db.filter((e) => String(e.price ?? '').trim().toLowerCase() === 'no');
  assert.equal(noPrice.length, 11, 'precondizione: 11 entry reali con price "No"');
  assert.ok(noPrice.some((e) => e.id === 'mxp-6'));
  for (const e of noPrice) {
    assert.equal(directOf(buildLoungeRecord(e, KEYS)), undefined, e.id);
  }
});

// --- Critical #1: program_id valutati -----------------------------------------------------

test('evaluated_program_ids: tutti e 5 i programmi di acc, anche quelli "No"/"Via" (fco-4)', () => {
  const rec = buildLoungeRecord(entry('fco-4'), KEYS);
  assert.deepEqual(
    [...rec.evaluated_program_ids].sort(),
    ['amex-platinum', 'diners-club', 'dragonpass', 'loungekey', 'priority-pass'],
  );
  assert.ok(!rec.access_rules.some((r) => r.program_id === 'priority-pass'), 'pp "No" → nessuna regola');
});
