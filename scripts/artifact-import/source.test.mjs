import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSource } from './source.mjs';

test('dominio nudo noto → airport_site', () => {
  const r = resolveSource('adr.it');
  assert.deepEqual(r, { type: 'airport_site', url: 'https://www.adr.it', note: 'adr.it' });
});

test('citazione con data allegata ("dominio – letto DATA") → stesso risultato del dominio puro', () => {
  const r = resolveSource('flughafen-zuerich.ch – letto 17/11/2026');
  assert.equal(r.type, 'airport_site');
  assert.equal(r.url, 'https://www.flughafen-zuerich.ch');
  assert.equal(r.note, 'flughafen-zuerich.ch – letto 17/11/2026');
});

test('citazione secondaria → type review, url valido', () => {
  const r = resolveSource('layoverindex.com (fonte secondaria)');
  assert.equal(r.type, 'review');
  assert.match(r.url, /^https:\/\//);
});

test('"—" → null (nessuna fonte, nessuna regola da creare)', () => {
  assert.equal(resolveSource('—'), null);
});

test('citazione presente in tabella ma segnata non risolta (url: null) → null, come "—"', () => {
  assert.equal(resolveSource('AirConnect'), null);
  assert.equal(resolveSource('a.storyblok.com'), null);
});

test('citazione non in tabella → lancia un errore esplicito', () => {
  assert.throws(() => resolveSource('Fonte Mai Vista Prima'), /fonte non in source-lookup/);
});
