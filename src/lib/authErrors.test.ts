/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapAuthError, resetRequestOutcome, signUpErrorOutcome } from './authErrors.ts';

test('mapAuthError: credenziali non valide (case-insensitive)', () => {
  assert.equal(mapAuthError({ message: 'Invalid login credentials' }), 'invalidCredentials');
  assert.equal(mapAuthError({ message: 'INVALID LOGIN CREDENTIALS' }), 'invalidCredentials');
  assert.equal(mapAuthError({ message: 'invalid login credentials' }), 'invalidCredentials');
});

test('mapAuthError: email non confermata, utente esistente, password debole', () => {
  assert.equal(mapAuthError({ message: 'Email not confirmed' }), 'emailNotConfirmed');
  assert.equal(mapAuthError({ message: 'User already registered' }), 'userExists');
  assert.equal(mapAuthError({ message: 'Password should be at least 6 characters' }), 'weakPassword');
});

test('mapAuthError: nickname (messaggi del trigger SQL)', () => {
  assert.equal(mapAuthError({ message: 'nickname_taken' }), 'nicknameTaken');
  assert.equal(
    mapAuthError({ message: 'duplicate key value violates unique constraint "profiles_nickname_key"' }),
    'nicknameTaken',
  );
  assert.equal(mapAuthError({ message: 'Database error: NICKNAME_TAKEN' }), 'nicknameTaken');
  assert.equal(mapAuthError({ message: 'nickname_invalid' }), 'nicknameInvalid');
  assert.equal(mapAuthError({ message: 'Database error saving new user: Nickname_Invalid' }), 'nicknameInvalid');
});

test('mapAuthError: errore generico del trigger di registrazione -> unknown (non è un nickname occupato)', () => {
  assert.equal(mapAuthError({ message: 'Database error saving new user' }), 'unknown');
  assert.equal(mapAuthError({ message: 'DATABASE ERROR SAVING NEW USER' }), 'unknown');
  // precedenza: "nickname_invalid" è più specifico del messaggio generico
  assert.equal(mapAuthError({ message: 'Database error saving new user: nickname_invalid' }), 'nicknameInvalid');
});

test('mapAuthError: rate limit', () => {
  assert.equal(mapAuthError({ status: 429 }), 'rateLimited');
  assert.equal(mapAuthError({ status: 429, message: 'Too many requests' }), 'rateLimited');
});

test('mapAuthError: rete', () => {
  assert.equal(mapAuthError({ message: 'Failed to fetch' }), 'network');
  assert.equal(mapAuthError({ message: 'Network request failed' }), 'network');
});

test('mapAuthError: messaggio con rete e altro -> vince la regola più specifica', () => {
  assert.equal(
    mapAuthError({ message: 'Network request failed: Invalid login credentials' }),
    'invalidCredentials',
  );
  assert.equal(mapAuthError({ message: 'Failed to fetch (nickname_taken)' }), 'nicknameTaken');
  assert.equal(mapAuthError({ message: 'network error', status: 429 }), 'rateLimited');
});

test('mapAuthError: input assenti o senza messaggio -> unknown', () => {
  assert.equal(mapAuthError(undefined), 'unknown');
  assert.equal(mapAuthError(null), 'unknown');
  assert.equal(mapAuthError({}), 'unknown');
  assert.equal(mapAuthError({ status: 500 }), 'unknown');
  assert.equal(mapAuthError({ message: 'qualcosa di strano' }), 'unknown');
});

test('resetRequestOutcome: solo la rete è visibile, tutto il resto è neutro (anti-enumerazione)', () => {
  assert.equal(resetRequestOutcome(null), 'sent');
  assert.equal(resetRequestOutcome('rateLimited'), 'sent');
  assert.equal(resetRequestOutcome('unknown'), 'sent');
  assert.equal(resetRequestOutcome('userNotFound'), 'sent');
  assert.equal(resetRequestOutcome('network'), 'network');
});

test('resetRequestOutcome vale anche per il nuovo invio della conferma: il limite di richieste resta neutro', () => {
  assert.equal(resetRequestOutcome(mapAuthError({ status: 429 })), 'sent');
  assert.equal(resetRequestOutcome(mapAuthError({ code: 'over_request_rate_limit' })), 'sent');
  assert.equal(resetRequestOutcome(mapAuthError({ message: 'Failed to fetch' })), 'network');
});

test('signUpErrorOutcome: «utente già registrato» diventa il neutro «controlla la posta» (anti-enumerazione)', () => {
  assert.equal(signUpErrorOutcome('userExists'), 'checkMail');
  assert.equal(signUpErrorOutcome('weakPassword'), 'weakPassword');
  assert.equal(signUpErrorOutcome('network'), 'network');
  assert.equal(signUpErrorOutcome('rateLimited'), 'rateLimited');
  assert.equal(signUpErrorOutcome('unknown'), 'unknown');
});
