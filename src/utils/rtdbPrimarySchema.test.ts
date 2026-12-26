import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIRESTORE_TO_RTDB_COLLECTION_SPECS,
  LEGACY_FIRESTORE_REMOVAL_CHECKLIST,
  RTDB_SCHOOL_MODULES,
  buildMigrationBackupEnvelope,
  buildRtdbModulePath,
  computeMigrationParityReport,
  enqueueOfflineRtdbOp,
  markOfflineOpFailed,
  sanitizeRtdbKey,
  sanitizeRtdbPayload,
  verifyMigrationBackupChecksum,
} from './rtdbPrimarySchema';

test('sanitizeRtdbKey removes forbidden Firebase RTDB path characters', () => {
  assert.equal(sanitizeRtdbKey('user.name#1$test[0]/foo'), 'user_name_1_test_0_foo');
  assert.equal(sanitizeRtdbKey('   ', 'fallback'), 'fallback');
});

test('sanitizeRtdbPayload removes undefined, converts Timestamp-like objects, and forbids Base64 in media_assets', () => {
  const out = sanitizeRtdbPayload<Record<string, unknown>>({
    name: 'Test School',
    empty: undefined,
    createdAt: { seconds: 1732500000, nanoseconds: 0 },
    dateObj: new Date('2026-01-01T00:00:00.000Z'),
    score: Number.NaN,
    nested: { a: 1, b: undefined },
    list: [1, undefined, 2],
  });
  assert.equal('empty' in out, false);
  assert.equal(out.createdAt, 1732500000000);
  assert.equal(out.dateObj, Date.parse('2026-01-01T00:00:00.000Z'));
  assert.equal(out.score, null);
  assert.deepEqual(out.list, [1, 2]);
  assert.deepEqual(out.nested, { a: 1 });

  assert.throws(() =>
    sanitizeRtdbPayload(
      { externalUrl: 'data:image/png;base64,iVBORw0KGgo=' },
      { forbidBase64: true }
    )
  );
});

test('buildRtdbModulePath maps root and school-scoped PSMS modules accurately', () => {
  assert.equal(buildRtdbModulePath('users', 'u1'), 'users/u1');
  assert.equal(buildRtdbModulePath('media_assets', 'asset_1'), 'media_assets/asset_1');
  assert.equal(buildRtdbModulePath('recycle_bin_accounts', 'rb_1'), 'recycle_bin_accounts/rb_1');
  assert.equal(buildRtdbModulePath('notifications', 'ntf_1'), 'notifications/ntf_1');
  assert.equal(buildRtdbModulePath('schools', 'SCH-1'), 'schools/SCH-1/profile');
  assert.equal(buildRtdbModulePath('fees', 'FEE-1', 'SCH-1'), 'schools/SCH-1/fees/FEE-1');
  assert.equal(buildRtdbModulePath('parents', 'PAR-1', 'SCH-1'), 'schools/SCH-1/parents/PAR-1');
  assert.equal(buildRtdbModulePath('enrollments', 'ENR-1', 'SCH-1'), 'schools/SCH-1/enrollments/ENR-1');
  assert.equal(
    buildRtdbModulePath('student_leave_requests', 'LVR-1', 'SCH-1'),
    'schools/SCH-1/leave_requests/LVR-1'
  );
  assert.equal(
    buildRtdbModulePath('guardian_messages', 'MSG-1', 'SCH-1'),
    'schools/SCH-1/guardian_messages/MSG-1'
  );
  assert.equal(buildRtdbModulePath('fees', 'FEE-1'), null);
  assert.ok(RTDB_SCHOOL_MODULES.includes('fees'));
  assert.ok(FIRESTORE_TO_RTDB_COLLECTION_SPECS.length >= 30);
  assert.ok(LEGACY_FIRESTORE_REMOVAL_CHECKLIST.every((item) => item.requiresApproval === true));
});

test('Backup envelope computes deterministic checksum and detects tampering', () => {
  const env = buildMigrationBackupEnvelope('firestore:test', {
    schools: [{ id: 'SCH-1', record: { schoolId: 'SCH-1', nameBn: 'প্রাথমিক বিদ্যালয়' } }],
    media_assets: [
      {
        id: 'asset_1',
        record: {
          assetId: 'asset_1',
          externalUrl: 'https://drive.google.com/file/d/1234567890abcdef/view',
        },
      },
    ],
  });
  assert.equal(env.totalRecords, 2);
  assert.equal(verifyMigrationBackupChecksum(env), true);
  const tampered = { ...env, data: { ...env.data, schools: [] } };
  assert.equal(verifyMigrationBackupChecksum(tampered), false);
});

test('computeMigrationParityReport detects matched, partial, and empty collections', () => {
  const report = computeMigrationParityReport(
    { schools: 2, students: 10, teachers: 3 },
    { schools: 2, students: 7, teachers: 3 }
  );
  assert.equal(report.totalSource, 15);
  assert.equal(report.totalMigrated, 12);
  assert.equal(report.allMatched, false);
  const stuRow = report.rows.find((r) => r.collection === 'students');
  assert.equal(stuRow?.status, 'partial');
});

test('Offline RTDB queue deduplicates identical paths and tracks retry failures', () => {
  let q = enqueueOfflineRtdbOp([], {
    opId: 'op1',
    path: '/schools/SCH-1/notices/N1',
    method: 'update',
    payload: { title: 'Old' },
  });
  q = enqueueOfflineRtdbOp(q, {
    opId: 'op2',
    path: 'schools/SCH-1/notices/N1',
    method: 'update',
    payload: { title: 'New' },
  });
  assert.equal(q.length, 1);
  assert.equal(q[0].opId, 'op2');
  q = markOfflineOpFailed(q, 'op2', 'network timeout');
  assert.equal(q[0].attempts, 1);
  assert.equal(q[0].lastError, 'network timeout');
});
