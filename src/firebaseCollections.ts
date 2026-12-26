import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentReference,
  type DocumentSnapshot,
  type QueryConstraint,
} from 'firebase/firestore';
import {
  CURRENT_SCHEMA_VERSION,
  chunkOperationsForBatch,
  evaluateVersionedTransaction,
  recordDiagnosticEvent,
  recordFirestoreLatency,
} from './utils/firebaseEnterpriseEngine';
import {
  ref as rtdbRef,
  remove as rtdbRemove,
  serverTimestamp as rtdbServerTimestamp,
  update as rtdbUpdate,
} from 'firebase/database';
import { auth, db, rtdb, type FirestoreUserProfile } from './firebase';
import { deleteStorageFolderPrefix } from './firebaseStorage';
import {
  callApproveApplicationCloudFunction,
  callPermanentDeleteCascadeCloudFunction,
} from './firebaseFunctionsClient';
import { BOOT_ADMIN_EMAIL } from './utils/authGuard';
import {
  buildScopedUserPatchForApproval,
  classifyRtdbSyncWarning,
  normalizeEmailLookupCandidates,
} from './utils/approvalSyncHelper';
import { buildRtdbEntityPath } from './utils/realtimeDatabaseSync';
import {
  sanitizeOnboardingProgress,
  type OnboardingProgressRecord,
} from './utils/onboardingEngine';
import type {
  Role,
  UserAccountLifecycleRecord,
  UserLoginEventRecord,
  UserSecurityDeviceRecord,
} from './types';
import {
  buildCascadeDeletePlan,
  buildFirestoreAcademicYearPayload,
  buildFirestoreActivityLogPayload,
  buildFirestoreApplicationPayload,
  buildFirestoreAppSettingsPayload,
  buildFirestoreAttendancePayload,
  buildFirestoreBeneficiaryPayload,
  buildFirestoreBenefitDistributionPayload,
  buildFirestoreBenefitProgramPayload,
  buildFirestoreClassPayload,
  buildFirestoreEnrollmentPayload,
  buildFirestoreExamPayload,
  buildFirestoreExamRoutinePayload,
  buildFirestoreFeePayload,
  buildFirestoreInstitutionClassPayload,
  buildFirestoreInstitutionPayload,
  buildFirestoreInstitutionSubjectPayload,
  buildFirestoreInstitutionYearPayload,
  buildFirestoreLessonPayload,
  buildFirestoreNoticePayload,
  buildFirestoreParentPayload,
  buildFirestoreResultPayload,
  buildFirestoreResultSubmissionPayload,
  buildFirestoreRoutinePayload,
  buildFirestoreSchoolConfigPayload,
  buildFirestoreSchoolPayload,
  buildFirestoreStudentPayload,
  buildFirestoreSubjectPayload,
  buildFirestoreTeacherAssignmentHistoryPayload,
  buildFirestoreTeacherAssignmentPayload,
  buildFirestoreTeacherPayload,
  buildNormalizedUpsertDocument,
  resolveApprovalTransition,
  sanitizeFirestoreId,
  stripUndefinedDeep,
  toFirestoreSlugId,
  type ApprovalDecision,
  type SchoolConfigRecordKind,
} from './utils/firebaseDataSync';
import {
  buildFirestoreGuardianMessagePayload,
  buildFirestoreLeaveRequestPayload,
} from './utils/guardianCommEngine';
import type {
  AcademicCalendarEvent,
  AcademicSubjectConfig,
  AcademicYearRecord,
  ApprovalRequest,
  AssignmentItem,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
  ClassSectionRoomConfig,
  ClassworkItem,
  DailyLessonHomeworkItem,
  ExamMarkEntry,
  ExamRecord,
  ExamRoutineRecord,
  FeeRecord,
  GradingRuleItem,
  LeaveRequestItem,
  LessonPlanItem,
  MasterRoutineRecord,
  NoticeItem,
  ParentAccountRecord,
  ResultAuditEntry,
  RoutineSlot,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSubjectRecord,
  StudentAttendanceHistoryEntry,
  StudentEnrollmentRecord,
  TeacherMessageItem,
  StudentRecord,
  SubjectResultSubmission,
  SubstitutePermissionRecord,
  TeacherAssignmentHistoryEntry,
  TeacherAttendanceLog,
  TeacherLeaveRecord,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
} from './types';

export interface FirestoreApplicationRecord {
  applicationId: string;
  applicantUid: string;
  requestedRole: Role;
  applicationType: 'school' | 'teacher' | 'student' | 'guardian' | 'academic' | 'tc';
  schoolId: string;
  applicantName: string;
  targetEntityId: string;
  status: 'pending' | 'under_review' | 'approved' | 'rejected' | 'suspended';
  details: string;
  reviewedByUid?: string;
  reviewNote?: string;
  updatedAtLabel?: string;
}

export interface FirestoreActivityLogRecord {
  id: string;
  actorUid: string;
  actorRole: Role;
  actionType: string;
  targetType: string;
  targetId: string;
  summary: string;
  schoolId?: string;
  createdAtLabel?: string;
}

export interface FirestoreQueryScope {
  role?: Role;
  schoolId?: string;
  uid?: string;
  studentId?: string;
  linkedStudentIds?: string[];
}

export type CloudSyncErrorCode =
  | 'NOT_AUTHENTICATED'
  | 'PERMISSION_DENIED'
  | 'VALIDATION_ERROR'
  | 'NETWORK_ERROR'
  | 'MIRROR_UNAVAILABLE'
  | 'CONFLICT'
  | 'WRITE_FAILED';

export interface CloudSyncOutcome {
  ok: boolean;
  errorCode?: CloudSyncErrorCode;
  errorMessage?: string;
  version?: number;
  skippedDuplicate?: boolean;
  serverVersion?: number;
}

function isVerifiedBootAdmin(): boolean {
  const user = auth.currentUser;
  return Boolean(
    user &&
      user.emailVerified &&
      (user.email ?? '').trim().toLowerCase() === BOOT_ADMIN_EMAIL.toLowerCase()
  );
}

function formatTs(raw: unknown): string {
  const maybeTs = raw as { toDate?: () => Date } | null | undefined;
  const dt = maybeTs?.toDate ? maybeTs.toDate() : new Date();
  return dt.toISOString().replace('T', ' ').slice(0, 16);
}

function classifyFirestoreErrorCode(msg: string): CloudSyncErrorCode {
  const lower = msg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('permission denied')) {
    return 'PERMISSION_DENIED';
  }
  if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
    return 'NETWORK_ERROR';
  }
  if (lower.includes('invalid-argument') || lower.includes('validation')) {
    return 'VALIDATION_ERROR';
  }
  return 'WRITE_FAILED';
}

async function getDocWithCacheFallback(docRef: DocumentReference): Promise<{
  resolved: boolean;
  snap: DocumentSnapshot | null;
  permissionDenied?: boolean;
  errorMessage?: string;
}> {
  try {
    const snap = await getDoc(docRef);
    return { resolved: true, snap };
  } catch (getErr) {
    const getMsg = getErr instanceof Error ? getErr.message : String(getErr);
    if (classifyFirestoreErrorCode(getMsg) === 'PERMISSION_DENIED') {
      return {
        resolved: false,
        snap: null,
        permissionDenied: true,
        errorMessage: getMsg,
      };
    }
    try {
      const cachedSnap = await getDocFromCache(docRef);
      return { resolved: true, snap: cachedSnap };
    } catch {
      return { resolved: false, snap: null };
    }
  }
}

async function upsertFirestoreDocStrict(
  collectionName: string,
  docId: string,
  payload: Record<string, unknown>
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required for direct Firestore persistence.',
    };
  }
  const safeId = sanitizeFirestoreId(docId, 'doc');
  const docRef = doc(db, collectionName, safeId);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const readRes = await getDocWithCacheFallback(docRef);
    if (readRes.permissionDenied) {
      recordDiagnosticEvent({
        category: 'firestore_write',
        severity: 'error',
        code: 'PERMISSION_DENIED',
        message: readRes.errorMessage || 'Permission denied',
        path: `${collectionName}/${safeId}`,
      });
      console.error(`Firestore sync error (${collectionName}/${safeId}):`, readRes.errorMessage);
      return {
        ok: false,
        errorCode: 'PERMISSION_DENIED',
        errorMessage: readRes.errorMessage,
      };
    }
    const existingData = readRes.snap?.exists()
      ? (readRes.snap.data() as Record<string, unknown>)
      : null;

    const { document: nextDoc, mergeWrite } = buildNormalizedUpsertDocument({
      payload,
      existingData,
      getDocResolved: readRes.resolved,
      currentUid: user.uid,
      isBootAdmin: isVerifiedBootAdmin(),
      omitCreatedAtWhenUnresolved: true,
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });

    try {
      if (mergeWrite) {
        await setDoc(docRef, nextDoc, { merge: true });
      } else {
        await setDoc(docRef, nextDoc);
      }
    } catch (writeErr) {
      const writeMsg = writeErr instanceof Error ? writeErr.message : String(writeErr);
      const code = classifyFirestoreErrorCode(writeMsg);
      // If getDoc did not resolve and document did not exist yet on server, allow create requires createdAt
      if (!readRes.resolved && (code === 'PERMISSION_DENIED' || code === 'VALIDATION_ERROR')) {
        const retryBuild = buildNormalizedUpsertDocument({
          payload,
          existingData: null,
          getDocResolved: false,
          currentUid: user.uid,
          isBootAdmin: isVerifiedBootAdmin(),
          omitCreatedAtWhenUnresolved: false,
          createdAtFallback: serverTimestamp(),
          updatedAtValue: serverTimestamp(),
        });
        await setDoc(docRef, retryBuild.document, { merge: true });
      } else {
        throw writeErr;
      }
    }
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    recordFirestoreLatency(latencyMs, 'write');
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const errCode = classifyFirestoreErrorCode(msg);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'error',
      code: errCode,
      message: msg,
      path: `${collectionName}/${safeId}`,
    });
    console.error(`Firestore sync error (${collectionName}/${safeId}):`, msg);
    return {
      ok: false,
      errorCode: errCode,
      errorMessage: msg,
    };
  }
}

export async function deleteFirestoreDocStrict(
  collectionName: string,
  docId: string,
  schoolId?: string
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required to delete Firestore document.',
    };
  }
  const safeId = sanitizeFirestoreId(docId, 'doc');
  try {
    await deleteDoc(doc(db, collectionName, safeId));
    const rtdbPath = buildRtdbEntityPath(collectionName, safeId, schoolId);
    if (rtdbPath) {
      void removeRtdbEntityNode(rtdbPath);
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('not-found')) {
      const rtdbPath = buildRtdbEntityPath(collectionName, safeId, schoolId);
      if (rtdbPath) {
        void removeRtdbEntityNode(rtdbPath);
      }
      return { ok: true };
    }
    return {
      ok: false,
      errorCode: classifyFirestoreErrorCode(msg),
      errorMessage: msg,
    };
  }
}

async function upsertFirestoreDocPathStrict(
  pathSegments: [string, string, ...string[]],
  payload: Record<string, unknown>
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required for direct Firestore persistence.',
    };
  }
  const docRef = doc(db, ...pathSegments);
  try {
    const readRes = await getDocWithCacheFallback(docRef);
    if (readRes.permissionDenied) {
      console.error(`Firestore hierarchical sync error (${pathSegments.join('/')}):`, readRes.errorMessage);
      return {
        ok: false,
        errorCode: 'PERMISSION_DENIED',
        errorMessage: readRes.errorMessage,
      };
    }
    const existingData = readRes.snap?.exists()
      ? (readRes.snap.data() as Record<string, unknown>)
      : null;

    const { document: nextDoc, mergeWrite } = buildNormalizedUpsertDocument({
      payload,
      existingData,
      getDocResolved: readRes.resolved,
      currentUid: user.uid,
      isBootAdmin: isVerifiedBootAdmin(),
      omitCreatedAtWhenUnresolved: true,
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });

    try {
      if (mergeWrite) {
        await setDoc(docRef, nextDoc, { merge: true });
      } else {
        await setDoc(docRef, nextDoc);
      }
    } catch (writeErr) {
      const writeMsg = writeErr instanceof Error ? writeErr.message : String(writeErr);
      const code = classifyFirestoreErrorCode(writeMsg);
      if (!readRes.resolved && (code === 'PERMISSION_DENIED' || code === 'VALIDATION_ERROR')) {
        const retryBuild = buildNormalizedUpsertDocument({
          payload,
          existingData: null,
          getDocResolved: false,
          currentUid: user.uid,
          isBootAdmin: isVerifiedBootAdmin(),
          omitCreatedAtWhenUnresolved: false,
          createdAtFallback: serverTimestamp(),
          updatedAtValue: serverTimestamp(),
        });
        await setDoc(docRef, retryBuild.document, { merge: true });
      } else {
        throw writeErr;
      }
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Firestore hierarchical sync error (${pathSegments.join('/')}):`, msg);
    return {
      ok: false,
      errorCode: classifyFirestoreErrorCode(msg),
      errorMessage: msg,
    };
  }
}

async function deleteFirestoreDocPathStrict(
  pathSegments: [string, string, ...string[]]
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required to delete Firestore document.',
    };
  }
  try {
    await deleteDoc(doc(db, ...pathSegments));
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('not-found')) {
      return { ok: true };
    }
    return {
      ok: false,
      errorCode: classifyFirestoreErrorCode(msg),
      errorMessage: msg,
    };
  }
}

export async function recordActivityLogInFirestore(input: {
  actorRole: Role;
  actionType: string;
  targetType: 'user' | 'school' | 'teacher' | 'student' | 'notice' | 'exam' | 'application' | 'storage' | 'system';
  targetId: string;
  summary: string;
  schoolId?: string;
}): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  try {
    const payload = buildFirestoreActivityLogPayload({
      ...input,
      actorUid: user.uid,
    });
    const docRef = await addDoc(collection(db, 'activityLogs'), {
      ...payload,
      createdAt: serverTimestamp(),
    });
    const rtdbLogPayload: Record<string, unknown> = {
      logId: docRef.id,
      actorUid: payload.actorUid,
      actorRole: payload.actorRole,
      actionType: payload.actionType,
      targetType: payload.targetType,
      targetId: payload.targetId,
      summary: payload.summary.slice(0, 320),
      ...(payload.schoolId ? { schoolId: payload.schoolId } : {}),
      updatedAt: rtdbServerTimestamp(),
    };
    void runRtdbMirrorWriteBestEffort(`activity_logs/${docRef.id}`, rtdbLogPayload);
    if (payload.schoolId) {
      void runRtdbMirrorWriteBestEffort(
        `schools/${payload.schoolId}/activity_logs/${docRef.id}`,
        rtdbLogPayload
      );
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, errorCode: classifyFirestoreErrorCode(msg), errorMessage: msg };
  }
}

async function runRtdbMirrorWriteBestEffort(
  path: string,
  payload: Record<string, unknown>
): Promise<void> {
  const timeoutMs = 3500;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      rtdbUpdate(rtdbRef(rtdb, path), payload),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('RTDB_MIRROR_TIMEOUT')), timeoutMs);
      }),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const classified = classifyRtdbSyncWarning(msg);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'warning',
      code: `RTDB_${classified.code}`,
      message: `${path}: ${msg}`,
      path,
    });
    console.warn(`[PSMS] Firestore saved; RTDB mirror warning (${path}):`, classified.en);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function syncSchoolToFirestore(school: SchoolRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const payload = buildFirestoreSchoolPayload(school, school.ownerUid || user.uid);
  const fsOutcome = await upsertFirestoreDocStrict('schools', payload.schoolId, payload);
  if (!fsOutcome.ok) {
    return fsOutcome;
  }

  void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/profile`, {
    schoolId: payload.schoolId,
    nameBn: payload.nameBn,
    nameEn: payload.nameEn,
    headTeacher: (school.headTeacher || '').slice(0, 120),
    email: (school.email || '').slice(0, 254),
    mobile: (school.mobile || '').slice(0, 24),
    eiin: (school.eiin || '').slice(0, 32),
    fullAddress: (school.fullAddress || '').slice(0, 300),
    status: payload.status,
    updatedByUid: user.uid,
    updatedAt: rtdbServerTimestamp(),
  });
  return { ok: true };
}

export async function syncTeacherToFirestore(teacher: TeacherRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreTeacherPayload(teacher, teacher.ownerUid || user.uid);
  const fsOutcome = await upsertFirestoreDocStrict('teachers', payload.teacherId, payload);
  if (!fsOutcome.ok) {
    return fsOutcome;
  }

  void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/teachers/${payload.teacherId}`, {
    teacherId: payload.teacherId,
    schoolId: payload.schoolId,
    nameBn: payload.nameBn,
    nameEn: (teacher.nameEn || '').slice(0, 120),
    email: (teacher.email || '').slice(0, 254),
    mobile: (teacher.mobile || '').slice(0, 24),
    designation: (teacher.designation || '').slice(0, 120),
    status: payload.status,
    updatedByUid: user.uid,
    updatedAt: rtdbServerTimestamp(),
  });
  return { ok: true };
}

export async function syncStudentToFirestore(student: StudentRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreStudentPayload(student, user.uid);
  const fsOutcome = await upsertFirestoreDocStrict('students', payload.studentId, payload);
  if (!fsOutcome.ok) {
    return fsOutcome;
  }

  void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/students/${payload.studentId}`, {
    studentId: payload.studentId,
    schoolId: payload.schoolId,
    nameBn: payload.nameBn,
    nameEn: (student.nameEn || '').slice(0, 120),
    className: (student.className || '').slice(0, 64),
    section: (student.section || '').slice(0, 64),
    roll: student.roll,
    guardianMobile: (student.guardianMobile || '').slice(0, 24),
    status: payload.status,
    updatedByUid: user.uid,
    updatedAt: rtdbServerTimestamp(),
  });
  return { ok: true };
}

export async function syncStudentWithEnrollmentAtomicToFirestore(
  student: StudentRecord,
  enrollment: StudentEnrollmentRecord,
  nextSchoolStudentCount?: number
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const stuPayload = buildFirestoreStudentPayload(student, user.uid);
  const enrPayload = buildFirestoreEnrollmentPayload(enrollment, user.uid);
  try {
    const stuRef = doc(db, 'students', stuPayload.studentId);
    const enrRef = doc(db, 'enrollments', enrPayload.enrollmentId);
    const [stuResult, enrResult] = await Promise.all([
      getDocWithCacheFallback(stuRef),
      getDocWithCacheFallback(enrRef),
    ]);
    const existingStu = stuResult.snap?.exists()
      ? (stuResult.snap.data() as Record<string, unknown>)
      : null;
    const existingEnr = enrResult.snap?.exists()
      ? (enrResult.snap.data() as Record<string, unknown>)
      : null;

    const stuUpsert = buildNormalizedUpsertDocument({
      payload: stuPayload,
      existingData: existingStu,
      getDocResolved: stuResult.resolved,
      currentUid: user.uid,
      isBootAdmin: isVerifiedBootAdmin(),
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });
    const enrUpsert = buildNormalizedUpsertDocument({
      payload: enrPayload,
      existingData: existingEnr,
      getDocResolved: enrResult.resolved,
      currentUid: user.uid,
      isBootAdmin: isVerifiedBootAdmin(),
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });

    const batch = writeBatch(db);
    if (stuUpsert.mergeWrite) {
      batch.set(stuRef, stuUpsert.document, { merge: true });
    } else {
      batch.set(stuRef, stuUpsert.document);
    }
    if (enrUpsert.mergeWrite) {
      batch.set(enrRef, enrUpsert.document, { merge: true });
    } else {
      batch.set(enrRef, enrUpsert.document);
    }
    await batch.commit();

    if (typeof nextSchoolStudentCount === 'number' && Number.isFinite(nextSchoolStudentCount)) {
      const schRef = doc(db, 'schools', stuPayload.schoolId);
      const schSnap = await getDoc(schRef).catch(() => null);
      if (schSnap?.exists()) {
        await setDoc(
          schRef,
          {
            studentCount: Math.max(0, Math.trunc(nextSchoolStudentCount)),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {
          // Teachers may lack permission to mutate parent school summary; enrollments remain authoritative
        });
      }
    }

    void runRtdbMirrorWriteBestEffort(
      `schools/${stuPayload.schoolId}/students/${stuPayload.studentId}`,
      {
        studentId: stuPayload.studentId,
        schoolId: stuPayload.schoolId,
        nameBn: stuPayload.nameBn,
        nameEn: (student.nameEn || '').slice(0, 120),
        className: (student.className || '').slice(0, 64),
        section: (student.section || '').slice(0, 64),
        roll: student.roll,
        guardianMobile: (student.guardianMobile || '').slice(0, 24),
        status: stuPayload.status,
        updatedByUid: user.uid,
        updatedAt: rtdbServerTimestamp(),
      }
    );

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Firestore student/enrollment sync error (${stuPayload.studentId}):`, msg);
    return {
      ok: false,
      errorCode: classifyFirestoreErrorCode(msg),
      errorMessage: msg,
    };
  }
}

export async function syncParentToFirestore(
  parent: ParentAccountRecord,
  schoolId?: string
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreParentPayload(parent, parent.ownerUid || user.uid, schoolId);
  return upsertFirestoreDocStrict('parents', payload.parentId, payload);
}

export async function syncClassToFirestore(
  cls: ClassSectionRoomConfig,
  schoolId: string
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreClassPayload(cls, schoolId, user.uid);
  const flatOutcome = await upsertFirestoreDocStrict('classes', payload.classId, payload);
  const yearId = toFirestoreSlugId(cls.academicYear || '2026', 'AY', 32);
  const instClassPayload = buildFirestoreInstitutionClassPayload(
    payload.schoolId,
    yearId,
    cls.className,
    user.uid,
    undefined,
    cls.orderIndex ?? 0,
    cls.status ?? 'active'
  );
  await upsertFirestoreDocPathStrict(
    ['institutions', payload.schoolId, 'academicYears', yearId, 'classes', payload.classId],
    {
      ...instClassPayload,
      classId: payload.classId,
    }
  ).catch(() => {});
  if (flatOutcome.ok) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/classes/${payload.classId}`, {
      classId: payload.classId,
      schoolId: payload.schoolId,
      className: payload.className,
      section: payload.section,
      roomNo: payload.roomNo,
      capacity: payload.capacity,
      enrolledCount: payload.enrolledCount,
      status: cls.status ?? 'active',
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return flatOutcome;
}

export async function syncSubjectToFirestore(
  subject: AcademicSubjectConfig,
  schoolId: string
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreSubjectPayload(subject, schoolId, user.uid);
  const flatOutcome = await upsertFirestoreDocStrict('subjects', payload.subjectId, payload);
  const yearId = toFirestoreSlugId(subject.academicYear || '2026', 'AY', 32);
  const classId = toFirestoreSlugId(subject.className || subject.classRange || 'general', 'CLS', 64);
  await upsertFirestoreDocPathStrict(
    ['institutions', payload.schoolId, 'academicYears', yearId, 'classes', classId, 'subjects', payload.subjectId],
    {
      ...payload,
      institutionId: payload.schoolId,
      yearId,
      classId,
      subjectType: subject.type,
      status: subject.status ?? 'active',
    }
  ).catch(() => {});
  if (flatOutcome.ok) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/subjects/${payload.subjectId}`, {
      subjectId: payload.subjectId,
      schoolId: payload.schoolId,
      code: payload.code,
      nameBn: payload.nameBn,
      nameEn: payload.nameEn,
      className: (subject.className || subject.classRange || '').slice(0, 64),
      status: subject.status ?? 'active',
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return flatOutcome;
}

export async function syncSchoolHierarchyToFirestore(
  setup: SchoolSetupConfig,
  school?: SchoolRecord,
  academicYear = '2026'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  try {
    const instPayload = buildFirestoreInstitutionPayload(setup, user.uid, school);
    const yearPayload = buildFirestoreInstitutionYearPayload(
      instPayload.institutionId,
      academicYear,
      user.uid,
      setup
    );

    const activeList = setup.selectedClasses ?? [];
    const archivedList = setup.archivedClasses ?? [];
    const allClasses = [
      ...activeList.map((name, idx) => ({ name, idx, status: 'active' as const })),
      ...archivedList.map((name, idx) => ({ name, idx: activeList.length + idx, status: 'archived' as const })),
    ];

    const instRef = doc(db, 'institutions', instPayload.institutionId);
    const yearRef = doc(
      db,
      'institutions',
      instPayload.institutionId,
      'academicYears',
      yearPayload.yearId
    );
    const classEntries = allClasses.map(({ name, idx, status }) => {
      const cfg = setup.classConfigs?.[name];
      const clsPayload = buildFirestoreInstitutionClassPayload(
        instPayload.institutionId,
        yearPayload.yearId,
        name,
        user.uid,
        cfg,
        idx,
        status
      );
      return {
        ref: doc(
          db,
          'institutions',
          instPayload.institutionId,
          'academicYears',
          yearPayload.yearId,
          'classes',
          clsPayload.classId
        ),
        payload: clsPayload,
      };
    });

    const [instResult, yearResult, ...classResults] = await Promise.all([
      getDoc(instRef)
        .then((snap) => ({ resolved: true, snap }))
        .catch(() => ({ resolved: false, snap: null })),
      getDoc(yearRef)
        .then((snap) => ({ resolved: true, snap }))
        .catch(() => ({ resolved: false, snap: null })),
      ...classEntries.map((entry) =>
        getDoc(entry.ref)
          .then((snap) => ({ resolved: true, snap }))
          .catch(() => ({ resolved: false, snap: null }))
      ),
    ]);

    const isBootAdmin = isVerifiedBootAdmin();
    const existingInst = instResult.snap?.exists()
      ? (instResult.snap.data() as Record<string, unknown>)
      : null;
    const instUpsert = buildNormalizedUpsertDocument({
      payload: instPayload,
      existingData: existingInst,
      getDocResolved: instResult.resolved,
      currentUid: user.uid,
      isBootAdmin,
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });

    // Ensure parent institutions/{institutionId} is committed first when newly created
    // so subcollection security rules (hasActiveInstitutionParent) pass.
    if (!existingInst) {
      if (instUpsert.mergeWrite) {
        await setDoc(instRef, instUpsert.document, { merge: true });
      } else {
        await setDoc(instRef, instUpsert.document);
      }
    }

    const existingYear = yearResult.snap?.exists()
      ? (yearResult.snap.data() as Record<string, unknown>)
      : null;
    const yearUpsert = buildNormalizedUpsertDocument({
      payload: yearPayload,
      existingData: existingYear,
      getDocResolved: yearResult.resolved,
      currentUid: user.uid,
      isBootAdmin,
      createdAtFallback: serverTimestamp(),
      updatedAtValue: serverTimestamp(),
    });
    const writes: Array<{
      ref: ReturnType<typeof doc>;
      data: Record<string, unknown>;
      mergeWrite: boolean;
    }> = [
      ...(existingInst
        ? [{ ref: instRef, data: instUpsert.document, mergeWrite: instUpsert.mergeWrite }]
        : []),
      {
        ref: yearRef,
        data: yearUpsert.document,
        mergeWrite: yearUpsert.mergeWrite,
      },
      ...classEntries.map((entry, idx) => {
        const res = classResults[idx];
        const existingCls = res.snap?.exists() ? (res.snap.data() as Record<string, unknown>) : null;
        const clsUpsert = buildNormalizedUpsertDocument({
          payload: entry.payload,
          existingData: existingCls,
          getDocResolved: res.resolved,
          currentUid: user.uid,
          isBootAdmin,
          createdAtFallback: serverTimestamp(),
          updatedAtValue: serverTimestamp(),
        });
        return {
          ref: entry.ref,
          data: clsUpsert.document,
          mergeWrite: clsUpsert.mergeWrite,
        };
      }),
    ];

    const chunks = chunkOperationsForBatch(writes, 450);
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const op of chunk) {
        if (op.mergeWrite) {
          batch.set(op.ref, op.data, { merge: true });
        } else {
          batch.set(op.ref, op.data);
        }
      }
      await batch.commit();
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`Firestore school hierarchy sync error (${setup.schoolId}):`, msg);
    return {
      ok: false,
      errorCode: classifyFirestoreErrorCode(msg),
      errorMessage: msg,
    };
  }
}

export async function syncSchoolSubjectHierarchyToFirestore(
  subject: SchoolSubjectRecord
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const flatCfgOutcome = await syncSchoolConfigToFirestore(
    'school_subject',
    subject.id,
    subject.schoolId,
    subject as unknown as Record<string, unknown>
  );
  const instSubPayload = buildFirestoreInstitutionSubjectPayload(subject, user.uid);
  const hierOutcome = await upsertFirestoreDocPathStrict(
    [
      'institutions',
      instSubPayload.institutionId,
      'academicYears',
      instSubPayload.yearId,
      'classes',
      instSubPayload.classId,
      'subjects',
      instSubPayload.subjectId,
    ],
    instSubPayload
  );
  return flatCfgOutcome.ok ? hierOutcome : flatCfgOutcome;
}

export async function deleteSchoolSubjectFromFirestore(
  subject: SchoolSubjectRecord
): Promise<CloudSyncOutcome> {
  const flatRes = await deleteFirestoreDocStrict('school_configs', subject.id);
  const cleanInst = sanitizeFirestoreId(subject.schoolId, 'SCH').slice(0, 64);
  const cleanYear = toFirestoreSlugId(subject.academicYear || '2026', 'AY', 32);
  const cleanClass = toFirestoreSlugId(subject.className || 'general', 'CLS', 64);
  const cleanSub = sanitizeFirestoreId(subject.id, 'SUBJ').slice(0, 64);
  const hierRes = await deleteFirestoreDocPathStrict([
    'institutions',
    cleanInst,
    'academicYears',
    cleanYear,
    'classes',
    cleanClass,
    'subjects',
    cleanSub,
  ]);
  return flatRes.ok ? hierRes : flatRes;
}

export async function deleteInstitutionClassFromFirestore(
  institutionId: string,
  academicYear: string,
  className: string
): Promise<CloudSyncOutcome> {
  const cleanInst = sanitizeFirestoreId(institutionId, 'SCH').slice(0, 64);
  const cleanYear = toFirestoreSlugId(academicYear || '2026', 'AY', 32);
  const cleanClass = toFirestoreSlugId(className, 'CLS', 64);
  return deleteFirestoreDocPathStrict([
    'institutions',
    cleanInst,
    'academicYears',
    cleanYear,
    'classes',
    cleanClass,
  ]);
}

export async function syncAcademicYearRecordToFirestore(
  recordKind: 'year' | 'calendar_event',
  item: AcademicYearRecord | AcademicCalendarEvent,
  schoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreAcademicYearPayload(recordKind, item, user.uid, schoolId);
  return upsertFirestoreDocStrict('academic_years', payload.yearId, payload);
}

export async function syncTeacherAssignmentToFirestore(
  recordKind: 'subject_assignment' | 'school_assignment' | 'teacher_attendance' | 'teacher_leave',
  item:
    | TeacherSubjectAssignment
    | TeacherSchoolAssignment
    | TeacherAttendanceLog
    | TeacherLeaveRecord,
  schoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreTeacherAssignmentPayload(recordKind, item, user.uid, schoolId);
  return upsertFirestoreDocStrict('teacher_assignments', payload.assignmentId, payload);
}

export async function syncRoutineToFirestore(
  recordKind: 'master' | 'slot' | 'substitute_permission',
  item: MasterRoutineRecord | RoutineSlot | SubstitutePermissionRecord,
  schoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreRoutinePayload(recordKind, item, user.uid, schoolId);
  const outcome = await upsertFirestoreDocStrict('routines', payload.routineId, payload);
  if (outcome.ok && payload.schoolId && payload.schoolId !== 'global') {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/routines/${payload.routineId}`, {
      routineId: payload.routineId,
      schoolId: payload.schoolId,
      recordKind: payload.recordKind,
      className: String((payload as Record<string, unknown>).className || '').slice(0, 64),
      section: String((payload as Record<string, unknown>).section || '').slice(0, 32),
      status: String((payload as Record<string, unknown>).status || 'active').slice(0, 48),
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function syncLessonToFirestore(
  recordKind: 'daily_lesson' | 'lesson_plan' | 'classwork' | 'homework',
  item: DailyLessonHomeworkItem | LessonPlanItem | ClassworkItem | AssignmentItem,
  schoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreLessonPayload(recordKind, item, user.uid, schoolId);
  const outcome = await upsertFirestoreDocStrict('lessons', payload.lessonId, payload);
  if (outcome.ok && payload.schoolId && payload.schoolId !== 'global') {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/lessons/${payload.lessonId}`, {
      lessonId: payload.lessonId,
      schoolId: payload.schoolId,
      recordKind: payload.recordKind,
      className: String((payload as Record<string, unknown>).className || '').slice(0, 64),
      title: String(
        (payload as Record<string, unknown>).titleBn ||
          (payload as Record<string, unknown>).title ||
          (payload as Record<string, unknown>).topic ||
          recordKind
      ).slice(0, 200),
      status: String((payload as Record<string, unknown>).status || 'active').slice(0, 48),
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

/**
 * Lightweight text-only homework completion update (zero photo uploads, minimal Spark Free write).
 * Updates only `status` and `updatedAt` so linked guardians never overwrite teacher-owned fields.
 */
export async function syncHomeworkStatusToFirestore(
  assignmentId: string,
  status: 'pending' | 'submitted'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const safeId = sanitizeFirestoreId(assignmentId, 'LSN').slice(0, 64);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    await updateDoc(doc(db, 'lessons', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    return { ok: true };
  } catch (err) {
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    const code = (err as { code?: string })?.code ?? 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: code === 'not-found' ? 'warning' : 'error',
      code: code.toUpperCase(),
      message,
      path: `lessons/${safeId}`,
    });
    const errorCode: CloudSyncErrorCode =
      code === 'permission-denied'
        ? 'PERMISSION_DENIED'
        : code === 'unavailable' || code === 'deadline-exceeded'
          ? 'NETWORK_ERROR'
          : 'WRITE_FAILED';
    return {
      ok: false,
      errorCode,
      errorMessage: message,
    };
  }
}

/**
 * Persists a guardian-submitted student leave request (`status` must start as `pending` per rules).
 */
export async function syncStudentLeaveRequestToFirestore(
  item: LeaveRequestItem,
  fallbackSchoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const payload = buildFirestoreLeaveRequestPayload(
    { ...item, status: 'pending' },
    user.uid,
    fallbackSchoolId
  );
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    await setDoc(doc(db, 'student_leave_requests', payload.leaveId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    return { ok: true };
  } catch (err) {
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    const code = (err as { code?: string })?.code ?? 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'error',
      code: code.toUpperCase(),
      message,
      path: `student_leave_requests/${payload.leaveId}`,
    });
    const errorCode: CloudSyncErrorCode =
      code === 'permission-denied'
        ? 'PERMISSION_DENIED'
        : code === 'unavailable' || code === 'deadline-exceeded'
          ? 'NETWORK_ERROR'
          : 'WRITE_FAILED';
    return { ok: false, errorCode, errorMessage: message };
  }
}

/**
 * Allows school staff/admin to approve or reject a leave request without overwriting guardian metadata.
 */
export async function syncStudentLeaveStatusToFirestore(
  leaveId: string,
  status: 'pending' | 'approved' | 'rejected'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const safeId = sanitizeFirestoreId(leaveId, 'lv').slice(0, 64);
  try {
    await updateDoc(doc(db, 'student_leave_requests', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    const errorCode: CloudSyncErrorCode =
      code === 'permission-denied'
        ? 'PERMISSION_DENIED'
        : code === 'unavailable' || code === 'deadline-exceeded'
          ? 'NETWORK_ERROR'
          : 'WRITE_FAILED';
    return { ok: false, errorCode, errorMessage: message };
  }
}

/**
 * Persists an immutable two-way guardian <-> teacher message document.
 */
export async function syncGuardianMessageToFirestore(
  item: TeacherMessageItem,
  fallbackSchoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      errorCode: 'NOT_AUTHENTICATED',
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const payload = buildFirestoreGuardianMessagePayload(item, user.uid, fallbackSchoolId);
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    await setDoc(doc(db, 'guardian_messages', payload.messageId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    return { ok: true };
  } catch (err) {
    recordFirestoreLatency(
      (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt,
      'write'
    );
    const code = (err as { code?: string })?.code ?? 'unknown';
    const message = err instanceof Error ? err.message : String(err);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'error',
      code: code.toUpperCase(),
      message,
      path: `guardian_messages/${payload.messageId}`,
    });
    const errorCode: CloudSyncErrorCode =
      code === 'permission-denied'
        ? 'PERMISSION_DENIED'
        : code === 'unavailable' || code === 'deadline-exceeded'
          ? 'NETWORK_ERROR'
          : 'WRITE_FAILED';
    return { ok: false, errorCode, errorMessage: message };
  }
}

export async function syncExamRoutineToFirestore(
  routine: ExamRoutineRecord
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreExamRoutinePayload(routine, user.uid);
  const outcome = await upsertFirestoreDocStrict('exam_routines', payload.routineId, payload);
  if (outcome.ok && payload.schoolId) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/exams/${payload.routineId}`, {
      examId: payload.routineId,
      schoolId: payload.schoolId,
      title: String(routine.examTitleBn || routine.examTitleEn || routine.className || 'Exam Routine').slice(0, 200),
      className: String(routine.className || '').slice(0, 64),
      status: String(routine.status || 'scheduled').slice(0, 48),
      recordKind: 'exam_routine',
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function syncAttendanceToFirestore(
  entry: StudentAttendanceHistoryEntry
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreAttendancePayload(entry, user.uid);
  const outcome = await upsertFirestoreDocStrict('attendance', payload.attendanceId, payload);
  if (outcome.ok && payload.schoolId) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/attendance/${payload.attendanceId}`, {
      attendanceId: payload.attendanceId,
      schoolId: payload.schoolId,
      studentId: payload.studentId,
      date: payload.dateIso,
      status: payload.status,
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function syncExamToFirestore(exam: ExamRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreExamPayload(exam, user.uid);
  const outcome = await upsertFirestoreDocStrict('exams', payload.examId, payload);
  if (outcome.ok && payload.schoolId) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/exams/${payload.examId}`, {
      examId: payload.examId,
      schoolId: payload.schoolId,
      title: String(exam.titleBn || exam.titleEn || 'Exam').slice(0, 200),
      className: String(exam.className || '').slice(0, 64),
      status: String(exam.status || 'upcoming').slice(0, 48),
      recordKind: 'exam',
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function syncResultToFirestore(
  examId: string,
  schoolId: string,
  entry: ExamMarkEntry,
  statusLabel = 'published'
): Promise<CloudSyncOutcome> {
  return saveExamResultWithTransaction({ examId, schoolId, entry, statusLabel });
}

export async function syncResultSubmissionToFirestore(
  recordKind: 'submission' | 'grading_rule' | 'result_audit',
  item: SubjectResultSubmission | GradingRuleItem | ResultAuditEntry,
  schoolId = 'global'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreResultSubmissionPayload(recordKind, item, user.uid, schoolId);
  return upsertFirestoreDocStrict('result_submissions', payload.submissionId, payload);
}

export async function saveExamResultWithTransaction(params: {
  examId: string;
  schoolId: string;
  entry: ExamMarkEntry;
  statusLabel?: string;
  expectedVersion?: number;
  operationId?: string;
  actorRole?: Role;
}): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const basePayload = buildFirestoreResultPayload(
    params.examId,
    params.schoolId,
    params.entry,
    user.uid,
    params.statusLabel ?? 'published'
  );
  const resultRef = doc(db, 'results', basePayload.resultId);
  const auditRef = doc(collection(db, 'audit_logs'));
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const opId = params.operationId || `RES-${basePayload.resultId}-${Date.now().toString(36)}`;
  try {
    const outcome = await runTransaction(db, async (tx) => {
      const snap = await tx.get(resultRef);
      const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      const decision = evaluateVersionedTransaction({
        entityType: 'result',
        entityId: basePayload.resultId,
        actorUid: user.uid,
        operationId: opId,
        expectedVersion: params.expectedVersion,
        existingData,
        incomingData: basePayload,
      });
      if (decision.status === 'IDEMPOTENT_SKIP') {
        return { ok: true, skippedDuplicate: true, version: decision.currentVersion } as CloudSyncOutcome;
      }
      if (decision.status === 'CONFLICT') {
        recordDiagnosticEvent({
          category: 'transaction_conflict',
          severity: 'warning',
          code: 'RESULT_VERSION_CONFLICT',
          message: decision.reason,
          path: `results/${basePayload.resultId}`,
        });
        return {
          ok: false,
          errorCode: 'CONFLICT',
          errorMessage: decision.reason,
          serverVersion: decision.serverVersion,
        } as CloudSyncOutcome;
      }
      tx.set(resultRef, {
        ...basePayload,
        version: decision.nextVersion,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        processedOperationIds: decision.nextProcessedOperationIds,
        createdAt: existingData?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(auditRef, {
        createdByUid: user.uid,
        role: params.actorRole ?? 'school_admin',
        what: `Result TX v${decision.nextVersion}: ${basePayload.subjectEn} (${basePayload.totalMarks}/${basePayload.fullMarks})`.slice(0, 240),
        targetName: `${basePayload.studentId} / ${basePayload.examId}`.slice(0, 240),
        schoolId: basePayload.schoolId.slice(0, 64),
        createdAt: serverTimestamp(),
      });
      return { ok: true, version: decision.nextVersion } as CloudSyncOutcome;
    });
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    if (outcome.ok) {
      recordFirestoreLatency(latencyMs, 'write');
      if (basePayload.schoolId) {
        void runRtdbMirrorWriteBestEffort(`schools/${basePayload.schoolId}/results/${basePayload.resultId}`, {
          resultId: basePayload.resultId,
          schoolId: basePayload.schoolId,
          examId: basePayload.examId,
          studentId: basePayload.studentId,
          subjectEn: basePayload.subjectEn,
          totalMarks: basePayload.totalMarks,
          fullMarks: basePayload.fullMarks,
          published: String(params.statusLabel ?? 'published').toLowerCase().includes('publish'),
          updatedByUid: user.uid,
          updatedAt: rtdbServerTimestamp(),
        });
      }
    }
    return outcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const errCode = classifyFirestoreErrorCode(msg);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'error',
      code: errCode,
      message: msg,
      path: `results/${basePayload.resultId}`,
    });
    return { ok: false, errorCode: errCode, errorMessage: msg };
  }
}

export async function saveFeeWithTransaction(params: {
  fee: FeeRecord;
  guardianUid?: string;
  expectedVersion?: number;
  operationId?: string;
  actorRole?: Role;
}): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const basePayload = buildFirestoreFeePayload(params.fee, user.uid, params.guardianUid);
  const feeRef = doc(db, 'fees', basePayload.feeId);
  const auditRef = doc(collection(db, 'audit_logs'));
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const opId = params.operationId || `FEE-${basePayload.feeId}-${Date.now().toString(36)}`;
  try {
    const outcome = await runTransaction(db, async (tx) => {
      const snap = await tx.get(feeRef);
      const existingData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      const decision = evaluateVersionedTransaction({
        entityType: 'fee',
        entityId: basePayload.feeId,
        actorUid: user.uid,
        operationId: opId,
        expectedVersion: params.expectedVersion,
        existingData,
        incomingData: basePayload,
      });
      if (decision.status === 'IDEMPOTENT_SKIP') {
        return { ok: true, skippedDuplicate: true, version: decision.currentVersion } as CloudSyncOutcome;
      }
      if (decision.status === 'CONFLICT') {
        recordDiagnosticEvent({
          category: 'transaction_conflict',
          severity: 'warning',
          code: 'FEE_VERSION_CONFLICT',
          message: decision.reason,
          path: `fees/${basePayload.feeId}`,
        });
        return {
          ok: false,
          errorCode: 'CONFLICT',
          errorMessage: decision.reason,
          serverVersion: decision.serverVersion,
        } as CloudSyncOutcome;
      }
      tx.set(feeRef, {
        ...basePayload,
        version: decision.nextVersion,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        processedOperationIds: decision.nextProcessedOperationIds,
        createdAt: existingData?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.set(auditRef, {
        createdByUid: user.uid,
        role: params.actorRole ?? 'school_admin',
        what: `Fee TX v${decision.nextVersion}: paid=${basePayload.paidAmount}/${basePayload.totalAmount}`.slice(0, 240),
        targetName: `${basePayload.studentId} / ${basePayload.feeId}`.slice(0, 240),
        schoolId: basePayload.schoolId.slice(0, 64),
        createdAt: serverTimestamp(),
      });
      return { ok: true, version: decision.nextVersion } as CloudSyncOutcome;
    });
    const latencyMs = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt)
    );
    if (outcome.ok) recordFirestoreLatency(latencyMs, 'write');
    return outcome;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const errCode = classifyFirestoreErrorCode(msg);
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'error',
      code: errCode,
      message: msg,
      path: `fees/${basePayload.feeId}`,
    });
    return { ok: false, errorCode: errCode, errorMessage: msg };
  }
}

export async function syncFeeToFirestore(
  fee: FeeRecord,
  guardianUid?: string
): Promise<CloudSyncOutcome> {
  return saveFeeWithTransaction({ fee, guardianUid });
}

export async function syncSchoolConfigToFirestore(
  recordKind: SchoolConfigRecordKind,
  configId: string,
  schoolId: string,
  configPayload: Record<string, unknown>
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreSchoolConfigPayload(
    recordKind,
    configId,
    schoolId,
    user.uid,
    configPayload
  );
  return upsertFirestoreDocStrict('school_configs', payload.configId, payload);
}

export async function syncAppSettingsToFirestore(input: {
  webAppUrl: string;
  androidApkUrl: string;
  githubRepoUrl?: string;
  apiBaseUrl?: string;
  systemSettings?: Record<string, unknown>;
}): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreAppSettingsPayload({
    ...input,
    updatedByUid: user.uid,
  });
  return upsertFirestoreDocStrict('app_settings', 'main', payload);
}

export async function syncNoticeToFirestore(notice: NoticeItem): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreNoticePayload(notice, user.uid);
  const outcome = await upsertFirestoreDocStrict('notices', payload.noticeId, payload);
  if (outcome.ok && payload.schoolId) {
    void runRtdbMirrorWriteBestEffort(`schools/${payload.schoolId}/notices/${payload.noticeId}`, {
      noticeId: payload.noticeId,
      schoolId: payload.schoolId,
      title: String(payload.title || notice.titleBn || notice.titleEn || 'Notice').slice(0, 240),
      audience: String(payload.audience || 'school').slice(0, 32),
      status: String(payload.status || 'published').slice(0, 32),
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function syncBenefitProgramToFirestore(program: BenefitProgramRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreBenefitProgramPayload(program, user.uid);
  return upsertFirestoreDocStrict('benefit_programs', payload.programId, payload);
}

export async function syncBeneficiaryToFirestore(record: BeneficiaryRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreBeneficiaryPayload(record, user.uid);
  return upsertFirestoreDocStrict('beneficiaries', payload.beneficiaryId, payload);
}

export async function syncBenefitDistributionToFirestore(record: BenefitDistributionRecord): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreBenefitDistributionPayload(record, user.uid);
  return upsertFirestoreDocStrict('benefit_distributions', payload.distributionId, payload);
}

export async function syncTeacherAssignmentHistoryToFirestore(
  entry: TeacherAssignmentHistoryEntry
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreTeacherAssignmentHistoryPayload(entry, user.uid);
  return upsertFirestoreDocStrict('teacher_assignment_history', payload.entryId, payload);
}

export async function submitApplicationToFirestore(
  appReq: ApprovalRequest,
  requestedRole: Role = 'teacher'
): Promise<CloudSyncOutcome> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, errorCode: 'NOT_AUTHENTICATED', errorMessage: 'Verified Firebase sign-in required.' };
  }
  const payload = buildFirestoreApplicationPayload(appReq, user.uid, requestedRole);
  const outcome = await upsertFirestoreDocStrict('applications', payload.applicationId, payload);
  if (outcome.ok) {
    void runRtdbMirrorWriteBestEffort(`applications/${payload.applicationId}`, {
      applicationId: payload.applicationId,
      applicantUid: payload.applicantUid,
      applicationType: payload.applicationType,
      requestedRole: payload.requestedRole,
      schoolId: payload.schoolId,
      applicantName: payload.applicantName,
      targetEntityId: payload.targetEntityId,
      status: payload.status,
      updatedAt: rtdbServerTimestamp(),
    });
  }
  return outcome;
}

export async function deleteApplicationFromFirestore(
  applicationId: string
): Promise<CloudSyncOutcome> {
  const cleanId = applicationId.trim();
  if (!cleanId) {
    return { ok: true };
  }
  return deleteFirestoreDocStrict('applications', cleanId);
}

export async function fetchFreshApplicationsFromFirestore(
  scope?: FirestoreQueryScope
): Promise<{
  ok: boolean;
  applications: FirestoreApplicationRecord[];
  errorMessage?: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      applications: [],
      errorMessage: 'Verified Firebase sign-in required.',
    };
  }
  const constraints = buildScopedConstraints('applications', 100, scope);
  if (!constraints) {
    return { ok: true, applications: [] };
  }
  try {
    const snap = await getDocs(query(collection(db, 'applications'), ...constraints));
    const applications: FirestoreApplicationRecord[] = snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        applicationId: String(raw.applicationId ?? d.id),
        applicantUid: String(raw.applicantUid ?? ''),
        requestedRole: (raw.requestedRole as Role) ?? 'teacher',
        applicationType:
          (raw.applicationType as FirestoreApplicationRecord['applicationType']) ?? 'school',
        schoolId: String(raw.schoolId ?? 'global'),
        applicantName: String(raw.applicantName ?? 'Applicant'),
        targetEntityId: String(raw.targetEntityId ?? d.id),
        status: (raw.status as FirestoreApplicationRecord['status']) ?? 'pending',
        details: String(raw.details ?? ''),
        reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : undefined,
        reviewNote: typeof raw.reviewNote === 'string' ? raw.reviewNote : undefined,
        updatedAtLabel: formatTs(raw.updatedAt),
      };
    });
    return { ok: true, applications };
  } catch (err) {
    return {
      ok: false,
      applications: [],
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function reviewApplicationAndUserInFirestore(input: {
  targetUid: string;
  applicationId?: string;
  decision: ApprovalDecision;
  role: Role | 'pending';
  schoolId?: string;
  teacherId?: string;
  parentId?: string;
  email?: string;
  displayName?: string;
  note?: string;
  actorRole: Role;
}): Promise<{
  ok: boolean;
  usedCloudFunction: boolean;
  message: string;
  rtdbSynced?: boolean;
  rtdbWarning?: string;
  deferredUserProfile?: boolean;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      usedCloudFunction: false,
      message: 'Verified Firebase Admin session required.',
    };
  }

  const cfOutcome = await callApproveApplicationCloudFunction({
    targetUid: input.targetUid,
    applicationId: input.applicationId,
    decision: input.decision,
    role: input.role,
    schoolId: input.schoolId,
    note: input.note,
  });

  if (cfOutcome.ok) {
    return {
      ok: true,
      usedCloudFunction: true,
      message: `Cloud Function approved/updated user (${input.targetUid}) with custom claims.`,
    };
  }

  const transition = resolveApprovalTransition({
    decision: input.decision,
    requestedRole: input.role,
    schoolId: input.schoolId,
  });

  const cleanTargetUid = sanitizeFirestoreId(input.targetUid, 'uid');
  if (cleanTargetUid === user.uid && isVerifiedBootAdmin() && transition.assignedRole !== 'central_admin') {
    return {
      ok: false,
      usedCloudFunction: false,
      message: 'Refused to overwrite Super Central Admin profile with non-admin portal role.',
    };
  }

  const userSnap = await getDoc(doc(db, 'users', cleanTargetUid)).catch(() => null);
  const prevData = userSnap?.exists() ? (userSnap.data() as Record<string, unknown>) : null;
  if (prevData?.role === 'central_admin' && transition.assignedRole !== 'central_admin') {
    return {
      ok: false,
      usedCloudFunction: false,
      message: 'Target account belongs to Central Admin and cannot be downgraded via entity approval.',
    };
  }

  const resolvedEmail =
    (typeof prevData?.email === 'string' && prevData.email.trim()) ||
    (input.email?.trim().toLowerCase()) ||
    'user@psms.gov.bd';
  const resolvedDisplayName =
    (typeof prevData?.displayName === 'string' && prevData.displayName.trim()) ||
    (input.displayName?.trim().slice(0, 120)) ||
    'Portal User';
  const resolvedTeacherId = input.teacherId?.trim()
    ? sanitizeFirestoreId(input.teacherId, 'TCH').slice(0, 64)
    : undefined;
  const resolvedParentId = input.parentId?.trim()
    ? sanitizeFirestoreId(input.parentId, 'PAR').slice(0, 64)
    : undefined;

  const scopedPatch = buildScopedUserPatchForApproval({
    actorRole: input.actorRole,
    isBootAdmin: isVerifiedBootAdmin(),
    targetUid: cleanTargetUid,
    email: resolvedEmail,
    displayName: resolvedDisplayName,
    assignedRole: transition.assignedRole,
    status: transition.nextUserStatus,
    isActive: transition.nextIsActive,
    schoolId: transition.assignedSchoolId,
    teacherId: resolvedTeacherId,
    parentId: resolvedParentId,
  });

  let deferredUserProfile = false;
  if (scopedPatch.mode === 'update_only') {
    if (prevData) {
      await updateDoc(doc(db, 'users', cleanTargetUid), {
        ...scopedPatch.fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      // School Admins cannot create /users/{uid}; the teacher/guardian auto-activates on next verified sign-in
      // because teachers/{teacherId} / parents/{parentId} is already approved.
      deferredUserProfile = true;
    }
  } else {
    await setDoc(
      doc(db, 'users', cleanTargetUid),
      {
        ...scopedPatch.fields,
        createdAt: prevData?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  let rtdbSynced = false;
  let rtdbWarning: string | undefined;
  try {
    await rtdbUpdate(rtdbRef(rtdb, `users/${cleanTargetUid}`), {
      uid: cleanTargetUid,
      email: resolvedEmail,
      displayName: resolvedDisplayName,
      role: transition.assignedRole,
      status: transition.nextUserStatus,
      isActive: transition.nextIsActive,
      ...(transition.assignedSchoolId ? { schoolId: transition.assignedSchoolId } : {}),
      ...(resolvedTeacherId ? { teacherId: resolvedTeacherId } : {}),
      ...(resolvedParentId ? { parentId: resolvedParentId } : {}),
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
    rtdbSynced = true;
  } catch (rtdbErr) {
    const rawMsg = rtdbErr instanceof Error ? rtdbErr.message : String(rtdbErr);
    const classified = classifyRtdbSyncWarning(rawMsg);
    rtdbWarning = classified.bn;
    recordDiagnosticEvent({
      category: 'firestore_write',
      severity: 'warning',
      code: `RTDB_${classified.code}`,
      message: `users/${cleanTargetUid}: ${rawMsg}`,
      path: `users/${cleanTargetUid}`,
    });
    console.warn(`[PSMS] RTDB user sync warning (users/${cleanTargetUid}):`, classified.en);
  }

  if (input.applicationId) {
    const cleanAppId = sanitizeFirestoreId(input.applicationId, 'APP');
    const appRef = doc(db, 'applications', cleanAppId);
    const appSnap = await getDoc(appRef).catch(() => null);
    if (appSnap?.exists()) {
      const appData = appSnap.data() as Record<string, unknown>;
      await updateDoc(appRef, {
        status: transition.nextApplicationStatus,
        reviewedByUid: user.uid,
        reviewNote: (input.note || input.decision).slice(0, 300),
        updatedAt: serverTimestamp(),
      }).catch((appErr) => {
        const msg = appErr instanceof Error ? appErr.message : String(appErr);
        console.warn(`[PSMS] Application update warning (applications/${cleanAppId}):`, msg);
      });
      void runRtdbMirrorWriteBestEffort(`applications/${cleanAppId}`, {
        applicationId: cleanAppId,
        applicantUid: String(appData.applicantUid || cleanTargetUid),
        applicationType: String(appData.applicationType || 'teacher'),
        schoolId: String(appData.schoolId || transition.assignedSchoolId || ''),
        status: transition.nextApplicationStatus,
        reviewedByUid: user.uid,
        reviewNote: (input.note || input.decision).slice(0, 300),
        updatedAt: rtdbServerTimestamp(),
      });
    }
  }

  await recordActivityLogInFirestore({
    actorRole: input.actorRole,
    actionType: `DECISION_${input.decision.toUpperCase()}`,
    targetType: 'user',
    targetId: cleanTargetUid,
    summary: `Decision ${input.decision} applied -> role=${transition.assignedRole}, status=${transition.nextUserStatus}`,
    schoolId: transition.assignedSchoolId,
  });

  const message = deferredUserProfile
    ? `Entity approved (${transition.nextUserStatus}); user profile will auto-activate on next verified sign-in.`
    : rtdbSynced
      ? `Firestore + RTDB direct update completed (${transition.nextUserStatus}).`
      : `Firestore updated (${transition.nextUserStatus}), but RTDB sync failed: ${rtdbWarning}`;

  return {
    ok: true,
    usedCloudFunction: false,
    rtdbSynced,
    ...(rtdbWarning ? { rtdbWarning } : {}),
    ...(deferredUserProfile ? { deferredUserProfile } : {}),
    message,
  };
}

export async function syncEntityUserStatusInFirestore(input: {
  collectionName: 'schools' | 'teachers' | 'parents';
  entityId: string;
  ownerUid?: string;
  email?: string;
  displayName?: string;
  decision: ApprovalDecision;
  role: Role;
  schoolId?: string;
  note?: string;
  actorRole: Role;
  applicationId?: string;
}): Promise<{
  ok: boolean;
  syncedUser: boolean;
  targetUid?: string;
  rtdbSynced?: boolean;
  rtdbWarning?: string;
  message: string;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, syncedUser: false, message: 'Verified Firebase Admin session required.' };
  }
  const cleanId = sanitizeFirestoreId(input.entityId, 'ENT');
  const isCandidateUidValid = (candidate: unknown): candidate is string =>
    typeof candidate === 'string' && candidate.trim().length > 0 && candidate.trim() !== user.uid;

  let targetUid = isCandidateUidValid(input.ownerUid) ? input.ownerUid.trim() : undefined;
  let existingEntityOwnerUid: string | undefined;

  const snap = await getDoc(doc(db, input.collectionName, cleanId)).catch(() => null);
  const entityData = snap?.exists() ? (snap.data() as Record<string, unknown>) : null;
  if (typeof entityData?.ownerUid === 'string') {
    existingEntityOwnerUid = entityData.ownerUid.trim();
  }
  if (!targetUid) {
    if (isCandidateUidValid(entityData?.ownerUid)) {
      targetUid = entityData.ownerUid.trim();
    } else if (isCandidateUidValid(entityData?.createdByUid)) {
      targetUid = entityData.createdByUid.trim();
    }
  }

  const canLookupAnyUser = isVerifiedBootAdmin() || input.actorRole === 'central_admin';
  const cleanSchoolIdForLookup = input.schoolId?.trim()
    ? sanitizeFirestoreId(input.schoolId, 'SCH').slice(0, 64)
    : '';
  const canLookupSchoolTeacher =
    input.actorRole === 'school_admin' &&
    (input.collectionName === 'teachers' || input.collectionName === 'parents') &&
    cleanSchoolIdForLookup.length > 0;

  if (!targetUid && (canLookupAnyUser || canLookupSchoolTeacher)) {
    const entityField =
      input.collectionName === 'schools'
        ? 'schoolId'
        : input.collectionName === 'teachers'
          ? 'teacherId'
          : 'parentId';
    const qConstraints = canLookupAnyUser
      ? [where(entityField, '==', cleanId), limit(5)]
      : [where(entityField, '==', cleanId), where('schoolId', '==', cleanSchoolIdForLookup), limit(5)];
    const byEntitySnap = await getDocs(
      query(collection(db, 'users'), ...qConstraints)
    ).catch(() => null);
    const entityMatch = byEntitySnap?.docs.find((d) => {
      const dData = d.data() as Record<string, unknown>;
      return d.id !== user.uid && dData.role !== 'central_admin';
    });
    if (entityMatch) {
      targetUid = entityMatch.id;
    }
  }

  if (!targetUid && input.email?.trim() && (canLookupAnyUser || canLookupSchoolTeacher)) {
    const emailCandidates = normalizeEmailLookupCandidates(input.email);
    for (const candidateEmail of emailCandidates) {
      const qEmailConstraints = canLookupAnyUser
        ? [where('email', '==', candidateEmail), limit(5)]
        : [where('email', '==', candidateEmail), where('schoolId', '==', cleanSchoolIdForLookup), limit(5)];
      const byEmailSnap = await getDocs(
        query(collection(db, 'users'), ...qEmailConstraints)
      ).catch(() => null);
      const emailMatch = byEmailSnap?.docs.find((d) => {
        const dData = d.data() as Record<string, unknown>;
        return d.id !== user.uid && dData.role !== 'central_admin';
      });
      if (emailMatch) {
        targetUid = emailMatch.id;
        break;
      }
    }
  }

  if (!targetUid && input.applicationId) {
    const cleanAppId = sanitizeFirestoreId(input.applicationId, 'APP');
    const appSnap = await getDoc(doc(db, 'applications', cleanAppId)).catch(() => null);
    const appData = appSnap?.exists() ? (appSnap.data() as Record<string, unknown>) : null;
    if (isCandidateUidValid(appData?.applicantUid)) {
      targetUid = appData.applicantUid.trim();
    }
  }

  if (!targetUid && (canLookupAnyUser || canLookupSchoolTeacher)) {
    const appConstraints = canLookupAnyUser
      ? [where('targetEntityId', '==', cleanId), limit(5)]
      : [where('targetEntityId', '==', cleanId), where('schoolId', '==', cleanSchoolIdForLookup), limit(5)];
    const byTargetSnap = await getDocs(
      query(collection(db, 'applications'), ...appConstraints)
    ).catch(() => null);
    const appTargetMatch = byTargetSnap?.docs.find((d) =>
      isCandidateUidValid((d.data() as Record<string, unknown>)?.applicantUid)
    );
    if (appTargetMatch) {
      const appUid = (appTargetMatch.data() as Record<string, unknown>).applicantUid;
      if (isCandidateUidValid(appUid)) {
        targetUid = appUid.trim();
      }
    }
  }

  if (!targetUid) {
    return { ok: true, syncedUser: false, message: 'No ownerUid or matching user profile linked to entity.' };
  }

  try {
    const outcome = await reviewApplicationAndUserInFirestore({
      targetUid,
      applicationId: input.applicationId,
      decision: input.decision,
      role: input.role,
      schoolId: input.schoolId,
      teacherId: input.collectionName === 'teachers' ? cleanId : undefined,
      parentId: input.collectionName === 'parents' ? cleanId : undefined,
      email: input.email,
      displayName: input.displayName,
      note: input.note,
      actorRole: input.actorRole,
    });
    if (
      outcome.ok &&
      snap?.exists() &&
      existingEntityOwnerUid !== targetUid &&
      (canLookupAnyUser ||
        (input.actorRole === 'school_admin' &&
          (input.collectionName === 'teachers' || input.collectionName === 'parents')))
    ) {
      await updateDoc(doc(db, input.collectionName, cleanId), {
        ownerUid: targetUid,
        updatedAt: serverTimestamp(),
      }).catch((linkErr) => {
        const msg = linkErr instanceof Error ? linkErr.message : String(linkErr);
        console.warn(`[PSMS] Could not link ownerUid on ${input.collectionName}/${cleanId}:`, msg);
      });
    }
    return {
      ok: outcome.ok,
      syncedUser: outcome.ok && !outcome.deferredUserProfile,
      targetUid,
      rtdbSynced: outcome.rtdbSynced,
      ...(outcome.rtdbWarning ? { rtdbWarning: outcome.rtdbWarning } : {}),
      message: outcome.message,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, syncedUser: false, targetUid, message: msg };
  }
}

export async function removeRtdbEntityNode(path: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !path.trim()) return;
  try {
    await rtdbRemove(rtdbRef(rtdb, path));
  } catch {
    // Best-effort RTDB cleanup
  }
}

export async function executeClientCascadeDelete(input: {
  targetType: 'user' | 'school' | 'teacher' | 'student';
  targetId: string;
  schoolId?: string;
  reason?: string;
  actorRole: Role;
}): Promise<{ ok: boolean; usedCloudFunction: boolean; deletedPaths: string[]; errorMessage?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: true,
      usedCloudFunction: false,
      deletedPaths: [`local:${input.targetType}/${input.targetId}`],
    };
  }

  const cfResult = await callPermanentDeleteCascadeCloudFunction({
    targetType: input.targetType,
    targetId: input.targetId,
    schoolId: input.schoolId,
    reason: input.reason,
  });
  if (cfResult.ok) {
    return {
      ok: true,
      usedCloudFunction: true,
      deletedPaths: [`cf:${input.targetType}/${input.targetId}`],
    };
  }

  const plan = buildCascadeDeletePlan(input.targetType, input.targetId, input.schoolId);
  const deletedPaths: string[] = [];
  const primaryErrors: string[] = [];

  for (const docPath of plan.firestoreDocPaths) {
    const parts = docPath.split('/');
    try {
      if (parts.length === 2) {
        await deleteDoc(doc(db, parts[0], parts[1]));
        deletedPaths.push(docPath);
      } else if (parts.length === 4) {
        await deleteDoc(doc(db, parts[0], parts[1], parts[2], parts[3]));
        deletedPaths.push(docPath);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      if (!lower.includes('not-found') && (isVerifiedBootAdmin() || !lower.includes('permission'))) {
        primaryErrors.push(`Firestore(${docPath}): ${msg}`);
      }
    }
  }

  for (const rPath of plan.rtdbPaths) {
    try {
      await rtdbRemove(rtdbRef(rtdb, rPath));
      deletedPaths.push(`rtdb:${rPath}`);
    } catch {
      // RTDB cleanup is secondary
    }
  }

  for (const mScope of plan.mediaAssetScopes) {
    await deleteStorageFolderPrefix(mScope).catch(() => {});
    deletedPaths.push(`media_assets:${mScope}`);
  }

  await recordActivityLogInFirestore({
    actorRole: input.actorRole,
    actionType: 'PERMANENT_CASCADE_DELETE',
    targetType: input.targetType,
    targetId: plan.targetId,
    summary: `Cascade deleted ${input.targetType}:${plan.targetId} (${input.reason || 'Admin cleanup'})`,
    schoolId: input.schoolId,
  });

  if (primaryErrors.length > 0) {
    return {
      ok: false,
      usedCloudFunction: false,
      deletedPaths,
      errorMessage: primaryErrors[0],
    };
  }

  return {
    ok: true,
    usedCloudFunction: false,
    deletedPaths,
  };
}

// === Rule-Compliant Scoped Query Builder ===

function buildScopedConstraints(
  collectionName: string,
  maxLimit: number,
  scope?: FirestoreQueryScope
): QueryConstraint[] | null {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  if (isVerifiedBootAdmin() || scope?.role === 'central_admin') {
    return [limit(maxLimit)];
  }

  const cleanSchoolId = scope?.schoolId?.trim()
    ? sanitizeFirestoreId(scope.schoolId, '').slice(0, 64)
    : '';
  const cleanUid = scope?.uid?.trim() || user.uid;

  if (collectionName === 'users') {
    return [where('uid', '==', cleanUid), limit(1)];
  }
  if (!scope?.role || String(scope.role) === 'pending') {
    return null;
  }
  if (collectionName === 'applications') {
    return cleanSchoolId && scope?.role === 'school_admin'
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('applicantUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'activityLogs') {
    return [where('actorUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'notices') {
    if (cleanSchoolId && (scope?.role === 'school_admin' || scope?.role === 'teacher')) {
      return [where('schoolId', '==', cleanSchoolId), limit(maxLimit)];
    }
    return [where('audience', '==', 'all'), limit(maxLimit)];
  }
  if (collectionName === 'media_assets') {
    return [where('ownerUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'parents') {
    return scope?.role === 'school_admin' && cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('ownerUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'students') {
    if (scope?.role === 'guardian') {
      return [where('guardianUid', '==', cleanUid), limit(maxLimit)];
    }
    return cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('ownerUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'fees') {
    if (scope?.role === 'guardian') {
      return [where('guardianUid', '==', cleanUid), limit(maxLimit)];
    }
    return cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('ownerUid', '==', cleanUid), limit(maxLimit)];
  }
  if (
    scope?.role === 'guardian' &&
    (collectionName === 'enrollments' ||
      collectionName === 'teacher_assignments' ||
      collectionName === 'result_submissions' ||
      collectionName === 'benefit_programs' ||
      collectionName === 'beneficiaries' ||
      collectionName === 'benefit_distributions' ||
      collectionName === 'teacher_assignment_history')
  ) {
    return null;
  }
  if (
    scope?.role === 'guardian' &&
    (collectionName === 'attendance' ||
      collectionName === 'results' ||
      collectionName === 'student_leave_requests' ||
      collectionName === 'guardian_messages')
  ) {
    const childIds = Array.from(
      new Set(
        [scope.studentId, ...(scope.linkedStudentIds ?? [])]
          .map((id) => (id ? sanitizeFirestoreId(String(id), '').slice(0, 64) : ''))
          .filter(Boolean)
      )
    );
    if (childIds.length === 0) return null;
    if (
      (collectionName === 'student_leave_requests' || collectionName === 'guardian_messages') &&
      !cleanSchoolId
    ) {
      return null;
    }
    if (collectionName === 'student_leave_requests' || collectionName === 'guardian_messages') {
      return childIds.length === 1
        ? [where('schoolId', '==', cleanSchoolId), where('studentId', '==', childIds[0]), limit(maxLimit)]
        : [where('schoolId', '==', cleanSchoolId), where('studentId', 'in', childIds.slice(0, 10)), limit(maxLimit)];
    }
    return childIds.length === 1
      ? [where('studentId', '==', childIds[0]), limit(maxLimit)]
      : [where('studentId', 'in', childIds.slice(0, 10)), limit(maxLimit)];
  }
  if (scope?.role === 'guardian' && !cleanSchoolId) {
    return null;
  }
  if (collectionName === 'attendance') {
    return cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('recordedByUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'exams') {
    return cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('createdByUid', '==', cleanUid), limit(maxLimit)];
  }
  if (collectionName === 'results') {
    return cleanSchoolId
      ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
      : [where('publishedByUid', '==', cleanUid), limit(maxLimit)];
  }

  return cleanSchoolId
    ? [where('schoolId', '==', cleanSchoolId), limit(maxLimit)]
    : [where('ownerUid', '==', cleanUid), limit(maxLimit)];
}

function reportListenerError(
  collectionName: string,
  err: { message?: string; code?: string },
  onError?: (err: string) => void
): void {
  const msg = err?.message || String(err);
  console.error(`Firestore listener error (${collectionName}):`, {
    code: err?.code ?? classifyFirestoreErrorCode(msg),
    message: msg,
    uid: auth.currentUser?.uid ?? null,
    emailVerified: Boolean(auth.currentUser?.emailVerified),
  });
  onError?.(`${collectionName}: ${msg}`);
}

function subscribeCollectionGeneric<T>(
  collectionName: string,
  maxLimit: number,
  onData: (rows: T[]) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  const constraints = buildScopedConstraints(collectionName, maxLimit, scope);
  if (!constraints) return () => {};
  return onSnapshot(
    query(collection(db, collectionName), ...constraints),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as T));
    },
    (err) => reportListenerError(collectionName, err, onError)
  );
}

// === Live Firestore Subscriptions (Active when verified Firebase user is signed in) ===

export function subscribeFirestoreUsers(
  onData: (users: FirestoreUserProfile[]) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric<FirestoreUserProfile>('users', 80, onData, onError, scope);
}

export function subscribeFirestoreApplications(
  onData: (apps: FirestoreApplicationRecord[]) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  const constraints = buildScopedConstraints('applications', 80, scope);
  if (!constraints) return () => {};
  return onSnapshot(
    query(collection(db, 'applications'), ...constraints),
    (snap) => {
      const rows = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          applicationId: String(raw.applicationId ?? d.id),
          applicantUid: String(raw.applicantUid ?? ''),
          requestedRole: (raw.requestedRole as Role) ?? 'teacher',
          applicationType:
            (raw.applicationType as FirestoreApplicationRecord['applicationType']) ?? 'school',
          schoolId: String(raw.schoolId ?? 'global'),
          applicantName: String(raw.applicantName ?? 'Applicant'),
          targetEntityId: String(raw.targetEntityId ?? d.id),
          status: (raw.status as FirestoreApplicationRecord['status']) ?? 'pending',
          details: String(raw.details ?? ''),
          reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : undefined,
          reviewNote: typeof raw.reviewNote === 'string' ? raw.reviewNote : undefined,
          updatedAtLabel: formatTs(raw.updatedAt),
        };
      });
      onData(rows);
    },
    (err) => reportListenerError('applications', err, onError)
  );
}

export function subscribeFirestoreActivityLogs(
  onData: (logs: FirestoreActivityLogRecord[]) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  const constraints = buildScopedConstraints('activityLogs', 40, scope);
  if (!constraints) return () => {};
  return onSnapshot(
    query(collection(db, 'activityLogs'), ...constraints),
    (snap) => {
      const rows = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          actorUid: String(raw.actorUid ?? ''),
          actorRole: (raw.actorRole as Role) ?? 'central_admin',
          actionType: String(raw.actionType ?? 'UPDATE'),
          targetType: String(raw.targetType ?? 'system'),
          targetId: String(raw.targetId ?? ''),
          summary: String(raw.summary ?? ''),
          schoolId: typeof raw.schoolId === 'string' ? raw.schoolId : undefined,
          createdAtLabel: formatTs(raw.createdAt),
        };
      });
      onData(rows);
    },
    (err) => reportListenerError('activityLogs', err, onError)
  );
}

export function subscribeFirestoreSchools(
  onData: (schools: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('schools', 100, onData, onError, scope);
}

export function subscribeFirestoreNotices(
  onData: (notices: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('notices', 60, onData, onError, scope);
}

export function subscribeFirestoreTeachers(
  onData: (teachers: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('teachers', 150, onData, onError, scope);
}

export function subscribeFirestoreStudents(
  onData: (students: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('students', 250, onData, onError, scope);
}

export function subscribeFirestoreParents(
  onData: (parents: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('parents', 120, onData, onError, scope);
}

export function subscribeFirestoreClasses(
  onData: (classes: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('classes', 150, onData, onError, scope);
}

export function subscribeFirestoreSubjects(
  onData: (subjects: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('subjects', 200, onData, onError, scope);
}

export function subscribeFirestoreAcademicYears(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('academic_years', 100, onData, onError, scope);
}

export function subscribeFirestoreTeacherAssignments(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('teacher_assignments', 200, onData, onError, scope);
}

export function subscribeFirestoreRoutines(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('routines', 200, onData, onError, scope);
}

export function subscribeFirestoreLessons(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('lessons', 200, onData, onError, scope);
}

export function subscribeFirestoreExamRoutines(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('exam_routines', 100, onData, onError, scope);
}

export function subscribeFirestoreAttendance(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('attendance', 250, onData, onError, scope);
}

export function subscribeFirestoreExams(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('exams', 100, onData, onError, scope);
}

export function subscribeFirestoreResults(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('results', 300, onData, onError, scope);
}

export function subscribeFirestoreResultSubmissions(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('result_submissions', 200, onData, onError, scope);
}

export function subscribeFirestoreFees(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('fees', 200, onData, onError, scope);
}

export function subscribeFirestoreSchoolConfigs(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('school_configs', 200, onData, onError, scope);
}

export function subscribeFirestoreStudentLeaveRequests(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('student_leave_requests', 80, onData, onError, scope);
}

export function subscribeFirestoreGuardianMessages(
  onData: (records: Array<Record<string, unknown>>) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope
): () => void {
  return subscribeCollectionGeneric('guardian_messages', 100, onData, onError, scope);
}

export interface FirestoreMediaAssetSummary {
  assetId: string;
  ownerUid: string;
  category: 'profile_photos' | 'profile_covers' | 'school_covers' | 'school_logos' | 'documents' | 'notices';
  scopeId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export function subscribeFirestoreMediaAssets(
  onData: (assets: FirestoreMediaAssetSummary[]) => void,
  onError?: (err: string) => void,
  scope?: FirestoreQueryScope,
  onRemovedAssets?: (removed: FirestoreMediaAssetSummary[]) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return () => {};

  const ownerUnsub = onSnapshot(
    query(collection(db, 'media_assets'), where('ownerUid', '==', user.uid), limit(40)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FirestoreMediaAssetSummary));
      if (onRemovedAssets) {
        const removed = snap
          .docChanges()
          .filter((ch) => ch.type === 'removed')
          .map((ch) => ch.doc.data() as FirestoreMediaAssetSummary);
        if (removed.length > 0) onRemovedAssets(removed);
      }
    },
    (err) => reportListenerError('media_assets(owner)', err, onError)
  );

  const cleanSchoolId = scope?.schoolId?.trim()
    ? sanitizeFirestoreId(scope.schoolId, '').slice(0, 64)
    : '';
  const shouldAlsoListenSchool =
    cleanSchoolId.length > 0 &&
    !isVerifiedBootAdmin() &&
    scope?.role !== 'central_admin' &&
    (scope?.role === 'school_admin' || scope?.role === 'teacher');

  if (!shouldAlsoListenSchool) {
    return ownerUnsub;
  }

  const schoolUnsub = onSnapshot(
    query(collection(db, 'media_assets'), where('schoolId', '==', cleanSchoolId), limit(40)),
    (snap) => {
      onData(snap.docs.map((d) => d.data() as FirestoreMediaAssetSummary));
      if (onRemovedAssets) {
        const removed = snap
          .docChanges()
          .filter((ch) => ch.type === 'removed')
          .map((ch) => ch.doc.data() as FirestoreMediaAssetSummary);
        if (removed.length > 0) onRemovedAssets(removed);
      }
    },
    (err) => reportListenerError('media_assets(school)', err, onError)
  );

  return () => {
    ownerUnsub();
    schoolUnsub();
  };
}

const HYDRATED_COLLECTIONS = [
  ['users', 80],
  ['schools', 100],
  ['teachers', 150],
  ['students', 250],
  ['enrollments', 300],
  ['parents', 120],
  ['applications', 100],
  ['classes', 500],
  ['subjects', 500],
  ['academic_years', 100],
  ['teacher_assignments', 200],
  ['routines', 200],
  ['lessons', 200],
  ['exam_routines', 100],
  ['attendance', 250],
  ['exams', 100],
  ['results', 300],
  ['result_submissions', 200],
  ['fees', 200],
  ['school_configs', 500],
  ['notices', 60],
  ['benefit_programs', 100],
  ['beneficiaries', 300],
  ['benefit_distributions', 400],
  ['teacher_assignment_history', 200],
  ['media_assets', 40],
] as const;

export async function hydrateFirestoreCollections(
  scope?: FirestoreQueryScope
): Promise<{
  ok: boolean;
  collections: Record<string, Array<Record<string, unknown>>>;
  errors: Record<string, string>;
}> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return {
      ok: false,
      collections: {},
      errors: { auth: 'Verified Firebase sign-in required.' },
    };
  }

  const collections: Record<string, Array<Record<string, unknown>>> = {};
  const errors: Record<string, string> = {};

  await Promise.all(
    HYDRATED_COLLECTIONS.map(async ([name, maxLimit]) => {
      const constraints = buildScopedConstraints(name, maxLimit, scope);
      if (!constraints) {
        collections[name] = [];
        return;
      }
      try {
        const snap = await getDocs(query(collection(db, name), ...constraints));
        collections[name] = snap.docs.map((d) => ({
          ...(d.data() as Record<string, unknown>),
          _docId: d.id,
        }));
      } catch (err) {
        errors[name] = err instanceof Error ? err.message : String(err);
        collections[name] = [];
      }
    })
  );

  const cleanSchoolId = scope?.schoolId?.trim()
    ? sanitizeFirestoreId(scope.schoolId, '').slice(0, 64)
    : '';
  if (
    cleanSchoolId &&
    !isVerifiedBootAdmin() &&
    scope?.role !== 'central_admin' &&
    (scope?.role === 'school_admin' || scope?.role === 'teacher')
  ) {
    try {
      const schoolMediaSnap = await getDocs(
        query(collection(db, 'media_assets'), where('schoolId', '==', cleanSchoolId), limit(40))
      );
      const existingMap = new Map<string, Record<string, unknown>>();
      (collections.media_assets ?? []).forEach((item) => {
        existingMap.set(String(item._docId || item.assetId || ''), item);
      });
      schoolMediaSnap.docs.forEach((d) => {
        existingMap.set(d.id, { ...(d.data() as Record<string, unknown>), _docId: d.id });
      });
      collections.media_assets = Array.from(existingMap.values());
    } catch {
      // Optional school media supplement; owner query remains primary
    }
  }

  return {
    ok: Object.keys(errors).length === 0,
    collections,
    errors,
  };
}

export interface FirestoreUserPreferencesDoc {
  uid: string;
  lang: 'bn' | 'en';
  theme: 'light' | 'dark' | 'system';
  fontSize: 'small' | 'normal' | 'large';
  pushNotifications: boolean;
  emailNotifications: boolean;
}

export async function saveFirestoreUserPreferences(input: {
  lang: 'bn' | 'en';
  theme: 'light' | 'dark' | 'system';
  fontSize?: 'small' | 'normal' | 'large';
  pushNotifications?: boolean;
  emailNotifications?: boolean;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  try {
    const safeLang = input.lang === 'en' ? 'en' : 'bn';
    const safeTheme =
      input.theme === 'dark' || input.theme === 'system' ? input.theme : 'light';
    const safeFont =
      input.fontSize === 'small' || input.fontSize === 'large' ? input.fontSize : 'normal';
    await setDoc(
      doc(db, 'users', user.uid, 'private', 'preferences'),
      {
        uid: user.uid,
        lang: safeLang,
        theme: safeTheme,
        fontSize: safeFont,
        pushNotifications: Boolean(input.pushNotifications ?? true),
        emailNotifications: Boolean(input.emailNotifications ?? false),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch {
    return false;
  }
}

export async function loadFirestoreUserPreferences(
  uid?: string
): Promise<FirestoreUserPreferencesDoc | null> {
  const user = auth.currentUser;
  const targetUid = (uid || user?.uid || '').trim();
  if (!user || !user.emailVerified || !targetUid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid, 'private', 'preferences'));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      uid: String(data.uid ?? targetUid),
      lang: data.lang === 'en' ? 'en' : 'bn',
      theme: data.theme === 'dark' || data.theme === 'system' ? data.theme : 'light',
      fontSize: data.fontSize === 'small' || data.fontSize === 'large' ? data.fontSize : 'normal',
      pushNotifications: Boolean(data.pushNotifications ?? true),
      emailNotifications: Boolean(data.emailNotifications ?? false),
    };
  } catch {
    return null;
  }
}

// === Interactive Onboarding, Account Lifecycle & Security Sessions ===

export async function loadUserOnboardingFromFirestore(
  userId: string,
  role: Role
): Promise<OnboardingProgressRecord | null> {
  const user = auth.currentUser;
  const cleanId = sanitizeFirestoreId(userId);
  if (!user || !cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'user_onboarding', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return sanitizeOnboardingProgress(data, cleanId, role);
  } catch {
    return null;
  }
}

export async function saveUserOnboardingToFirestore(
  progress: OnboardingProgressRecord
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanId = sanitizeFirestoreId(progress.userId);
  if (!user || !cleanId || user.uid !== cleanId) return false;
  try {
    await setDoc(doc(db, 'user_onboarding', cleanId), {
      userId: cleanId,
      userRole: progress.userRole,
      onboardingCompleted: Boolean(progress.onboardingCompleted),
      tutorialSkipped: Boolean(progress.tutorialSkipped),
      hideFutureIntroduction: Boolean(progress.hideFutureIntroduction),
      currentTutorialStep: Math.max(0, Math.round(progress.currentTutorialStep)),
      completedTutorials: progress.completedTutorials.slice(0, 100),
      lastTutorialViewed: progress.lastTutorialViewed ?? null,
      seenUpdateIds: progress.seenUpdateIds.slice(0, 100),
      tutorialVersion: progress.tutorialVersion.slice(0, 32),
      lastUpdated: progress.lastUpdated.slice(0, 48),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadAccountLifecycleFromFirestore(
  userId: string
): Promise<UserAccountLifecycleRecord | null> {
  const user = auth.currentUser;
  const cleanId = sanitizeFirestoreId(userId);
  if (!user || !user.emailVerified || !cleanId) return null;
  try {
    const snap = await getDoc(doc(db, 'user_account_lifecycle', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      userId: String(data.userId ?? cleanId),
      email: String(data.email ?? ''),
      role: (data.role as Role) || 'guardian',
      schoolId: typeof data.schoolId === 'string' ? data.schoolId : undefined,
      status: (data.status as UserAccountLifecycleRecord['status']) || 'active',
      deactivatedAt: typeof data.deactivatedAt === 'string' ? data.deactivatedAt : undefined,
      reactivatedAt: typeof data.reactivatedAt === 'string' ? data.reactivatedAt : undefined,
      deletionRequestedAt:
        typeof data.deletionRequestedAt === 'string' ? data.deletionRequestedAt : undefined,
      deletionScheduledAt:
        typeof data.deletionScheduledAt === 'string' ? data.deletionScheduledAt : undefined,
      deletionCancelledAt:
        typeof data.deletionCancelledAt === 'string' ? data.deletionCancelledAt : undefined,
      reason: typeof data.reason === 'string' ? data.reason : undefined,
      replacementAdminEmail:
        typeof data.replacementAdminEmail === 'string' ? data.replacementAdminEmail : undefined,
      sessionEpoch: typeof data.sessionEpoch === 'number' ? data.sessionEpoch : 1,
      twoFactorEnabled: Boolean(data.twoFactorEnabled),
      mobileVerified: Boolean(data.mobileVerified),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveAccountLifecycleToFirestore(
  record: UserAccountLifecycleRecord
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanId = sanitizeFirestoreId(record.userId);
  if (!user || !user.emailVerified || !cleanId) return false;
  try {
    const ref = doc(db, 'user_account_lifecycle', cleanId);
    const existingSnap = await getDoc(ref).catch(() => null);
    const basePayload: Record<string, unknown> = {
      userId: cleanId,
      email: record.email.trim().slice(0, 254),
      role: record.role,
      ...(record.schoolId ? { schoolId: record.schoolId.slice(0, 64) } : {}),
      status: record.status,
      deactivatedAt: record.deactivatedAt ?? null,
      reactivatedAt: record.reactivatedAt ?? null,
      deletionRequestedAt: record.deletionRequestedAt ?? null,
      deletionScheduledAt: record.deletionScheduledAt ?? null,
      deletionCancelledAt: record.deletionCancelledAt ?? null,
      reason: record.reason ? record.reason.slice(0, 300) : null,
      replacementAdminEmail: record.replacementAdminEmail
        ? record.replacementAdminEmail.slice(0, 254)
        : null,
      sessionEpoch: Math.max(1, Math.round(record.sessionEpoch || 1)),
      twoFactorEnabled: Boolean(record.twoFactorEnabled),
      mobileVerified: Boolean(record.mobileVerified),
      updatedAt: serverTimestamp(),
    };
    if (!existingSnap || !existingSnap.exists()) {
      basePayload.createdAt = serverTimestamp();
    } else {
      basePayload.createdAt = existingSnap.data()?.createdAt ?? serverTimestamp();
    }
    await setDoc(ref, basePayload);

    if (user.uid === cleanId) {
      const isRestoredActive = record.status === 'active';
      await updateDoc(doc(db, 'users', cleanId), {
        accountLifecycleStatus: record.status,
        ...(isRestoredActive
          ? {
              deletionRequestedAt: deleteField(),
              deletionScheduledAt: deleteField(),
            }
          : {
              ...(record.deletionRequestedAt ? { deletionRequestedAt: record.deletionRequestedAt } : {}),
              ...(record.deletionScheduledAt ? { deletionScheduledAt: record.deletionScheduledAt } : {}),
            }),
        ...(record.deletionCancelledAt ? { deletionCancelledAt: record.deletionCancelledAt } : {}),
        sessionEpoch: Math.max(1, Math.round(record.sessionEpoch || 1)),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

export async function recordSecurityDeviceAndLoginEvent(params: {
  uid: string;
  deviceId: string;
  deviceName: string;
  browser: string;
  os: string;
  ipAddress?: string;
  eventType: UserLoginEventRecord['eventType'];
  status: 'success' | 'blocked' | 'warning';
  isUnknownDevice?: boolean;
  note?: string;
  sessionEpoch?: number;
}): Promise<boolean> {
  const user = auth.currentUser;
  const cleanUid = sanitizeFirestoreId(params.uid);
  const cleanDeviceId = sanitizeFirestoreId(params.deviceId);
  if (!user || !user.emailVerified || !cleanUid || !cleanDeviceId || user.uid !== cleanUid) {
    return false;
  }
  const nowIso = new Date().toISOString();
  try {
    const rootRef = doc(db, 'user_security_sessions', cleanUid);
    const rootSnap = await getDoc(rootRef).catch(() => null);
    const currentEpoch =
      typeof params.sessionEpoch === 'number'
        ? params.sessionEpoch
        : Number(rootSnap?.data()?.sessionEpoch ?? 1);

    await setDoc(rootRef, {
      userId: cleanUid,
      sessionEpoch: Math.max(1, Math.round(currentEpoch)),
      lastLogoutAllAt: (rootSnap?.data()?.lastLogoutAllAt as string | null) ?? null,
      updatedAt: serverTimestamp(),
    });

    const devRef = doc(db, 'user_security_sessions', cleanUid, 'devices', cleanDeviceId);
    const devSnap = await getDoc(devRef).catch(() => null);
    await setDoc(devRef, {
      deviceId: cleanDeviceId,
      userId: cleanUid,
      deviceName: params.deviceName.slice(0, 120),
      browser: params.browser.slice(0, 80),
      os: params.os.slice(0, 80),
      ipAddress: (params.ipAddress || 'Browser Session').slice(0, 80),
      status: 'active',
      sessionEpoch: Math.max(1, Math.round(currentEpoch)),
      lastActiveAt: nowIso,
      createdAt: devSnap?.exists() ? devSnap.data()?.createdAt ?? serverTimestamp() : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const eventId = sanitizeFirestoreId(`evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    await setDoc(doc(db, 'user_security_sessions', cleanUid, 'login_events', eventId), {
      eventId,
      userId: cleanUid,
      eventType: params.eventType,
      deviceName: params.deviceName.slice(0, 120),
      browser: params.browser.slice(0, 80),
      ipAddress: (params.ipAddress || 'Browser Session').slice(0, 80),
      status: params.status,
      isUnknownDevice: Boolean(params.isUnknownDevice),
      note: (params.note || '').slice(0, 240),
      timestamp: nowIso,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadSecuritySessionsFromFirestore(uid: string): Promise<{
  sessionEpoch: number;
  lastLogoutAllAt?: string | null;
  devices: UserSecurityDeviceRecord[];
  loginEvents: UserLoginEventRecord[];
} | null> {
  const user = auth.currentUser;
  const cleanUid = sanitizeFirestoreId(uid);
  if (!user || !user.emailVerified || !cleanUid) return null;
  try {
    const [rootSnap, devicesSnap, eventsSnap] = await Promise.all([
      getDoc(doc(db, 'user_security_sessions', cleanUid)).catch(() => null),
      getDocs(query(collection(db, 'user_security_sessions', cleanUid, 'devices'), limit(25))).catch(() => null),
      getDocs(query(collection(db, 'user_security_sessions', cleanUid, 'login_events'), limit(40))).catch(() => null),
    ]);
    const sessionEpoch = Number(rootSnap?.data()?.sessionEpoch ?? 1);
    const lastLogoutAllAt =
      typeof rootSnap?.data()?.lastLogoutAllAt === 'string'
        ? String(rootSnap.data()?.lastLogoutAllAt)
        : null;
    const devices: UserSecurityDeviceRecord[] = (devicesSnap?.docs ?? [])
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          deviceId: String(raw.deviceId ?? d.id),
          userId: String(raw.userId ?? cleanUid),
          deviceName: String(raw.deviceName ?? 'Browser'),
          browser: String(raw.browser ?? 'Browser'),
          os: String(raw.os ?? 'OS'),
          ipAddress: String(raw.ipAddress ?? 'Browser Session'),
          status: (raw.status === 'revoked' ? 'revoked' : 'active') as 'active' | 'revoked',
          sessionEpoch: Number(raw.sessionEpoch ?? 1),
          lastActiveAt: String(raw.lastActiveAt ?? ''),
          createdAt: typeof raw.lastActiveAt === 'string' ? raw.lastActiveAt : new Date().toISOString(),
        };
      })
      .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));

    const loginEvents: UserLoginEventRecord[] = (eventsSnap?.docs ?? [])
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          eventId: String(raw.eventId ?? d.id),
          userId: String(raw.userId ?? cleanUid),
          eventType: (raw.eventType as UserLoginEventRecord['eventType']) || 'login_success',
          deviceName: String(raw.deviceName ?? 'Browser'),
          browser: String(raw.browser ?? 'Browser'),
          ipAddress: String(raw.ipAddress ?? 'Browser Session'),
          status: (raw.status === 'blocked' || raw.status === 'warning' ? raw.status : 'success') as
            | 'success'
            | 'blocked'
            | 'warning',
          isUnknownDevice: Boolean(raw.isUnknownDevice),
          note: typeof raw.note === 'string' ? raw.note : undefined,
          timestamp: String(raw.timestamp ?? ''),
        };
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    return { sessionEpoch, lastLogoutAllAt, devices, loginEvents };
  } catch {
    return null;
  }
}

export async function revokeAllSecuritySessionsInFirestore(
  uid: string,
  currentDeviceId: string
): Promise<number | null> {
  const user = auth.currentUser;
  const cleanUid = sanitizeFirestoreId(uid);
  const cleanDevId = sanitizeFirestoreId(currentDeviceId);
  if (!user || !user.emailVerified || !cleanUid || user.uid !== cleanUid) return null;
  try {
    const rootRef = doc(db, 'user_security_sessions', cleanUid);
    const rootSnap = await getDoc(rootRef).catch(() => null);
    const nextEpoch = Math.max(2, Number(rootSnap?.data()?.sessionEpoch ?? 1) + 1);
    const nowIso = new Date().toISOString();

    await setDoc(rootRef, {
      userId: cleanUid,
      sessionEpoch: nextEpoch,
      lastLogoutAllAt: nowIso,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', cleanUid), {
      sessionEpoch: nextEpoch,
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const devicesSnap = await getDocs(
      collection(db, 'user_security_sessions', cleanUid, 'devices')
    ).catch(() => null);
    if (devicesSnap) {
      await Promise.all(
        devicesSnap.docs
          .filter((d) => d.id !== cleanDevId)
          .map((d) =>
            updateDoc(d.ref, {
              status: 'revoked',
              updatedAt: serverTimestamp(),
            }).catch(() => {})
          )
      );
    }

    const eventId = sanitizeFirestoreId(`evt_${Date.now()}_revoke`);
    await setDoc(doc(db, 'user_security_sessions', cleanUid, 'login_events', eventId), {
      eventId,
      userId: cleanUid,
      eventType: 'logout_all_devices',
      deviceName: 'Current Session',
      browser: 'Active Browser',
      ipAddress: 'Current Device',
      status: 'success',
      isUnknownDevice: false,
      note: 'All other active device sessions revoked',
      timestamp: nowIso,
      createdAt: serverTimestamp(),
    }).catch(() => {});

    return nextEpoch;
  } catch {
    return null;
  }
}

export interface FirestoreResultPublicationSummary {
  publicationId: string;
  schoolId: string;
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  className: string;
  academicYear: string;
  status: 'draft' | 'approved' | 'scheduled' | 'published' | 'unpublished' | 'republished';
  currentVersion: number;
  currentVerificationId?: string;
  publicPortalEnabled?: boolean;
  showMeritList?: boolean;
  scheduledPublishAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  ownerUid: string;
}

export interface FirestoreResultVersionInput {
  versionNumber: number;
  verificationId: string;
  status: 'published' | 'republished';
  revisionReason: string;
  publishedBy: string;
  publishedAt: string;
  changedCount: number;
  entries: Array<Record<string, unknown>>;
}

export async function syncResultPublicationToFirestore(
  pub: {
    id: string;
    schoolId: string;
    examId: string;
    examTitleBn: string;
    examTitleEn: string;
    className: string;
    academicYear: string;
    status: FirestoreResultPublicationSummary['status'];
    currentVersion: number;
    currentVerificationId?: string;
    scheduledPublishAt?: string;
    publishedAt?: string;
    publishedBy?: string;
  },
  options: { publicPortalEnabled: boolean; showMeritList: boolean }
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const pubId = sanitizeFirestoreId(pub.id);
  const schoolId = sanitizeFirestoreId(pub.schoolId);
  const examId = sanitizeFirestoreId(pub.examId);
  if (!pubId || !schoolId || !examId) {
    return { ok: false, error: 'Invalid publication/school/exam identifier.' };
  }
  const ref = doc(db, 'result_publications', pubId);
  try {
    const existing = await getDoc(ref).catch(() => null);
    const basePayload = {
      publicationId: pubId,
      schoolId,
      examId,
      examTitleBn: String(pub.examTitleBn || '').slice(0, 200),
      examTitleEn: String(pub.examTitleEn || '').slice(0, 200),
      className: String(pub.className || '').slice(0, 64),
      academicYear: String(pub.academicYear || '').slice(0, 32),
      status: pub.status,
      currentVersion: Math.max(0, Math.trunc(Number(pub.currentVersion) || 0)),
      ...(pub.currentVerificationId
        ? { currentVerificationId: String(pub.currentVerificationId).slice(0, 80) }
        : {}),
      publicPortalEnabled: Boolean(options.publicPortalEnabled),
      showMeritList: Boolean(options.showMeritList),
      ...(pub.scheduledPublishAt
        ? { scheduledPublishAt: String(pub.scheduledPublishAt).slice(0, 64) }
        : {}),
      ...(pub.publishedAt ? { publishedAt: String(pub.publishedAt).slice(0, 64) } : {}),
      ...(pub.publishedBy ? { publishedBy: String(pub.publishedBy).slice(0, 120) } : {}),
      updatedAt: serverTimestamp(),
    };
    if (existing?.exists()) {
      await updateDoc(ref, basePayload);
    } else {
      await setDoc(ref, {
        ...basePayload,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    void runRtdbMirrorWriteBestEffort(`schools/${schoolId}/result_publications/${pubId}`, {
      publicationId: pubId,
      schoolId,
      examId,
      examTitleBn: basePayload.examTitleBn,
      examTitleEn: basePayload.examTitleEn,
      className: basePayload.className,
      academicYear: basePayload.academicYear,
      status: basePayload.status,
      currentVersion: basePayload.currentVersion,
      publicPortalEnabled: basePayload.publicPortalEnabled,
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to sync result publication to Firestore.';
    return { ok: false, error: msg };
  }
}

export async function syncResultVersionToFirestore(
  publicationId: string,
  schoolId: string,
  examId: string,
  version: FirestoreResultVersionInput
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const pubId = sanitizeFirestoreId(publicationId);
  const schId = sanitizeFirestoreId(schoolId);
  const exId = sanitizeFirestoreId(examId);
  const versionId = sanitizeFirestoreId(`v${Math.max(1, Math.trunc(version.versionNumber))}`);
  if (!pubId || !schId || !exId || !versionId) {
    return { ok: false, error: 'Invalid result version identifiers.' };
  }
  const ref = doc(db, 'result_publications', pubId, 'versions', versionId);
  try {
    const snap = await getDoc(ref).catch(() => null);
    if (snap?.exists()) {
      // Immutable snapshot already exists — never overwrite!
      return { ok: true };
    }
    await setDoc(ref, {
      versionId,
      publicationId: pubId,
      schoolId: schId,
      examId: exId,
      versionNumber: Math.max(1, Math.trunc(version.versionNumber)),
      verificationId: String(version.verificationId || '').slice(0, 80),
      status: version.status,
      revisionReason: String(version.revisionReason || 'Result Publication').slice(0, 400),
      publishedBy: String(version.publishedBy || 'Admin').slice(0, 120),
      publishedAt: String(version.publishedAt || new Date().toISOString()).slice(0, 64),
      changedCount: Math.max(0, Math.trunc(Number(version.changedCount) || 0)),
      entries: Array.isArray(version.entries) ? version.entries.slice(0, 500) : [],
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to write immutable result version.';
    return { ok: false, error: msg };
  }
}

export function subscribeFirestoreResultPublications(
  onUpdate: (rows: FirestoreResultPublicationSummary[]) => void,
  onError?: (err: unknown, path: string) => void,
  scope?: { role?: Role; schoolId?: string }
): () => void {
  const path = 'result_publications';
  const constraints: QueryConstraint[] = [];
  if (scope?.role !== 'central_admin' && scope?.schoolId) {
    constraints.push(where('schoolId', '==', sanitizeFirestoreId(scope.schoolId)));
  }
  if (scope?.role === 'guardian' || scope?.role === 'teacher') {
    constraints.push(where('status', 'in', ['published', 'republished']));
  }
  constraints.push(limit(100));
  const q = query(collection(db, path), ...constraints);
  return onSnapshot(
    q,
    (snap) => {
      const rows: FirestoreResultPublicationSummary[] = snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          publicationId: String(raw.publicationId || d.id),
          schoolId: String(raw.schoolId || ''),
          examId: String(raw.examId || ''),
          examTitleBn: String(raw.examTitleBn || ''),
          examTitleEn: String(raw.examTitleEn || ''),
          className: String(raw.className || ''),
          academicYear: String(raw.academicYear || ''),
          status: (raw.status as FirestoreResultPublicationSummary['status']) || 'draft',
          currentVersion: Number(raw.currentVersion || 0),
          currentVerificationId: raw.currentVerificationId ? String(raw.currentVerificationId) : undefined,
          publicPortalEnabled: Boolean(raw.publicPortalEnabled),
          showMeritList: raw.showMeritList !== false,
          scheduledPublishAt: raw.scheduledPublishAt ? String(raw.scheduledPublishAt) : undefined,
          publishedAt: raw.publishedAt ? String(raw.publishedAt) : undefined,
          publishedBy: raw.publishedBy ? String(raw.publishedBy) : undefined,
          ownerUid: String(raw.ownerUid || ''),
        };
      });
      onUpdate(rows);
    },
    (err) => onError?.(err, path)
  );
}

export async function fetchPublicResultPublicationFromFirestore(
  schoolId: string,
  examId: string
): Promise<FirestoreResultPublicationSummary | null> {
  const safeSch = String(schoolId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const safeEx = String(examId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const pubId = sanitizeFirestoreId(`respub_${safeSch}_${safeEx}`.slice(0, 96));
  if (!pubId) return null;
  try {
    const snap = await getDoc(doc(db, 'result_publications', pubId));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    if (
      (raw.status !== 'published' && raw.status !== 'republished') ||
      raw.publicPortalEnabled !== true
    ) {
      return null;
    }
    return {
      publicationId: String(raw.publicationId || snap.id),
      schoolId: String(raw.schoolId || ''),
      examId: String(raw.examId || ''),
      examTitleBn: String(raw.examTitleBn || ''),
      examTitleEn: String(raw.examTitleEn || ''),
      className: String(raw.className || ''),
      academicYear: String(raw.academicYear || ''),
      status: raw.status as FirestoreResultPublicationSummary['status'],
      currentVersion: Number(raw.currentVersion || 0),
      currentVerificationId: raw.currentVerificationId ? String(raw.currentVerificationId) : undefined,
      publicPortalEnabled: true,
      showMeritList: raw.showMeritList !== false,
      publishedAt: raw.publishedAt ? String(raw.publishedAt) : undefined,
      publishedBy: raw.publishedBy ? String(raw.publishedBy) : undefined,
      ownerUid: String(raw.ownerUid || ''),
    };
  } catch {
    return null;
  }
}

export interface FirestoreResultVersionDoc {
  versionId: string;
  versionNumber: number;
  verificationId: string;
  status: 'published' | 'republished';
  revisionReason: string;
  publishedBy: string;
  publishedAt: string;
  changedCount: number;
  entries: Array<Record<string, unknown>>;
}

export async function fetchResultVersionsFromFirestore(
  publicationId: string
): Promise<{ ok: boolean; versions: FirestoreResultVersionDoc[]; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, versions: [], error: 'Verified Firebase session required.' };
  }
  const pubId = sanitizeFirestoreId(publicationId);
  if (!pubId) return { ok: false, versions: [], error: 'Invalid publication ID.' };
  try {
    const q = query(collection(db, 'result_publications', pubId, 'versions'), limit(50));
    const snap = await getDocs(q);
    const versions: FirestoreResultVersionDoc[] = snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          versionId: String(raw.versionId || d.id),
          versionNumber: Math.max(1, Number(raw.versionNumber || 1)),
          verificationId: String(raw.verificationId || ''),
          status: (raw.status === 'republished' ? 'republished' : 'published') as
            | 'published'
            | 'republished',
          revisionReason: String(raw.revisionReason || 'Result Publication'),
          publishedBy: String(raw.publishedBy || 'Admin'),
          publishedAt: String(raw.publishedAt || ''),
          changedCount: Math.max(0, Number(raw.changedCount || 0)),
          entries: Array.isArray(raw.entries)
            ? (raw.entries as Array<Record<string, unknown>>)
            : [],
        };
      })
      .sort((a, b) => a.versionNumber - b.versionNumber);
    return { ok: true, versions };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to fetch result versions.';
    return { ok: false, versions: [], error: msg };
  }
}

/* -------------------------------------------------------------------------- */
/*  School Document & Certificate Management (6 hardened collections)         */
/* -------------------------------------------------------------------------- */

export async function allocateDocumentSerialTransaction(
  schoolId: string,
  academicYear: string,
  docTypeCode: string
): Promise<number | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const safeSchool = sanitizeFirestoreId(schoolId);
  const safeYear = String(academicYear || new Date().getFullYear()).replace(/[^0-9]/g, '').slice(0, 8) || String(new Date().getFullYear());
  const safeType = String(docTypeCode || 'DOC').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'DOC';
  const counterId = sanitizeFirestoreId(`${safeSchool}_${safeYear}_${safeType}`.slice(0, 96));
  if (!safeSchool || !counterId) return null;

  const counterRef = doc(db, 'documentSerialCounters', counterId);
  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, {
          counterId,
          schoolId: safeSchool,
          academicYear: safeYear,
          docTypeCode: safeType,
          lastSequence: 1,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const raw = snap.data() as Record<string, unknown>;
      const prev = Math.max(0, Math.trunc(Number(raw.lastSequence) || 0));
      const updated = prev + 1;
      tx.update(counterRef, {
        counterId,
        schoolId: safeSchool,
        academicYear: safeYear,
        docTypeCode: safeType,
        lastSequence: updated,
        ownerUid: String(raw.ownerUid || user.uid),
        createdAt: raw.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return updated;
    });
    return nextSeq;
  } catch (err) {
    recordDiagnosticEvent({
      category: 'transaction_conflict',
      severity: 'warning',
      code: 'document_serial_tx_fallback',
      message: err instanceof Error ? err.message : String(err),
      path: `documentSerialCounters/${counterId}`,
    });
    return null;
  }
}

function mapTemplateIdToDocCategory(templateIdOrCat?: string):
  | 'certificate'
  | 'marksheet'
  | 'promotion_testimonial'
  | 'transfer_certificate'
  | 'preprimary_certificate' {
  const v = String(templateIdOrCat || '').toLowerCase();
  if (v.includes('marksheet')) return 'marksheet';
  if (v.includes('promo') || v.includes('testimonial')) return 'promotion_testimonial';
  if (v.includes('transfer') || v === 'tc') return 'transfer_certificate';
  if (v.includes('preprimary') || v.includes('pre_primary')) return 'preprimary_certificate';
  return 'certificate';
}

export async function syncDocumentSettingsToFirestore(settings: {
  schoolId: string;
  schoolCode?: string;
  schoolNameBn: string;
  schoolNameEn?: string;
  headerLine1Bn?: string;
  headerLine2Bn?: string;
  headerLine3Bn?: string;
  headerSubtitleBn?: string;
  headerAuthorityBn?: string;
  headerDirectorateBn?: string;
  villageBn?: string;
  postOfficeBn?: string;
  upazilaBn?: string;
  districtBn?: string;
  fullAddressBn?: string;
  addressLineBn?: string;
  establishedYear?: string;
  emisCode?: string;
  ipemisCode?: string;
  eiinCode?: string;
  contactMobile?: string;
  headTeacherName?: string;
  headTeacherTitleBn?: string;
  headTeacherNameBn?: string;
  headTeacherDesignationBn?: string;
  classTeacherLabelBn?: string;
  guardianLabelBn?: string;
  guardianSignatureLabelBn?: string;
  logoUrl?: string;
  authorizedEmblemUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  officialSealUrl?: string;
  defaultCertificateTemplate?: string;
  defaultPromotionTitle?: string;
  languageMode?: string;
  fontFamily?: string;
  layoutLocked?: boolean;
  updatedBy?: string;
  [key: string]: unknown;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const schoolId = sanitizeFirestoreId(settings.schoolId);
  if (!schoolId) return { ok: false, error: 'Invalid schoolId.' };
  const ref = doc(db, 'documentSettings', schoolId);
  const clipAsset = (val?: string) => (typeof val === 'string' && val.length <= 219000 ? val : '');
  try {
    const existing = await getDoc(ref).catch(() => null);
    const payload = {
      schoolId,
      schoolCode: String(settings.schoolCode || '').slice(0, 32),
      schoolNameBn: String(settings.schoolNameBn || 'বিদ্যালয়').slice(0, 200),
      schoolNameEn: String(settings.schoolNameEn || '').slice(0, 200),
      headerAuthorityBn: String(settings.headerLine1Bn ?? settings.headerAuthorityBn ?? '').slice(0, 200),
      headerSubtitleBn: String(settings.headerLine2Bn ?? settings.headerSubtitleBn ?? '').slice(0, 200),
      headerDirectorateBn: String(settings.headerLine3Bn ?? settings.headerDirectorateBn ?? '').slice(0, 200),
      villageBn: String(settings.villageBn || '').slice(0, 120),
      postOfficeBn: String(settings.postOfficeBn || '').slice(0, 120),
      upazilaBn: String(settings.upazilaBn || '').slice(0, 120),
      districtBn: String(settings.districtBn || '').slice(0, 120),
      addressLineBn: String(settings.fullAddressBn ?? settings.addressLineBn ?? '').slice(0, 300),
      establishedYear: String(settings.establishedYear || '').slice(0, 24),
      emisCode: String(settings.emisCode || '').slice(0, 48),
      ipemisCode: String(settings.ipemisCode || '').slice(0, 48),
      eiinCode: String(settings.eiinCode || '').slice(0, 48),
      headTeacherNameBn: String(settings.headTeacherName ?? settings.headTeacherNameBn ?? '').slice(0, 140),
      headTeacherDesignationBn: String(settings.headTeacherTitleBn ?? settings.headTeacherDesignationBn ?? '').slice(0, 140),
      classTeacherLabelBn: String(settings.classTeacherLabelBn || '').slice(0, 140),
      guardianSignatureLabelBn: String(settings.guardianLabelBn ?? settings.guardianSignatureLabelBn ?? '').slice(0, 140),
      logoUrl: clipAsset(settings.logoUrl),
      authorizedEmblemUrl: clipAsset(settings.authorizedEmblemUrl),
      headTeacherSignatureUrl: clipAsset(settings.headTeacherSignatureUrl),
      classTeacherSignatureUrl: clipAsset(settings.classTeacherSignatureUrl),
      officialSealUrl: clipAsset(settings.officialSealUrl),
      defaultCertificateTemplate: String(settings.defaultCertificateTemplate || 'cert_v1_green_pill').slice(0, 64),
      layoutLocked: true,
      settingsJson: JSON.stringify({
        contactMobile: settings.contactMobile ?? '',
        defaultPromotionTitle: settings.defaultPromotionTitle ?? 'প্রশংসা পত্র',
        languageMode: settings.languageMode ?? 'bn',
        fontFamily: settings.fontFamily ?? 'noto_sans_bengali',
        showWatermark: settings.showWatermark !== false,
        showQrCode: settings.showQrCode !== false,
        showGradeTable: settings.showGradeTable !== false,
        showAuthorizedEmblemSlot: Boolean(settings.showAuthorizedEmblemSlot),
        showOfficialSealSlot: settings.showOfficialSealSlot !== false,
        showBirthDateInWords: settings.showBirthDateInWords !== false,
        showOptionalTcFields: settings.showOptionalTcFields !== false,
        showContactInFooter: Boolean(settings.showContactInFooter),
      }).slice(0, 7900),
      updatedBy: String(settings.updatedBy || user.email || 'Admin').slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (existing?.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to save document settings.',
    };
  }
}

export async function fetchDocumentSettingsFromFirestore(
  schoolId: string
): Promise<Record<string, unknown> | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const safeId = sanitizeFirestoreId(schoolId);
  if (!safeId) return null;
  try {
    const snap = await getDoc(doc(db, 'documentSettings', safeId));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    let extra: Record<string, unknown> = {};
    if (typeof raw.settingsJson === 'string' && raw.settingsJson.trim()) {
      try {
        extra = JSON.parse(raw.settingsJson) as Record<string, unknown>;
      } catch {
        extra = {};
      }
    }
    return {
      schoolId: String(raw.schoolId || safeId),
      schoolNameBn: String(raw.schoolNameBn || ''),
      schoolNameEn: String(raw.schoolNameEn || ''),
      headerLine1Bn: String(raw.headerAuthorityBn || ''),
      headerLine2Bn: String(raw.headerSubtitleBn || ''),
      headerLine3Bn: String(raw.headerDirectorateBn || ''),
      villageBn: String(raw.villageBn || ''),
      postOfficeBn: String(raw.postOfficeBn || ''),
      upazilaBn: String(raw.upazilaBn || ''),
      districtBn: String(raw.districtBn || ''),
      fullAddressBn: String(raw.addressLineBn || ''),
      establishedYear: String(raw.establishedYear || ''),
      emisCode: String(raw.emisCode || ''),
      ipemisCode: String(raw.ipemisCode || ''),
      eiinCode: String(raw.eiinCode || ''),
      headTeacherName: String(raw.headTeacherNameBn || ''),
      headTeacherTitleBn: String(raw.headTeacherDesignationBn || 'প্রধান শিক্ষক'),
      classTeacherLabelBn: String(raw.classTeacherLabelBn || 'শ্রেণি শিক্ষক'),
      guardianLabelBn: String(raw.guardianSignatureLabelBn || 'অভিভাবকের স্বাক্ষর'),
      logoUrl: String(raw.logoUrl || ''),
      authorizedEmblemUrl: String(raw.authorizedEmblemUrl || ''),
      headTeacherSignatureUrl: String(raw.headTeacherSignatureUrl || ''),
      classTeacherSignatureUrl: String(raw.classTeacherSignatureUrl || ''),
      officialSealUrl: String(raw.officialSealUrl || ''),
      defaultCertificateTemplate: String(raw.defaultCertificateTemplate || 'cert_v1_green_pill'),
      layoutLocked: true,
      updatedBy: String(raw.updatedBy || ''),
      ...extra,
    };
  } catch {
    return null;
  }
}

export async function syncIssuedDocumentToFirestore(docRecord: {
  id: string;
  documentNumber: string;
  schoolId: string;
  targetEntityId?: string;
  templateId?: string;
  category?: string;
  docType?: string;
  academicYear?: string;
  reissueCount?: number;
  version?: number;
  status?: string;
  docTitleBn?: string;
  docTitleEn?: string;
  titleBn?: string;
  titleEn?: string;
  targetNameBn?: string;
  issueDate?: string;
  issuedBy?: string;
  reissueOfDocNumber?: string;
  previousDocumentId?: string;
  cancelReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  lockedSystemSnapshot?: Record<string, unknown>;
  dataFields?: Record<string, unknown>;
  [key: string]: unknown;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const snapMap = (docRecord.lockedSystemSnapshot ?? docRecord.dataFields ?? {}) as Record<string, unknown>;
  const resolvedTemplateId = String(
    docRecord.templateId || snapMap.template_id || snapMap.referenceTemplateId || docRecord.docType || 'cert_v1_green_pill'
  );
  const documentId = sanitizeFirestoreId(docRecord.id);
  const schoolId = sanitizeFirestoreId(docRecord.schoolId);
  const studentId = sanitizeFirestoreId(docRecord.targetEntityId || 'general');
  const templateId = sanitizeFirestoreId(resolvedTemplateId) || 'cert_v1_green_pill';
  if (!documentId || !schoolId || !studentId) {
    return { ok: false, error: 'Invalid issued document identifiers.' };
  }
  const ref = doc(db, 'issuedDocuments', documentId);
  const rawStatus = String(docRecord.status || '').toLowerCase();
  const normalizedStatus: 'issued' | 'cancelled' | 'reissued' =
    rawStatus.includes('cancel') || rawStatus.includes('reject')
      ? 'cancelled'
      : rawStatus.includes('reissue')
        ? 'reissued'
        : 'issued';
  try {
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) {
      // Immutable snapshot fields MUST remain untouched; only cancel/reissue transitions allowed
      if (normalizedStatus === 'issued') return { ok: true };
      await updateDoc(ref, {
        status: normalizedStatus,
        ...(docRecord.cancelReason ? { cancelReason: String(docRecord.cancelReason).slice(0, 400) } : {}),
        ...(docRecord.cancelledBy ? { cancelledBy: String(docRecord.cancelledBy).slice(0, 120) } : {}),
        ...(docRecord.cancelledAt ? { cancelledAt: String(docRecord.cancelledAt).slice(0, 64) } : {}),
        updatedAt: serverTimestamp(),
      });
      return { ok: true };
    }
    const rawSnapshot =
      typeof snapMap.__ref_snapshot_json === 'string' && snapMap.__ref_snapshot_json
        ? snapMap.__ref_snapshot_json
        : typeof snapMap.referenceSnapshotJson === 'string' && snapMap.referenceSnapshotJson
          ? snapMap.referenceSnapshotJson
          : JSON.stringify(snapMap);
    const resolvedVersion = Math.max(
      1,
      Math.min(1000, Math.trunc(Number(docRecord.version ?? (Number(docRecord.reissueCount || 0) + 1)) || 1))
    );
    await setDoc(ref, {
      documentId,
      serialNumber: String(docRecord.documentNumber || documentId).slice(0, 96),
      schoolId,
      studentId,
      templateId,
      category: mapTemplateIdToDocCategory(resolvedTemplateId || docRecord.category),
      academicYear: String(docRecord.academicYear || snapMap.academicYear || new Date().getFullYear()).slice(0, 32),
      version: resolvedVersion,
      status: normalizedStatus,
      docTitleBn: String(docRecord.docTitleBn || docRecord.titleBn || 'বিদ্যালয় সনদপত্র').slice(0, 160),
      docTitleEn: String(docRecord.docTitleEn || docRecord.titleEn || 'School Document').slice(0, 160),
      studentNameBn: String(docRecord.targetNameBn || '').slice(0, 160),
      issueDate: String(docRecord.issueDate || new Date().toISOString().slice(0, 10)).slice(0, 32),
      issuedBy: String(docRecord.issuedBy || 'Admin').slice(0, 120),
      ...(docRecord.previousDocumentId || docRecord.reissueOfDocNumber
        ? { previousDocumentId: String(docRecord.previousDocumentId || docRecord.reissueOfDocNumber).slice(0, 96) }
        : {}),
      ...(docRecord.cancelReason ? { cancelReason: String(docRecord.cancelReason).slice(0, 400) } : {}),
      snapshotJson: rawSnapshot.slice(0, 840000),
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void runRtdbMirrorWriteBestEffort(`schools/${schoolId}/certificates/${documentId}`, {
      documentId,
      schoolId,
      studentId,
      serialNumber: String(docRecord.documentNumber || documentId).slice(0, 96),
      category: mapTemplateIdToDocCategory(resolvedTemplateId || docRecord.category),
      title: String(docRecord.docTitleBn || docRecord.titleBn || docRecord.docTitleEn || 'Certificate').slice(0, 160),
      status: normalizedStatus,
      updatedByUid: user.uid,
      updatedAt: rtdbServerTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to sync issued document.',
    };
  }
}

export async function fetchDocumentApplicationsFromFirestore(
  schoolId: string,
  role: Role
): Promise<Array<Record<string, unknown>>> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return [];
  const safeSchool = sanitizeFirestoreId(schoolId);
  if (!safeSchool) return [];
  try {
    const constraints: QueryConstraint[] = [where('schoolId', '==', safeSchool)];
    if (role === 'guardian') {
      constraints.push(where('requestedByUid', '==', user.uid));
    }
    constraints.push(limit(100));
    const snap = await getDocs(query(collection(db, 'documentApplications'), ...constraints));
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      const cat = String(raw.category || 'certificate');
      const titleMap: Record<string, string> = {
        certificate: 'প্রত্যয়নপত্র',
        marksheet: 'মার্কশিট',
        promotion_testimonial: 'প্রশংসা পত্র / শ্রেণি উত্তীর্ণের সনদ',
        transfer_certificate: 'ছাড়পত্র (Transfer Certificate)',
        preprimary_certificate: 'প্রাক-প্রাথমিক সমাপ্তি প্রত্যয়নপত্র',
      };
      const toIso = (val: unknown): string => {
        if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
          try {
            return (val as { toDate: () => Date }).toDate().toISOString();
          } catch {
            // fallback
          }
        }
        return typeof val === 'string' && val ? val : new Date().toISOString();
      };
      return {
        id: String(raw.applicationId || d.id),
        schoolId: String(raw.schoolId || safeSchool),
        studentId: String(raw.studentId || ''),
        studentPermanentId: String(raw.studentId || ''),
        studentNameBn: String(raw.studentNameBn || ''),
        studentClassName: String(raw.className || ''),
        parentUid: String(raw.requestedByUid || ''),
        parentName: String(raw.requestedByName || ''),
        requestedCategory: cat,
        requestedTemplateId: String(raw.templateId || 'cert_v1_green_pill'),
        requestedTitleBn: titleMap[cat] || 'প্রত্যয়নপত্র',
        reason: String(raw.reason || ''),
        status: String(raw.status || 'pending'),
        reviewNote: raw.reviewNote ? String(raw.reviewNote) : undefined,
        reviewedBy: raw.reviewedBy ? String(raw.reviewedBy) : undefined,
        issuedDocumentId: raw.issuedDocumentId ? String(raw.issuedDocumentId) : undefined,
        createdAt: toIso(raw.createdAt),
        updatedAt: toIso(raw.updatedAt),
      };
    });
  } catch {
    return [];
  }
}

export async function syncDocumentApplicationToFirestore(app: {
  id: string;
  schoolId: string;
  studentId: string;
  studentNameBn: string;
  className?: string;
  roll?: number;
  requestedByName: string;
  category: string;
  templateId?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'issued';
  reviewNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  issuedDocumentId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const applicationId = sanitizeFirestoreId(app.id);
  const schoolId = sanitizeFirestoreId(app.schoolId);
  const studentId = sanitizeFirestoreId(app.studentId);
  if (!applicationId || !schoolId || !studentId) {
    return { ok: false, error: 'Invalid application identifiers.' };
  }
  const ref = doc(db, 'documentApplications', applicationId);
  try {
    const existing = await getDoc(ref).catch(() => null);
    if (existing?.exists()) {
      await updateDoc(ref, {
        status: app.status,
        ...(app.reviewNote ? { reviewNote: String(app.reviewNote).slice(0, 400) } : {}),
        ...(app.reviewedBy ? { reviewedBy: String(app.reviewedBy).slice(0, 120) } : {}),
        ...(app.reviewedAt ? { reviewedAt: String(app.reviewedAt).slice(0, 64) } : {}),
        ...(app.issuedDocumentId
          ? { issuedDocumentId: String(app.issuedDocumentId).slice(0, 96) }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        applicationId,
        schoolId,
        studentId,
        studentNameBn: String(app.studentNameBn || '').slice(0, 160),
        className: String(app.className || '').slice(0, 64),
        roll: Math.max(0, Math.min(99999, Math.trunc(Number(app.roll) || 0))),
        requestedByUid: user.uid,
        requestedByName: String(app.requestedByName || 'Guardian').slice(0, 120),
        category: mapTemplateIdToDocCategory(app.templateId || app.category),
        ...(app.templateId ? { templateId: String(app.templateId).slice(0, 64) } : {}),
        reason: String(app.reason || 'Document request').slice(0, 600),
        status: 'pending',
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to sync document application.',
    };
  }
}

export async function appendDocumentAuditLogToFirestore(entry: {
  schoolId: string;
  documentId: string;
  serialNumber: string;
  action: string;
  actorName: string;
  actorRole: string;
  note: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const schoolId = sanitizeFirestoreId(entry.schoolId);
  const documentId = sanitizeFirestoreId(entry.documentId || 'general');
  const logId = sanitizeFirestoreId(`dlog_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  if (!schoolId || !logId) return { ok: false, error: 'Invalid audit log identifiers.' };
  try {
    await setDoc(doc(db, 'documentAuditLogs', logId), {
      logId,
      schoolId,
      documentId,
      serialNumber: String(entry.serialNumber || documentId).slice(0, 96),
      action: String(entry.action || 'UPDATED').slice(0, 64),
      actorName: String(entry.actorName || 'User').slice(0, 120),
      actorRole: String(entry.actorRole || 'staff').slice(0, 32),
      note: String(entry.note || '-').slice(0, 500),
      timestampIso: new Date().toISOString(),
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to append document audit log.',
    };
  }
}

export async function syncRecycledAccountToFirestore(rec: {
  recycleId: string;
  accountId: string;
  uid?: string;
  name: string;
  email?: string;
  mobile?: string;
  role: 'admin' | 'teacher' | 'parent';
  subRole?: string;
  schoolId?: string;
  schoolName?: string;
  photoUrl?: string;
  previousStatus: string;
  deletedAt: string;
  deletedByUid: string;
  deletedByName: string;
  deletedByRole: string;
  deletionReason: string;
  authSyncStatus: string;
  snapshot: Record<string, unknown>;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const recycleId = sanitizeFirestoreId(rec.recycleId);
  if (!recycleId) return { ok: false, error: 'Invalid recycleId.' };
  try {
    await setDoc(doc(db, 'recycle_bin_accounts', recycleId), {
      ...rec,
      recycleId,
      deletedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to sync recycled account to Firestore.',
    };
  }
}

export async function deleteRecycledAccountFromFirestore(
  recycleId: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  const safeId = sanitizeFirestoreId(recycleId);
  if (!safeId) return { ok: false, error: 'Invalid recycleId.' };
  try {
    await deleteDoc(doc(db, 'recycle_bin_accounts', safeId));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to delete recycled account from Firestore.',
    };
  }
}

export async function callAccountLifecycleCloudFunction<TRes extends Record<string, unknown>>(
  functionName:
    | 'softDeleteAccountCascade'
    | 'restoreDeletedAccount'
    | 'permanentDeleteRecycledAccount',
  payload: Record<string, unknown>
): Promise<{ ok: boolean; data?: TRes; error?: string }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { ok: false, error: 'Verified Firebase session required.' };
  }
  try {
    const idToken = await user.getIdToken();
    const projectId = auth.app.options.projectId || 'school-management-apk';
    const url = `https://asia-southeast1-${projectId}.cloudfunctions.net/${functionName}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ data: payload }),
    });
    if (!resp.ok) {
      return { ok: false, error: `Cloud Function returned HTTP ${resp.status}` };
    }
    const json = (await resp.json()) as { result?: TRes; error?: { message?: string } };
    if (json.error) {
      return { ok: false, error: json.error.message || 'Cloud Function error' };
    }
    return { ok: true, data: json.result };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Cloud Function unreachable.',
    };
  }
}


