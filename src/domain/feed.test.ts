/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ago,
  airportOfLoungeKey,
  buildFeed,
  eventRelevance,
  eventSection,
  followedAirports,
  offerText,
  parseEvent,
  parseEvents,
  parseOffers,
  SPONSORED_EVERY,
  walletNetworks,
  weeklyRanking,
  type FeedEvent,
  type FeedOffer,
  type FeedPost,
} from './feed.ts';

const json = (path: string) => JSON.parse(readFileSync(new URL(`../../data/${path}`, import.meta.url), 'utf8'));
const rawEvents = json('feed/events.json') as Record<string, unknown>[];
const loungeIds = new Set(Object.keys(json('community-lounge-ids.json')));
const airports = new Set((json('airports.json') as { iata: string }[]).map((a) => a.iata));

test('le notizie nel repository sono tutte valide, con fonte, data e riferimenti esistenti', () => {
  const events = parseEvents(rawEvents);
  assert.equal(events.length, rawEvents.length, 'nessuna riga scartata');
  for (const e of events) {
    assert.ok(airports.has(e.airport), `${e.id}: scalo ${e.airport} assente dai dati`);
    if (e.loungeId) {
      assert.ok(loungeIds.has(e.loungeId), `${e.id}: lounge ${e.loungeId} assente dai dati`);
      assert.equal(airportOfLoungeKey(e.loungeId), e.airport, `${e.id}: lounge di un altro scalo`);
    }
    assert.ok(e.source.length > 5, `${e.id}: fonte mancante`);
  }
});

test('i nuovi scali dichiarano il numero di lounge che c\'è davvero nei dati', () => {
  for (const e of parseEvents(rawEvents))
    if (e.type === 'new_airport')
      assert.equal([...loungeIds].filter((k) => airportOfLoungeKey(k) === e.airport).length, e.count, e.airport);
});

test('le offerte nel repository sono valide (oggi nessuna: niente partner inventati)', () => {
  const raw = json('feed/offers.json');
  assert.equal(parseOffers(raw).length, raw.length);
});

const base = { id: 'x', airport: 'FCO', loungeId: 'fco-a', date: '2026-11-17', source: 'sito – letto 17/11/2026' };

test('parseEvent scarta le righe incomplete o con valori fuori elenco', () => {
  assert.equal(parseEvent(null), null);
  assert.equal(parseEvent({ ...base, type: 'access', change: 'ended', networks: ['dragonpass'], source: '' }), null);
  assert.equal(parseEvent({ ...base, type: 'access', change: 'ended', networks: ['visa'] }), null);
  assert.equal(parseEvent({ ...base, type: 'access', change: 'maybe', networks: ['dragonpass'] }), null);
  assert.equal(parseEvent({ ...base, type: 'access', change: 'ended', networks: ['dragonpass'], date: '17/11/2026' }), null);
  assert.equal(parseEvent({ ...base, type: 'price', price: { amount: 0, currency: 'EUR' } }), null);
  assert.equal(parseEvent({ ...base, type: 'price', price: { amount: 30, currency: 'euro' } }), null);
  assert.equal(parseEvent({ ...base, type: 'status', status: 'burned' }), null);
  assert.equal(parseEvent({ ...base, type: 'hours', hours: ' ' }), null);
  assert.equal(parseEvent({ ...base, type: 'new_airport', count: 0 }), null);
  assert.equal(parseEvent({ ...base, type: 'gossip' }), null);
  assert.equal(parseEvent({ ...base, loungeId: undefined, type: 'status', status: 'closed' }), null);
});

test('parseEvent accetta le forme previste e normalizza i campi facoltativi', () => {
  const access = parseEvent({ ...base, type: 'access', change: 'ended', networks: ['dragonpass', 'boh'] });
  assert.deepEqual(access, { ...base, type: 'access', change: 'ended', networks: ['dragonpass'], effectiveFrom: null });
  const price = parseEvent({ ...base, type: 'price', price: { amount: 350, currency: 'DKK' }, stayHours: 3, effectiveFrom: '2026-12-01' });
  assert.equal(price?.type === 'price' && price.stayHours, 3);
  const added = parseEvent({ ...base, loungeId: 'ignored', type: 'new_airport', count: 4 });
  assert.equal(added?.loungeId, null);
});

test('parseEvents ordina dalla più recente e toglie gli id doppi', () => {
  const list = parseEvents([
    { ...base, id: 'a', type: 'hours', hours: '05–20', date: '2026-11-10' },
    { ...base, id: 'b', type: 'hours', hours: '05–21', date: '2026-11-12' },
    { ...base, id: 'a', type: 'hours', hours: '06–22', date: '2026-11-13' },
    'rumore',
  ]);
  assert.deepEqual(list.map((e) => e.id), ['b', 'a']);
  assert.deepEqual(parseEvents('no'), []);
});

test('sezione: regole e prezzi sono allerte, il resto aperture e chiusure', () => {
  const [alert, news] = parseEvents([
    { ...base, id: '1', type: 'access', change: 'confirmed', networks: ['loungekey'] },
    { ...base, id: '2', type: 'status', status: 'temp_closed' },
  ]);
  assert.equal(eventSection(alert), 'alert');
  assert.equal(eventSection(news), 'news');
});

test('aeroporti seguiti: ultimi cercati più scali dei preferiti, senza doppioni', () => {
  assert.deepEqual(followedAirports(['FCO', 'xx'], ['mxp-montale', 'fco-plaza', 'rotto']), ['FCO', 'MXP']);
  assert.equal(airportOfLoungeKey('FCO-plaza'), null);
});

test('circuiti del wallet: scelti direttamente o tramite una carta', () => {
  assert.deepEqual(walletNetworks({ programIds: ['priority-pass', 'n26-metal'], programs: [{ id: 'n26-metal', network: 'dragonpass' }, { id: 'altro', network: 'loungekey' }] }), [
    'priority_pass',
    'dragonpass',
  ]);
  assert.deepEqual(walletNetworks({ programIds: [] }), []);
});

const access = parseEvent({ ...base, id: 'acc', airport: 'MXP', loungeId: 'mxp-a', type: 'access', change: 'suspended', networks: ['dragonpass'] }) as FeedEvent;

test('pertinenza: la carta vince sullo scalo; senza interessi niente etichetta', () => {
  assert.equal(eventRelevance(access, { airports: ['MXP'], networks: ['dragonpass'] }), 'wallet');
  assert.equal(eventRelevance(access, { airports: ['MXP'], networks: ['loungekey'] }), 'airport');
  assert.equal(eventRelevance(access, { airports: [], networks: [] }), null);
});

const post = (over: Partial<FeedPost>): FeedPost => ({ kind: 'comment', userId: 'u', loungeId: 'fco-a', airport: 'FCO', nickname: 'Giulia', stars: 4, comment: 'ok', createdAt: '2026-11-18T10:00:00Z', photoPath: null, ...over });
const offer = (id: string): FeedOffer => ({ id, sponsor: 'Partner', url: 'https://example.com', airports: [], text: { it: { title: 't', body: 'b', cta: 'c' } } });

test('buildFeed: prima ciò che riguarda chi legge, poi per data; la classifica entra una volta', () => {
  const events = parseEvents([
    { ...base, id: 'old-mine', airport: 'MXP', loungeId: 'mxp-a', type: 'hours', hours: 'x', date: '2026-11-01' },
    { ...base, id: 'new-other', airport: 'CPH', loungeId: 'cph-a', type: 'hours', hours: 'x', date: '2026-11-19' },
  ]);
  const feed = buildFeed({ events, posts: [post({})], offers: [], me: { airports: ['MXP'], networks: [] }, hasRanking: true });
  assert.deepEqual(feed.map((i) => i.key), ['e:old-mine', 'e:new-other', 'ranking', 'p:v:u|fco-a']);
  const none = buildFeed({ events: [], posts: [], offers: [offer('o1')], me: { airports: [], networks: [] }, hasRanking: false });
  assert.deepEqual(none, [], 'senza contenuti veri nessuna sponsorizzata');
});

test('buildFeed: la foto e il voto della stessa persona nella stessa lounge sono due card distinte', () => {
  const feed = buildFeed({ events: [], posts: [post({}), post({ kind: 'photo', stars: 0, comment: null, photoPath: 'a/b.jpg' })], offers: [], me: { airports: [], networks: [] }, hasRanking: false });
  assert.deepEqual(feed.map((i) => i.key).sort(), ['p:f:u|fco-a', 'p:v:u|fco-a']);
});

test('buildFeed: mai più di una sponsorizzata ogni cinque card', () => {
  const posts = Array.from({ length: 12 }, (_, i) => post({ userId: `u${i}`, createdAt: `2026-11-18T10:${String(i).padStart(2, '0')}:00Z` }));
  const feed = buildFeed({ events: [], posts, offers: [offer('o1'), offer('o2'), offer('o3'), offer('o4')], me: { airports: [], networks: [] }, hasRanking: false });
  const sponsored = feed.map((i, idx) => (i.kind === 'offer' ? idx : -1)).filter((i) => i >= 0);
  assert.deepEqual(sponsored, [4, 9, 14]);
  for (let i = 0; i + SPONSORED_EVERY <= feed.length; i++)
    assert.ok(feed.slice(i, i + SPONSORED_EVERY).filter((x) => x.kind === 'offer').length <= 1, `finestra da ${i}`);
});

test('offerte: link solo https, testo solo nella lingua fornita', () => {
  const [ok] = parseOffers([
    { id: 'a', sponsor: 'P', url: 'https://p.example/x', airports: ['FCO', 'roma'], text: { it: { title: 't', body: 'b', cta: 'c' }, en: { title: '' } } },
    { id: 'b', sponsor: 'P', url: 'http://p.example', text: { it: { title: 't', body: 'b', cta: 'c' } } },
    { id: 'c', sponsor: 'P', url: 'https://p.example', text: {} },
  ]);
  assert.deepEqual(ok.airports, ['FCO']);
  assert.equal(offerText(ok, 'it-IT')?.title, 't');
  assert.equal(offerText(ok, 'en'), null);
  assert.equal(parseOffers([{ id: 'b', sponsor: 'P', url: 'javascript:alert(1)', text: { it: { title: 't', body: 'b', cta: 'c' } } }]).length, 0);
});

const NOW = Date.parse('2026-11-20T12:00:00Z');
const vote = (loungeId: string, stars: number, daysAgo: number) => ({ loungeId, stars, createdAt: new Date(NOW - daysAgo * 86400000).toISOString() });

test('classifica della settimana: media, poi voti; freccia sul confronto con la settimana prima', () => {
  const rows = weeklyRanking(
    [vote('a', 5, 1), vote('a', 4, 2), vote('b', 5, 1), vote('c', 3, 3), vote('a', 2, 9), vote('b', 5, 10), vote('c', 1, 8), vote('d', 5, 20), vote('e', 9, 1)],
    NOW,
  );
  assert.deepEqual(rows.map((r) => [r.loungeId, r.rank, r.trend, r.count]), [
    ['b', 1, 'same', 1],
    ['a', 2, 'same', 2],
    ['c', 3, 'same', 1],
  ]);
  const moved = weeklyRanking([vote('a', 5, 1), vote('b', 4, 1), vote('n', 3, 1), vote('a', 2, 9), vote('b', 5, 9)], NOW);
  assert.deepEqual(moved.map((r) => [r.loungeId, r.trend]), [['a', 'up'], ['b', 'down'], ['n', 'new']]);
  assert.equal(weeklyRanking(moved.map((r) => vote(r.loungeId, 5, 1)), NOW, 1).length, 1);
  assert.deepEqual(weeklyRanking([], NOW), []);
});

test('tempo trascorso: adesso, minuti, ore, giorni, poi la data', () => {
  const at = (ms: number) => new Date(NOW - ms).toISOString();
  assert.deepEqual(ago(at(20_000), NOW), { unit: 'now' });
  assert.deepEqual(ago(at(-60_000), NOW), { unit: 'now' });
  assert.deepEqual(ago(at(12 * 60_000), NOW), { unit: 'min', n: 12 });
  assert.deepEqual(ago(at(3 * 3600_000), NOW), { unit: 'hour', n: 3 });
  assert.deepEqual(ago(at(2 * 86400_000), NOW), { unit: 'day', n: 2 });
  assert.deepEqual(ago(at(9 * 86400_000), NOW), { unit: 'date' });
  assert.deepEqual(ago('boh', NOW), { unit: 'date' });
});
