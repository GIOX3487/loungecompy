/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWalletState,
  customCardToProgram,
  normalizeCustomCard,
  resolvePrimary,
  toWalletProgram,
  type CustomCard,
} from './walletPrograms.ts';
import type { Program } from './types.ts';

const prog = (over: Partial<Program>): Program => ({ id: 'p', type: 'card', name: 'P', issuer: null, network: null, ...over });
const catalog: Program[] = [
  prog({ id: 'priority-pass', type: 'network', network: 'priority_pass' }),
  prog({ id: 'amex-gold', network: 'priority_pass', quota: { entries: 2, period: 'year' }, afterQuota: { amount: 24, currency: 'EUR' } }),
  prog({ id: 'finom', network: 'dragonpass', quota: { entries: 2, period: 'quarter' } }),
  prog({ id: 'intesa', network: 'loungekey', dataStatus: 'to_reconfirm' }),
  prog({ id: 'diners-club', network: 'own' }),
];

test('toWalletProgram: network own/none/null → nessun circuito; dati mancanti = nessun limite', () => {
  assert.equal(toWalletProgram(catalog[4]).network, null);
  const i = toWalletProgram(catalog[3]);
  assert.deepEqual([i.network, i.quota, i.afterQuota, i.reconfirm], ['loungekey', null, null, true]);
});

test('contatori: manuale dell\'anno + check-in verificati, il massimo', () => {
  const w = buildWalletState({
    walletIds: ['amex-gold'],
    catalog,
    custom: [],
    counters: { 'amex-gold@2026': 1 },
    verified: { priority_pass: 2 },
    primaryId: null,
    today: '2026-05-05',
  });
  assert.equal(w.used?.['amex-gold'], 2);
});

test('contatori: trimestre = solo manuale, riparte a inizio trimestre', () => {
  const base = { walletIds: ['finom'], catalog, custom: [] as CustomCard[], verified: { dragonpass: 9 }, primaryId: null };
  assert.equal(buildWalletState({ ...base, counters: { 'finom@2026Q3': 2 }, today: '2026-09-30' }).used?.finom, 2);
  assert.equal(buildWalletState({ ...base, counters: { 'finom@2026Q3': 2 }, today: '2026-10-01' }).used?.finom, 0);
});

test('contatori: rollover 1 gennaio', () => {
  const w = buildWalletState({
    walletIds: ['amex-gold'], catalog, custom: [], counters: { 'amex-gold@2026': 2 }, verified: null, primaryId: null, today: '2027-01-01',
  });
  assert.equal(w.used?.['amex-gold'], 0);
});

test('ospite: verified null → solo contatore manuale', () => {
  const w = buildWalletState({
    walletIds: ['amex-gold'], catalog, custom: [], counters: { 'amex-gold@2026': 1 }, verified: null, primaryId: null, today: '2026-05-05',
  });
  assert.equal(w.used?.['amex-gold'], 1);
});

test('id nel wallet senza programma nel catalogo vengono comunque passati', () => {
  const w = buildWalletState({ walletIds: ['boh'], catalog, custom: [], counters: {}, verified: null, primaryId: null, today: '2026-05-05' });
  assert.deepEqual(w.programIds, ['boh']);
  assert.equal(w.programs?.length, 0);
});

test('Altra carta: programma con circuito e quota scelti dall\'utente', () => {
  const c: CustomCard = { id: 'custom-1', network: 'dragonpass', entries: 3, period: 'quarter' };
  const p = customCardToProgram(c);
  assert.deepEqual([p.network, p.quota, p.afterQuota, p.dataStatus], ['dragonpass', { entries: 3, period: 'quarter' }, null, 'unverified']);
  const w = buildWalletState({
    walletIds: ['custom-1'], catalog, custom: [c], counters: { 'custom-1@2026Q2': 1 }, verified: null, primaryId: null, today: '2026-04-10',
  });
  assert.equal(w.used?.['custom-1'], 1);
  assert.equal(w.programs?.[0].quota?.entries, 3);
});

test('normalizeCustomCard: valida circuito, quota 0..50, periodo; scarta il resto', () => {
  assert.deepEqual(normalizeCustomCard({ id: 'a', network: 'loungekey', entries: 4, period: 'year' }), {
    id: 'a', network: 'loungekey', entries: 4, period: 'year',
  });
  assert.equal(normalizeCustomCard({ id: 'a', network: 'amex', entries: 4, period: 'year' }), null);
  assert.equal(normalizeCustomCard({ id: 'a', network: 'loungekey', entries: -1, period: 'year' }), null);
  assert.equal(normalizeCustomCard({ id: 'a', network: 'loungekey', entries: 51, period: 'year' }), null);
  assert.equal(normalizeCustomCard({ id: 'a', network: 'loungekey', entries: 1, period: 'month' }), null);
  assert.equal(normalizeCustomCard({ network: 'loungekey', entries: 1, period: 'year' }), null);
  assert.equal(normalizeCustomCard(null), null);
});

test('circuito: il programma scelto vale se è ancora nel wallet', () => {
  assert.equal(resolvePrimary(['amex-gold', 'finom'], catalog, [], 'finom'), 'finom');
});

test('circuito: scelta non più nel wallet → primo con quota, altrimenti primo', () => {
  assert.equal(resolvePrimary(['diners-club', 'amex-gold'], catalog, [], 'finom'), 'amex-gold');
  assert.equal(resolvePrimary(['diners-club'], catalog, [], null), 'diners-club');
  assert.equal(resolvePrimary([], catalog, [], 'x'), null);
});

test('toWalletProgram: il flag unlimited passa dal catalogo, null non è illimitato', async () => {
  const { toWalletProgram } = await import('./walletPrograms.ts');
  const base = { id: 'x', type: 'card' as const, name: '', issuer: null, network: 'loungekey' as const, quota: null };
  assert.equal(toWalletProgram(base).unlimited, false);
  assert.equal(toWalletProgram({ ...base, unlimited: true }).unlimited, true);
});
