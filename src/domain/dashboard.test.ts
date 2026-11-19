/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPage,
  DASHBOARD_SECTIONS,
  mapMyStats,
  mapRanking,
  mapRecent,
  pageFromOffset,
  statsFromRecent,
  visitsThisYear,
} from './dashboard.ts';

test('sezioni: visite, preferiti, classifica, statistiche', () => {
  assert.deepEqual([...DASHBOARD_SECTIONS], ['visits', 'favorites', 'ranking', 'stats']);
});

test('clampPage e pageFromOffset', () => {
  assert.equal(clampPage(-1), 0);
  assert.equal(clampPage(9), 3);
  assert.equal(clampPage(1.4), 1);
  assert.equal(pageFromOffset(0, 300), 0);
  assert.equal(pageFromOffset(310, 300), 1);
  assert.equal(pageFromOffset(900, 300), 3);
  assert.equal(pageFromOffset(5000, 300), 3);
  assert.equal(pageFromOffset(100, 0), 0);
});

test('mapMyStats: riga di my_stats', () => {
  const r = mapMyStats([
    { checkins: 5, lounges: 3, airports: 2, countries: '2', top_lounge_id: 'fco-5', top_lounge_name: 'Sala', top_lounge_visits: 3, ratings: 1, favorites: 4 },
  ]);
  assert.deepEqual(r, { checkins: 5, lounges: 3, airports: 2, countries: 2, ratings: 1, favorites: 4, top: { id: 'fco-5', name: 'Sala', visits: 3 } });
});

test('mapMyStats: top assente → null; forma inattesa → null', () => {
  const r = mapMyStats([{ checkins: 0, lounges: 0, airports: 0, countries: 0, top_lounge_id: null, top_lounge_name: null, top_lounge_visits: null, ratings: 0, favorites: 0 }]);
  assert.equal(r!.top, null);
  assert.equal(mapMyStats([]), null);
  assert.equal(mapMyStats(null), null);
  assert.equal(mapMyStats([{ checkins: 'x' }]), null);
});

test('mapRecent: righe di my_recent, scarta le malformate', () => {
  const r = mapRecent([
    { lounge_id: 'fco-5', name: 'Sala', airport_iata: 'FCO', visits: '2', last_at: '2026-10-01T10:00:00Z' },
    { lounge_id: 1 },
    null,
  ]);
  assert.deepEqual(r, [{ loungeId: 'fco-5', name: 'Sala', airport: 'FCO', visits: 2, lastAt: '2026-10-01T10:00:00Z' }]);
  assert.deepEqual(mapRecent('no'), []);
});

test('mapRanking: tiene solo punteggi > 0 e conserva l\'ordine', () => {
  const r = mapRanking([
    { lounge_id: 'a-1', name: 'A', airport_iata: 'FCO', score: 9 },
    { lounge_id: 'b-1', name: 'B', airport_iata: 'MXP', score: '3' },
    { lounge_id: 'c-1', name: 'C', airport_iata: 'NAP', score: 0 },
    { name: 'senza id' },
  ]);
  assert.deepEqual(r.map((x) => [x.loungeId, x.score]), [['a-1', 9], ['b-1', 3]]);
});

const rec = (n: number, last: string) => ({ loungeId: `x-${n}`, name: `L${n}`, airport: 'FCO', visits: 1, lastAt: last });

test('visitsThisYear: conta le lounge con ultima visita nell\'anno; completo se l\'elenco non è troncato', () => {
  const now = new Date('2026-11-19T10:00:00Z');
  const list = [rec(1, '2026-11-01T00:00:00Z'), rec(2, '2026-03-01T00:00:00Z'), rec(3, '2025-12-31T23:00:00Z')];
  assert.deepEqual(visitsThisYear(list, now), { count: 2, complete: true });
});

test('visitsThisYear: 20 righe tutte dell\'anno = potrebbe esserci altro (non completo)', () => {
  const now = new Date('2026-11-19T10:00:00Z');
  const list = Array.from({ length: 20 }, (_, i) => rec(i, '2026-05-01T00:00:00Z'));
  assert.deepEqual(visitsThisYear(list, now), { count: 20, complete: false });
  const mixed = [...list.slice(0, 19), rec(99, '2025-05-01T00:00:00Z')];
  assert.deepEqual(visitsThisYear(mixed, now), { count: 19, complete: true });
});

test('statsFromRecent: riepilogo parziale dalle ultime visite', () => {
  const list = [
    { ...rec(1, '2026-11-01T00:00:00Z'), visits: 2 },
    { ...rec(2, '2026-10-01T00:00:00Z'), airport: 'MXP', visits: 1 },
    { ...rec(3, '2026-09-01T00:00:00Z'), visits: 4 },
  ];
  assert.deepEqual(statsFromRecent(list), { checkins: 7, lounges: 3, airports: 2 });
  assert.deepEqual(statsFromRecent([]), { checkins: 0, lounges: 0, airports: 0 });
});

test('mapRecent: scarta last_at non valido (formatDate lancerebbe)', () => {
  assert.deepEqual(mapRecent([{ lounge_id: 'a', name: 'S', airport_iata: 'FCO', visits: 1, last_at: 'ieri' }]), []);
});
