/// <reference types="node" />
// Valida i dati raccolti nel pilota: nessuna lounge, regola o link senza fonte; valori ammessi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { pilotLounges } from '../data/pilot.ts';
import type { RawPilot } from '../data/pilot.ts';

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
