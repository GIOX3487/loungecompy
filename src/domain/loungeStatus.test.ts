/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLoungeOpen, loungeAccess } from './loungeStatus.ts';
import type { AccessRule } from './access.ts';

const free: AccessRule = {
  programId: 'priority-pass',
  programType: 'network',
  costEur: 0,
  includedVisitsPerYear: null,
  costAfterAllowanceEur: null,
  conditions: [],
  validFrom: null,
  validTo: null,
  sourceId: 's1',
  verifiedAt: '2026-11-17T00:00:00Z',
};
const direct: AccessRule = { ...free, programId: 'direct-XXX', programType: 'direct', costEur: 44 };
const wallet = { programIds: ['priority-pass'] };

test('lounge aperta: l\'esito è quello delle regole', () => {
  assert.equal(loungeAccess({ status: 'active', rules: [free] }, wallet, '2026-11-20').status, 'free');
  assert.equal(loungeAccess({ status: 'active', rules: [direct] }, { programIds: [] }, '2026-11-20').status, 'paid');
});

test('lounge chiusa o chiusa temporaneamente: sempre «non entri», anche con accesso gratuito e vendita diretta', () => {
  for (const status of ['closed', 'temp_closed'] as const) {
    for (const rules of [[free], [direct], [free, direct]]) {
      const r = loungeAccess({ status, rules }, wallet, '2026-11-20');
      assert.equal(r.status, 'none');
      assert.equal(r.costEur, null);
      assert.equal(r.price, null);
      assert.equal(r.rule, null);
    }
  }
});

test('isLoungeOpen', () => {
  assert.equal(isLoungeOpen({ status: 'active' }), true);
  assert.equal(isLoungeOpen({ status: 'closed' }), false);
  assert.equal(isLoungeOpen({ status: 'temp_closed' }), false);
});
