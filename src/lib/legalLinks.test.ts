/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LEGAL_URLS, legalUrl } from './legalLinks.ts';

test('privacy e termini: https sul dominio del sito, pagine esistenti', () => {
  for (const kind of ['privacy', 'terms'] as const) {
    const u = new URL(legalUrl(kind));
    assert.equal(u.protocol, 'https:');
    assert.equal(u.hostname, 'lounge-compy.com');
  }
  assert.equal(LEGAL_URLS.privacy, 'https://lounge-compy.com/privacy.html');
  assert.equal(LEGAL_URLS.terms, 'https://lounge-compy.com/termini.html');
});

test('la stessa pagina vale per tutte le lingue (il sito non ha varianti)', () => {
  assert.equal(legalUrl('privacy', 'en'), legalUrl('privacy', 'it'));
  assert.equal(legalUrl('terms', 'de'), LEGAL_URLS.terms);
});
