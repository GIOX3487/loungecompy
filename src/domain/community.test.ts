/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAverage,
  isRating,
  validateComment,
  validateEmail,
  validateNickname,
  validateNewPassword,
  validatePassword,
} from './community.ts';

test('validateNickname: lunghezza', () => {
  assert.equal(validateNickname('ab'), 'length');
  assert.equal(validateNickname('a'.repeat(21)), 'length');
});

test('validateNickname: caratteri', () => {
  assert.equal(validateNickname('mario rossi'), 'chars');
});

test('validateNickname: riservati (trim e maiuscole ignorate)', () => {
  assert.equal(validateNickname('Admin'), 'reserved');
  assert.equal(validateNickname(' admin '), 'reserved');
  assert.equal(validateNickname('ADMIN'), 'reserved');
});

test('validateNickname: valido', () => {
  assert.equal(validateNickname('Mario_88'), null);
});

test('validateComment', () => {
  assert.equal(validateComment('   '), 'empty');
  assert.equal(validateComment('x'.repeat(281)), 'tooLong');
  assert.equal(validateComment('x'.repeat(280)), null);
  assert.equal(validateComment('😀'.repeat(280)), null);
  assert.equal(validateComment('😀'.repeat(281)), 'tooLong');
});

test('isRating', () => {
  assert.equal(isRating(3), true);
  assert.equal(isRating(0), false);
  assert.equal(isRating(5.5), false);
  assert.equal(isRating('4'), false);
});

test('validatePassword', () => {
  assert.equal(validatePassword('1234567'), 'tooShort');
  assert.equal(validatePassword('12345678'), null);
});

test('validateEmail', () => {
  assert.equal(validateEmail('a@b'), 'invalid');
  assert.equal(validateEmail('a@b.it'), null);
});

test('formatAverage', () => {
  assert.equal(formatAverage(4.25, 'it'), '4,3');
  assert.equal(formatAverage(4.25, 'en'), '4.3');
  assert.equal(formatAverage(null, 'it'), '');
});

test('validateNewPassword: lunghezza, conferma, ok', () => {
  assert.equal(validateNewPassword('corta', 'corta'), 'tooShort');
  assert.equal(validateNewPassword('', ''), 'tooShort');
  assert.equal(validateNewPassword('password-lunga', 'password-lungA'), 'mismatch');
  assert.equal(validateNewPassword('password-lunga', ''), 'mismatch');
  assert.equal(validateNewPassword('password-lunga', 'password-lunga'), null);
});

test('listRating: solo con voti e media valida', async () => {
  const { listRating } = await import('./community.ts');
  const base = { loungeId: 'a', visits30d: 0 };
  assert.equal(listRating(undefined), null);
  assert.equal(listRating({ ...base, average: null, count: 0 }), null);
  assert.equal(listRating({ ...base, average: 4, count: 0 }), null);
  assert.equal(listRating({ ...base, average: null, count: 3 }), null);
  assert.equal(listRating({ ...base, average: Number.NaN, count: 3 }), null);
  assert.deepEqual(listRating({ ...base, average: 4.3, count: 12 }), { average: 4.3, count: 12 });
});
