/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { communityErrorKey, needsCheckinAction } from './communityMessages.ts';

test('codici di errore del voto → chiavi i18n', () => {
  assert.equal(communityErrorKey('needCheckin'), 'community.needCheckin');
  assert.equal(communityErrorKey('empty'), 'community.error.empty');
  assert.equal(communityErrorKey('tooLong'), 'community.error.tooLong');
  assert.equal(communityErrorKey('network'), 'community.error.network');
  assert.equal(communityErrorKey('lounge-unavailable'), 'checkin.unavailableLounge');
  assert.equal(communityErrorKey('community-unavailable'), 'account.unavailable');
});

test('codice sconosciuto → generico', () => {
  assert.equal(communityErrorKey('generic'), 'community.error.generic');
  assert.equal(communityErrorKey('boh'), 'community.error.generic');
  assert.equal(communityErrorKey(''), 'community.error.generic');
});

test('needsCheckinAction: solo per l\'errore needCheckin', () => {
  assert.equal(needsCheckinAction('community.needCheckin'), true);
  assert.equal(needsCheckinAction('community.error.network'), false);
  assert.equal(needsCheckinAction(null), false);
});
