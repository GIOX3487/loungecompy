/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyFormality, defaultFormal, FORMAL_LANGS, formalBase, parseFormality, resolveFormal, supportsFormality } from './formality.ts';

type Bundle = { [k: string]: string | Bundle };
const load = (code: string): Bundle => JSON.parse(readFileSync(new URL(`../i18n/locales/${code}.json`, import.meta.url), 'utf8'));
const flat = (o: Bundle, p = ''): Record<string, string> =>
  Object.assign({}, ...Object.entries(o).map(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : { [`${p}${k}`]: v })));

const LANGS = ['it', 'es', 'de', 'fr', 'en', 'pl'];
const formalKeys = (code: string) => Object.keys(flat(load(code))).filter((k) => formalBase(k.split('.').pop()!) !== null);
const baseOf = (key: string) => {
  const parts = key.split('.');
  parts[parts.length - 1] = formalBase(parts[parts.length - 1])!;
  return parts.join('.');
};

test('parità: ogni chiave _formal di una lingua c\'è in tutte e quattro', () => {
  const ref = formalKeys('it').sort();
  assert.ok(ref.length > 40, 'servono le varianti formali');
  for (const code of FORMAL_LANGS) assert.deepEqual(formalKeys(code).sort(), ref, code);
});

test('nessuna variante orfana: ogni _formal ha la chiave base nella stessa lingua', () => {
  for (const code of FORMAL_LANGS) {
    const all = flat(load(code));
    for (const k of formalKeys(code)) assert.ok(baseOf(k) in all, `${code}: ${k} senza ${baseOf(k)}`);
  }
});

test('inglese e polacco ignorano la forma di cortesia: nessuna variante', () => {
  assert.deepEqual(formalKeys('en'), []);
  assert.deepEqual(formalKeys('pl'), []);
});

test('la variante formale conserva i segnaposto della base', () => {
  const ph = (s: string) => (s.match(/\{\{\s*\w+\s*\}\}/g) ?? []).sort().join();
  for (const code of FORMAL_LANGS) {
    const all = flat(load(code));
    for (const k of formalKeys(code)) assert.equal(ph(all[k]), ph(all[baseOf(k)]), `${code}: ${k}`);
  }
});

test('le lingue supportate sono it, es, de, fr; il francese parte formale, le altre no', () => {
  assert.deepEqual([...FORMAL_LANGS], ['it', 'es', 'de', 'fr']);
  assert.equal(defaultFormal('fr'), true);
  for (const l of ['it', 'es', 'de', 'en', 'pl']) assert.equal(defaultFormal(l), false, l);
  assert.equal(supportsFormality('en'), false);
  assert.equal(supportsFormality('fr'), true);
});

test('resolveFormal: scelta salvata, altrimenti predefinito; en/pl sempre false', () => {
  assert.equal(resolveFormal('fr', null), true);
  assert.equal(resolveFormal('fr', { fr: false }), false);
  assert.equal(resolveFormal('it', {}), false);
  assert.equal(resolveFormal('it', { it: true }), true);
  assert.equal(resolveFormal('en', { en: true }), false);
});

test('parseFormality: solo booleani per lingue supportate', () => {
  assert.deepEqual(parseFormality('{"it":true,"fr":false,"en":true,"de":"sì"}'), { it: true, fr: false });
  assert.deepEqual(parseFormality('boh'), {});
  assert.deepEqual(parseFormality(null), {});
  assert.deepEqual(parseFormality('[1]'), {});
});

test('formalBase riconosce key_formal e i plurali key_formal_one', () => {
  assert.equal(formalBase('a_formal'), 'a');
  assert.equal(formalBase('a_formal_other'), 'a_other');
  assert.equal(formalBase('a'), null);
  assert.equal(formalBase('formal'), null);
});

test('applyFormality: formale sostituisce la base, informale la lascia; le varianti spariscono', () => {
  const b: Bundle = { a: { x: 'tu', x_formal: 'Lei', y: 'solo' }, n_one: '1', n_formal_one: 'uno' };
  assert.deepEqual(applyFormality(b, true), { a: { x: 'Lei', y: 'solo' }, n_one: 'uno' });
  assert.deepEqual(applyFormality(b, false), { a: { x: 'tu', y: 'solo' }, n_one: '1' });
  assert.equal((b.a as Bundle).x, 'tu', 'non modifica l\'originale');
});

test('applyFormality sui file reali: francese formale usa vous, informale tu', () => {
  const fr = load('fr');
  const formal = flat(applyFormality(fr, true));
  const informal = flat(applyFormality(fr, false));
  assert.match(formal['checkin.error.generic'], /Réessayez/);
  assert.match(informal['checkin.error.generic'], /Réessaie\b/);
  assert.ok(!Object.keys(formal).some((k) => k.includes('_formal')));
});
