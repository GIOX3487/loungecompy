/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runPublish, type Position, type PublishDeps, type PublishPhase } from './publishFlow.ts';
import type { CheckinResult } from './communityTypes.ts';

const HERE: Position = { coords: { lat: 41.8, lon: 12.25 } };

function deps(over: Partial<PublishDeps> & { log?: string[] } = {}): PublishDeps & { log: string[] } {
  const log = over.log ?? [];
  return {
    log,
    readPosition: over.readPosition ?? (async () => (log.push('position'), HERE)),
    checkin: over.checkin ?? (async () => (log.push('checkin'), { ok: true, verified: true, km: 0.4 } as CheckinResult)),
    saveRating: over.saveRating ?? (async () => void log.push('rating')),
  };
}

test('senza check-in: posizione, check-in, voto, in quest\'ordine, con le fasi', async () => {
  const d = deps();
  const phases: PublishPhase[] = [];
  const r = await runPublish({ alreadyCheckedIn: false, deps: d, onPhase: (p) => phases.push(p) });
  assert.deepEqual(r, { ok: true, checkedIn: true });
  assert.deepEqual(d.log, ['position', 'checkin', 'rating']);
  assert.deepEqual(phases, ['verifying', 'publishing']);
});

test('con check-in già fatto: nessuna posizione e nessun secondo check-in', async () => {
  const d = deps();
  const phases: PublishPhase[] = [];
  const r = await runPublish({ alreadyCheckedIn: true, deps: d, onPhase: (p) => phases.push(p) });
  assert.deepEqual(r, { ok: true, checkedIn: true });
  assert.deepEqual(d.log, ['rating']);
  assert.deepEqual(phases, ['publishing']);
});

test('posizione negata o assente: bloccato, nessuna chiamata al server', async () => {
  for (const error of ['permission', 'position'] as const) {
    const d = deps({ readPosition: async () => ({ error }) });
    const r = await runPublish({ alreadyCheckedIn: false, deps: d });
    assert.deepEqual(r, { ok: false, stage: 'position', errorKey: `checkin.error.${error}`, checkedIn: false });
    assert.deepEqual(d.log, []);
  }
});

test('niente scorciatoie: le coordinate arrivano sempre al check-in (anche con posizione assente non si procede)', async () => {
  let seen: unknown = 'mai chiamato';
  const d = deps({ checkin: async (c) => ((seen = c), { ok: true, verified: true, km: 1 }) });
  await runPublish({ alreadyCheckedIn: false, deps: d });
  assert.deepEqual(seen, HERE.coords);
});

test('troppo lontano: si ferma con i km arrotondati e senza votare', async () => {
  const d = deps({ checkin: async () => ({ ok: false, reason: 'far', km: 12.4, airport: 'FCO' }) });
  const r = await runPublish({ alreadyCheckedIn: false, deps: d });
  assert.deepEqual(r, { ok: false, stage: 'checkin', errorKey: 'checkin.far', km: 12, checkedIn: false });
  assert.deepEqual(d.log, ['position']);
  const d2 = deps({ checkin: async () => ({ ok: false, reason: 'far', km: null, airport: 'FCO' }) });
  const r2 = await runPublish({ alreadyCheckedIn: false, deps: d2 });
  assert.equal(r2.ok === false && r2.errorKey, 'checkin.farNoKm');
});

test('duplicato entro 2 ore: già registrato, si prosegue col voto', async () => {
  const d = deps({ checkin: async () => ({ ok: false, reason: 'duplicate' }) });
  const r = await runPublish({ alreadyCheckedIn: false, deps: d });
  assert.deepEqual(r, { ok: true, checkedIn: true });
  assert.deepEqual(d.log, ['position', 'rating']);
});

test('errore di rete o altro nel check-in: codici fissi, nessun voto', async () => {
  const net = await runPublish({ alreadyCheckedIn: false, deps: deps({ checkin: async () => { throw new Error('network'); } }) });
  assert.deepEqual(net, { ok: false, stage: 'checkin', errorKey: 'checkin.error.network', checkedIn: false });
  const odd = await runPublish({ alreadyCheckedIn: false, deps: deps({ checkin: async () => { throw new Error('testo del server'); } }) });
  assert.equal(odd.ok === false && odd.errorKey, 'checkin.error.generic');
});

test('check-in riuscito ma voto fallito: lo dice e segnala che il check-in c\'è (si riprova solo il voto)', async () => {
  const r = await runPublish({ alreadyCheckedIn: false, deps: deps({ saveRating: async () => { throw new Error('network'); } }) });
  assert.deepEqual(r, { ok: false, stage: 'rating', errorKey: 'community.publishFlow.afterCheckinNetwork', checkedIn: true });
  const g = await runPublish({ alreadyCheckedIn: false, deps: deps({ saveRating: async () => { throw new Error('generic'); } }) });
  assert.equal(g.ok === false && g.errorKey, 'community.publishFlow.afterCheckinGeneric');
});

test('voto fallito senza aver fatto check-in ora: messaggi ordinari del voto', async () => {
  const r = await runPublish({ alreadyCheckedIn: true, deps: deps({ saveRating: async () => { throw new Error('network'); } }) });
  assert.deepEqual(r, { ok: false, stage: 'rating', errorKey: 'community.error.network', checkedIn: true });
  const t = await runPublish({ alreadyCheckedIn: true, deps: deps({ saveRating: async () => { throw new Error('tooLong'); } }) });
  assert.equal(t.ok === false && t.errorKey, 'community.error.tooLong');
});

test('voto rifiutato dalla RLS dopo il check-in: needCheckin (resta nessun aggiramento)', async () => {
  const r = await runPublish({ alreadyCheckedIn: false, deps: deps({ saveRating: async () => { throw new Error('needCheckin'); } }) });
  assert.equal(r.ok === false && r.errorKey, 'community.needCheckin');
});
