/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAuthUrl } from './authLinks.ts';

test('parseAuthUrl: sessione signup da schema custom', () => {
  assert.deepEqual(
    parseAuthUrl('loungecompy://account#access_token=a&refresh_token=r&type=signup'),
    { kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'signup' },
  );
});

test('parseAuthUrl: type=recovery', () => {
  assert.deepEqual(
    parseAuthUrl('loungecompy://account#access_token=a&refresh_token=r&type=recovery'),
    { kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'recovery' },
  );
});

test('parseAuthUrl: type mancante o sconosciuto -> other', () => {
  const base = 'loungecompy://account#access_token=a&refresh_token=r';
  assert.deepEqual(parseAuthUrl(base), {
    kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'other',
  });
  assert.deepEqual(parseAuthUrl(base + '&type=magiclink'), {
    kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'other',
  });
});

test('parseAuthUrl: errore con error_description codificato con +', () => {
  assert.deepEqual(
    parseAuthUrl('http://localhost:8081/#error=access_denied&error_description=Email+link+is+invalid+or+has+expired'),
    { kind: 'error', message: 'Email link is invalid or has expired' },
  );
});

test('parseAuthUrl: error_description con percent-encoding', () => {
  assert.deepEqual(
    parseAuthUrl('http://localhost:8081/#error_description=Link%20scaduto%3A%20riprova%20%C3%A8'),
    { kind: 'error', message: 'Link scaduto: riprova è' },
  );
});

test('parseAuthUrl: parametri nella query invece che nel frammento', () => {
  assert.deepEqual(
    parseAuthUrl('loungecompy://account?access_token=a&refresh_token=r&type=signup'),
    { kind: 'session', accessToken: 'a', refreshToken: 'r', type: 'signup' },
  );
  assert.deepEqual(
    parseAuthUrl('http://localhost:8081/?error=x&error_description=Boom+now'),
    { kind: 'error', message: 'Boom now' },
  );
});

test('parseAuthUrl: nessun parametro di autenticazione -> null', () => {
  assert.equal(parseAuthUrl('http://localhost:8081/'), null);
  assert.equal(parseAuthUrl('loungecompy://account'), null);
  assert.equal(parseAuthUrl('http://localhost:8081/?foo=bar#baz'), null);
  assert.equal(parseAuthUrl(''), null);
});

test('parseAuthUrl: solo access_token senza refresh_token -> null', () => {
  assert.equal(parseAuthUrl('loungecompy://account#access_token=a&type=signup'), null);
  assert.equal(parseAuthUrl('loungecompy://account#refresh_token=r'), null);
  assert.equal(parseAuthUrl('loungecompy://account#access_token=&refresh_token=r'), null);
});
