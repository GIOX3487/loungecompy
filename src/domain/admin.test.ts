/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  REPORT_ACTIONS,
  allowedReportActions,
  buildLoungePatch,
  isSafePhotoPath,
  mapAdminError,
  mapAdminRow,
  mapLogRow,
  mapOverview,
  mapPhoto,
  mapReport,
  mapStats,
  mapUser,
  normalizeInviteEmail,
  validateInviteEmail,
  type LoungeFields,
} from './admin.ts';

test('validateInviteEmail: valida e normalizza', () => {
  assert.equal(validateInviteEmail('a@b.it'), null);
  assert.equal(validateInviteEmail('  Mario.Rossi@Example.COM '), null);
  for (const bad of ['', '   ', 'a', 'a@b', 'a b@c.it', '@b.it', 'a@@b.it', `${'x'.repeat(250)}@b.it`]) {
    assert.equal(validateInviteEmail(bad), 'invalid', bad);
  }
  assert.equal(normalizeInviteEmail('  Mario@Example.COM '), 'mario@example.com');
});

const base: LoungeFields = {
  price: '€32 · 3 h', stay: '3 h', hours: '05:00-22:00', pos: 'T1', status: '', note: '',
  src_a: 'sito', src_p: 'sito', src_s: '',
};

test('buildLoungePatch: nessuna modifica → patch vuota', () => {
  const r = buildLoungePatch(base, { ...base });
  assert.deepEqual(r, { ok: true, patch: {} });
});

test('buildLoungePatch: solo i campi cambiati, ripuliti', () => {
  const r = buildLoungePatch(base, { ...base, price: '  €40 ', note: 'chiusa per lavori' });
  assert.deepEqual(r, { ok: true, patch: { price: '€40', note: 'chiusa per lavori' } });
});

test('buildLoungePatch: svuotare un campo è una modifica; spazi soli = vuoto', () => {
  const r = buildLoungePatch({ ...base, note: 'x' }, { ...base, note: '   ' });
  assert.deepEqual(r, { ok: true, patch: { note: '' } });
});

test('buildLoungePatch: stato ammesso solo dalla lista', () => {
  assert.deepEqual(buildLoungePatch(base, { ...base, status: 'chiusa' }), { ok: true, patch: { status: 'chiusa' } });
  assert.deepEqual(buildLoungePatch(base, { ...base, status: 'chiusa temporaneamente' }), {
    ok: true,
    patch: { status: 'chiusa temporaneamente' },
  });
  assert.deepEqual(buildLoungePatch(base, { ...base, status: 'boh' }), { ok: false, field: 'status', error: 'invalid' });
});

test('buildLoungePatch: campi non in whitelist ignorati, lunghezza massima', () => {
  const sneaky = { ...base, name: 'Hack', acc: { pp: 'Sì' }, id: 'x' } as unknown as LoungeFields;
  assert.deepEqual(buildLoungePatch(base, sneaky), { ok: true, patch: {} });
  assert.deepEqual(buildLoungePatch(base, { ...base, note: 'x'.repeat(1001) }), {
    ok: false, field: 'note', error: 'tooLong',
  });
  assert.deepEqual(buildLoungePatch(base, { ...base, price: 'x'.repeat(201) }), {
    ok: false, field: 'price', error: 'tooLong',
  });
});

test('mapAdminError: codici fissi, mai testo del server', () => {
  assert.equal(mapAdminError(new Error('network')), 'network');
  assert.equal(mapAdminError(new Error('notAdmin')), 'notAdmin');
  assert.equal(mapAdminError(new Error('community-unavailable')), 'community-unavailable');
  assert.equal(mapAdminError(new TypeError('Failed to fetch')), 'network');
  assert.equal(mapAdminError({ code: 'P0001', message: 'not admin' }), 'notAdmin');
  assert.equal(mapAdminError({ code: '42501', message: 'permission denied' }), 'notAdmin');
  assert.equal(mapAdminError({ code: 'P0001', message: 'non puoi cambiare il tuo ruolo' }), 'ownRole');
  assert.equal(mapAdminError({ code: 'PGRST202', message: 'Could not find the function' }), 'notAvailable');
  assert.equal(mapAdminError({ status: 404, message: 'x' }), 'notAvailable');
  assert.equal(mapAdminError({ code: 'XX', message: 'segreto del server' }), 'generic');
  assert.equal(mapAdminError(null), 'generic');
});

test('isSafePhotoPath: solo percorsi relativi semplici', () => {
  assert.equal(isSafePhotoPath('u1/fco-5/abc.jpg'), true);
  for (const bad of ['', '/abs.jpg', '../x.jpg', 'a/../b.jpg', 'http://evil/x.jpg', 'a\\b.jpg', 'a b.jpg', 'x?y=1']) {
    assert.equal(isSafePhotoPath(bad), false, bad);
  }
});

test('mapOverview e mapStats: numeri difensivi', () => {
  assert.deepEqual(
    mapOverview([{ users: '5', users_7d: 2, checkins_7d: null, photos_pending: 1, reports_open: 3, ratings: 9, admins: 2 }]),
    { users: 5, users7d: 2, checkins7d: 0, photosPending: 1, reportsOpen: 3, ratings: 9, admins: 2 },
  );
  assert.deepEqual(mapOverview([]), { users: 0, users7d: 0, checkins7d: 0, photosPending: 0, reportsOpen: 0, ratings: 0, admins: 0 });
  assert.equal(mapOverview(null).users, 0);
  const s = mapStats({
    active_7d: 4, visitors_7d: 10, installs: 1, shares_30d: 2,
    checkins_by_day: [{ d: '2026-11-18', n: 3 }, { n: 2 }],
    top_views: [{ id: 'fco-1', name: 'A', ap: 'FCO', n: 7 }],
    top_searches: [{ q: 'roma', n: 5 }],
    empty_searches: [{ q: 'xyz', n: 1 }],
  });
  assert.equal(s.active7d, 4);
  assert.deepEqual(s.checkinsByDay, [{ day: '2026-11-18', n: 3 }]);
  assert.deepEqual(s.topViews, [{ id: 'fco-1', name: 'A', airport: 'FCO', n: 7 }]);
  assert.deepEqual(s.topSearches, [{ q: 'roma', n: 5 }]);
  assert.equal(mapStats(null).active7d, 0);
});

test('mapReport: tipo sconosciuto → null, id come numero', () => {
  const r = mapReport({
    id: 7, target_type: 'rating', target_ref: 'u|fco-1', reason: 'spam', reporter: 'Mario',
    created_at: '2026-11-18T10:00:00Z', detail: 'bello (5★)', lounge_id: 'fco-1',
  });
  assert.deepEqual(r, {
    id: 7, type: 'rating', reason: 'spam', reporter: 'Mario', createdAt: '2026-11-18T10:00:00Z',
    detail: 'bello (5★)', loungeId: 'fco-1',
  });
  assert.equal(mapReport({ id: 1, target_type: 'boh' }), null);
  assert.equal(mapReport({ target_type: 'photo' }), null);
  assert.equal(mapReport(null), null);
  assert.equal(mapReport({ id: 2, target_type: 'photo', detail: 'u/a.jpg' })?.reason, null);
});

test('allowedReportActions: per tipo, sempre con ignora; solo azioni note', () => {
  assert.deepEqual(allowedReportActions('rating'), ['hide_rating', 'dismiss']);
  assert.deepEqual(allowedReportActions('photo'), ['delete_photo', 'dismiss']);
  assert.deepEqual(allowedReportActions('lounge_data'), ['dismiss']);
  assert.deepEqual([...REPORT_ACTIONS].sort(), ['delete_photo', 'dismiss', 'hide_rating']);
});

test('mapPhoto, mapUser, mapAdminRow, mapLogRow', () => {
  assert.deepEqual(
    mapPhoto({ id: 'p1', path: 'u/a.jpg', lounge_id: 'fco-1', lounge_name: 'L', airport_iata: 'FCO', user_name: 'M', user_email: 'm@x.it', created_at: 't' }),
    { id: 'p1', path: 'u/a.jpg', loungeId: 'fco-1', loungeName: 'L', airport: 'FCO', userName: 'M', userEmail: 'm@x.it', createdAt: 't' },
  );
  assert.equal(mapPhoto({ id: 'p1', path: '../x' }), null);
  assert.equal(mapPhoto({ path: 'a.jpg' }), null);
  assert.deepEqual(
    mapUser({ id: 'u', email: 'a@b.it', display_name: 'A', role: 'admin', created_at: 't', checkins: '2', ratings: 1 }),
    { id: 'u', email: 'a@b.it', name: 'A', isAdmin: true, createdAt: 't', checkins: 2, ratings: 1 },
  );
  assert.equal(mapUser({ id: 'u', role: 'weird' })?.isAdmin, false);
  assert.deepEqual(mapAdminRow({ id: null, email: 'n@x.it', display_name: null, created_at: 't', pending: true }), {
    id: null, email: 'n@x.it', name: null, createdAt: 't', pending: true,
  });
  assert.equal(mapAdminRow({ id: 'u' }), null);
  assert.deepEqual(mapLogRow({ created_at: 't', admin: 'M', action: 'role_admin', target_type: 'user', target_ref: 'a@b.it' }), {
    createdAt: 't', admin: 'M', action: 'role_admin', targetRef: 'a@b.it',
  });
  assert.equal(mapLogRow({ created_at: 't' }), null);
});

test('buildLoungePatch: nei campi fonte uno schema diverso da http(s) è rifiutato', () => {
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.it', ' JavaScript:x']) {
    assert.deepEqual(buildLoungePatch(base, { ...base, src_a: bad }), { ok: false, field: 'src_a', error: 'invalid' }, bad);
  }
  for (const ok of ['https://aeroporto.it/lounge', 'http://a.it', 'sito ufficiale', 'sito ADR']) {
    assert.equal(buildLoungePatch(base, { ...base, src_s: ok }).ok, true, ok);
  }
});
