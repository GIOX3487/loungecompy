/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapComment, mapStats } from './communityMap.ts';

const row = {
  id: 'c1',
  lounge_key: 'fco-primeclass',
  body: 'Ottima sala',
  created_at: '2026-11-19T10:00:00Z',
  hidden: false,
  user_id: 'u1',
  comment_author_nickname: 'giulia_77',
};

test('mapStats: nessuna riga → nessun voto', () => {
  assert.deepEqual(mapStats(null, 'fco-x'), { loungeKey: 'fco-x', average: null, count: 0 });
});

test('mapStats: riga con media e conteggio', () => {
  assert.deepEqual(mapStats({ lounge_key: 'fco-x', avg_rating: 4.5, rating_count: 2 }, 'fco-x'), {
    loungeKey: 'fco-x',
    average: 4.5,
    count: 2,
  });
});

test('mapStats: media null e conteggio 0', () => {
  assert.deepEqual(mapStats({ lounge_key: 'fco-x', avg_rating: null, rating_count: 0 }, 'fco-x'), {
    loungeKey: 'fco-x',
    average: null,
    count: 0,
  });
});

test('mapComment: mine è vero solo per l\'autore', () => {
  assert.equal(mapComment(row, 'u1').mine, true);
  assert.equal(mapComment(row, 'u2').mine, false);
  assert.equal(mapComment(row, null).mine, false);
});

test('mapComment: nickname assente → stringa vuota', () => {
  assert.equal(mapComment({ ...row, comment_author_nickname: null }, null).nickname, '');
});

test('mapComment: converte i campi e mantiene hidden', () => {
  assert.deepEqual(mapComment({ ...row, hidden: true }, 'u1'), {
    id: 'c1',
    loungeKey: 'fco-primeclass',
    nickname: 'giulia_77',
    body: 'Ottima sala',
    createdAt: '2026-11-19T10:00:00Z',
    mine: true,
    hidden: true,
  });
});
