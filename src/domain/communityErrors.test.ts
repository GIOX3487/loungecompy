/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapDataError } from './communityErrors.ts';

test('mapDataError: i codici propri si conservano', () => {
  for (const code of [
    'network', 'generic', 'empty', 'tooLong', 'needCheckin',
    'lounge-unavailable', 'community-unavailable',
  ]) {
    assert.equal(mapDataError(new Error(code)), code);
  }
});

test('mapDataError: errori di rete → network', () => {
  assert.equal(mapDataError(new TypeError('Network request failed')), 'network');
  assert.equal(mapDataError(new TypeError('Failed to fetch')), 'network');
  assert.equal(mapDataError({ message: 'TypeError: Failed to fetch' }), 'network');
});

test('mapDataError: tutto il resto → generic', () => {
  assert.equal(mapDataError(new Error('boom')), 'generic');
  assert.equal(mapDataError({ code: 'PGRST301', message: 'JWT expired' }), 'generic');
  assert.equal(mapDataError({ code: '42501', message: 'row-level security' }), 'generic');
  assert.equal(mapDataError(null), 'generic');
  assert.equal(mapDataError('x'), 'generic');
});
