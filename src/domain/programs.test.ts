/// <reference types="node" />
// Coerenza di data/programs.json: ogni quota ha fonte e data, nessun numero senza provenienza.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Program } from './types.ts';

const programs = JSON.parse(readFileSync(new URL('../../data/programs.json', import.meta.url), 'utf8')) as Program[];

test('id unici', () => {
  assert.equal(new Set(programs.map((p) => p.id)).size, programs.length);
});

test('ogni programma con quota (o tariffa dopo la quota) ha circuito, fonte e data di verifica', () => {
  for (const p of programs.filter((x) => x.quota !== undefined && x.quota !== null)) {
    assert.ok(['priority_pass', 'loungekey', 'dragonpass'].includes(p.network ?? ''), `${p.id}: circuito`);
    assert.ok(p.source, `${p.id}: fonte`);
    assert.match(p.verifiedAt ?? '', /^\d{4}-\d{2}-\d{2}$/, `${p.id}: data`);
    assert.ok(Number.isInteger(p.quota!.entries) && p.quota!.entries >= 0, `${p.id}: ingressi`);
    assert.ok(['year', 'quarter'].includes(p.quota!.period), `${p.id}: periodo`);
  }
  for (const p of programs.filter((x) => x.afterQuota)) {
    assert.ok(p.source && p.verifiedAt, `${p.id}: tariffa senza fonte`);
    assert.ok(p.afterQuota!.amount > 0 && /^[A-Z]{3}$/.test(p.afterQuota!.currency));
  }
});

test('carte richieste: Finom Prime a trimestre, Intesa da riconfermare senza quota inventata', () => {
  const by = new Map(programs.map((p) => [p.id, p]));
  assert.deepEqual(by.get('finom-prime')?.quota, { entries: 2, period: 'quarter' });
  assert.deepEqual(by.get('amex-gold')?.quota, { entries: 2, period: 'year' });
  assert.deepEqual(by.get('n26-metal')?.quota, { entries: 1, period: 'year' });
  assert.equal(by.get('intesa-exclusive')?.quota, null);
  for (const id of ['intesa-exclusive', 'mediolanum-prestige', 'hype-premium']) assert.equal(by.get(id)?.dataStatus, 'to_reconfirm', id);
  for (const id of ['nexi-excellence', 'nexi-prestige', 'mediolanum-prestige', 'intesa-exclusive', 'finom-prime']) assert.ok(by.has(id), id);
});

test('illimitato solo con flag esplicito: Revolut Ultra sì, Intesa (quota null) no', () => {
  const by = new Map(programs.map((p) => [p.id, p]));
  assert.equal(by.get('revolut-ultra')?.unlimited, true);
  assert.notEqual(by.get('intesa-exclusive')?.unlimited, true);
  for (const p of programs.filter((x) => x.unlimited === true)) assert.ok(!p.quota, `${p.id}: unlimited esclude la quota`);
});
