import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  RTDB_DATABASE_URL,
  REALTIME_DATABASE_RULES_JSON,
  applyRealtimeUserToSession,
  buildRtdbEntityPath,
  normalizeRtdbUserRecord,
  validateRealtimeUserAccountUpdate,
} from './realtimeDatabaseSync';
import { shouldTriggerSyncCallback } from '../hooks/useSyncEffect';
import type { AuthenticatedSession } from './authGuard';

test('validateRealtimeUserAccountUpdate detects valid changes and produces accurate old-vs-new diffs', () => {
  const result = validateRealtimeUserAccountUpdate(
    {
      uid: 'uid-101',
      displayName: 'Momin Khan',
      email: 'mominkhan404586@gmail.com',
      phone: '01711000000',
      role: 'central_admin',
      status: 'active',
    },
    {
      displayName: 'Mominul Islam Khan',
      email: 'mominkhan404586@gmail.com',
      phone: '01812345678',
      role: 'central_admin',
      status: 'active',
    }
  );

  assert.equal(result.valid, true);
  assert.equal(result.invalidCount, 0);
  assert.equal(result.validCount, 5);
  assert.equal(result.changedCount, 2);

  const nameDiff = result.fieldDiffs.find((d) => d.field === 'displayName');
  assert.equal(nameDiff?.changed, true);
  assert.equal(nameDiff?.valid, true);
  assert.equal(nameDiff?.oldValue, 'Momin Khan');
  assert.equal(nameDiff?.newValue, 'Mominul Islam Khan');
});

test('validateRealtimeUserAccountUpdate highlights exact invalid fields vs valid fields', () => {
  const result = validateRealtimeUserAccountUpdate(
    {
      uid: 'uid-202',
      displayName: 'Rahim Teacher',
      email: 'rahim@school.edu.bd',
      phone: '01711223344',
      role: 'teacher',
      status: 'active',
    },
    {
      displayName: 'A',
      email: 'invalid-email',
      phone: '123',
      role: 'super_hacker' as never,
      status: 'unknown' as never,
    }
  );

  assert.equal(result.valid, false);
  assert.equal(result.invalidCount, 5);
  assert.ok(result.errors.displayName);
  assert.ok(result.errors.email);
  assert.ok(result.errors.phone);
  assert.ok(result.errors.role);
  assert.ok(result.errors.status);
});

test('applyRealtimeUserToSession auto-updates authenticatedSession on profile & phone changes and blocks suspended accounts', () => {
  const baseSession: AuthenticatedSession = {
    uid: 'uid-teacher-1',
    role: 'teacher',
    displayName: 'Old Name',
    email: 'old@school.edu.bd',
    phone: '01711000000',
    provider: 'firebase_email',
    schoolId: 'SCH-1',
    teacherId: 'TCH-1',
    signedInAtIso: '2026-11-25T00:00:00.000Z',
  };

  const noChange = applyRealtimeUserToSession(baseSession, {
    uid: 'uid-teacher-1',
    displayName: 'Old Name',
    email: 'old@school.edu.bd',
    phone: '01711000000',
    role: 'teacher',
    status: 'active',
    schoolId: 'SCH-1',
    teacherId: 'TCH-1',
    updatedAt: 1732500000000,
  });
  assert.equal(noChange.changed, false);
  assert.equal(noChange.suspended, false);

  const phoneOnlyUpdate = applyRealtimeUserToSession(baseSession, {
    uid: 'uid-teacher-1',
    displayName: 'Old Name',
    email: 'old@school.edu.bd',
    phone: '01888776655',
    role: 'teacher',
    status: 'active',
    schoolId: 'SCH-1',
    teacherId: 'TCH-1',
    updatedAt: 1732500001000,
  });
  assert.equal(phoneOnlyUpdate.changed, true);
  assert.equal(phoneOnlyUpdate.nextSession?.phone, '01888776655');

  const updated = applyRealtimeUserToSession(baseSession, {
    uid: 'uid-teacher-1',
    displayName: 'New Teacher Name',
    email: 'new@school.edu.bd',
    role: 'school_admin',
    status: 'active',
    schoolId: 'SCH-2',
    teacherId: 'TCH-1',
    updatedAt: 1732500005000,
  });
  assert.equal(updated.changed, true);
  assert.equal(updated.suspended, false);
  assert.equal(updated.nextSession?.displayName, 'New Teacher Name');
  assert.equal(updated.nextSession?.email, 'new@school.edu.bd');
  assert.equal(updated.nextSession?.role, 'school_admin');
  assert.equal(updated.nextSession?.schoolId, 'SCH-2');

  const suspended = applyRealtimeUserToSession(baseSession, {
    uid: 'uid-teacher-1',
    displayName: 'Old Name',
    email: 'old@school.edu.bd',
    role: 'teacher',
    status: 'suspended',
    updatedAt: 1732500009000,
  });
  assert.equal(suspended.changed, true);
  assert.equal(suspended.suspended, true);
  assert.equal(suspended.nextSession, null);
});

test('shouldTriggerSyncCallback fires only when syncTick advances past 0', () => {
  assert.equal(shouldTriggerSyncCallback(0, 0), false);
  assert.equal(shouldTriggerSyncCallback(0, 1), true);
  assert.equal(shouldTriggerSyncCallback(1, 1), false);
  assert.equal(shouldTriggerSyncCallback(1, 2), true);
});

test('normalizeRtdbUserRecord safely normalizes valid records and rejects invalid payloads', () => {
  assert.equal(normalizeRtdbUserRecord('u1', null), null);
  const normalized = normalizeRtdbUserRecord('u1', {
    displayName: '  Karim Ahmed  ',
    email: 'karim@example.com',
    phone: '01912345678',
    role: 'school_admin',
    status: 'active',
    schoolId: 'SCH-1042',
    updatedAt: 1732500000000,
  });
  assert.equal(normalized?.uid, 'u1');
  assert.equal(normalized?.displayName, 'Karim Ahmed');
  assert.equal(normalized?.schoolId, 'SCH-1042');
});

test('database.rules.json defines role-based & school/profile-ID scoped permissions across admins, teachers, students, and guardians', () => {
  const parsedFromExport = JSON.parse(REALTIME_DATABASE_RULES_JSON);
  const filePath = path.resolve(process.cwd(), 'database.rules.json');
  const rawFile = fs.readFileSync(filePath, 'utf8');
  const parsedFromFile = JSON.parse(rawFile);

  assert.deepEqual(parsedFromFile, parsedFromExport);
  assert.ok(
    Buffer.byteLength(REALTIME_DATABASE_RULES_JSON, 'utf8') < 131072,
    'database.rules.json compact rules must stay under 128KB (half of Firebase RTDB 256KB cap)'
  );
  assert.equal(parsedFromFile.rules['.read'], false);
  assert.equal(parsedFromFile.rules['.write'], false);
  assert.equal(/"\.read"\s*:\s*true|"\.write"\s*:\s*true/.test(rawFile), false);
  assert.ok(String(parsedFromFile.rules.users.$uid['.write']).includes('mominkhan404586@gmail.com'));
  assert.ok(String(parsedFromFile.rules.users.$uid['.write']).includes('linkedStudentIds'));
  assert.ok(String(parsedFromFile.rules.users.$uid['.write']).includes("data.child('isActive')"));
  assert.ok(parsedFromFile.rules.applications.$appId);
  assert.ok(String(parsedFromFile.rules.applications.$appId['.write']).includes("!newData.exists()"));
  assert.ok(parsedFromFile.rules.activity_logs.$logId);
  assert.ok(String(parsedFromFile.rules.activity_logs.$logId['.write']).includes('!data.exists()'));
  assert.ok(parsedFromFile.rules.media_assets.$assetId);
  assert.ok(String(parsedFromFile.rules.media_assets.$assetId['.validate']).includes('https'));
  assert.ok(Array.isArray(parsedFromFile.rules.media_assets['.indexOn']));
  assert.ok(parsedFromFile.rules.notifications.$notifId);
  assert.ok(parsedFromFile.rules.user_lifecycle.$uid);
  assert.ok(parsedFromFile.rules.recycle_bin_accounts);
  assert.ok(parsedFromFile.rules.security_sessions.$uid);
  assert.ok(parsedFromFile.rules.app_settings);
  assert.ok(parsedFromFile.rules.migration_meta);
  assert.ok(parsedFromFile.rules.locations_meta);
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.teachers['.read']).includes("role').val()=='teacher'"));
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.teachers.$teacherId['.write']).includes('teacherId'));
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.students.$studentId['.read']).includes('linkedStudentIds'));
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.students.$studentId['.read']).includes('guardian'));
  assert.ok(parsedFromFile.rules.schools.$schoolId.parents);
  assert.ok(parsedFromFile.rules.schools.$schoolId.enrollments);
  assert.ok(parsedFromFile.rules.schools.$schoolId.academic_years);
  assert.ok(parsedFromFile.rules.schools.$schoolId.teacher_assignments);
  assert.ok(parsedFromFile.rules.schools.$schoolId.exam_routines);
  assert.ok(parsedFromFile.rules.schools.$schoolId.fees);
  assert.ok(parsedFromFile.rules.schools.$schoolId.result_versions);
  assert.ok(parsedFromFile.rules.schools.$schoolId.document_applications);
  assert.ok(parsedFromFile.rules.schools.$schoolId.document_settings);
  assert.ok(parsedFromFile.rules.schools.$schoolId.leave_requests);
  assert.ok(parsedFromFile.rules.schools.$schoolId.guardian_messages);
  assert.ok(parsedFromFile.rules.schools.$schoolId.benefit_programs);
  assert.ok(parsedFromFile.rules.schools.$schoolId.beneficiaries);
  assert.ok(parsedFromFile.rules.schools.$schoolId.benefit_distributions);
  assert.ok(parsedFromFile.rules.schools.$schoolId.school_config);
  assert.ok(parsedFromFile.rules.schools.$schoolId.classes.$classId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.subjects.$subjectId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.routines.$routineId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.lessons.$lessonId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.exams.$examId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.result_publications.$publicationId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.certificates.$docId);
  assert.ok(parsedFromFile.rules.schools.$schoolId.activity_logs.$logId);
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.certificates.$docId['.read']).includes('linkedStudentIds'));
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.activity_logs.$logId['.write']).includes('!data.exists()'));
  assert.ok(Array.isArray(parsedFromFile.rules.schools.$schoolId.attendance['.indexOn']));
  assert.ok(Array.isArray(parsedFromFile.rules.schools.$schoolId.notices['.indexOn']));
  assert.ok(Array.isArray(parsedFromFile.rules.schools.$schoolId.results['.indexOn']));
  assert.ok(String(parsedFromFile.rules.schools.$schoolId.results.$recordId['.read']).includes("data.child('published').val()==true"));
  assert.equal(parsedFromFile.rules.account_snapshots.$uid.$other['.validate'], false);
  assert.equal(parsedFromFile.rules.user_change_logs.$uid.$logId.$other['.validate'], false);
  assert.equal(parsedFromFile.rules.rtdb_sync_tests.$uid.$other['.validate'], false);
  assert.equal(parsedFromFile.rules.presence.$uid.$other['.validate'], false);
  assert.ok(parsedFromFile.rules.account_snapshots.$uid);
  assert.ok(parsedFromFile.rules.user_change_logs.$uid.$logId);
  assert.ok(parsedFromFile.rules.rtdb_sync_tests.$uid);
  assert.ok(parsedFromFile.rules.presence.$uid);
  assert.equal(
    RTDB_DATABASE_URL,
    'https://school-management-apk-default-rtdb.asia-southeast1.firebasedatabase.app'
  );
});

test('buildRtdbEntityPath maps every Firestore school/user/application collection cleanly', () => {
  assert.equal(buildRtdbEntityPath('users', 'u1'), 'users/u1');
  assert.equal(buildRtdbEntityPath('applications', 'APP-1'), 'applications/APP-1');
  assert.equal(buildRtdbEntityPath('activityLogs', 'LOG-1'), 'activity_logs/LOG-1');
  assert.equal(buildRtdbEntityPath('schools', 'SCH-1', 'SCH-1'), 'schools/SCH-1/profile');
  assert.equal(buildRtdbEntityPath('teachers', 'TCH-1', 'SCH-1'), 'schools/SCH-1/teachers/TCH-1');
  assert.equal(buildRtdbEntityPath('students', 'STU-1', 'SCH-1'), 'schools/SCH-1/students/STU-1');
  assert.equal(buildRtdbEntityPath('classes', 'CLS-1', 'SCH-1'), 'schools/SCH-1/classes/CLS-1');
  assert.equal(buildRtdbEntityPath('subjects', 'SUB-1', 'SCH-1'), 'schools/SCH-1/subjects/SUB-1');
  assert.equal(buildRtdbEntityPath('routines', 'RTN-1', 'SCH-1'), 'schools/SCH-1/routines/RTN-1');
  assert.equal(buildRtdbEntityPath('lessons', 'LSN-1', 'SCH-1'), 'schools/SCH-1/lessons/LSN-1');
  assert.equal(buildRtdbEntityPath('exams', 'EXM-1', 'SCH-1'), 'schools/SCH-1/exams/EXM-1');
  assert.equal(buildRtdbEntityPath('exam_routines', 'EXR-1', 'SCH-1'), 'schools/SCH-1/exams/EXR-1');
  assert.equal(buildRtdbEntityPath('attendance', 'ATT-1', 'SCH-1'), 'schools/SCH-1/attendance/ATT-1');
  assert.equal(buildRtdbEntityPath('results', 'RES-1', 'SCH-1'), 'schools/SCH-1/results/RES-1');
  assert.equal(
    buildRtdbEntityPath('result_publications', 'PUB-1', 'SCH-1'),
    'schools/SCH-1/result_publications/PUB-1'
  );
  assert.equal(buildRtdbEntityPath('notices', 'NTC-1', 'SCH-1'), 'schools/SCH-1/notices/NTC-1');
  assert.equal(
    buildRtdbEntityPath('issuedDocuments', 'DOC-1', 'SCH-1'),
    'schools/SCH-1/certificates/DOC-1'
  );
  assert.equal(buildRtdbEntityPath('classes', 'CLS-1'), null);
  assert.equal(buildRtdbEntityPath('unknown_col', 'X-1', 'SCH-1'), null);
});
