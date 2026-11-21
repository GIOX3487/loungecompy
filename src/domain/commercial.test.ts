/// <reference types="node" />
// Regole e programmi fittizi usati SOLO per testare la logica: non sono dati reali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AccessRule } from './access.ts';
import { groupCatalog, missingPrograms, programReach } from './commercial.ts';
import type { Program } from './types.ts';

const TODAY = '2026-11-21';
const rule = (over: Partial<AccessRule>): AccessRule & { programName: string; sourceUrl: string | null } => ({
  programId: 'priority-pass',
  programType: 'network',
  costEur: 0,
  includedVisitsPerYear: null,
  costAfterAllowanceEur: null,
  conditions: [],
  validFrom: null,
  validTo: null,
  sourceId: 's',
  verifiedAt: '2026-11-01',
  programName: 'x',
  sourceUrl: null,
  ...over,
});
const prog = (over: Partial<Program>): Program => ({ id: 'p', type: 'card', name: 'P', issuer: null, network: null, ...over });

const PP = prog({ id: 'priority-pass', type: 'network', network: 'priority_pass' });
const GOLD = prog({ id: 'gold', network: 'priority_pass', quota: { entries: 2, period: 'year' } });
const ZERO = prog({ id: 'zero', network: 'priority_pass', quota: { entries: 0, period: 'year' }, afterQuota: { amount: 30, currency: 'EUR' } });
const LK = prog({ id: 'lk', type: 'bank_account', network: 'loungekey', unlimited: true });

const ppLounge = { id: 'a', status: 'active' as const, rules: [rule({})] };
const lkLounge = { id: 'b', status: 'active' as const, rules: [rule({ programId: 'loungekey' })] };
const closed = { id: 'c', status: 'closed' as const, rules: [rule({})] };

test('programReach conta solo lounge aperte e solo gli ingressi gratis dati dal programma', () => {
  assert.deepEqual(programReach(GOLD, [ppLounge, lkLounge, closed], TODAY), { free: 1, paid: 0, total: 2 });
  assert.deepEqual(programReach(LK, [ppLounge, lkLounge, closed], TODAY), { free: 1, paid: 0, total: 2 });
});

test('quota 0 non diventa gratis: conta come a pagamento', () => {
  assert.equal(programReach(ZERO, [ppLounge], TODAY).free, 0);
});

test('missingPrograms: suggerisce chi apre gratis, esclude ciò che hai e le quote a 0', () => {
  const ids = missingPrograms(ppLounge, { programIds: [] }, [PP, GOLD, ZERO, LK], TODAY).map((p) => p.id);
  assert.deepEqual(ids, ['priority-pass', 'gold']);
  const owned = missingPrograms(lkLounge, { programIds: ['gold'] }, [PP, GOLD, LK], TODAY).map((p) => p.id);
  assert.deepEqual(owned, ['lk']);
});

test('missingPrograms vuoto se entri già gratis o se la lounge è chiusa', () => {
  assert.deepEqual(missingPrograms(ppLounge, { programIds: ['priority-pass'] }, [PP, GOLD], TODAY), []);
  assert.deepEqual(missingPrograms(closed, { programIds: [] }, [PP, GOLD], TODAY), []);
});

test('groupCatalog ordina per lounge gratis, poi per catalogo', () => {
  const reach = new Map([['gold', { free: 1, paid: 0, total: 2 }], ['zero', { free: 0, paid: 1, total: 2 }]]);
  const g = groupCatalog([ZERO, GOLD, PP, LK], reach);
  assert.deepEqual(g.card.map((p) => p.id), ['gold', 'zero']);
  assert.deepEqual(g.network.map((p) => p.id), ['priority-pass']);
  assert.deepEqual(g.bank_account.map((p) => p.id), ['lk']);
});
