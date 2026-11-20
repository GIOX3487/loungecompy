/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parseOffers, weeklyRanking } from '../domain/feed.ts';
import { DEMO_ACTIVITY, DEMO_FAVORITES, DEMO_OFFERS, DEMO_PEOPLE, DEMO_RANKING, DEMO_RECENT_AIRPORTS, DEMO_VISITS, DEMO_WALLET, demoPhotos, demoPosts, demoPresence, demoRatings, demoStats, demoVotes } from './fixtures.ts';

const json = (path: string) => JSON.parse(readFileSync(new URL(`../../data/${path}`, import.meta.url), 'utf8'));
const lounges = new Set(Object.keys(json('community-lounge-ids.json')));
const airports = new Set((json('airports.json') as { iata: string }[]).map((a) => a.iata));
const programs = new Set((json('programs.json') as { id: string }[]).map((p) => p.id));
const NOW = Date.parse('2026-11-20T12:00:00Z');

test('demo: lounge, scali e carte citati esistono davvero nei dati', () => {
  const used = [...DEMO_ACTIVITY.map((a) => a.lounge), ...DEMO_FAVORITES, ...DEMO_VISITS.map((v) => v.lounge), ...DEMO_RANKING.visits.map((r) => r.lounge), ...DEMO_RANKING.favorites.map((r) => r.lounge)];
  for (const key of used) assert.ok(lounges.has(key), `lounge ${key} assente`);
  for (const iata of DEMO_RECENT_AIRPORTS) assert.ok(airports.has(iata), iata);
  for (const id of DEMO_WALLET) assert.ok(programs.has(id), id);
});

test('demo: persone e voti coerenti, ogni immagine è nel repository', () => {
  for (const a of DEMO_ACTIVITY) {
    assert.ok(a.user >= 0 && a.user < DEMO_PEOPLE.length);
    assert.ok(Number.isInteger(a.stars) && a.stars >= 0 && a.stars <= 5);
    if (a.stars === 0) assert.ok(a.photo && !a.comment, 'senza voto resta solo la foto');
    if (a.photo) assert.ok(existsSync(new URL(`../../public/${a.photo}`, import.meta.url)), a.photo);
  }
});

test('demo: il feed ha commenti, voti e foto, e la classifica della settimana si muove', () => {
  const posts = demoPosts(NOW);
  for (const kind of ['comment', 'rating', 'photo']) assert.ok(posts.some((p) => p.kind === kind), kind);
  assert.ok(posts.filter((p) => p.photoPath).length >= 4);
  assert.deepEqual([...new Set(demoPosts(NOW, 'CPH').map((p) => p.airport))], ['CPH']);
  const trends = new Set(weeklyRanking(demoVotes(NOW), NOW).map((r) => r.trend));
  assert.ok(trends.has('up') && trends.has('down') && trends.has('new'), [...trends].join());
});

test('demo: scheda lounge con voti, media, foto e presenze', () => {
  const ratings = demoRatings('fco-plaza-premium-t1', NOW);
  assert.equal(ratings.length, 3);
  assert.ok(ratings[0].createdAt > ratings[1].createdAt);
  assert.equal(demoStats('fco-plaza-premium-t1').average, 4);
  assert.equal(demoStats('zzz-nessuna').count, 0);
  assert.equal(demoPhotos('fco-plaza-premium-t1', NOW).length, 1);
  assert.ok((demoPresence('fco-plaza-premium-t1') ?? 0) > 0);
  assert.equal(demoPresence('fra-luxxlounge'), null);
});

test('demo: la card sponsorizzata è valida e dichiara di essere un esempio', () => {
  assert.equal(parseOffers(DEMO_OFFERS).length, 1);
  assert.match(DEMO_OFFERS[0].sponsor, /esempio/i);
});
