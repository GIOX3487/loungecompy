import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectPrice } from './price.mjs';

test('prezzo pulito con testo aggiuntivo', () => {
  const r = parseDirectPrice('€48 online Aena; bambini 6–10 anni €22,20, sotto i 6 gratis. IVA non indicata');
  assert.equal(r.costEur, 48);
  assert.equal(r.note, '€48 online Aena; bambini 6–10 anni €22,20, sotto i 6 gratis. IVA non indicata');
});

test('prezzo con virgola decimale', () => {
  assert.equal(parseDirectPrice('€51,26 su aena.es').costEur, 51.26);
});

test('nessun importo in euro → null, testo comunque preservato in note', () => {
  const r = parseDirectPrice('45 CHF al banco, nessun prezzo in euro indicato');
  assert.equal(r.costEur, null);
  assert.equal(r.note, '45 CHF al banco, nessun prezzo in euro indicato');
});

test('n.d. o vuoto → entrambi null', () => {
  assert.deepEqual(parseDirectPrice('n.d.'), { costEur: null, note: null });
  assert.deepEqual(parseDirectPrice(null), { costEur: null, note: null });
});

test('due importi, prende il primo (il prezzo base, non quello bambini)', () => {
  assert.equal(parseDirectPrice('€69 adulti, bambini €49').costEur, 69);
});

test('"No" (non in vendita diretta) → entrambi null, come "n.d." (nessuna regola direct-<IATA>)', () => {
  assert.deepEqual(parseDirectPrice('No'), { costEur: null, note: null });
  assert.deepEqual(parseDirectPrice(' no '), { costEur: null, note: null });
  // "No" solo come intero testo: un testo che inizia con "No..." resta testo libero.
  assert.equal(parseDirectPrice('Non in vendita, chiedere al banco').note, 'Non in vendita, chiedere al banco');
});
