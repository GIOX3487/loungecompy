/// <reference types="node" />
// Run: npm test  (node:test con type stripping nativo di Node ≥ 22.6)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAllowedSupabaseUrl } from './supabaseUrl.ts';

test('isAllowedSupabaseUrl: https qualunque host', () => {
  assert.equal(isAllowedSupabaseUrl('https://abc.supabase.co'), true);
  assert.equal(isAllowedSupabaseUrl('https://abc.supabase.co/'), true);
  assert.equal(isAllowedSupabaseUrl('HTTPS://abc.supabase.co'), true);
});

test('isAllowedSupabaseUrl: http solo per localhost e 127.0.0.1 esatti', () => {
  assert.equal(isAllowedSupabaseUrl('http://localhost:54321'), true);
  assert.equal(isAllowedSupabaseUrl('http://127.0.0.1:54321'), true);
  assert.equal(isAllowedSupabaseUrl('http://localhost'), true);
  assert.equal(isAllowedSupabaseUrl('http://localhost.evil.com'), false);
  assert.equal(isAllowedSupabaseUrl('http://localhost.evil.com:54321'), false);
  assert.equal(isAllowedSupabaseUrl('http://127.0.0.1.evil.com'), false);
  assert.equal(isAllowedSupabaseUrl('http://localhost@evil.com'), false);
  assert.equal(isAllowedSupabaseUrl('http://abc.supabase.co'), false);
});

test('isAllowedSupabaseUrl: segnaposto, vuoto e altri schemi -> false (nessun crash)', () => {
  assert.equal(isAllowedSupabaseUrl(''), false);
  assert.equal(isAllowedSupabaseUrl('INCOLLA_QUI_IL_URL'), false);
  assert.equal(isAllowedSupabaseUrl('https://'), false);
  assert.equal(isAllowedSupabaseUrl('ftp://abc.supabase.co'), false);
  assert.equal(isAllowedSupabaseUrl('javascript:alert(1)'), false);
});
