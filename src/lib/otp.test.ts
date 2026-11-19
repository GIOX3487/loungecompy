/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOtp, normalizeOtpInput, otpRequestOptions, resendRemaining, validateOtp } from './otp.ts';

test('normalizeOtp: toglie spazi e trattini, tiene solo le cifre', () => {
  assert.equal(normalizeOtp('123 456'), '123456');
  assert.equal(normalizeOtp('12-34-56'), '123456');
  assert.equal(normalizeOtp('ab12'), '12');
  assert.equal(normalizeOtp(''), '');
  assert.equal(normalizeOtp(' 1 2\t3\n4-5 6 '), '123456');
});

test('validateOtp: da 6 a 10 cifre (la lunghezza la configura il progetto)', () => {
  assert.equal(validateOtp(''), 'tooShort');
  assert.equal(validateOtp('12345'), 'tooShort');
  assert.equal(validateOtp('123456'), null);
  assert.equal(validateOtp('12345678'), null);
  assert.equal(validateOtp('1234567890'), null);
  assert.equal(validateOtp('12345678901'), 'tooLong');
});

test('otpRequestOptions: Accedi non crea MAI un utente e non invia MAI dati (privacy del nome pubblico)', () => {
  assert.deepEqual(otpRequestOptions('signIn'), { shouldCreateUser: false });
  // anche se per errore arriva un nickname, l'accesso non lo invia
  const opts = otpRequestOptions('signIn', 'mario_rossi');
  assert.deepEqual(opts, { shouldCreateUser: false });
  assert.equal('data' in opts, false);
  assert.equal('emailRedirectTo' in opts, false);
});

test('otpRequestOptions: Registrati crea l\'utente con full_name = nickname senza spazi ai lati', () => {
  assert.deepEqual(otpRequestOptions('signUp', '  mario_rossi '), {
    shouldCreateUser: true,
    data: { full_name: 'mario_rossi' },
  });
  const opts = otpRequestOptions('signUp', 'gio');
  assert.deepEqual(Object.keys('data' in opts ? opts.data : {}), ['full_name']);
  assert.equal('emailRedirectTo' in opts, false);
});

test('otpRequestOptions: Registrati senza nickname -> errore (mai creare un utente senza full_name)', () => {
  assert.throws(() => otpRequestOptions('signUp'));
  assert.throws(() => otpRequestOptions('signUp', '   '));
});

test('normalizeOtpInput: codice incollato con spazi non viene troncato, tetto a 10 cifre', () => {
  assert.equal(normalizeOtpInput('1234 5678'), '12345678');
  assert.equal(normalizeOtpInput('12 34 56 78 90 12'), '1234567890');
  assert.equal(normalizeOtpInput(''), '');
});

test('resendRemaining: attesa dall\'ultimo invio, sopravvive al cambio indirizzo', () => {
  assert.equal(resendRemaining(null, 1000, 60), 0);
  assert.equal(resendRemaining(0, 0, 60), 60);
  assert.equal(resendRemaining(0, 15_500, 60), 45);
  assert.equal(resendRemaining(0, 60_000, 60), 0);
  assert.equal(resendRemaining(0, 90_000, 60), 0);
  assert.equal(resendRemaining(10_000, 0, 60), 60); // orologio indietro: mai oltre il massimo
});
