/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAsk } from './askParser.ts';

test('riconosce gli esempi mostrati in tutte le 6 lingue', () => {
  assert.deepEqual(parseAsk('gratis con la mia carta'), ['free']);
  assert.deepEqual(parseAsk('free with my card'), ['free']);
  assert.deepEqual(parseAsk('gratuit avec ma carte'), ['free']);
  assert.deepEqual(parseAsk('kostenlos mit meiner Karte'), ['free']);
  assert.deepEqual(parseAsk('za darmo z moją kartą'), ['free']);
  assert.deepEqual(parseAsk('posso entrare'), ['reachable']);
  assert.deepEqual(parseAsk('Can I get in?'), ['reachable']);
  assert.deepEqual(parseAsk('puis-je entrer'), ['reachable']);
  assert.deepEqual(parseAsk('komme ich rein'), ['reachable']);
  assert.deepEqual(parseAsk('czy wejdę'), ['reachable']);
});

test('airside e Schengen insieme', () => {
  assert.deepEqual(parseAsk('airside, Schengen'), ['schengen', 'airside']);
  assert.deepEqual(parseAsk('côté piste, Schengen'), ['schengen', 'airside']);
});

test('extra-Schengen non viene scambiato per Schengen', () => {
  assert.deepEqual(parseAsk('extra-Schengen'), ['nonSchengen']);
  assert.deepEqual(parseAsk('poza Schengen'), ['nonSchengen']);
  assert.deepEqual(parseAsk('hors Schengen'), ['nonSchengen']);
});

test('testo non riconosciuto o vuoto → nessun filtro (niente invenzioni)', () => {
  assert.deepEqual(parseAsk(''), []);
  assert.deepEqual(parseAsk('una lounge tranquilla con la vasca idromassaggio'), []);
});
