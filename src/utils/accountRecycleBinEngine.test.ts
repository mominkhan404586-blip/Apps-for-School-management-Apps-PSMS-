import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOT_SUPER_ADMIN_EMAIL,
  buildRecycledAccountRecord,
  buildUnifiedAccountDirectory,
  canActorManageAccount,
  filterRecycledAccountsForActor,
  isProtectedMainOwnerAccount,
  validateRestoreCandidate,
} from './accountRecycleBinEngine.ts';

test('canActorManageAccount protects Main Owner and self from suspension/deletion', () => {
  const mainOwner = {
    actorRole: 'central_admin' as const,
    actorId: 'adm-main',
    actorEmail: BOOT_SUPER_ADMIN_EMAIL,
    actorIsMainOwner: true,
  };

  assert.equal(
    canActorManageAccount(mainOwner, {
      targetRole: 'admin',
      targetId: 'adm-main',
      targetEmail: BOOT_SUPER_ADMIN_EMAIL,
      targetIsMainOwner: true,
    }).allowed,
    false
  );

  assert.equal(
    canActorManageAccount(
      {
        actorRole: 'school_admin',
        actorId: 'sch-1',
        actorSchoolId: 'sch-1',
      },
      {
        targetRole: 'admin',
        targetId: 'adm-2',
        targetEmail: 'sub@example.com',
      }
    ).reasonCode,
    'SCHOOL_ADMIN_CANNOT_MANAGE_ADMIN'
  );

  assert.equal(
    canActorManageAccount(
      {
        actorRole: 'school_admin',
        actorId: 'sch-1',
        actorSchoolId: 'sch-1',
      },
      {
        targetRole: 'teacher',
        targetId: 't-other',
        targetSchoolId: 'sch-2',
      }
    ).reasonCode,
    'CROSS_SCHOOL_DENIED'
  );

  assert.equal(
    canActorManageAccount(
      {
        actorRole: 'school_admin',
        actorId: 'sch-1',
        actorSchoolId: 'sch-1',
      },
      {
        targetRole: 'teacher',
        targetId: 't-own',
        targetSchoolId: 'sch-1',
      }
    ).allowed,
    true
  );

  assert.equal(
    isProtectedMainOwnerAccount({ email: BOOT_SUPER_ADMIN_EMAIL }),
    true
  );
});

test('subordinate central admin cannot delete other admins but can manage teachers/parents', () => {
  const subAdmin = {
    actorRole: 'central_admin' as const,
    actorId: 'adm-sub',
    actorEmail: 'reviewer@example.com',
    actorIsMainOwner: false,
  };

  assert.equal(
    canActorManageAccount(subAdmin, {
      targetRole: 'admin',
      targetId: 'adm-sub-2',
      targetEmail: 'other@example.com',
    }).reasonCode,
    'SUB_ADMIN_CANNOT_MANAGE_ADMIN'
  );

  assert.equal(
    canActorManageAccount(subAdmin, {
      targetRole: 'parent',
      targetId: 'par-1',
      targetSchoolId: 'sch-1',
    }).allowed,
    true
  );
});

test('buildRecycledAccountRecord preserves lossless snapshot and filters by actor school', () => {
  const rec1 = buildRecycledAccountRecord({
    accountId: 't-101',
    uid: 'uid-t-101',
    name: 'রহিম স্যার',
    email: 'rahim@school.edu.bd',
    role: 'teacher',
    schoolId: 'sch-1',
    schoolName: 'আদর্শ প্রাথমিক বিদ্যালয়',
    photoUrl: 'https://res.cloudinary.com/demo/image/upload/teacher.jpg',
    previousStatus: 'active',
    deletedByUid: 'adm-1',
    deletedByName: 'Super Admin',
    deletedByRole: 'central_admin',
    deletionReason: 'Transferred out',
    snapshot: { id: 't-101', nameBn: 'রহিম স্যার', schoolId: 'sch-1', photoUrl: 'https://res.cloudinary.com/demo/image/upload/teacher.jpg' },
    nowIso: '2026-12-26T08:00:00.000Z',
  });

  const rec2 = buildRecycledAccountRecord({
    accountId: 'adm-sub',
    name: 'Sub Admin',
    role: 'admin',
    schoolId: 'CENTRAL',
    previousStatus: 'active',
    deletedByUid: 'adm-1',
    deletedByName: 'Super Admin',
    deletedByRole: 'central_admin',
    deletionReason: 'Audit cleanup',
    snapshot: { id: 'adm-sub', name: 'Sub Admin' },
    nowIso: '2026-12-26T09:00:00.000Z',
  });

  const rec3 = buildRecycledAccountRecord({
    accountId: 'par-202',
    name: 'মিনা বেগম',
    role: 'parent',
    schoolId: 'sch-2',
    previousStatus: 'active',
    deletedByUid: 'adm-1',
    deletedByName: 'Super Admin',
    deletedByRole: 'central_admin',
    deletionReason: 'Duplicate account',
    snapshot: { id: 'par-202', name: 'মিনা বেগম', schoolId: 'sch-2' },
    nowIso: '2026-12-26T07:00:00.000Z',
  });

  assert.equal(rec1.authSyncStatus, 'pending_cloud_function');
  assert.equal(rec1.photoUrl, 'https://res.cloudinary.com/demo/image/upload/teacher.jpg');

  const school1View = filterRecycledAccountsForActor([rec1, rec2, rec3], {
    actorRole: 'school_admin',
    actorSchoolId: 'sch-1',
  });
  assert.deepEqual(
    school1View.map((r) => r.accountId),
    ['t-101']
  );

  const centralView = filterRecycledAccountsForActor([rec1, rec2, rec3], {
    actorRole: 'central_admin',
  });
  assert.deepEqual(
    centralView.map((r) => r.accountId),
    ['adm-sub', 't-101', 'par-202']
  );

  // Restore validation rejects duplicates
  assert.equal(validateRestoreCandidate(rec1, new Set(['t-101'])).ok, false);
  assert.equal(validateRestoreCandidate(rec1, new Set(['t-999'])).ok, true);
});

test('buildUnifiedAccountDirectory respects school isolation and marks owner locked', () => {
  const dir = buildUnifiedAccountDirectory({
    admins: [
      {
        id: 'adm-main',
        name: 'Main Owner',
        username: 'owner',
        email: BOOT_SUPER_ADMIN_EMAIL,
        mobile: '01700000000',
        accessLevel: 'Super Central Admin',
        permissions: ['*'],
        status: 'active',
        twoFactorEnabled: true,
        isPrimaryOwner: true,
      } as never,
    ],
    teachers: [
      { id: 't-1', nameBn: 'শিক্ষক ১', schoolId: 'sch-1', status: 'active', designation: 'Assistant Teacher', mobile: '01711111111' } as never,
      { id: 't-2', nameBn: 'শিক্ষক ২', schoolId: 'sch-2', status: 'suspended', designation: 'Assistant Teacher', mobile: '01722222222' } as never,
    ],
    parents: [
      { id: 'p-1', name: 'অভিভাবক ১', schoolId: 'sch-1', verificationStatus: 'active', mobile: '01733333333' } as never,
    ],
    schools: [
      { id: 'sch-1', nameBn: 'স্কুল ১', nameEn: 'School 1', code: 'S1' } as never,
      { id: 'sch-2', nameBn: 'স্কুল ২', nameEn: 'School 2', code: 'S2' } as never,
    ],
    actor: {
      actorRole: 'school_admin',
      actorId: 'sa-1',
      actorSchoolId: 'sch-1',
    },
  });

  assert.deepEqual(
    dir.map((d) => d.accountId),
    ['t-1', 'p-1']
  );
  assert.equal(dir.every((d) => d.canManage), true);
});
