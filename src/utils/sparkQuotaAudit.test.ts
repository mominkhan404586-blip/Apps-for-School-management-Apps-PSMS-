import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRESTORE_SPARK_LISTENER_BUDGETS,
  SPARK_FREE_DAILY_READ_LIMIT,
  estimateSparkReadsForRole,
} from './sparkQuotaAudit';

test('all Firestore Spark listener caps stay conservative and <= 300 docs per collection', () => {
  for (const spec of FIRESTORE_SPARK_LISTENER_BUDGETS) {
    assert.ok(spec.maxLimit > 0 && spec.maxLimit <= 300, `${spec.collection} limit ${spec.maxLimit} exceeds 300`);
  }
});

test('guardian role skips internal staff-only collections and supports well over 100 typical opens/day on Spark Free', () => {
  const guardian = estimateSparkReadsForRole('guardian');
  const staff = estimateSparkReadsForRole('staff');

  assert.ok(guardian.activeListenerCount < staff.activeListenerCount);
  assert.ok(guardian.typicalReadsPerOpen < staff.typicalReadsPerOpen);
  assert.ok(guardian.typicalDailyOpensWithinFreeTier >= 200);
  assert.ok(staff.typicalDailyOpensWithinFreeTier >= 50);
  assert.equal(SPARK_FREE_DAILY_READ_LIMIT, 50_000);
});
