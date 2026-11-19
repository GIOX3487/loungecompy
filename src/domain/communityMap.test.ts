/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapCheckin, mapRating, mapStats } from './communityMap.ts';

const row = {
  user_id: 'u1',
  lounge_id: 'fco-5',
  stars: 4,
  comment: 'Ottima sala',
  hidden: false,
  created_at: '2026-11-19T10:00:00Z',
  profiles: { display_name: 'giulia_77' },
};

test('mapStats: media, conteggio e visite 30 giorni', () => {
  assert.deepEqual(mapStats({ lounge_id: 'fco-5', avg_stars: 4.5, n_ratings: 2, visits_30d: 7 }), {
    loungeId: 'fco-5',
    average: 4.5,
    count: 2,
    visits30d: 7,
  });
});

test('mapStats: nessun voto → media null e conteggio 0', () => {
  assert.deepEqual(mapStats({ lounge_id: 'fco-5', avg_stars: null, n_ratings: 0, visits_30d: 0 }), {
    loungeId: 'fco-5',
    average: null,
    count: 0,
    visits30d: 0,
  });
});

test('mapRating: converte i campi', () => {
  assert.deepEqual(mapRating(row, 'u2'), {
    loungeId: 'fco-5',
    userId: 'u1',
    nickname: 'giulia_77',
    stars: 4,
    comment: 'Ottima sala',
    createdAt: '2026-11-19T10:00:00Z',
    mine: false,
    hidden: false,
  });
});

test('mapRating: mine è vero solo per l\'autore', () => {
  assert.equal(mapRating(row, 'u1').mine, true);
  assert.equal(mapRating(row, 'u2').mine, false);
  assert.equal(mapRating(row, null).mine, false);
});

test('mapRating: profilo assente o senza nome → nickname vuoto', () => {
  assert.equal(mapRating({ ...row, profiles: null }, null).nickname, '');
  assert.equal(mapRating({ ...row, profiles: { display_name: null } }, null).nickname, '');
});

test('mapRating: hidden e commento nullo conservati', () => {
  const r = mapRating({ ...row, hidden: true, comment: null }, 'u1');
  assert.equal(r.hidden, true);
  assert.equal(r.comment, null);
});

test('mapCheckin: ok', () => {
  assert.deepEqual(mapCheckin({ ok: true, verified: true, km: 2 }), { ok: true, verified: true, km: 2 });
  assert.deepEqual(mapCheckin({ ok: true, verified: false }), { ok: true, verified: false, km: null });
});

test('mapCheckin: troppo lontano', () => {
  assert.deepEqual(mapCheckin({ ok: false, km: 12, ap: 'FCO' }), {
    ok: false,
    reason: 'far',
    km: 12,
    airport: 'FCO',
  });
});

test('mapCheckin: doppio', () => {
  assert.deepEqual(mapCheckin({ ok: false, dup: true }), { ok: false, reason: 'duplicate' });
});

test('mapCheckin: valori inattesi → errore generic', () => {
  for (const bad of [{}, null, undefined, 'x', 5, { ok: true }, { ok: false }, { ok: false, km: 3 }]) {
    assert.throws(() => mapCheckin(bad), { message: 'generic' });
  }
});
