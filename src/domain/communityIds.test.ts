/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ids from '../../data/community-lounge-ids.json' with { type: 'json' };
import { communityLoungeId, isUuid, localLoungeKey } from './communityIds.ts';

test('la mappa ha esattamente 144 voci (le lounge del dataset del socio, 19/11/2026)', () => {
  assert.equal(Object.keys(ids).length, 144);
});

test('i valori sono unici e hanno il formato del database', () => {
  const values = Object.values(ids);
  assert.equal(new Set(values).size, values.length);
  for (const v of values) assert.match(v, /^[a-z]{3}-\d{1,2}$/);
});

test('communityLoungeId: lounge con corrispondenza', () => {
  assert.equal(communityLoungeId('fco-primeclass'), 'fco-5');
  assert.equal(communityLoungeId('lhr-no1-lounge-heathrow-terminal-2'), 'lhr-2');
  assert.equal(communityLoungeId('vce-aspire-executive-lounge'), 'vce-2');
});

test('communityLoungeId: lounge senza corrispondenza o sconosciute', () => {
  // le 16 lounge solo nostre (il dataset del socio non le ha): nessun id database, nessun abbinamento a caso
  for (const key of ['mxp-lufthansa', 'fra-lh-welcome', 'fra-primeclass-lounge', 'fra-air-france-klm-lounge']) {
    assert.equal(communityLoungeId(key), null, key);
  }
  assert.equal(communityLoungeId('xxx-nope'), null);
});

test('communityLoungeId: nessuna proprietà ereditata', () => {
  assert.equal(communityLoungeId('constructor'), null);
  assert.equal(communityLoungeId('__proto__'), null);
});

test('isUuid: accetta un uuid (maiuscole o minuscole)', () => {
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'), true);
  assert.equal(isUuid('3F2B8C1E-9A4D-4E6F-8B7A-1C2D3E4F5A6B'), true);
});

test('isUuid: rifiuta tutto il resto (niente separatori iniettati nel target_ref)', () => {
  assert.equal(isUuid(''), false);
  assert.equal(isUuid('abc'), false);
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6'), false);
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6bb'), false);
  assert.equal(isUuid('3f2b8c1e9a4d4e6f8b7a1c2d3e4f5a6b'), false);
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6g'), false);
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b|fco-5'), false);
  assert.equal(isUuid(' 3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b'), false);
  assert.equal(isUuid('3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b\n'), false);
});

test('localLoungeKey: il percorso inverso, null se sconosciuto', () => {
  assert.equal(localLoungeKey('fco-5'), 'fco-primeclass');
  assert.equal(localLoungeKey('zzz-99'), null);
  assert.equal(localLoungeKey('toString'), null);
});
