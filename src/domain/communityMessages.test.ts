/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  canEditRating,
  deleteErrorKey,
  communityErrorKey,
  MAX_REPORT_REASON,
  mergeComments,
  needsCheckinAction,
  planeLabelValue,
  reportErrorKey,
  reportReasonError,
} from './communityMessages.ts';

test('codici di errore del voto → chiavi i18n', () => {
  assert.equal(communityErrorKey('needCheckin'), 'community.needCheckin');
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

test('«empty» non è raggiungibile dal modulo: chiave generica', () => {
  assert.equal(communityErrorKey('empty'), 'community.error.generic');
});

test('canEditRating: mai su un voto nascosto dall\'amministrazione', () => {
  assert.equal(canEditRating(null), true);
  assert.equal(canEditRating({ hidden: false }), true);
  assert.equal(canEditRating({ hidden: true }), false);
});

test('reportReasonError: facoltativo, massimo 500 caratteri visibili dopo il trim', () => {
  assert.equal(MAX_REPORT_REASON, 500);
  assert.equal(reportReasonError(''), null);
  assert.equal(reportReasonError('   '), null);
  assert.equal(reportReasonError('a'.repeat(500)), null);
  assert.equal(reportReasonError(`  ${'a'.repeat(500)}  `), null);
  assert.equal(reportReasonError('a'.repeat(501)), 'tooLong');
  assert.equal(reportReasonError('✈️'.repeat(250)), null);
  assert.equal(reportReasonError('😀'.repeat(501)), 'tooLong');
});

test('reportErrorKey: tooLong ha un testo proprio per il motivo, il resto come il voto', () => {
  assert.equal(reportErrorKey('tooLong'), 'community.error.reasonTooLong');
  assert.equal(reportErrorKey('network'), 'community.error.network');
  assert.equal(reportErrorKey('boh'), 'community.error.generic');
});

test('planeLabelValue: intero senza decimali, altrimenti media formattata', () => {
  assert.equal(planeLabelValue(4, 'it'), '4');
  assert.equal(planeLabelValue(0, 'en'), '0');
  assert.equal(planeLabelValue(4.5, 'it'), '4,5');
  assert.equal(planeLabelValue(4.5, 'en'), '4.5');
});

test('mergeComments: unisce le pagine e scarta gli autori ripetuti', () => {
  const r = (userId: string) => ({ userId });
  assert.deepEqual(mergeComments([r('a'), r('b')], [r('b'), r('c')]).map((x) => x.userId), ['a', 'b', 'c']);
  assert.deepEqual(mergeComments(null, []), []);
});

test('deleteErrorKey: messaggi che non parlano di testo da non perdere', () => {
  assert.equal(deleteErrorKey('network'), 'community.error.networkAction');
  assert.equal(deleteErrorKey('community-unavailable'), 'account.unavailable');
  assert.equal(deleteErrorKey('boh'), 'community.error.genericAction');
});
