/// <reference types="node" />
// Garantisce che le 5 lingue abbiano esattamente le stesse chiavi (nessuna stringa dimenticata).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (code: string) =>
  JSON.parse(readFileSync(new URL(`../i18n/locales/${code}.json`, import.meta.url), 'utf8'));

const keys = (obj: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`],
  );

const reference = keys(load('en')).sort();

for (const code of ['it', 'fr', 'de', 'es']) {
  test(`${code} ha le stesse chiavi di en`, () => {
    assert.deepEqual(keys(load(code)).sort(), reference);
  });
}
