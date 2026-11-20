/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCsv, buildReportRows, csvCell, filterByAirport, MIN_RATINGS_FOR_AVERAGE, safeBuyUrl, buyLink } from './b2bReport.ts';

test('safeBuyUrl: solo https, niente credenziali, spazi o altri schemi', () => {
  assert.equal(safeBuyUrl('https://www.operator.com/lounge?x=1'), 'https://www.operator.com/lounge?x=1');
  assert.equal(safeBuyUrl('  https://a.it/p  '), 'https://a.it/p');
  assert.equal(safeBuyUrl('http://a.it/p'), null);
  assert.equal(safeBuyUrl('javascript:alert(1)'), null);
  assert.equal(safeBuyUrl('data:text/html,x'), null);
  assert.equal(safeBuyUrl('ftp://a.it'), null);
  assert.equal(safeBuyUrl('https://user:pw@a.it'), null);
  assert.equal(safeBuyUrl('https://a.it/ x'), null);
  assert.equal(safeBuyUrl('https://'), null);
  assert.equal(safeBuyUrl('//a.it'), null);
  assert.equal(safeBuyUrl(''), null);
  assert.equal(safeBuyUrl(null), null);
});

test('buyLink: primo link booking con URL sicuro, altrimenti null', () => {
  const l = (type: string, url: string) => ({ type, url });
  assert.equal(buyLink([l('official', 'https://a.it'), l('booking', 'https://b.it/buy')]), 'https://b.it/buy');
  assert.equal(buyLink([l('booking', 'http://b.it'), l('booking', 'https://c.it')]), 'https://c.it');
  assert.equal(buyLink([l('official', 'https://a.it')]), null);
  assert.equal(buyLink([]), null);
});

const NOW = Date.parse('2026-11-20T12:00:00Z');
const day = 86_400_000;
const lounges = [
  { id: 'a', name: 'Alfa', airport: 'FCO' },
  { id: 'b', name: 'Beta', airport: 'MXP' },
];

test('buildReportRows: conteggi, media e finestra di 30 giorni', () => {
  const rows = buildReportRows({
    lounges,
    ratings: [
      { loungeId: 'a', stars: 5 }, { loungeId: 'a', stars: 4 }, { loungeId: 'a', stars: 4 },
      { loungeId: 'b', stars: 1 }, { loungeId: 'zz', stars: 5 },
    ],
    checkins: [
      { loungeId: 'a', createdAt: new Date(NOW - 5 * day).toISOString() },
      { loungeId: 'a', createdAt: new Date(NOW - 31 * day).toISOString() },
      { loungeId: 'a', createdAt: 'non-una-data' },
    ],
    events: [
      { type: 'share', ref: 'a', createdAt: new Date(NOW - day).toISOString() },
      { type: 'view', ref: 'a', createdAt: new Date(NOW - day).toISOString() },
      { type: 'view', ref: 'a', createdAt: new Date(NOW - 40 * day).toISOString() },
      { type: 'search', ref: 'a', createdAt: new Date(NOW - day).toISOString() },
    ],
    now: NOW,
  });
  assert.deepEqual(rows[0], { id: 'a', name: 'Alfa', airport: 'FCO', ratingsCount: 3, avgStars: 4.3, checkins30d: 1, shares30d: 1, views30d: 1 });
  assert.equal(rows[1].ratingsCount, 1);
});

test('k-anonimato: media nascosta sotto la soglia di voti', () => {
  assert.equal(MIN_RATINGS_FOR_AVERAGE, 3);
  const mk = (n: number) =>
    buildReportRows({ lounges: [lounges[0]], ratings: Array.from({ length: n }, () => ({ loungeId: 'a', stars: 5 })), checkins: [], events: [], now: NOW })[0];
  assert.equal(mk(0).avgStars, null);
  assert.equal(mk(1).avgStars, null);
  assert.equal(mk(2).avgStars, null);
  assert.equal(mk(2).ratingsCount, 2);
  assert.equal(mk(3).avgStars, 5);
});

test('buildReportRows: ordinate per aeroporto e nome; filterByAirport', () => {
  const rows = buildReportRows({
    lounges: [{ id: 'x', name: 'Zeta', airport: 'MXP' }, { id: 'y', name: 'Alfa', airport: 'MXP' }, { id: 'z', name: 'Beta', airport: 'FCO' }],
    ratings: [], checkins: [], events: [], now: NOW,
  });
  assert.deepEqual(rows.map((r) => r.id), ['z', 'y', 'x']);
  assert.deepEqual(filterByAirport(rows, 'MXP').map((r) => r.id), ['y', 'x']);
  assert.equal(filterByAirport(rows, null).length, 3);
});

test('csvCell: neutralizza formule e quota i caratteri speciali', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('-2'), "'-2");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('\t=x'), "'\t=x");
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('di "x"'), '"di ""x"""');
  assert.equal(csvCell('riga\nnuova'), '"riga\nnuova"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(4.3), '4.3');
  assert.equal(csvCell(0), '0');
  assert.equal(csvCell('Normale'), 'Normale');
});

test('buildCsv: intestazioni, righe, CRLF e nessun campo personale', () => {
  const rows = [
    { id: 'a', name: '=HYPERLINK("x")', airport: 'FCO', ratingsCount: 3, avgStars: 4.3, checkins30d: 2, shares30d: 0, views30d: 5 },
    { id: 'b', name: 'Beta, Gamma', airport: 'MXP', ratingsCount: 1, avgStars: null, checkins30d: 0, shares30d: 0, views30d: 0 },
  ];
  const csv = buildCsv(rows, ['ID', 'Nome', 'Aeroporto', 'Voti', 'Media', 'Check-in 30g', 'Condivisioni 30g', 'Viste 30g']);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'ID,Nome,Aeroporto,Voti,Media,Check-in 30g,Condivisioni 30g,Viste 30g');
  assert.equal(lines[1], 'a,"\'=HYPERLINK(""x"")",FCO,3,4.3,2,0,5');
  assert.equal(lines[2], 'b,"Beta, Gamma",MXP,1,,0,0,0');
});
