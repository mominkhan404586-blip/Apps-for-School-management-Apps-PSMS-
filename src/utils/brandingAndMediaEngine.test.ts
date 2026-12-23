import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLogoPromptDismissStorageKey,
  canUserEditOwnProfileMedia,
  canUserManageSchoolBranding,
  resolveReplaceableAssetId,
  resolveSchoolLogoUrl,
  shouldShowOptionalLogoSetupPrompt,
  validateImageFileCandidate,
} from './brandingAndMediaEngine';
import {
  buildFirestoreParentPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreTeacherPayload,
  validateStorageUploadCandidate,
} from './firebaseDataSync';

test('validateImageFileCandidate enforces JPG/PNG/WEBP format and per-kind size limits', () => {
  assert.equal(validateImageFileCandidate('image/jpeg', 120_000, 'profile_cover').valid, true);
  assert.equal(validateImageFileCandidate('image/png', 120_000, 'school_logo').valid, true);
  assert.equal(validateImageFileCandidate('image/webp', 120_000, 'profile_cover').valid, true);

  const gif = validateImageFileCandidate('image/gif', 100_000, 'profile_cover');
  assert.equal(gif.valid, false);
  assert.ok(gif.errorBn && gif.errorEn);

  const svg = validateImageFileCandidate('image/svg+xml', 5_000, 'school_logo');
  assert.equal(svg.valid, false);

  const empty = validateImageFileCandidate('image/png', 0, 'school_logo');
  assert.equal(empty.valid, false);

  const bigLogo = validateImageFileCandidate('image/png', 3 * 1024 * 1024 + 1, 'school_logo');
  assert.equal(bigLogo.valid, false);
  assert.match(bigLogo.errorEn ?? '', /3 MB/);

  const bigCover = validateImageFileCandidate('image/jpeg', 5 * 1024 * 1024 + 1, 'profile_cover');
  assert.equal(bigCover.valid, false);
  assert.match(bigCover.errorEn ?? '', /5 MB/);
});

test('resolveSchoolLogoUrl strictly isolates logos per schoolId with no fallback fake logo', () => {
  const schoolA = { id: 'sch-alpha', logoUrl: 'https://example.com/alpha.png' };
  const schoolB = { id: 'sch-beta', logoUrl: '   ' };

  assert.equal(resolveSchoolLogoUrl(schoolA, 'sch-alpha'), 'https://example.com/alpha.png');
  assert.equal(resolveSchoolLogoUrl(schoolA, 'sch-beta'), undefined);
  assert.equal(resolveSchoolLogoUrl(schoolB, 'sch-beta'), undefined);
  assert.equal(resolveSchoolLogoUrl(null, 'sch-alpha'), undefined);
});

test('canUserEditOwnProfileMedia enforces strict owner-only editing', () => {
  assert.equal(
    canUserEditOwnProfileMedia({ actorUid: 'uid-1', targetOwnerUid: 'uid-1' }),
    true
  );
  assert.equal(
    canUserEditOwnProfileMedia({ actorId: 'tch-10', targetId: 'tch-10' }),
    true
  );
  assert.equal(
    canUserEditOwnProfileMedia({
      actorUid: 'uid-admin',
      targetOwnerUid: 'uid-teacher',
      actorId: 'adm-1',
      targetId: 'tch-10',
    }),
    false
  );
});

test('canUserManageSchoolBranding allows central admin or owning school admin only', () => {
  assert.equal(
    canUserManageSchoolBranding({ actorRole: 'central_admin', targetSchoolId: 'sch-1' }),
    true
  );
  assert.equal(
    canUserManageSchoolBranding({
      actorRole: 'school_admin',
      actorSchoolId: 'sch-1',
      targetSchoolId: 'sch-1',
    }),
    true
  );
  assert.equal(
    canUserManageSchoolBranding({
      actorRole: 'school_admin',
      actorSchoolId: 'sch-1',
      targetSchoolId: 'sch-2',
    }),
    false
  );
  assert.equal(
    canUserManageSchoolBranding({
      actorRole: 'teacher',
      actorSchoolId: 'sch-1',
      targetSchoolId: 'sch-1',
    }),
    false
  );
  assert.equal(
    canUserManageSchoolBranding({
      actorRole: 'guardian',
      actorSchoolId: 'sch-1',
      targetSchoolId: 'sch-1',
    }),
    false
  );
});

test('shouldShowOptionalLogoSetupPrompt shows optional prompt only for school_admin without logo', () => {
  assert.equal(
    shouldShowOptionalLogoSetupPrompt({
      role: 'school_admin',
      school: { id: 'sch-1', logoUrl: undefined },
      dismissed: false,
    }),
    true
  );
  assert.equal(
    shouldShowOptionalLogoSetupPrompt({
      role: 'school_admin',
      school: { id: 'sch-1', logoUrl: undefined },
      dismissed: true,
    }),
    false
  );
  assert.equal(
    shouldShowOptionalLogoSetupPrompt({
      role: 'school_admin',
      school: { id: 'sch-1', logoUrl: 'https://example.com/logo.png' },
      dismissed: false,
    }),
    false
  );
  assert.equal(
    shouldShowOptionalLogoSetupPrompt({
      role: 'teacher',
      school: { id: 'sch-1', logoUrl: undefined },
      dismissed: false,
    }),
    false
  );
  assert.equal(
    buildLogoPromptDismissStorageKey('sch/01 test'),
    'psms_logo_prompt_dismissed_v1_sch_01_test'
  );
});

test('resolveReplaceableAssetId builds deterministic singleton IDs for clean replace/remove', () => {
  assert.equal(resolveReplaceableAssetId('profile_covers', 'usr-101'), 'profile_covers_usr-101');
  assert.equal(resolveReplaceableAssetId('school_logos', 'sch-202'), 'school_logos_sch-202');
  assert.equal(resolveReplaceableAssetId('school_covers', 'sch-202'), 'school_covers_sch-202');
});

test('firebaseDataSync supports profile_covers, school_logos, and logoUrl/coverImageUrl fields', () => {
  assert.equal(validateStorageUploadCandidate('image/png', 100_000, 'school_logos').valid, true);
  assert.equal(validateStorageUploadCandidate('image/jpeg', 4 * 1024 * 1024, 'school_logos').valid, false);
  assert.equal(validateStorageUploadCandidate('image/webp', 100_000, 'profile_covers').valid, true);
  assert.equal(validateStorageUploadCandidate('application/pdf', 10_000, 'school_logos').valid, false);

  const schoolPayload = buildFirestoreSchoolPayload(
    {
      id: 'sch-1',
      code: 'GPS-1',
      eiin: '100',
      nameBn: 'ক',
      nameEn: 'School A',
      schoolType: 'PRIMARY',
      mobile: '01700000000',
      email: 'a@b.com',
      cluster: '',
      division: '',
      district: '',
      upazila: '',
      union: '',
      village: '',
      fullAddress: '',
      addressSource: 'AUTOMATIC',
      headTeacher: 'HT',
      adminUsername: 'ht',
      studentCount: 0,
      teacherCount: 0,
      classRange: '1-5',
      approvedClasses: [],
      academicYear: '2026',
      status: 'active',
      registrationMethod: 'ONLINE',
      documents: [],
      verifiedDate: '',
      attendanceRate: 0,
      logoUrl: 'https://example.com/school-logo.png',
    },
    'uid-owner'
  );
  assert.equal(schoolPayload.logoUrl, 'https://example.com/school-logo.png');

  const teacherPayload = buildFirestoreTeacherPayload(
    {
      id: 'tch-1',
      teacherCode: 'T-1',
      schoolId: 'sch-1',
      schoolNameBn: 'ক',
      nameBn: 'শিক্ষক',
      nameEn: 'Teacher',
      designation: 'Assistant Teacher',
      qualification: 'BA',
      joiningDate: '2024-01-01',
      subjects: [],
      assignedClasses: [],
      mobile: '01700000000',
      status: 'active',
      performanceScore: 90,
      coverImageUrl: 'https://example.com/teacher-cover.jpg',
    },
    'uid-teacher'
  );
  assert.equal(teacherPayload.coverImageUrl, 'https://example.com/teacher-cover.jpg');

  const parentPayload = buildFirestoreParentPayload(
    {
      id: 'par-1',
      name: 'Parent',
      username: 'parent1',
      uniqueIdCode: 'PAR-1',
      mobile: '01700000000',
      gender: 'Female',
      password: '',
      linkedChildIds: [],
      verificationStatus: 'verified',
      createdAt: '2026-01-01',
      coverImageUrl: 'https://example.com/parent-cover.webp',
    },
    'uid-parent',
    'sch-1'
  );
  assert.equal(parentPayload.coverImageUrl, 'https://example.com/parent-cover.webp');
});
