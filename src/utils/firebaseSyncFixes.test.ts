import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiUrl } from './deploymentConfig';
import { mergeFirebaseAndDbCallerIdentity, resolveAllowedCorsOrigin } from './serverSecurity';
import {
  buildFirestoreEnrollmentPayload,
  buildFirestoreInstitutionClassPayload,
  buildFirestoreInstitutionPayload,
  buildFirestoreInstitutionYearPayload,
  buildFirestoreNoticePayload,
} from './firebaseDataSync';
import {
  OFFLINE_SYNC_QUEUE_STORAGE_KEY,
  isTransientNetworkSyncError,
  loadOfflineSyncQueue,
  saveOfflineSyncQueue,
  type StorageLike,
} from './offlineSyncQueue';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('resolveApiUrl is idempotent for full https URLs and relative paths', () => {
  const direct = resolveApiUrl('/api/portal/register', 'https://example.run.app');
  assert.equal(direct, 'https://example.run.app/api/portal/register');
  const doubleWrapped = resolveApiUrl(direct, 'https://example.run.app');
  assert.equal(doubleWrapped, 'https://example.run.app/api/portal/register');
  assert.equal(resolveApiUrl('http://localhost:3000/api/health'), 'http://localhost:3000/api/health');
});

test('resolveAllowedCorsOrigin allows localhost, IPv6 loopback, Firebase Hosting, Cloud Run, and Capacitor', () => {
  assert.equal(resolveAllowedCorsOrigin('http://localhost:3000'), 'http://localhost:3000');
  assert.equal(resolveAllowedCorsOrigin('http://[::1]:3000'), 'http://[::1]:3000');
  assert.equal(resolveAllowedCorsOrigin('https://school-management-apk.web.app'), 'https://school-management-apk.web.app');
  assert.equal(resolveAllowedCorsOrigin('capacitor://localhost'), 'capacitor://localhost');
  assert.equal(resolveAllowedCorsOrigin('https://evil.example.com'), null);
});

test('mergeFirebaseAndDbCallerIdentity preserves teacher/guardian IDs even when Firestore role resolves', () => {
  const teacherMerged = mergeFirebaseAndDbCallerIdentity(
    { role: 'teacher', schoolId: 'global' },
    { role: 'teacher', schoolId: 'sch-101', teacherId: 'tch-99' }
  );
  assert.equal(teacherMerged.role, 'teacher');
  assert.equal(teacherMerged.schoolId, 'sch-101');
  assert.equal(teacherMerged.teacherId, 'tch-99');

  const guardianMerged = mergeFirebaseAndDbCallerIdentity(
    { role: 'guardian', parentId: 'par-1' },
    {
      role: 'guardian',
      schoolId: 'sch-101',
      parentId: 'par-1',
      guardianMobile: '01700000000',
      linkedStudentIds: ['stu-1', 'stu-2'],
    }
  );
  assert.equal(guardianMerged.role, 'guardian');
  assert.equal(guardianMerged.parentId, 'par-1');
  assert.deepEqual(guardianMerged.linkedStudentIds, ['stu-1', 'stu-2']);
  assert.equal(guardianMerged.schoolId, 'sch-101');

  const mismatchedGuard = mergeFirebaseAndDbCallerIdentity(
    { role: 'school_admin', schoolId: 'sch-101' },
    { role: 'teacher', schoolId: 'sch-999', teacherId: 'tch-wrong' }
  );
  assert.equal(mismatchedGuard.role, 'school_admin');
  assert.equal(mismatchedGuard.schoolId, 'sch-101');
  assert.equal(mismatchedGuard.teacherId, undefined);
});

test('buildFirestoreEnrollmentPayload preserves Other gender and valid enrollment fields', () => {
  const payload = buildFirestoreEnrollmentPayload(
    {
      id: 'enr-1',
      studentId: 'stu-1',
      schoolId: 'sch-1',
      academicYear: '2026',
      className: 'Class 4',
      section: 'A',
      roll: 3,
      gender: 'Other',
      status: 'active',
      admissionType: 'new',
      admittedByRole: 'school_admin',
      enrolledAt: '2026-01-10',
    },
    'uid-admin-1'
  );
  assert.equal(payload.gender, 'Other');
  assert.equal(payload.ownerUid, 'uid-admin-1');
});

test('buildFirestoreNoticePayload scopes school notices away from audience=all', () => {
  const schoolNotice = buildFirestoreNoticePayload(
    {
      id: 'not-100',
      titleBn: 'স্কুল ছুটি',
      titleEn: 'School Holiday',
      bodyBn: 'আগামীকাল ছুটি থাকবে',
      bodyEn: 'Closed tomorrow',
      category: 'general',
      audience: 'all',
      date: '2026-05-01',
      schoolId: 'sch-1',
      author: 'Head Teacher',
      noticeType: 'school',
      status: 'Published',
      isEmergency: true,
    },
    'uid-school-admin'
  );
  assert.equal(schoolNotice.audience, 'school');
  assert.equal(schoolNotice.priority, 'urgent');
  assert.equal(schoolNotice.isEmergency, true);
  assert.equal(schoolNotice.schoolId, 'sch-1');
});

test('institution hierarchy builders create deterministic IDs for batch sync', () => {
  const setup = {
    schoolId: 'sch-1',
    schoolName: 'Test Primary',
    schoolType: 'PRIMARY' as const,
    schoolTypeLocked: false,
    selectedClasses: ['Class 1', 'Class 2'],
    archivedClasses: [],
    classConfigs: {},
    academicYear: '2026',
    updatedAt: '2026-01-01',
  };
  const inst = buildFirestoreInstitutionPayload(setup, 'uid-1');
  const yr = buildFirestoreInstitutionYearPayload(inst.institutionId, '2026', 'uid-1', setup);
  const cls = buildFirestoreInstitutionClassPayload(inst.institutionId, yr.yearId, 'Class 1', 'uid-1');
  assert.equal(inst.institutionId, 'sch-1');
  assert.equal(yr.yearId, '2026');
  assert.equal(cls.institutionId, 'sch-1');
  assert.equal(cls.academicYear, '2026');
});

test('offlineSyncQueue persists, reloads, and clears cleanly without throwing', () => {
  const storage = createMemoryStorage();
  saveOfflineSyncQueue(
    [
      {
        id: 'q-1',
        collection: 'students',
        action: 'upsert',
        schoolId: 'sch-1',
        needsFirestoreSync: true,
        item: { id: 'stu-1', nameBn: 'রাফি' },
      },
    ],
    storage
  );
  assert.ok(storage.getItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY));
  const loaded = loadOfflineSyncQueue(storage);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].collection, 'students');
  assert.equal(loaded[0].needsFirestoreSync, true);

  saveOfflineSyncQueue([], storage);
  assert.equal(storage.getItem(OFFLINE_SYNC_QUEUE_STORAGE_KEY), null);
  assert.equal(loadOfflineSyncQueue(storage).length, 0);
});

test('isTransientNetworkSyncError distinguishes network errors from permission errors', () => {
  assert.equal(isTransientNetworkSyncError('NETWORK_ERROR', 'Failed to fetch'), true);
  assert.equal(isTransientNetworkSyncError('WRITE_FAILED', 'TypeError: Failed to fetch'), true);
  assert.equal(isTransientNetworkSyncError('PERMISSION_DENIED', 'Missing or insufficient permissions'), false);
  assert.equal(isTransientNetworkSyncError('VALIDATION_ERROR', 'Invalid field'), false);
});
