/// <reference types="node" />
// Accesso con quote: ingressi gratis a periodo, poi a pagamento. Programmi e regole fittizi, solo per i test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeAccess, type AccessRule, type WalletProgram } from './access.ts';

const rule = (over: Partial<AccessRule>): AccessRule => ({
  programId: 'priority-pass',
  programType: 'network',
  costEur: 0,
  includedVisitsPerYear: null,
  costAfterAllowanceEur: null,
  conditions: [],
  validFrom: null,
  validTo: null,
  sourceId: 's1',
  verifiedAt: '2026-11-01T00:00:00Z',
  ...over,
});
const gold: WalletProgram = {
  id: 'amex-gold',
  network: 'priority_pass',
  quota: { entries: 2, period: 'year' },
  afterQuota: { amount: 24, currency: 'EUR' },
  reconfirm: false,
};
const TODAY = '2026-11-13';
const w = (programs: WalletProgram[], used: Record<string, number> = {}, extra = {}) => ({
  programIds: programs.map((p) => p.id),
  programs,
  used,
  ...extra,
});

test('quota con ingressi rimasti → free e ingressi rimasti', () => {
  const r = computeAccess([rule({})], w([gold], { 'amex-gold': 1 }), TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.limitedVisits, 1);
  assert.equal(r.quota?.remaining, 1);
  assert.equal(r.viaProgramId, 'amex-gold');
  assert.equal(r.quotaExhausted, false);
});

test('quota esattamente esaurita → giallo col prezzo reale e motivo', () => {
  const r = computeAccess([rule({})], w([gold], { 'amex-gold': 2 }), TODAY);
  assert.equal(r.status, 'paid');
  assert.deepEqual(r.price, { amount: 24, currency: 'EUR' });
  assert.equal(r.costEur, 24);
  assert.equal(r.quotaExhausted, true);
  assert.equal(r.viaProgramId, 'amex-gold');
});

test('quota 0 (ogni ingresso a pagamento) anche con 0 usati', () => {
  const nexi: WalletProgram = { ...gold, id: 'nexi-prestige', quota: { entries: 0, period: 'year' } };
  const r = computeAccess([rule({})], w([nexi]), TODAY);
  assert.equal(r.status, 'paid');
  assert.equal(r.quotaExhausted, true);
});

test('quota esaurita ma prezzo dopo quota non noto → paid con prezzo null, mai inventato', () => {
  const p: WalletProgram = { ...gold, afterQuota: null };
  const r = computeAccess([rule({})], w([p], { 'amex-gold': 5 }), TODAY);
  assert.equal(r.status, 'paid');
  assert.equal(r.price, null);
  assert.equal(r.costEur, null);
  assert.equal(r.quotaExhausted, true);
});

test('illimitato dichiarato (flag) → gratis senza limite né tetto inventato', () => {
  const intesa: WalletProgram = { id: 'intesa', network: 'loungekey', quota: null, afterQuota: null, reconfirm: true, unlimited: true };
  const r = computeAccess([rule({ programId: 'loungekey' })], w([intesa], { intesa: 50 }), TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.limitedVisits, null);
  assert.equal(r.quota, null);
  assert.equal(r.reconfirm, true);
});

test('più programmi per la stessa lounge: uno esaurito, l\'altro ha ingressi → free col secondo', () => {
  const nexi: WalletProgram = { id: 'nexi', network: 'priority_pass', quota: { entries: 5, period: 'year' }, afterQuota: null, reconfirm: false };
  const r = computeAccess([rule({})], w([gold, nexi], { 'amex-gold': 2 }), TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.viaProgramId, 'nexi');
});

test('più programmi con ingressi: vince il circuito scelto dall\'utente', () => {
  const nexi: WalletProgram = { id: 'nexi', network: 'priority_pass', quota: { entries: 5, period: 'year' }, afterQuota: null, reconfirm: false };
  const a = computeAccess([rule({})], w([gold, nexi], {}, { primaryId: 'amex-gold' }), TODAY);
  assert.equal(a.viaProgramId, 'amex-gold');
  const b = computeAccess([rule({})], w([gold, nexi], {}, { primaryId: 'nexi' }), TODAY);
  assert.equal(b.viaProgramId, 'nexi');
});

test('un programma illimitato batte uno con quota', () => {
  const r = computeAccess([rule({})], w([gold, { id: 'priority-pass', network: 'priority_pass', quota: null, afterQuota: null, reconfirm: false }]), TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.limitedVisits, null);
  assert.equal(r.viaProgramId, 'priority-pass');
});

test('tutti esauriti: paga la tariffa nota più bassa nella stessa valuta', () => {
  const b: WalletProgram = { ...gold, id: 'b', afterQuota: { amount: 30, currency: 'EUR' } };
  const r = computeAccess([rule({})], w([gold, b], { 'amex-gold': 9, b: 9 }), TODAY);
  assert.deepEqual(r.price, { amount: 24, currency: 'EUR' });
});

test('esaurita ma la lounge ha un prezzo diretto noto → si mostra il prezzo diretto, non nullo', () => {
  const p: WalletProgram = { ...gold, afterQuota: null };
  const direct = rule({ programId: 'direct-NAP', programType: 'direct', costEur: 44 });
  const r = computeAccess([rule({}), direct], w([p], { 'amex-gold': 2 }), TODAY);
  assert.equal(r.status, 'paid');
  assert.equal(r.costEur, 44);
});

test('prezzo in valuta estera dalla regola: paid, nessuna conversione', () => {
  const direct = rule({ programId: 'direct-CPH', programType: 'direct', costEur: null, price: { amount: 339, currency: 'DKK' } });
  const r = computeAccess([direct], { programIds: [] }, TODAY);
  assert.equal(r.status, 'paid');
  assert.deepEqual(r.price, { amount: 339, currency: 'DKK' });
  assert.equal(r.costEur, null);
});

test('valute miste: non si confrontano, vince il prezzo in EUR', () => {
  const a = rule({ programId: 'direct-A', programType: 'direct', costEur: null, price: { amount: 100, currency: 'SEK' } });
  const b = rule({ programId: 'direct-B', programType: 'direct', costEur: 40 });
  const r = computeAccess([a, b], { programIds: [] }, TODAY);
  assert.deepEqual(r.price, { amount: 40, currency: 'EUR' });
});

test('programma con quota ma regola non gratuita: la quota non cambia nulla', () => {
  const r = computeAccess([rule({ costEur: 29 })], w([gold], { 'amex-gold': 0 }), TODAY);
  assert.equal(r.status, 'paid');
  assert.equal(r.costEur, 29);
  assert.equal(r.quotaExhausted, false);
});

test('regola gratuita con costo non noto resta unknown anche con quota esaurita', () => {
  const r = computeAccess([rule({ costEur: null })], w([gold], { 'amex-gold': 2 }), TODAY);
  assert.equal(r.status, 'unknown');
});

test('wallet senza dettagli (solo id) = comportamento di prima', () => {
  const r = computeAccess([rule({})], { programIds: ['priority-pass'] }, TODAY);
  assert.equal(r.status, 'free');
  assert.equal(r.viaProgramId, 'priority-pass');
});

test('programma bancario con network: dà accesso alle regole del network', () => {
  const n26: WalletProgram = { id: 'n26-metal', network: 'dragonpass', quota: { entries: 1, period: 'year' }, afterQuota: { amount: 30, currency: 'EUR' }, reconfirm: false };
  const r = computeAccess([rule({ programId: 'dragonpass' })], w([n26], { 'n26-metal': 1 }), TODAY);
  assert.equal(r.status, 'paid');
  assert.equal(r.costEur, 30);
  const other = computeAccess([rule({ programId: 'loungekey' })], w([n26]), TODAY);
  assert.equal(other.status, 'none');
});

test('quota sconosciuta (null) e da riconfermare → da verificare, mai verde', () => {
  const intesa: WalletProgram = { id: 'intesa-exclusive', network: 'loungekey', quota: null, afterQuota: null, reconfirm: true };
  const r = computeAccess([rule({ programId: 'loungekey' })], w([intesa]), TODAY);
  assert.equal(r.status, 'unknown');
  assert.equal(r.limitedVisits, null);
  assert.equal(r.reconfirm, true);
  assert.equal(r.viaProgramId, 'intesa-exclusive');
});

test('illimitato dichiarato con flag esplicito → resta verde', () => {
  const ultra: WalletProgram = { id: 'revolut-ultra', network: 'loungekey', quota: null, afterQuota: null, reconfirm: false, unlimited: true };
  assert.equal(computeAccess([rule({ programId: 'loungekey' })], w([ultra]), TODAY).status, 'free');
  const flagged: WalletProgram = { ...ultra, reconfirm: true };
  assert.equal(computeAccess([rule({ programId: 'loungekey' })], w([flagged]), TODAY).status, 'free');
});

test('quota sconosciuta: un altro programma con ingressi rimasti vince ancora', () => {
  const intesa: WalletProgram = { id: 'intesa-exclusive', network: 'loungekey', quota: null, afterQuota: null, reconfirm: true };
  const nexi: WalletProgram = { id: 'nexi', network: 'loungekey', quota: { entries: 5, period: 'year' }, afterQuota: null, reconfirm: false };
  assert.equal(computeAccess([rule({ programId: 'loungekey' })], w([intesa, nexi]), TODAY).viaProgramId, 'nexi');
});
