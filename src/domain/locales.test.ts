/// <reference types="node" />
// Garantisce che le 5 lingue abbiano esattamente le stesse chiavi (nessuna stringa dimenticata).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (code: string) =>
  JSON.parse(readFileSync(new URL(`../i18n/locales/${code}.json`, import.meta.url), 'utf8'));

// I suffissi plurali (_one/_few/_many/_other) cambiano da lingua a lingua (il polacco ne ha 4): si confronta la chiave base.
const keys = (obj: Record<string, unknown>, prefix = ''): string[] => [
  ...new Set(
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object'
        ? keys(v as Record<string, unknown>, `${prefix}${k}.`)
        : // le varianti di cortesia `_formal` (solo it/es/de/fr) si verificano in formality.test.ts
          [`${prefix}${k}`.replace(/_(zero|one|two|few|many|other)$/, '').replace(/_formal$/, '')],
    ),
  ),
];

const reference = keys(load('en')).sort();

for (const code of ['it', 'fr', 'de', 'es', 'pl']) {
  test(`${code} ha le stesse chiavi di en`, () => {
    assert.deepEqual(keys(load(code)).sort(), reference);
  });
}
