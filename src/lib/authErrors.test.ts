/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeRequestOutcome, mapAuthError, mapDeleteAccountError, mapSignOutError } from './authErrors.ts';

test('mapAuthError: codice non valido o scaduto -> invalidCode', () => {
  assert.equal(mapAuthError({ message: 'Token has expired or is invalid' }), 'invalidCode');
  assert.equal(mapAuthError({ message: 'TOKEN HAS EXPIRED OR IS INVALID', status: 403 }), 'invalidCode');
  assert.equal(mapAuthError({ code: 'otp_expired', status: 403 }), 'invalidCode');
  assert.equal(mapAuthError({ message: 'Invalid token' }), 'invalidCode');
  assert.equal(mapAuthError({ message: 'otp has expired' }), 'invalidCode');
});

test('mapAuthError: errore generico del trigger di registrazione -> unknown (non è un nickname occupato)', () => {
  assert.equal(mapAuthError({ message: 'Database error saving new user' }), 'unknown');
  assert.equal(mapAuthError({ message: 'Database error saving new user: nickname_invalid' }), 'unknown');
});

test('mapAuthError: rate limit', () => {
  assert.equal(mapAuthError({ status: 429 }), 'rateLimited');
  assert.equal(mapAuthError({ code: 'over_email_send_rate_limit' }), 'rateLimited');
  assert.equal(mapAuthError({ code: 'over_request_rate_limit' }), 'rateLimited');
});

test('mapAuthError: rete', () => {
  assert.equal(mapAuthError({ message: 'Failed to fetch' }), 'network');
  assert.equal(mapAuthError({ message: 'Network request failed' }), 'network');
  // il limite vince sulla rete; il codice scaduto specifico vince su tutto
  assert.equal(mapAuthError({ message: 'network error', status: 429 }), 'rateLimited');
  assert.equal(mapAuthError({ message: 'Network: Token has expired or is invalid' }), 'invalidCode');
});

test('mapAuthError: input assenti o senza messaggio -> unknown', () => {
  assert.equal(mapAuthError(undefined), 'unknown');
  assert.equal(mapAuthError(null), 'unknown');
  assert.equal(mapAuthError({}), 'unknown');
  assert.equal(mapAuthError({ status: 500 }), 'unknown');
  assert.equal(mapAuthError({ message: 'qualcosa di strano' }), 'unknown');
});

test('codeRequestOutcome: solo la rete è visibile, tutto il resto è neutro (anti-enumerazione)', () => {
  assert.equal(codeRequestOutcome(null), 'sent');
  assert.equal(codeRequestOutcome('rateLimited'), 'sent');
  assert.equal(codeRequestOutcome('unknown'), 'sent');
  assert.equal(codeRequestOutcome('invalidCode'), 'sent');
  assert.equal(codeRequestOutcome('network'), 'network');
});

test('codeRequestOutcome: «Accedi» con un indirizzo inesistente o registrazioni chiuse resta neutro', () => {
  assert.equal(codeRequestOutcome(mapAuthError({ message: 'Signups not allowed for otp', status: 422 })), 'sent');
  assert.equal(codeRequestOutcome(mapAuthError({ code: 'otp_disabled', status: 422 })), 'sent');
  assert.equal(codeRequestOutcome(mapAuthError({ code: 'user_not_found', status: 400 })), 'sent');
  assert.equal(codeRequestOutcome(mapAuthError({ status: 429 })), 'sent');
  assert.equal(codeRequestOutcome(mapAuthError({ code: 'over_email_send_rate_limit' })), 'sent');
  assert.equal(codeRequestOutcome(mapAuthError({ message: 'Failed to fetch' })), 'network');
});

test('mapSignOutError: solo network o unknown', () => {
  assert.equal(mapSignOutError({ message: 'Failed to fetch' }), 'network');
  assert.equal(mapSignOutError({ message: 'Token has expired or is invalid' }), 'unknown');
  assert.equal(mapSignOutError({ status: 429 }), 'unknown');
  assert.equal(mapSignOutError(undefined), 'unknown');
});

test('mapDeleteAccountError: notAvailable per funzione mancante, mai testo del server', () => {
  assert.equal(mapDeleteAccountError({ code: 'PGRST202', message: 'Could not find the function' }), 'notAvailable');
  assert.equal(mapDeleteAccountError({ status: 404 }), 'notAvailable');
  assert.equal(mapDeleteAccountError({ message: 'TypeError: Failed to fetch' }), 'network');
  assert.equal(mapDeleteAccountError({ code: '42501', message: 'boom' }), 'unknown');
  assert.equal(mapDeleteAccountError(null), 'unknown');
});
