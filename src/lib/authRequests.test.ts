/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signUpOptions } from './authRequests.ts';

test('signUpOptions: full_name è il nickname senza spazi ai lati, con l\'indirizzo di ritorno', () => {
  assert.deepEqual(signUpOptions('  mario_rossi ', 'http://localhost:8081/'), {
    data: { full_name: 'mario_rossi' },
    emailRedirectTo: 'http://localhost:8081/',
  });
});

test('signUpOptions: full_name è sempre presente (senza, il database userebbe la parte prima della @ dell\'email)', () => {
  const opts = signUpOptions('gio', 'loungecompy://account');
  assert.equal(typeof opts.data.full_name, 'string');
  assert.equal(opts.data.full_name, 'gio');
  assert.equal(opts.emailRedirectTo, 'loungecompy://account');
  assert.deepEqual(Object.keys(opts.data), ['full_name']);
});
