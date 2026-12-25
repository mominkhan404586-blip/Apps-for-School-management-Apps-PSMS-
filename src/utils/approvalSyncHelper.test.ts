import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildScopedUserPatchForApproval,
  classifyRtdbSyncWarning,
  normalizeEmailLookupCandidates,
} from './approvalSyncHelper.ts';

test('school admin approving teacher only emits firestore-rules allowed keys', () => {
  const res = buildScopedUserPatchForApproval({
    actorRole: 'school_admin',
    isBootAdmin: false,
    targetUid: 'uid-teacher-1',
    email: 'teacher@example.com',
    displayName: 'Rahim Teacher',
    assignedRole: 'teacher',
    status: 'active',
    isActive: true,
    schoolId: 'SCH-101',
    teacherId: 'TCH-202',
    parentId: 'PAR-999',
  });

  assert.equal(res.mode, 'update_only');
  assert.deepEqual(Object.keys(res.fields).sort(), [
    'isActive',
    'role',
    'schoolId',
    'status',
    'teacherId',
  ]);
  assert.equal('uid' in res.fields, false);
  assert.equal('email' in res.fields, false);
  assert.equal('displayName' in res.fields, false);
  assert.equal('parentId' in res.fields, false);
});

test('school admin approving guardian only emits guardian allowed keys', () => {
  const res = buildScopedUserPatchForApproval({
    actorRole: 'school_admin',
    isBootAdmin: false,
    targetUid: 'uid-parent-1',
    email: 'parent@example.com',
    displayName: 'Karim Parent',
    assignedRole: 'guardian',
    status: 'active',
    isActive: true,
    schoolId: 'SCH-101',
    parentId: 'PAR-303',
  });

  assert.equal(res.mode, 'update_only');
  assert.deepEqual(Object.keys(res.fields).sort(), [
    'isActive',
    'parentId',
    'role',
    'schoolId',
    'status',
  ]);
});

test('central admin or boot admin gets full upsert patch', () => {
  const res = buildScopedUserPatchForApproval({
    actorRole: 'central_admin',
    isBootAdmin: true,
    targetUid: 'uid-sch-admin',
    email: 'head@example.com',
    displayName: 'Head Teacher',
    assignedRole: 'school_admin',
    status: 'active',
    isActive: true,
    schoolId: 'SCH-555',
  });

  assert.equal(res.mode, 'upsert');
  assert.equal(res.fields.uid, 'uid-sch-admin');
  assert.equal(res.fields.email, 'head@example.com');
  assert.equal(res.fields.displayName, 'Head Teacher');
  assert.equal(res.fields.role, 'school_admin');
  assert.equal(res.fields.schoolId, 'SCH-555');
});

test('normalizeEmailLookupCandidates handles lowercase and mixed case without duplicates', () => {
  assert.deepEqual(normalizeEmailLookupCandidates(''), []);
  assert.deepEqual(normalizeEmailLookupCandidates('abc@gmail.com'), ['abc@gmail.com']);
  assert.deepEqual(normalizeEmailLookupCandidates('Abc@Gmail.com'), [
    'abc@gmail.com',
    'Abc@Gmail.com',
  ]);
});

test('classifyRtdbSyncWarning distinguishes permission denied, timeout, and network', () => {
  assert.equal(
    classifyRtdbSyncWarning('PERMISSION_DENIED: Permission denied').code,
    'PERMISSION_DENIED'
  );
  assert.equal(classifyRtdbSyncWarning('RTDB_MIRROR_TIMEOUT').code, 'TIMEOUT');
  assert.equal(classifyRtdbSyncWarning('Network unavailable').code, 'NETWORK');
  assert.equal(classifyRtdbSyncWarning('Unknown error').code, 'WRITE_FAILED');
});
