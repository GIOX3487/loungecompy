/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShareMessage, excerpt, shareEvent, shareFileName, shouldLogShare, SHARE_URL } from './shareCard.ts';

test('excerpt: null/vuoto → null, spazi compattati', () => {
  assert.equal(excerpt(null), null);
  assert.equal(excerpt('   '), null);
  assert.equal(excerpt('  Molto   bella\n\ncalma '), 'Molto bella calma');
});

test('excerpt: taglia a parola con i puntini, senza spezzare i caratteri', () => {
  const long = 'parola '.repeat(40);
  const e = excerpt(long, 30)!;
  assert.ok(Array.from(e).length <= 30);
  assert.ok(e.endsWith('…'));
  assert.ok(!e.includes('paro…'));
  const emoji = excerpt('😀'.repeat(50), 10)!;
  assert.equal(Array.from(emoji).length, 10);
});

test('excerpt: una sola parola lunghissima viene comunque tagliata', () => {
  const e = excerpt('x'.repeat(200), 20)!;
  assert.equal(Array.from(e).length, 20);
  assert.ok(e.endsWith('…'));
});

test('buildShareMessage: titolo, estratto tra virgolette, link', () => {
  assert.equal(buildShareMessage('Sala Alpha · FCO: 4/5', 'Calma'), `Sala Alpha · FCO: 4/5\n«Calma»\n${SHARE_URL}`);
  assert.equal(buildShareMessage('Sala Alpha · FCO: 4/5', null), `Sala Alpha · FCO: 4/5\n${SHARE_URL}`);
});

test('SHARE_URL è il sito', () => {
  assert.equal(SHARE_URL, 'https://lounge-compy.com');
});

test('shareFileName: slug sicuro', () => {
  assert.equal(shareFileName('fco-primeclass'), 'loungecompy-fco-primeclass.png');
  assert.equal(shareFileName('../x y'), 'loungecompy-x-y.png');
});

test('shareEvent: stessa forma del vecchio sito (type, ref, user_id, lang)', () => {
  assert.deepEqual(shareEvent('fco-5', 'uid-1', 'it-IT'), { type: 'share', ref: 'fco-5', user_id: 'uid-1', lang: 'it' });
  assert.deepEqual(shareEvent('fco-5', null, 'en'), { type: 'share', ref: 'fco-5', user_id: null, lang: 'en' });
  assert.equal(shareEvent('x'.repeat(300), null, 'en').ref.length, 120);
});

test('shouldLogShare: una volta al minuto per lounge', () => {
  assert.equal(shouldLogShare(undefined, 1000), true);
  assert.equal(shouldLogShare(1000, 30_000), false);
  assert.equal(shouldLogShare(1000, 61_001), true);
});
