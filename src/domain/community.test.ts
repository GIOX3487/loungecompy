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
  assert.equal(validateComment('x'.repeat(501)), 'tooLong');
  assert.equal(validateComment('x'.repeat(500)), null);
  assert.equal(validateComment('😀'.repeat(500)), null);
  assert.equal(validateComment('😀'.repeat(501)), 'tooLong');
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
