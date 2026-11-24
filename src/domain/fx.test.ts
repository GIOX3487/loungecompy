/// <reference types="node" />
// Tassi fittizi usati SOLO per testare i calcoli: non sono tassi reali.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertMoney, CURRENCIES, isCurrencyChoice, parseRates } from './fx.ts';

const R = { base: 'EUR', date: '2026-11-24', rates: { NOK: 11.5, USD: 1.1, DKK: 7.46 } };

test('almeno 20 valute, senza doppioni, EUR compresa', () => {
  assert.ok(CURRENCIES.length >= 20);
  assert.equal(new Set(CURRENCIES).size, CURRENCIES.length);
  assert.ok((CURRENCIES as readonly string[]).includes('EUR'));
});

test('converte passando dalla base, sempre approssimato', () => {
  assert.deepEqual(convertMoney({ amount: 495, currency: 'NOK' }, 'EUR', R), { amount: 43, currency: 'EUR', approx: true });
  assert.deepEqual(convertMoney({ amount: 10, currency: 'EUR' }, 'USD', R), { amount: 11, currency: 'USD', approx: true });
  assert.deepEqual(convertMoney({ amount: 350, currency: 'DKK' }, 'NOK', R), { amount: 540, currency: 'NOK', approx: true });
});

test('nessuna conversione: originale, stessa valuta, tassi assenti o valuta sconosciuta', () => {
  assert.equal(convertMoney({ amount: 5, currency: 'EUR' }, 'ORIG', R), null);
  assert.equal(convertMoney({ amount: 5, currency: 'EUR' }, 'EUR', R), null);
  assert.equal(convertMoney({ amount: 5, currency: 'EUR' }, 'USD', null), null);
  assert.equal(convertMoney({ amount: 5, currency: 'XXX' }, 'USD', R), null);
  assert.equal(convertMoney({ amount: 5, currency: 'EUR' }, 'JPY', R), null);
});

test('parseRates accetta solo il formato atteso', () => {
  assert.deepEqual(parseRates({ base: 'EUR', date: '2026-11-24', rates: { USD: 1.1, BAD: 'x' } }), { base: 'EUR', date: '2026-11-24', rates: { USD: 1.1 } });
  assert.equal(parseRates({ base: 'EUR', date: 'ieri', rates: { USD: 1 } }), null);
  assert.equal(parseRates(null), null);
  assert.equal(parseRates({ base: 'EUR', date: '2026-11-24', rates: {} }), null);
  assert.ok(isCurrencyChoice('ORIG') && isCurrencyChoice('NOK') && !isCurrencyChoice('ABC'));
});
