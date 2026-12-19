import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildOfflineBackupEnvelope,
  computeRetryDelayMs,
  countQueueStatuses,
  detectRecordConflict,
  filterQueueByScope,
  formatBytesCompact,
  generateOperationId,
  isOperationEligibleForRetry,
  redactSensitiveBackupFields,
  resolveSchoolScopeKey,
  validateOfflineBackupEnvelope,
} from './offlineFirstEngine';
import { sanitizeSerializedQueuedMutation } from './offlineSyncQueue';

test('resolveSchoolScopeKey isolates schools, teachers, guardians and central admin', () => {
  assert.equal(resolveSchoolScopeKey('central_admin', 'DEMO2026', 'u1'), 'central_admin');
  assert.equal(resolveSchoolScopeKey('school_admin', 'DEMO2026', 'u1'), 'school:DEMO2026');
  assert.equal(resolveSchoolScopeKey('school_admin', 'OTHER2026', 'u2'), 'school:OTHER2026');
  assert.equal(
    resolveSchoolScopeKey('teacher', 'DEMO2026', 'tch-1'),
    'teacher:DEMO2026:tch-1'
  );
  assert.equal(
    resolveSchoolScopeKey('guardian', 'DEMO2026', 'par-1'),
    'guardian:DEMO2026:par-1'
  );
  assert.notEqual(
    resolveSchoolScopeKey('school_admin', 'DEMO2026'),
    resolveSchoolScopeKey('school_admin', 'OTHER2026')
  );
});

test('generateOperationId creates unique non-empty ids', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i += 1) {
    const id = generateOperationId();
    assert.ok(id.startsWith('op-'));
    assert.equal(seen.has(id), false);
    seen.add(id);
  }
});

test('computeRetryDelayMs uses bounded exponential backoff', () => {
  assert.equal(computeRetryDelayMs(0), 2000);
  assert.equal(computeRetryDelayMs(1), 4000);
  assert.equal(computeRetryDelayMs(2), 8000);
  assert.equal(computeRetryDelayMs(3), 16000);
  assert.equal(computeRetryDelayMs(4), 30000);
  assert.equal(computeRetryDelayMs(10), 30000);
});

test('isOperationEligibleForRetry skips conflict/synced and respects backoff unless forced', () => {
  const now = 1_000_000;
  assert.equal(
    isOperationEligibleForRetry(
      { id: '1', collection: 'students', action: 'upsert', status: 'conflict' },
      now,
      true
    ),
    false
  );
  assert.equal(
    isOperationEligibleForRetry(
      { id: '2', collection: 'students', action: 'upsert', status: 'synced' },
      now,
      true
    ),
    false
  );
  assert.equal(
    isOperationEligibleForRetry(
      { id: '3', collection: 'students', action: 'upsert', status: 'failed', nextRetryAtMs: now + 5000 },
      now,
      false
    ),
    false
  );
  assert.equal(
    isOperationEligibleForRetry(
      { id: '3', collection: 'students', action: 'upsert', status: 'failed', nextRetryAtMs: now + 5000 },
      now,
      true
    ),
    true
  );
});

test('filterQueueByScope and countQueueStatuses isolate tenant queues accurately', () => {
  const queue = [
    { id: 'a', collection: 'students', action: 'upsert' as const, schoolScopeKey: 'school:DEMO2026', status: 'pending' as const },
    { id: 'b', collection: 'fees', action: 'upsert' as const, schoolScopeKey: 'school:OTHER2026', status: 'failed' as const },
    { id: 'c', collection: 'exams', action: 'upsert' as const, schoolScopeKey: 'school:DEMO2026', status: 'conflict' as const },
  ];
  const demoOnly = filterQueueByScope(queue, 'school:DEMO2026', 'school_admin');
  assert.equal(demoOnly.length, 2);
  const counts = countQueueStatuses(demoOnly);
  assert.deepEqual(counts, { total: 2, pending: 1, syncing: 0, failed: 0, conflict: 1 });
  assert.equal(filterQueueByScope(queue, 'central_admin', 'central_admin').length, 3);
});

test('detectRecordConflict flags newer server modification with differing fields', () => {
  const conflict = detectRecordConflict(
    { id: 'stu-1', nameEn: 'Local Name', updatedAt: '2026-12-19T10:00:00.000Z' },
    { id: 'stu-1', nameEn: 'Cloud Name', updatedAt: '2026-12-19T10:05:00.000Z' },
    '2026-12-19T09:59:00.000Z'
  );
  assert.equal(conflict.hasConflict, true);
  assert.deepEqual(conflict.changedFields, ['nameEn']);

  const noConflict = detectRecordConflict(
    { id: 'stu-1', nameEn: 'Same Name', updatedAt: '2026-12-19T10:00:00.000Z' },
    { id: 'stu-1', nameEn: 'Same Name', updatedAt: '2026-12-19T10:05:00.000Z' },
    '2026-12-19T09:59:00.000Z'
  );
  assert.equal(noConflict.hasConflict, false);
});

test('redactSensitiveBackupFields removes passwords and tokens recursively', () => {
  const clean = redactSensitiveBackupFields({
    name: 'Demo',
    password: 'secret',
    loginPassword: 'secret',
    nested: { portalToken: 'tok', safe: 42 },
  });
  assert.deepEqual(clean, { name: 'Demo', nested: { safe: 42 } });
});

test('offline backup envelope validates school scope and blocks cross-school restore', () => {
  const envelope = buildOfflineBackupEnvelope({
    schoolScopeKey: 'school:DEMO2026',
    schoolId: 'DEMO2026',
    state: { version: 3, students: [], schools: [{ id: 'DEMO2026', loginPassword: 'pw' } as never] },
    pendingQueue: [
      { id: 'q1', operationId: 'op-1', collection: 'students', action: 'upsert', schoolScopeKey: 'school:DEMO2026', status: 'pending' },
      { id: 'q2', operationId: 'op-2', collection: 'students', action: 'upsert', schoolScopeKey: 'school:OTHER2026', status: 'pending' },
    ],
  });
  assert.equal(envelope.pendingOperationsCount, 1);
  assert.equal((envelope.state.schools?.[0] as unknown as Record<string, unknown>).loginPassword, undefined);

  const okRes = validateOfflineBackupEnvelope(envelope, 'school:DEMO2026');
  assert.equal(okRes.ok, true);

  const crossRes = validateOfflineBackupEnvelope(envelope, 'school:OTHER2026');
  assert.equal(crossRes.ok, false);
});

test('sanitizeSerializedQueuedMutation preserves offline-first tracking fields', () => {
  const sanitized = sanitizeSerializedQueuedMutation({
    id: 'q-1',
    operationId: 'op-123',
    collection: 'students',
    action: 'upsert',
    schoolId: 'DEMO2026',
    schoolScopeKey: 'school:DEMO2026',
    status: 'failed',
    attempts: 2,
    nextRetryAtMs: 5555,
    lastError: 'timeout',
    baseUpdatedAt: '2026-12-19T10:00:00.000Z',
  });
  assert.ok(sanitized);
  assert.equal(sanitized?.operationId, 'op-123');
  assert.equal(sanitized?.schoolScopeKey, 'school:DEMO2026');
  assert.equal(sanitized?.status, 'failed');
  assert.equal(sanitized?.attempts, 2);
});

test('formatBytesCompact formats bytes cleanly', () => {
  assert.equal(formatBytesCompact(0), '0 B');
  assert.equal(formatBytesCompact(512), '512 B');
  assert.equal(formatBytesCompact(2048), '2.0 KB');
  assert.equal(formatBytesCompact(2 * 1024 * 1024), '2.00 MB');
});
