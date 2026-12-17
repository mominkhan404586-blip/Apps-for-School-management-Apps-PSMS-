import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GRACE_DELETION_DAYS,
  calculateGraceDaysRemaining,
  canLoginWithLifecycleStatus,
  computeGraceDeletionDates,
  evaluatePasswordStrength,
  evaluateSelfDeactivationOrDeletionGuard,
  parseDeviceLabelFromUserAgent,
  validatePersonalProfilePatch,
} from './accountLifecycleEngine';
import { BOOT_ADMIN_EMAIL } from './authGuard';

test('evaluatePasswordStrength distinguishes weak, fair, good, and strong passwords', () => {
  const weak = evaluatePasswordStrength('12345');
  assert.equal(weak.meetsMinimum, false);
  assert.equal(weak.score, 1);

  const fair = evaluatePasswordStrength('abcdef');
  assert.equal(fair.meetsMinimum, true);
  assert.equal(fair.isStrong, false);

  const strong = evaluatePasswordStrength('Psms@2026#Secure');
  assert.equal(strong.meetsMinimum, true);
  assert.equal(strong.isStrong, true);
  assert.equal(strong.score, 4);
});

test('validatePersonalProfilePatch rejects locked system fields and preserves allowed fields', () => {
  const res = validatePersonalProfilePatch('teacher', {
    displayName: 'রহিম উদ্দিন',
    fatherName: 'করিম উদ্দিন',
    motherName: 'রাহেলা বেগম',
    dob: '1988-05-14',
    gender: 'Male',
    phone: '01711223344',
    email: 'rahim@example.com',
    presentAddress: 'ঢাকা',
    permanentAddress: 'গাজীপুর',
    emergencyContact: '01811223344',
    // Attempt privilege escalation
    role: 'central_admin',
    uniqueIdCode: 'ADMIN-001',
    schoolId: 'SCH-HACK',
    status: 'active',
  });

  assert.equal(res.valid, true);
  assert.deepEqual(res.blockedLockedFieldsAttempted.sort(), ['role', 'schoolId', 'status', 'uniqueIdCode']);
  assert.equal(res.sanitized.displayName, 'রহিম উদ্দিন');
  assert.equal(res.sanitized.fatherName, 'করিম উদ্দিন');
  assert.equal('role' in res.sanitized, false);
  assert.equal('uniqueIdCode' in res.sanitized, false);
});

test('School Admin and Primary Super Admin lifecycle guards block unsafe self-deactivation/deletion', () => {
  // Primary Super Admin cannot self-delete permanently
  const superDel = evaluateSelfDeactivationOrDeletionGuard({
    action: 'request_permanent_deletion',
    role: 'central_admin',
    email: BOOT_ADMIN_EMAIL,
    isMainOwner: true,
    otherActiveSuperAdminsCount: 1,
  });
  assert.equal(superDel.allowed, false);
  assert.equal(superDel.reasonCode, 'PRIMARY_SUPER_ADMIN_PROTECTED');

  // Sole School Admin without handover replacement cannot self-deactivate
  const soleSchoolAdmin = evaluateSelfDeactivationOrDeletionGuard({
    action: 'temporarily_deactivate',
    role: 'school_admin',
    otherActiveSchoolAdminsCount: 0,
  });
  assert.equal(soleSchoolAdmin.allowed, false);
  assert.equal(soleSchoolAdmin.reasonCode, 'LAST_SCHOOL_ADMIN_REQUIRES_HANDOVER');

  // School Admin WITH replacement or co-admin IS allowed
  const handoverSchoolAdmin = evaluateSelfDeactivationOrDeletionGuard({
    action: 'temporarily_deactivate',
    role: 'school_admin',
    otherActiveSchoolAdminsCount: 0,
    replacementAdminEmail: 'next.head@school.edu.bd',
  });
  assert.equal(handoverSchoolAdmin.allowed, true);

  // Teacher / Parent are allowed with explicit school/child preservation guarantees
  const teacherGuard = evaluateSelfDeactivationOrDeletionGuard({
    action: 'request_permanent_deletion',
    role: 'teacher',
  });
  assert.equal(teacherGuard.allowed, true);
  assert.ok(teacherGuard.schoolDataPreservedSummaryEn.includes('intact'));
});

test('30-day deletion grace calculation and login gating behave accurately', () => {
  const now = '2026-12-01T00:00:00.000Z';
  const { deletionRequestedAt, deletionScheduledAt } = computeGraceDeletionDates(now, GRACE_DELETION_DAYS);
  assert.equal(deletionRequestedAt, '2026-12-01T00:00:00.000Z');
  assert.equal(calculateGraceDaysRemaining(deletionScheduledAt, now), 30);

  const deactivatedGate = canLoginWithLifecycleStatus('temporarily_deactivated');
  assert.equal(deactivatedGate.decision, 'reactivation_required');

  const pendingGate = canLoginWithLifecycleStatus('deletion_requested', deletionScheduledAt, '2026-12-11T00:00:00.000Z');
  assert.equal(pendingGate.decision, 'deletion_grace_pending');
  if (pendingGate.decision === 'deletion_grace_pending') {
    assert.equal(pendingGate.daysRemaining, 20);
  }

  const expiredGate = canLoginWithLifecycleStatus('pending_deletion', deletionScheduledAt, '2027-01-05T00:00:00.000Z');
  assert.equal(expiredGate.decision, 'permanently_deleted');

  const cancelledGate = canLoginWithLifecycleStatus('deletion_cancelled');
  assert.equal(cancelledGate.decision, 'allow');
});

test('parseDeviceLabelFromUserAgent identifies browser and OS cleanly', () => {
  const winChrome = parseDeviceLabelFromUserAgent(
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0 Safari/537.36'
  );
  assert.equal(winChrome.browser, 'Chrome');
  assert.equal(winChrome.os, 'Windows');
  assert.equal(winChrome.platform, 'Web Browser');

  const apk = parseDeviceLabelFromUserAgent('Mozilla/5.0 (Linux; Android 14) PSMS-Android-APK', 'Android App');
  assert.equal(apk.os, 'Android');
  assert.equal(apk.platform, 'Android App');
});

test('personal profile patch validation rejects invalid name, phone, email, and DOB', () => {
  const shortName = validatePersonalProfilePatch('guardian', { displayName: 'A' });
  assert.equal(shortName.valid, false);

  const badPhone = validatePersonalProfilePatch('guardian', {
    displayName: 'Karim Mia',
    phone: 'abc',
  });
  assert.equal(badPhone.valid, false);

  const badEmail = validatePersonalProfilePatch('guardian', {
    displayName: 'Karim Mia',
    email: 'not-an-email',
  });
  assert.equal(badEmail.valid, false);

  const badDob = validatePersonalProfilePatch('guardian', {
    displayName: 'Karim Mia',
    dob: '14-05-1990',
  });
  assert.equal(badDob.valid, false);
});

test('sole central_admin without another active super admin or succession email is blocked', () => {
  const blocked = evaluateSelfDeactivationOrDeletionGuard({
    action: 'temporarily_deactivate',
    role: 'central_admin',
    email: 'co-admin@example.com',
    otherActiveSuperAdminsCount: 0,
  });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.reasonCode, 'LAST_SUPER_ADMIN_REQUIRES_SUCCESSION');

  const withReplacement = evaluateSelfDeactivationOrDeletionGuard({
    action: 'request_permanent_deletion',
    role: 'school_admin',
    otherActiveSchoolAdminsCount: 0,
    replacementAdminEmail: 'delegate@school.edu.bd',
  });
  assert.equal(withReplacement.allowed, true);
  assert.equal(calculateGraceDaysRemaining('invalid-date'), 0);
});

test('validatePersonalProfilePatch preserves cropped data:image URLs up to 700KB while bounding external URLs', () => {
  const croppedAvatar = `data:image/webp;base64,${'A'.repeat(12000)}`;
  const okRes = validatePersonalProfilePatch('school_admin', {
    displayName: 'Headmaster Kamal',
    photoUrl: croppedAvatar,
  });
  assert.equal(okRes.valid, true);
  assert.equal(okRes.sanitized.photoUrl, croppedAvatar);

  const oversizedAvatar = `data:image/webp;base64,${'B'.repeat(705000)}`;
  const clampedData = validatePersonalProfilePatch('guardian', {
    displayName: 'Rahim Parent',
    photoUrl: oversizedAvatar,
  });
  assert.equal(clampedData.valid, true);
  assert.equal(clampedData.sanitized.photoUrl?.length, 700_000);

  const longHttp = `https://example.com/avatar/${'x'.repeat(2500)}.png`;
  const clampedHttp = validatePersonalProfilePatch('teacher', {
    displayName: 'Teacher Hasan',
    photoUrl: longHttp,
  });
  assert.equal(clampedHttp.valid, true);
  assert.equal(clampedHttp.sanitized.photoUrl?.length, 2048);
});
