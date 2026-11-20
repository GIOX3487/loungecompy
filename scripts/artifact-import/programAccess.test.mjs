import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapProgramAccess } from './programAccess.mjs';
const KEYS = { pp: 'priority-pass', lk: 'loungekey', dp: 'dragonpass', amex: 'amex-platinum', diners: 'diners-club' };

test('"Sì" → regola gratis', () => {
  const r = mapProgramAccess({ pp: 'Sì' }, KEYS);
  assert.deepEqual(r, [{ programId: 'priority-pass', costEur: 0, conditions: [] }]);
});

test('"Sì (fonte secondaria)" → gratis ma con nota', () => {
  const r = mapProgramAccess({ lk: 'Sì (fonte secondaria)' }, KEYS);
  assert.equal(r[0].costEur, 0);
  assert.ok(r[0].conditions.some((c) => c.includes('fonte secondaria')));
});

test('"No" → nessuna regola', () => {
  assert.deepEqual(mapProgramAccess({ dp: 'No' }, KEYS), []);
});

test('"Via Priority Pass" → nessuna regola duplicata per quel programma', () => {
  assert.deepEqual(mapProgramAccess({ amex: 'Via Priority Pass' }, KEYS), []);
});

test('valore incerto ("Sospeso", "Da verificare", "n.d.") → regola con costo null, mai gratis', () => {
  for (const v of ['Sospeso', 'Da verificare', 'n.d.']) {
    const r = mapProgramAccess({ diners: v }, KEYS);
    assert.equal(r[0].costEur, null);
  }
});

test('valore mai visto → lancia un errore esplicito (non ignora, non inventa)', () => {
  assert.throws(() => mapProgramAccess({ pp: 'Boh' }, KEYS), /valore acc non riconosciuto/);
});

test('più programmi insieme', () => {
  const r = mapProgramAccess({ pp: 'Sì', lk: 'No', dp: 'Sospeso' }, KEYS);
  assert.equal(r.length, 2); // pp (gratis) + dp (incerto); lk non produce regola
});

test('"Sì (conferma operatore)" → gratis, senza condizioni (è provenienza, non un limite)', () => {
  assert.deepEqual(mapProgramAccess({ pp: 'Sì (conferma operatore)' }, KEYS), [
    { programId: 'priority-pass', costEur: 0, conditions: [] },
  ]);
});

test('"Sì (<limite>)" → gratis con il limite come condizione', () => {
  assert.deepEqual(mapProgramAccess({ pp: 'Sì (con limitazioni periodiche per capienza)' }, KEYS), [
    { programId: 'priority-pass', costEur: 0, conditions: ['con limitazioni periodiche per capienza'] },
  ]);
});
