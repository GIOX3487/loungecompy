import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const db = readJson(path.join(here, 'source/db.json'));
const airports = readJson(path.join(here, 'source/airports.json'));
const programs = readJson(path.join(here, 'source/programs.json'));
const metadata = readJson(path.join(here, 'airport-metadata.json'));
const lookup = readJson(path.join(here, 'source-lookup.json'));
// Dataset del socio (import-socio-data.mjs): le sue citazioni sono servite da source-lookup.json come quelle di db.json.
const socioDb = readJson(path.join(here, '__fixtures__/socio-2026-11-19/data/lounges.json'));
// Anagrafica com'era PRIMA dell'import (5 aeroporti pilota), congelata: data/airports.json vivo
// contiene già i 26 aeroporti aggiunti dall'import, quindi non può più fare da riferimento.
const existingAirports = readJson(path.join(here, '__fixtures__/pre-import/airports.json'));

test('db.json ha 123 lounge su 31 aeroporti', () => {
  assert.equal(db.length, 123);
  assert.equal(new Set(db.map((l) => l.ap)).size, 31);
});

test('airports.json ha 31 aeroporti', () => {
  assert.equal(airports.length, 31);
});

test('programs.json ha 5 programmi con id pp,lk,dp,amex,diners', () => {
  assert.deepEqual(programs.map((p) => p.id), ['pp', 'lk', 'dp', 'amex', 'diners']);
});

test('airport-metadata.json copre i 26 IATA non già in data/airports.json (più i 6 dell\'import del socio)', () => {
  const existing = new Set(existingAirports.map((a) => a.iata));
  const expected = airports.map((a) => a.iata).filter((iata) => !existing.has(iata)).sort();
  assert.equal(expected.length, 26);
  const socioNew = ['BLQ', 'CTA', 'DUB', 'LHR', 'PMO', 'VCE'];
  assert.deepEqual(Object.keys(metadata).sort(), [...expected, ...socioNew].sort());
});

test('source-lookup.json copre ogni citazione distinta in db.json (tranne "—")', () => {
  const cited = new Set();
  for (const lounge of [...db, ...socioDb]) {
    for (const field of ['srcA', 'srcP', 'srcS']) {
      const value = lounge[field];
      if (!value) continue;
      for (const line of String(value).split('\n')) {
        const name = line.split(' – ')[0].trim();
        if (name) cited.add(name);
      }
    }
  }
  cited.delete('—');

  const missing = [...cited].filter((name) => !(name in lookup));
  assert.deepEqual(missing, []);

  const unused = Object.keys(lookup).filter((name) => !cited.has(name));
  assert.deepEqual(unused, []);

  for (const name of ['AirConnect', 'a.storyblok.com']) {
    assert.deepEqual(lookup[name], { type: null, url: null });
  }
});
