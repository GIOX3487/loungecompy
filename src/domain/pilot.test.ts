/// <reference types="node" />
// Valida i dati raccolti nel pilota: nessuna lounge, regola o link senza fonte; valori ammessi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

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
