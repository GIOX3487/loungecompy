/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapFavoriteRows, parseLocalFavorites, toggleId } from './favorites.ts';

test('parseLocalFavorites: solo stringhe, senza doppioni, tollerante', () => {
  assert.deepEqual(parseLocalFavorites('["a","b","a",3,null]'), ['a', 'b']);
  assert.deepEqual(parseLocalFavorites('boh'), []);
  assert.deepEqual(parseLocalFavorites(null), []);
  assert.deepEqual(parseLocalFavorites('{"a":1}'), []);
});

test('toggleId: aggiunge in testa, toglie se presente, non muta', () => {
  const a = ['x'];
  assert.deepEqual(toggleId(a, 'y'), ['y', 'x']);
  assert.deepEqual(toggleId(a, 'x'), []);
  assert.deepEqual(a, ['x']);
});

test('mapFavoriteRows: id del database → id app, scarta gli sconosciuti e i doppioni', () => {
  const toLocal = (id: string) => (id === 'fco-5' ? 'fco-primeclass' : null);
  assert.deepEqual(mapFavoriteRows([{ lounge_id: 'fco-5' }, { lounge_id: 'zzz' }, { lounge_id: 'fco-5' }, null, { x: 1 }], toLocal), ['fco-primeclass']);
  assert.deepEqual(mapFavoriteRows('no', toLocal), []);
});
