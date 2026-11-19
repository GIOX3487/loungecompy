/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptEncoding,
  detectImageType,
  isOwnPhotoPath,
  mapPhotoError,
  mapPhoto,
  orderPhotos,
  photoErrorKey,
  photoPath,
  planResize,
  HARD_LIMIT_BYTES,
  TARGET_BYTES,
} from './photos.ts';

const UID = '3f2b8c1e-1a2b-4c3d-8e4f-123456789abc';

test('detectImageType: solo jpeg, png, webp', () => {
  assert.equal(detectImageType('image/jpeg', null), 'image/jpeg');
  assert.equal(detectImageType('IMAGE/JPG', null), 'image/jpeg');
  assert.equal(detectImageType('image/png', 'x.png'), 'image/png');
  assert.equal(detectImageType('image/webp', null), 'image/webp');
  assert.equal(detectImageType('image/gif', 'a.jpg'), null);
  assert.equal(detectImageType('image/heic', null), null);
  assert.equal(detectImageType('application/pdf', null), null);
});

test('detectImageType: senza mime si usa l\'estensione, senza nulla = non valido', () => {
  assert.equal(detectImageType(undefined, 'IMG_1.JPEG'), 'image/jpeg');
  assert.equal(detectImageType(null, 'a.webp'), 'image/webp');
  assert.equal(detectImageType(null, 'a.heic'), null);
  assert.equal(detectImageType(null, null), null);
  assert.equal(detectImageType('', 'noext'), null);
});

test('planResize: riduce il lato lungo a 1600, mai ingrandisce', () => {
  assert.deepEqual(planResize(4000, 3000), { width: 1600 });
  assert.deepEqual(planResize(3000, 4000), { height: 1600 });
  assert.deepEqual(planResize(5000, 5000), { width: 1600 });
  assert.equal(planResize(1600, 900), null);
  assert.equal(planResize(800, 600), null);
  assert.equal(planResize(0, 0), null);
  assert.equal(planResize(Number.NaN, 100), null);
});

test('acceptEncoding: entro 1,5 MB si accetta; altrimenti ritenta; all\'ultimo tentativo il tetto è 3 MB', () => {
  assert.equal(acceptEncoding(TARGET_BYTES, false), 'accept');
  assert.equal(acceptEncoding(TARGET_BYTES + 1, false), 'retry');
  assert.equal(acceptEncoding(TARGET_BYTES + 1, true), 'accept');
  assert.equal(acceptEncoding(HARD_LIMIT_BYTES, true), 'accept');
  assert.equal(acceptEncoding(HARD_LIMIT_BYTES + 1, true), 'reject');
  assert.equal(acceptEncoding(0, true), 'reject');
});

test('photoPath: <uid>/<lounge>-<ms>.jpg, solo con id validi', () => {
  assert.equal(photoPath(UID, 'fco-5', 1700000000000), `${UID}/fco-5-1700000000000.jpg`);
  assert.equal(photoPath('abc', 'fco-5', 1), null);
  assert.equal(photoPath(UID, '../x', 1), null);
  assert.equal(photoPath(UID, 'fco-5', Number.NaN), null);
});

test('isOwnPhotoPath: solo dentro la propria cartella, senza risalite', () => {
  assert.equal(isOwnPhotoPath(`${UID}/fco-5-1.jpg`, UID), true);
  assert.equal(isOwnPhotoPath(`${UID}/../altro/x.jpg`, UID), false);
  assert.equal(isOwnPhotoPath('altro/x.jpg', UID), false);
  assert.equal(isOwnPhotoPath(`${UID}/`, UID), false);
});

test('mapPhoto e orderPhotos: le mie in attesa prima, poi le approvate più recenti', () => {
  const rows = [
    { id: 'a', path: `${UID}/a.jpg`, user_id: UID, approved: false, created_at: '2026-11-01T10:00:00Z' },
    { id: 'b', path: 'x/b.jpg', user_id: 'x', approved: true, created_at: '2026-11-03T10:00:00Z' },
    { id: 'c', path: 'y/c.jpg', user_id: 'y', approved: true, created_at: '2026-11-02T10:00:00Z' },
    { id: 'd', path: 'z/d.jpg', user_id: 'z', approved: false, created_at: '2026-11-04T10:00:00Z' },
  ];
  const mapped = rows.map((r) => mapPhoto(r, UID));
  assert.equal(mapped[0].mine, true);
  assert.equal(mapped[1].mine, false);
  // una riga non approvata di un altro non dovrebbe arrivare (RLS), ma se arriva non si mostra
  assert.deepEqual(orderPhotos(mapped).map((p) => p.id), ['a', 'b', 'c']);
});

test('photoErrorKey: codici fissi', () => {
  assert.equal(photoErrorKey('type'), 'photos.error.type');
  assert.equal(photoErrorKey('tooLarge'), 'photos.error.tooLarge');
  assert.equal(photoErrorKey('denied'), 'photos.error.denied');
  assert.equal(photoErrorKey('network'), 'checkin.error.network');
  assert.equal(photoErrorKey('boh'), 'checkin.error.generic');
});

test('mapPhotoError: RLS e permessi → denied, 413 → tooLarge, rete, altro', () => {
  assert.equal(mapPhotoError({ code: '42501', message: 'new row violates row-level security policy' }), 'denied');
  assert.equal(mapPhotoError({ statusCode: '403', message: 'x' }), 'denied');
  assert.equal(mapPhotoError({ message: 'new row violates row-level security policy for table "objects"' }), 'denied');
  assert.equal(mapPhotoError({ status: 413 }), 'tooLarge');
  assert.equal(mapPhotoError({ message: 'Failed to fetch' }), 'network');
  assert.equal(mapPhotoError(new Error('type')), 'type');
  assert.equal(mapPhotoError(new Error('<html>server detail</html>')), 'generic');
  assert.equal(mapPhotoError(null), 'generic');
});
