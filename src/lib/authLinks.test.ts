/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authLinkAction, parseAuthUrl } from './authLinks.ts';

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

const session = (type: 'signup' | 'recovery' | 'other') =>
  ({ kind: 'session', accessToken: 'a', refreshToken: 'r', type }) as const;

test('authLinkAction: nessun link -> none, su ogni piattaforma e stato', () => {
  for (const web of [false, true])
    for (const signedIn of [false, true]) assert.equal(authLinkAction(null, { web, signedIn }), 'none');
});

test('authLinkAction: link con errore -> error (solo testo fisso, nessuna sessione), anche sul web', () => {
  const link = { kind: 'error', message: 'x' } as const;
  for (const web of [false, true])
    for (const signedIn of [false, true]) assert.equal(authLinkAction(link, { web, signedIn }), 'error');
});

test('authLinkAction: web -> il frammento lo consuma Supabase (detectSessionInUrl), mai setSession', () => {
  for (const type of ['signup', 'recovery', 'other'] as const)
    for (const signedIn of [false, true]) assert.equal(authLinkAction(session(type), { web: true, signedIn }), 'none');
});

test('authLinkAction: nativo senza sessione -> setSession; recupero -> setSession e poi vista di recupero', () => {
  assert.equal(authLinkAction(session('signup'), { web: false, signedIn: false }), 'session');
  assert.equal(authLinkAction(session('other'), { web: false, signedIn: false }), 'session');
  assert.equal(authLinkAction(session('recovery'), { web: false, signedIn: false }), 'recovery');
});

test('authLinkAction: nativo con sessione attiva -> solo il recupero la sostituisce (anti session fixation)', () => {
  assert.equal(authLinkAction(session('signup'), { web: false, signedIn: true }), 'ignore');
  assert.equal(authLinkAction(session('other'), { web: false, signedIn: true }), 'ignore');
  assert.equal(authLinkAction(session('recovery'), { web: false, signedIn: true }), 'recovery');
});
