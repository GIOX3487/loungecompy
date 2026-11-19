/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ids from '../../data/community-lounge-ids.json' with { type: 'json' };
import { communityLoungeId } from './communityIds.ts';

test('la mappa ha esattamente 123 voci', () => {
  assert.equal(Object.keys(ids).length, 123);
});

test('i valori sono unici e hanno il formato del database', () => {
  const values = Object.values(ids);
  assert.equal(new Set(values).size, values.length);
  for (const v of values) assert.match(v, /^[a-z]{3}-\d{1,2}$/);
});

test('communityLoungeId: lounge con corrispondenza', () => {
  assert.equal(communityLoungeId('fco-primeclass'), 'fco-5');
});

test('communityLoungeId: lounge senza corrispondenza o sconosciute', () => {
  assert.equal(communityLoungeId('mxp-lufthansa'), null);
  assert.equal(communityLoungeId('fra-lh-welcome'), null);
  assert.equal(communityLoungeId('xxx-nope'), null);
});

test('communityLoungeId: nessuna proprietà ereditata', () => {
  assert.equal(communityLoungeId('constructor'), null);
  assert.equal(communityLoungeId('__proto__'), null);
});
