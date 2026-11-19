/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayNameToSync } from './profileName.ts';

test('displayNameToSync: aggiorna solo se diverso e valido', () => {
  assert.equal(displayNameToSync('Mario', 'mario.rossi'), 'Mario');
  assert.equal(displayNameToSync('  Mario ', null), 'Mario');
  assert.equal(displayNameToSync('Mario', 'Mario'), null);
  assert.equal(displayNameToSync('ab', 'x'), null);
  assert.equal(displayNameToSync('a b c', 'x'), null);
  assert.equal(displayNameToSync(undefined, 'x'), null);
});
