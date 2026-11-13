/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
// Regole fittizie usate SOLO per testare la logica: non sono dati reali di lounge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAccess, type AccessRule } from './access.ts';

const rule = (over: Partial<AccessRule>): AccessRule => ({
  programId: 'prog-a',
  programType: 'bank_account',
  costEur: 0,
  includedVisitsPerYear: null,
  costAfterAllowanceEur: null,
  conditions: [],
  validFrom: null,
  validTo: null,
  sourceId: 'src-1',
  verifiedAt: '2026-11-01T00:00:00Z',
  ...over,
});
const TODAY = '2026-11-13';

test('nessuna regola → unknown', () => {
  assert.equal(computeAccess([], { programIds: ['prog-a'] }, TODAY).status, 'unknown');
});

test('programma nel wallet con costo 0 → free', () => {
  const r = computeAccess([rule({})], { programIds: ['prog-a'] }, TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.costEur, 0);
});

test('programma non posseduto → none', () => {
  assert.equal(computeAccess([rule({})], { programIds: [] }, TODAY).status, 'none');
});

test('ingresso "incluso" ma a pagamento → paid col prezzo reale', () => {
  const r = computeAccess([rule({ costEur: 29 })], { programIds: ['prog-a'] }, TODAY);
  assert.deepEqual([r.status, r.costEur], ['paid', 29]);
});

test('vendita diretta vale anche senza wallet', () => {
  const r = computeAccess([rule({ programId: 'direct-x', programType: 'direct', costEur: 35 })], { programIds: [] }, TODAY);
  assert.deepEqual([r.status, r.costEur], ['paid', 35]);
});

test('sceglie il prezzo più basso tra le opzioni', () => {
  const r = computeAccess(
    [rule({ programId: 'direct-x', programType: 'direct', costEur: 40 }), rule({ costEur: 29 })],
    { programIds: ['prog-a'] },
    TODAY,
  );
  assert.equal(r.costEur, 29);
});

test('gratis batte pagamento', () => {
  const r = computeAccess(
    [rule({ programId: 'direct-x', programType: 'direct', costEur: 40 }), rule({ costEur: 0 })],
    { programIds: ['prog-a'] },
    TODAY,
  );
  assert.equal(r.status, 'free');
});

test('costo NULL non diventa mai gratis', () => {
  const r = computeAccess([rule({ costEur: null })], { programIds: ['prog-a'] }, TODAY);
  assert.equal(r.status, 'unknown');
  assert.notEqual(r.rule, null);
});

test('gratis illimitato preferito a gratis 1/anno', () => {
  const r = computeAccess(
    [rule({ programId: 'prog-b', includedVisitsPerYear: 1 }), rule({ programId: 'prog-a' })],
    { programIds: ['prog-a', 'prog-b'] },
    TODAY,
  );
  assert.equal(r.rule?.programId, 'prog-a');
  assert.equal(r.limitedVisits, null);
});

test('gratis limitato riporta il numero di ingressi', () => {
  const r = computeAccess([rule({ includedVisitsPerYear: 1 })], { programIds: ['prog-a'] }, TODAY);
  assert.equal(r.limitedVisits, 1);
});

test('regola scaduta ignorata', () => {
  const r = computeAccess([rule({ validTo: '2026-01-31' })], { programIds: ['prog-a'] }, TODAY);
  assert.equal(r.status, 'unknown');
});
