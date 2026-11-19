/// <reference types="node" />
// Risposta di my_year_visits() (righe {net, n}: ingressi verificati dell'anno per circuito).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapVisitsError, mapYearVisits } from './yearVisits.ts';

test('righe valide → conteggi per network', () => {
  assert.deepEqual(mapYearVisits([{ net: 'pp', n: 2 }, { net: 'lk', n: '1' }, { net: 'dp', n: 0 }]), {
    priority_pass: 2,
    loungekey: 1,
    dragonpass: 0,
  });
});

test('circuiti non network (amex, diners) e sconosciuti ignorati', () => {
  assert.deepEqual(mapYearVisits([{ net: 'amex', n: 3 }, { net: 'diners', n: 1 }, { net: 'zz', n: 9 }]), {});
});

test('difensivo: null, non array, righe sporche → vuoto o scartate', () => {
  assert.deepEqual(mapYearVisits(null), {});
  assert.deepEqual(mapYearVisits(undefined), {});
  assert.deepEqual(mapYearVisits({ net: 'pp', n: 1 }), {});
  assert.deepEqual(mapYearVisits([null, 4, 'x', { net: 'pp' }, { n: 1 }, { net: 'pp', n: -2 }, { net: 'lk', n: 'abc' }]), {});
});

test('n come bigint-string o decimale: intero non negativo', () => {
  assert.deepEqual(mapYearVisits([{ net: 'pp', n: '3' }, { net: 'dp', n: 2.8 }]), { priority_pass: 3, dragonpass: 2 });
});

test('righe duplicate dello stesso network: vale la maggiore, non la somma', () => {
  assert.deepEqual(mapYearVisits([{ net: 'pp', n: 1 }, { net: 'pp', n: 3 }]), { priority_pass: 3 });
});

test('errori: codici fissi, mai il testo del server', () => {
  assert.equal(mapVisitsError(null), 'generic');
  assert.equal(mapVisitsError({ message: 'Failed to fetch' }), 'network');
  assert.equal(mapVisitsError({ message: 'Network request failed' }), 'network');
  assert.equal(mapVisitsError({ code: 'PGRST202', message: 'x secret' }), 'notAvailable');
  assert.equal(mapVisitsError({ status: 404 }), 'notAvailable');
  assert.equal(mapVisitsError({ code: '42501', message: 'permission denied for table x' }), 'generic');
  assert.equal(mapVisitsError('boom'), 'generic');
});
