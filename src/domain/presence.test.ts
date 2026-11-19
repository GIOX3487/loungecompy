/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapPresence, presenceError } from './presence.ts';

test('mapPresence: prima riga di live_occupancy → numero di viaggiatori', () => {
  assert.equal(mapPresence([{ reports: 4, empty: 1, normal: 2, full_: 1, avg_queue: 3, last_at: 'x' }]), 4);
  assert.equal(mapPresence([{ reports: '7' }]), 7);
  assert.equal(mapPresence([{ reports: 0 }]), 0);
});

test('mapPresence: nessuna riga (non contribuisci) o forma inattesa → null, mai un numero inventato', () => {
  assert.equal(mapPresence([]), null);
  assert.equal(mapPresence(null), null);
  assert.equal(mapPresence({ reports: 3 }), null);
  assert.equal(mapPresence([{ reports: -1 }]), null);
  assert.equal(mapPresence([{ reports: 'tanti' }]), null);
  assert.equal(mapPresence([{}]), null);
});

test('presenceError: funzione assente → notAvailable', () => {
  assert.equal(presenceError({ code: 'PGRST202' }), 'notAvailable');
  assert.equal(presenceError({ message: 'Failed to fetch' }), 'network');
  assert.equal(presenceError({ message: 'boom' }), 'generic');
});
