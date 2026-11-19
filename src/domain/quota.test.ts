/// <reference types="node" />
// Quote d'ingresso: periodi (anno solare / trimestre), contatori e ingressi rimasti. Dati fittizi solo per i test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCounter,
  counterKey,
  localDay,
  periodBounds,
  periodKey,
  remainingEntries,
  usedInPeriod,
} from './quota.ts';

test('anno solare: confini 1 gen - 31 dic', () => {
  assert.deepEqual(periodBounds('year', '2026-11-19'), { start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(periodBounds('year', '2026-01-01'), { start: '2026-01-01', end: '2026-12-31' });
  assert.deepEqual(periodBounds('year', '2026-12-31'), { start: '2026-01-01', end: '2026-12-31' });
});

test('trimestre: confini dei quattro trimestri', () => {
  assert.deepEqual(periodBounds('quarter', '2026-01-01'), { start: '2026-01-01', end: '2026-03-31' });
  assert.deepEqual(periodBounds('quarter', '2026-03-31'), { start: '2026-01-01', end: '2026-03-31' });
  assert.deepEqual(periodBounds('quarter', '2026-04-01'), { start: '2026-04-01', end: '2026-06-30' });
  assert.deepEqual(periodBounds('quarter', '2026-09-30'), { start: '2026-07-01', end: '2026-09-30' });
  assert.deepEqual(periodBounds('quarter', '2026-10-01'), { start: '2026-10-01', end: '2026-12-31' });
});

test('data non valida → null (mai un periodo inventato)', () => {
  assert.equal(periodBounds('year', 'oggi'), null);
  assert.equal(periodBounds('quarter', '2026-13-01'), null);
  assert.equal(periodKey('year', ''), null);
});

test('chiave del periodo: cambia al rollover del 1 gennaio e a inizio trimestre', () => {
  assert.equal(periodKey('year', '2026-12-31'), '2026');
  assert.equal(periodKey('year', '2027-01-01'), '2027');
  assert.equal(periodKey('quarter', '2026-03-31'), '2026Q1');
  assert.equal(periodKey('quarter', '2026-04-01'), '2026Q2');
  assert.equal(periodKey('quarter', '2026-12-31'), '2026Q4');
  assert.equal(periodKey('quarter', '2027-01-01'), '2027Q1');
});

test('contatore: dopo il rollover riparte da zero senza cancellare il vecchio', () => {
  const key = counterKey('amex-gold', 'year', '2026-06-01')!;
  const counters = { [key]: 2 };
  assert.equal(usedInPeriod(counters, 'amex-gold', 'year', '2026-12-31'), 2);
  assert.equal(usedInPeriod(counters, 'amex-gold', 'year', '2027-01-01'), 0);
  const q = { [counterKey('finom-prime', 'quarter', '2026-09-30')!]: 2 };
  assert.equal(usedInPeriod(q, 'finom-prime', 'quarter', '2026-09-30'), 2);
  assert.equal(usedInPeriod(q, 'finom-prime', 'quarter', '2026-10-01'), 0);
});

test('contatore: valori sporchi o assenti valgono 0', () => {
  assert.equal(usedInPeriod({}, 'x', 'year', '2026-05-05'), 0);
  assert.equal(usedInPeriod({ 'x@2026': -3 }, 'x', 'year', '2026-05-05'), 0);
  assert.equal(usedInPeriod({ 'x@2026': Number.NaN }, 'x', 'year', '2026-05-05'), 0);
  assert.equal(usedInPeriod({ 'x@2026': 2.9 }, 'x', 'year', '2026-05-05'), 2);
});

test('ingressi rimasti: quota 0 e mai usati → 0', () => {
  assert.equal(remainingEntries(0, 0), 0);
});

test('ingressi rimasti: esattamente esaurita → 0, sopra quota non va sotto zero', () => {
  assert.equal(remainingEntries(2, 1), 1);
  assert.equal(remainingEntries(2, 2), 0);
  assert.equal(remainingEntries(2, 5), 0);
});

test('quota sconosciuta (null) → null = nessun limite inventato', () => {
  assert.equal(remainingEntries(null, 7), null);
});

test('contatore manuale: limiti 0..99', () => {
  assert.equal(clampCounter(-1), 0);
  assert.equal(clampCounter(100), 99);
  assert.equal(clampCounter(3.7), 3);
  assert.equal(clampCounter(Number.NaN), 0);
});

test('localDay: giorno locale, non UTC', () => {
  assert.equal(localDay(new Date(2026, 11, 31, 23, 30)), '2026-12-31');
  assert.equal(localDay(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});
