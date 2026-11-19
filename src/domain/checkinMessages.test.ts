/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkinMessageKey, checkinErrorKey } from './checkinMessages.ts';

test('esito ok: verificato / non verificato', () => {
  assert.equal(checkinMessageKey({ ok: true, verified: true, km: 1 }), 'checkin.ok');
  assert.equal(checkinMessageKey({ ok: true, verified: false, km: null }), 'checkin.okUnverified');
});

test('esito far: con e senza km', () => {
  assert.equal(checkinMessageKey({ ok: false, reason: 'far', km: 12.4, airport: 'FCO' }), 'checkin.far');
  assert.equal(checkinMessageKey({ ok: false, reason: 'far', km: null, airport: 'FCO' }), 'checkin.farNoKm');
});

test('esito duplicate', () => {
  assert.equal(checkinMessageKey({ ok: false, reason: 'duplicate' }), 'checkin.duplicate');
});

test('errori lanciati', () => {
  assert.equal(checkinErrorKey('network'), 'checkin.error.network');
  assert.equal(checkinErrorKey('lounge-unavailable'), 'checkin.unavailableLounge');
  assert.equal(checkinErrorKey('community-unavailable'), 'account.unavailable');
  assert.equal(checkinErrorKey('boh'), 'checkin.error.generic');
});
