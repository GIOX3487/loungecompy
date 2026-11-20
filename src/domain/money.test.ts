/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, moneyFromNote, sameMoney } from './money.ts';

test('EUR in italiano: simbolo e niente decimali inutili', () => {
  assert.match(formatMoney({ amount: 30, currency: 'EUR' }, 'it'), /^30\s?€$/);
  assert.match(formatMoney({ amount: 12.5, currency: 'EUR' }, 'it'), /^12,50\s?€$/);
});

test('SEK e DKK restano nella propria valuta (nessuna conversione)', () => {
  const sek = formatMoney({ amount: 440, currency: 'SEK' }, 'sv-SE');
  assert.ok(/440/.test(sek) && /kr/.test(sek), sek);
  const dkk = formatMoney({ amount: 339, currency: 'DKK' }, 'en');
  assert.ok(/339/.test(dkk) && /DKK/.test(dkk), dkk);
  const it = formatMoney({ amount: 339, currency: 'DKK' }, 'it');
  assert.ok(/339/.test(it) && /DKK/.test(it), it);
});

test('stessa cifra, lingue diverse: separatori della lingua', () => {
  assert.notEqual(formatMoney({ amount: 1030, currency: 'CZK' }, 'en'), formatMoney({ amount: 1030, currency: 'CZK' }, 'de'));
});

test('valuta non valida → codice e importo, mai un crash', () => {
  assert.equal(formatMoney({ amount: 5, currency: 'ZZ' }, 'it'), '5 ZZ');
});

test('prezzo dalla nota: «DKK 339 a persona»', () => {
  assert.deepEqual(moneyFromNote('DKK 339 a persona, adulti e bambini (sito dell\'aeroporto)'), {
    price: { amount: 339, currency: 'DKK' },
    approx: false,
  });
});

test('prezzo dalla nota: «≈ SEK 417» è approssimato', () => {
  assert.deepEqual(moneyFromNote('≈ SEK 417 (rivenditori); alla porta circa 370–399 SEK'), null);
  assert.deepEqual(moneyFromNote('≈ NOK 445, ingresso da 3 h prima del volo (fonte secondaria)'), {
    price: { amount: 445, currency: 'NOK', approx: true },
    approx: true,
  });
});

test('nota con due importi diversi nella stessa valuta → ambigua, nessun prezzo', () => {
  assert.equal(moneyFromNote("CZK 1030 per 2 ore (sito); un'altra pagina indica 860 CZK"), null);
  assert.equal(moneyFromNote("≈ CHF 38 (rivenditori); l'aeroporto indica 80 CHF"), null);
});

test('nota che non inizia con una valuta, o senza numero → null', () => {
  assert.equal(moneyFromNote('Chiusa per lavori fino al 31/12/2026 (prima circa 37 GBP per 3 h)'), null);
  assert.equal(moneyFromNote(null), null);
  assert.equal(moneyFromNote('€ 44'), null);
});

test('stessa valuta con decimali e altra valuta nello stesso testo', () => {
  assert.deepEqual(moneyFromNote('CHF 45 con il VIP Pack; rivenditori circa 34 EUR')?.price, { amount: 45, currency: 'CHF' });
});

test('sameMoney', () => {
  assert.equal(sameMoney({ amount: 1, currency: 'EUR' }, { amount: 1, currency: 'EUR' }), true);
  assert.equal(sameMoney({ amount: 1, currency: 'EUR' }, { amount: 1, currency: 'SEK' }), false);
});

test('prezzo indicativo: «≈» davanti alla cifra', () => {
  assert.match(formatMoney({ amount: 445, currency: 'NOK', approx: true }, 'en'), /^≈ /);
});

test('sterlina: «£42 (sito No1 Lounges…)» si legge come GBP 42, senza conversione', () => {
  assert.deepEqual(moneyFromNote("£42 (sito No1 Lounges, prezzo 'da')")?.price, { amount: 42, currency: 'GBP' });
  assert.deepEqual(moneyFromNote('≈ £38')?.price, { amount: 38, currency: 'GBP', approx: true });
});

test('sterlina con un secondo importo diverso nella stessa nota → null (ambigua)', () => {
  assert.equal(moneyFromNote('£42; alla porta £50'), null);
});
