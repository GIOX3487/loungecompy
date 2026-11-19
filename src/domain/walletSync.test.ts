/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeWallet, parseWalletRow, syncErrorKey, syncableIds } from './walletSync.ts';

const T1 = '2026-11-19T10:00:00.000Z';
const T2 = '2026-11-19T11:00:00.000Z';
const T3 = '2026-11-19T12:00:00.000Z';
const NOW = '2026-11-19T13:00:00.000Z';

test('syncableIds: niente carte personalizzate, doppioni o valori non validi', () => {
  assert.deepEqual(syncableIds(['a', 'custom-x1', 'a', 'b', '', '  ']), ['a', 'b']);
  assert.deepEqual(syncableIds(['x'.repeat(100)]), []);
});

test('nessuna riga sul server: si carica il locale', () => {
  const r = mergeWallet({ local: ['a', 'custom-1'], localChangedAt: null, remote: null, lastSyncAt: null, now: NOW });
  assert.deepEqual(r.ids, ['a', 'custom-1']);
  assert.deepEqual(r.push, ['a']);
  assert.equal(r.syncedAt, NOW);
});

test('primo collegamento: unione, ordine locale poi i nuovi del server', () => {
  const r = mergeWallet({ local: ['b', 'a', 'custom-1'], localChangedAt: T1, remote: { items: ['a', 'c'], updatedAt: T1 }, lastSyncAt: null, now: NOW });
  assert.deepEqual(r.ids, ['b', 'a', 'custom-1', 'c']);
  assert.deepEqual(r.push, ['b', 'a', 'c']);
  assert.equal(r.syncedAt, NOW);
});

test('primo collegamento con server già uguale: nessuna scrittura', () => {
  const r = mergeWallet({ local: ['a'], localChangedAt: null, remote: { items: ['a'], updatedAt: T1 }, lastSyncAt: null, now: NOW });
  assert.equal(r.push, null);
  assert.deepEqual(r.ids, ['a']);
  assert.equal(r.syncedAt, T1);
});

test('nulla di nuovo da nessuna parte: non fa niente', () => {
  const r = mergeWallet({ local: ['a'], localChangedAt: T1, remote: { items: ['a', 'z'], updatedAt: T1 }, lastSyncAt: T2, now: NOW });
  assert.deepEqual(r, { ids: ['a'], push: null, syncedAt: T2 });
});

test('cambiato solo sul server dopo l\'ultima sincronizzazione: vince il server (le rimozioni arrivano)', () => {
  const r = mergeWallet({ local: ['a', 'b', 'custom-1'], localChangedAt: T1, remote: { items: ['a'], updatedAt: T3 }, lastSyncAt: T2, now: NOW });
  assert.deepEqual(r.ids, ['a', 'custom-1']);
  assert.equal(r.push, null);
  assert.equal(r.syncedAt, T3);
});

test('cambiato solo qui: vince il locale (anche le rimozioni) e si scrive', () => {
  const r = mergeWallet({ local: ['a'], localChangedAt: T3, remote: { items: ['a', 'b'], updatedAt: T1 }, lastSyncAt: T2, now: NOW });
  assert.deepEqual(r.ids, ['a']);
  assert.deepEqual(r.push, ['a']);
  assert.equal(r.syncedAt, NOW);
});

test('cambiato da entrambe le parti: unione (non si perde nulla)', () => {
  const r = mergeWallet({ local: ['a', 'x'], localChangedAt: T3, remote: { items: ['a', 'y'], updatedAt: T3 }, lastSyncAt: T1, now: NOW });
  assert.deepEqual(r.ids, ['a', 'x', 'y']);
  assert.deepEqual(r.push, ['a', 'x', 'y']);
});

test('le carte personalizzate non arrivano mai dal server né ci vanno', () => {
  const r = mergeWallet({ local: ['a'], localChangedAt: null, remote: { items: ['custom-9', 'b'], updatedAt: T1 }, lastSyncAt: null, now: NOW });
  assert.deepEqual(r.ids, ['a', 'b']);
  assert.deepEqual(r.push, ['a', 'b']);
});

test('parseWalletRow: items validi e data; forme inattese → vuoto/null', () => {
  assert.deepEqual(parseWalletRow({ items: ['a', 1, 'b'], updated_at: T1 }), { items: ['a', 'b'], updatedAt: T1 });
  assert.deepEqual(parseWalletRow({ items: 'no', updated_at: 'boh' }), { items: [], updatedAt: null });
  assert.equal(parseWalletRow(null), null);
  assert.equal(parseWalletRow('x'), null);
});

test('syncErrorKey: solo codici fissi', () => {
  assert.equal(syncErrorKey('network'), 'walletSync.error.network');
  assert.equal(syncErrorKey('community-unavailable'), 'walletSync.error.unavailable');
  assert.equal(syncErrorKey('testo del server'), 'walletSync.error.generic');
});
