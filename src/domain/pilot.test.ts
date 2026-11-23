/// <reference types="node" />
// Valida i dati raccolti nel pilota: nessuna lounge, regola o link senza fonte; valori ammessi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pilotLounges, pilotPrograms } from '../data/pilot.ts';
import type { RawPilot } from '../data/pilot.ts';
import { loungeAccess } from './loungeStatus.ts';

const dir = new URL('../../data/pilot/raw/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const basePrograms = JSON.parse(readFileSync(new URL('../../data/programs.json', import.meta.url), 'utf8')) as { id: string }[];

const AREAS = ['schengen', 'non_schengen', 'mixed', null];
const SIDES = ['airside', 'landside', null];
const STATUS = ['active', 'closed', 'temp_closed'];
const LINK_TYPES = ['official', 'photos', 'review', 'maps', 'booking'];
const SOURCE_TYPES = ['airport_site', 'operator_site', 'network', 'review', 'photo', 'blog'];

for (const f of files) {
  const raw = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
  const iata = f.replace('.json', '');

  test(`${iata}: struttura e fonti`, () => {
    assert.equal(raw.airport, iata);
    assert.match(raw.fetched_on, /^\d{4}-\d{2}-\d{2}$/);
    const sources = new Map<string, { url: string; type: string }>(raw.sources.map((s: { key: string }) => [s.key, s]));
    for (const s of sources.values()) {
      assert.match(s.url, /^https?:\/\//, `URL non valido: ${s.url}`);
      assert.ok(SOURCE_TYPES.includes(s.type), `tipo fonte non ammesso: ${s.type}`);
    }
    const keys = new Set<string>();
    for (const l of raw.lounges) {
      assert.ok(!keys.has(l.key), `chiave duplicata ${l.key}`);
      keys.add(l.key);
      assert.ok(l.name, 'lounge senza nome');
      assert.ok(sources.has(l.source_key), `${l.key}: fonte ${l.source_key} mancante`);
      assert.ok(AREAS.includes(l.area), `${l.key}: area ${l.area}`);
      assert.ok(SIDES.includes(l.side), `${l.key}: side ${l.side}`);
      assert.ok(STATUS.includes(l.status), `${l.key}: status ${l.status}`);
    }
    const programs = new Set([...basePrograms.map((p) => p.id), ...(raw.new_programs ?? []).map((p: { id: string }) => p.id)]);
    for (const a of raw.access_rules) {
      assert.ok(keys.has(a.lounge_key), `regola su lounge inesistente ${a.lounge_key}`);
      assert.ok(sources.has(a.source_key), `${a.lounge_key}/${a.program_id}: fonte mancante`);
      assert.ok(programs.has(a.program_id), `programma sconosciuto ${a.program_id}`);
      assert.ok(a.cost_eur === null || (typeof a.cost_eur === 'number' && a.cost_eur >= 0), `costo non valido ${a.cost_eur}`);
      // I prezzi non si prendono da blog o recensioni
      if (a.cost_eur !== null && a.cost_eur > 0) {
        const t = sources.get(a.source_key)!.type;
        assert.ok(!['review', 'blog'].includes(t), `${a.lounge_key}: prezzo da fonte non ufficiale (${t})`);
      }
    }
    // ogni lounge e ogni regola ha una data di verifica valida: la sua, oppure fetched_on del file
    for (const l of raw.lounges) {
      if (l.verified_at != null) assert.match(l.verified_at, /^\d{4}-\d{2}-\d{2}$/, `${l.key}: verified_at`);
    }
    for (const a of raw.access_rules) {
      if (a.verified_at != null) assert.match(a.verified_at, /^\d{4}-\d{2}-\d{2}$/, `${a.lounge_key}/${a.program_id}: verified_at`);
    }
    for (const k of raw.links ?? []) {
      assert.ok(keys.has(k.lounge_key), `link su lounge inesistente ${k.lounge_key}`);
      assert.ok(LINK_TYPES.includes(k.type), `tipo link ${k.type}`);
      assert.match(k.url, /^https?:\/\//);
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Task 9: amenities (servizi lounge) deve attraversare pilotLounges() intatto, dal RawPilot
// grezzo all'oggetto Lounge del dominio.
// ---------------------------------------------------------------------------------------------

test('pilotLounges() copia amenities della lounge grezza intatto sull\'oggetto Lounge risultante', () => {
  const raw: RawPilot = {
    airport: 'XXX',
    fetched_on: '2026-11-19',
    sources: [{ key: 's1', type: 'airport_site', url: 'https://example.com' }],
    lounges: [
      {
        key: 'xxx-test-lounge',
        name: 'Test Lounge',
        terminal_code: null,
        operator: null,
        area: null,
        side: null,
        location_note: null,
        opening_hours_note: null,
        status: 'active',
        source_key: 's1',
        amenities: { food: 'Buffet caldo', bar: 'n.d.', beer: null, shower: 'Sì, gratis', other: 'Wi-Fi' },
      },
    ],
    access_rules: [],
  };

  const [lounge] = pilotLounges([raw], []);

  assert.deepEqual(lounge.amenities, { food: 'Buffet caldo', bar: 'n.d.', beer: null, shower: 'Sì, gratis', other: 'Wi-Fi' });
});

test('pilotLounges() lascia amenities undefined quando la lounge grezza non lo riporta', () => {
  const raw: RawPilot = {
    airport: 'XXX',
    fetched_on: '2026-11-19',
    sources: [{ key: 's1', type: 'airport_site', url: 'https://example.com' }],
    lounges: [
      {
        key: 'xxx-no-amenities',
        name: 'No Amenities Lounge',
        terminal_code: null,
        operator: null,
        area: null,
        side: null,
        location_note: null,
        opening_hours_note: null,
        status: 'active',
        source_key: 's1',
      },
    ],
    access_rules: [],
  };

  const [lounge] = pilotLounges([raw], []);

  assert.equal(lounge.amenities, undefined);
});

test('pilotLounges() porta il prezzo non-EUR dalla nota, nella valuta di origine; con cost_eur lascia null', () => {
  const rule = (over: object) => ({
    lounge_key: 'xxx-l', program_id: 'direct-XXX', cost_eur: null, cost_note: null, guests_allowed: null,
    guest_cost_eur: null, conditions: [], source_key: 's1', ...over,
  });
  const raw: RawPilot = {
    airport: 'XXX',
    fetched_on: '2026-11-19',
    sources: [{ key: 's1', type: 'airport_site', url: 'https://example.com' }],
    lounges: [
      { key: 'xxx-l', name: 'L', terminal_code: null, operator: null, area: null, side: null, location_note: null, opening_hours_note: null, status: 'active', source_key: 's1' },
    ],
    access_rules: [
      rule({ cost_note: 'DKK 339 a persona (sito dell\'aeroporto)' }),
      rule({ program_id: 'direct-B', cost_note: '≈ SEK 417 (rivenditori); alla porta circa 370–399 SEK' }),
      rule({ program_id: 'direct-C', cost_eur: 44, cost_note: 'DKK 99' }),
    ],
  };
  const [l] = pilotLounges([raw], []);
  assert.deepEqual(l.rules.map((r) => [r.costEur, r.price]), [
    [null, { amount: 339, currency: 'DKK' }],
    [null, null],
    [44, null],
  ]);
});

// ---------------------------------------------------------------------------------------------
// Dataset completo (import del socio, 19/11/2026): conteggi e integrità trasversale ai file
// ---------------------------------------------------------------------------------------------

const allRaw: RawPilot[] = files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
const airportsList = JSON.parse(readFileSync(new URL('../../data/airports.json', import.meta.url), 'utf8')) as {
  iata: string; icao: string; lat: number; lon: number; timezone: string; flight_status_url: string | null;
}[];
const communityIds = JSON.parse(readFileSync(new URL('../../data/community-lounge-ids.json', import.meta.url), 'utf8')) as Record<string, string>;
const programsList = pilotPrograms(allRaw, basePrograms as never);
const appLounges = pilotLounges(allRaw, programsList);

test('37 aeroporti: un file raw ciascuno, tutti in data/airports.json e viceversa', () => {
  assert.equal(allRaw.length, 37);
  assert.equal(airportsList.length, 37);
  assert.deepEqual(allRaw.map((r) => r.airport).sort(), airportsList.map((a) => a.iata).sort());
});

test('aeroporti: IATA/ICAO ben formati e unici, coordinate valide, fuso orario presente', () => {
  assert.equal(new Set(airportsList.map((a) => a.iata)).size, airportsList.length);
  for (const a of airportsList) {
    assert.match(a.iata, /^[A-Z]{3}$/);
    assert.match(a.icao, /^[A-Z]{4}$/, `${a.iata}: ICAO`);
    assert.ok(Number.isFinite(a.lat) && Math.abs(a.lat) <= 90, `${a.iata}: lat`);
    assert.ok(Number.isFinite(a.lon) && Math.abs(a.lon) <= 180, `${a.iata}: lon`);
    assert.ok(a.timezone.includes('/'), `${a.iata}: fuso`);
    assert.ok(a.flight_status_url === null || /^https?:\/\//.test(a.flight_status_url), `${a.iata}: url partenze`);
  }
});

test('i 6 aeroporti nuovi del socio ci sono, con lounge', () => {
  for (const iata of ['VCE', 'CTA', 'PMO', 'BLQ', 'LHR', 'DUB']) {
    assert.ok(airportsList.some((a) => a.iata === iata), iata);
    assert.ok(appLounges.some((l) => l.airportIata === iata), `${iata}: nessuna lounge`);
  }
});

test('160 lounge = 144 del dataset del socio + 16 solo nostre (FRA Lufthansa/Air France-KLM/Primeclass, mxp-lufthansa); chiavi uniche', () => {
  assert.equal(appLounges.length, 160);
  assert.equal(new Set(appLounges.map((l) => l.id)).size, appLounges.length);
  const ofSocio = Object.keys(communityIds).length;
  assert.equal(ofSocio, 144);
  assert.equal(appLounges.length - ofSocio, 16);
});

test('community-lounge-ids: ogni chiave è una lounge dell\'app e ogni id database è unico e ben formato', () => {
  const keys = new Set(appLounges.map((l) => l.id));
  for (const [key, db] of Object.entries(communityIds)) {
    assert.ok(keys.has(key), `${key}: lounge inesistente`);
    assert.match(db, /^[a-z]{3}-\d{1,2}$/);
    assert.equal(db.slice(0, 3).toUpperCase(), appLounges.find((l) => l.id === key)!.airportIata, `${key} → ${db}: aeroporto diverso`);
  }
  assert.equal(new Set(Object.values(communityIds)).size, Object.keys(communityIds).length);
});

test('ogni lounge ha una fonte risolta e una data di verifica; ogni regola ha fonte (id) e data', () => {
  for (const l of appLounges) {
    assert.match(l.lastVerifiedAt ?? '', /^\d{4}-\d{2}-\d{2}T/, `${l.id}: lastVerifiedAt`);
    for (const r of l.rules) {
      assert.match(r.verifiedAt, /^\d{4}-\d{2}-\d{2}T/, `${l.id}/${r.programId}: verifiedAt`);
      assert.ok(r.sourceId, `${l.id}/${r.programId}: sourceId`);
      assert.match(r.sourceUrl ?? '', /^https?:\/\//, `${l.id}/${r.programId}: sourceUrl`);
    }
  }
});

test('un prezzo non in euro resta nella sua valuta (cost_eur null, importo letto dalla nota); mai convertito', () => {
  const rule = (id: string, program: string) => appLounges.find((l) => l.id === id)!.rules.find((r) => r.programId === program)!;
  assert.deepEqual(rule('cph-pearl-lounge-ex-eventyr', 'direct-CPH').price, { amount: 350, currency: 'DKK' });
  assert.equal(rule('cph-pearl-lounge-ex-eventyr', 'direct-CPH').costEur, null);
  assert.deepEqual(rule('gva-marhaba-lounge', 'direct-GVA').price, { amount: 45, currency: 'CHF' });
  const lhr = appLounges.filter((l) => l.airportIata === 'LHR').flatMap((l) => l.rules).filter((r) => r.price);
  assert.ok(lhr.length > 0 && lhr.every((r) => r.price!.currency === 'GBP' && r.costEur === null));
});

test('conferme recenti: NAP Pearl €44 (gestore, 15/11) e CPH Pearl DKK 350 (gestore, 19/11)', () => {
  const nap = appLounges.find((l) => l.id === 'nap-pearl-lounge')!;
  const napDirect = nap.rules.find((r) => r.programId === 'direct-NAP')!;
  assert.equal(napDirect.costEur, 44);
  assert.equal(napDirect.verifiedAt.slice(0, 10), '2026-11-15');
  const cph = appLounges.find((l) => l.id === 'cph-pearl-lounge-ex-eventyr')!;
  assert.equal(cph.rules.find((r) => r.programId === 'direct-CPH')!.verifiedAt.slice(0, 10), '2026-11-19');
  assert.equal(cph.area, 'non_schengen');
});

test('lounge chiuse: stato conservato (closed / temp_closed) e accesso sempre «non entri»', () => {
  const byStatus = (s: string) => appLounges.filter((l) => l.status === s);
  assert.ok(byStatus('closed').length >= 1);
  assert.ok(byStatus('temp_closed').length >= 1);
  assert.equal(appLounges.find((l) => l.id === 'pmo-sala-vip-gesap')!.status, 'closed');
  assert.equal(appLounges.find((l) => l.id === 'agp-sala-vip-relax-go')!.status, 'temp_closed');
  for (const l of appLounges.filter((x) => x.status !== 'active')) {
    for (const programIds of [[], ['priority-pass', 'loungekey', 'dragonpass']]) {
      assert.equal(loungeAccess(l, { programIds }, '2026-11-20').status, 'none', l.id);
    }
  }
});

test('foto e testi del gestore: file presenti in public/, fonte esistente, credito e descrizione non vuoti', () => {
  for (const f of files) {
    const raw = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as RawPilot;
    const keys = new Set(raw.sources.map((s) => s.key));
    for (const l of raw.lounges) {
      if (!l.media) continue;
      assert.ok(keys.has(l.media.source_key), `${l.key}: fonte media ${l.media.source_key} assente`);
      assert.ok(l.media.credit.trim(), `${l.key}: credito mancante`);
      assert.ok(l.media.photos.length > 0 || Object.keys(l.media.description).length > 0, `${l.key}: media vuoto`);
      for (const p of l.media.photos) assert.ok(existsSync(new URL(`../../public/${p}`, import.meta.url)), `${l.key}: ${p} non trovato`);
      for (const [lang, text] of Object.entries(l.media.description)) assert.ok(/^[a-z]{2}$/.test(lang) && text.trim(), `${l.key}: descrizione ${lang}`);
    }
  }
  const vie = pilotLounges(files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as RawPilot), pilotPrograms([], basePrograms as never)).find((l) => l.id === 'vie-vienna-lounge');
  assert.equal(vie?.media?.photos.length, 4);
  assert.equal(vie?.media?.sourceUrl, 'https://www.viennaairport.com');
});
