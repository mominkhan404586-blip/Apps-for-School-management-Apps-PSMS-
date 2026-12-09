import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getApp as getAdminApp, getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import type {
  AcademicCalendarEvent,
  AcademicSubjectConfig,
  AcademicYearRecord,
  AdminAccount,
  ApprovalRequest,
  AssignmentItem,
  AuditLogEntry,
  ClassSectionRoomConfig,
  ClassworkItem,
  ContactAdminMessage,
  DailyLessonHomeworkItem,
  ExamRecord,
  ExamRoutineRecord,
  FeeRecord,
  GradingRuleItem,
  HolidayPlanRecord,
  KioskScanEvent,
  LeaveRequestItem,
  LessonPlanItem,
  MasterRoutineRecord,
  MasterSubjectFrameworkItem,
  NoticeItem,
  OfficialDocumentRecord,
  ParentAccountRecord,
  PromotionReleaseHistoryEntry,
  ResultAuditEntry,
  Role,
  RoutineSlot,
  SchoolDailyOperationsState,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSubjectRecord,
  StudentAttendanceHistoryEntry,
  StudentChangeRequest,
  StudentRecord,
  SubjectResultSubmission,
  SubjectYearLockConfig,
  SubstitutePermissionRecord,
  TeacherAttendanceLog,
  TeacherChangeRequest,
  TeacherLeaveRecord,
  TeacherMessageItem,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
  TeacherSubjectPermissionConfig,
} from './src/types';
import {
  createDefaultSettingsState,
  toggleSystemFeatureSafely,
  type FeatureToggleKey,
  type SystemSettingsState,
} from './src/utils/settingsEngine';
import {
  VERIFIED_GITHUB_APK_RELEASE_URL,
  VERIFIED_GITHUB_REPO_URL,
  VERIFIED_PUBLISHED_WEB_APP_URL,
  VERIFIED_SHARED_API_BASE_URL,
  createDefaultDeploymentLinksRecord,
  createEmptyDeploymentLinksRecord,
  isRetiredDeploymentUrl,
  resolveDeploymentLinksState,
  validateDeploymentUrl,
  type DeploymentLinksRecord,
} from './src/utils/deploymentConfig';
import {
  BOOT_CENTRAL_ADMIN_EMAIL,
  createSlidingWindowRateLimiter,
  extractBearerToken,
  isCentralAdminEmail,
  resolveAllowedCorsOrigin,
  signPortalBearerToken,
  verifyPortalBearerToken,
  type VerifiedCaller,
} from './src/utils/serverSecurity';
import {
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
} from './src/utils/portalCrypto';
import {
  buildPasswordOverrideKey,
  resolveUnifiedPortalLogin,
} from './src/utils/unifiedLoginEngine';
import {
  findRecoveryTargetByIdentifier,
  maskEmailAddress,
  reconcileApprovedPortalEntity,
} from './src/utils/firebaseDataSync';
import { evaluateParentAccountAccess } from './src/utils/parentLifecycle';
import {
  maskPhoneNumber,
  normalizeBangladeshMobile,
  sanitizeSmsBody,
  validateCustomSmsGatewayUrl,
  type BulkSmsCategory,
  type BulkSmsDeliveryReceipt,
  type BulkSmsLogEntry,
  type BulkSmsRecipient,
  type SmsGatewayProvider,
} from './src/utils/bulkSmsEngine';

interface SharedDatabaseSchema {
  schemaVersion: number;
  lastSyncedAt: string;
  settings: SystemSettingsState;
  auditLogs: AuditLogEntry[];
  deploymentLinks?: DeploymentLinksRecord;
  smsLogs?: BulkSmsLogEntry[];
  schools: SchoolRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  parents: ParentAccountRecord[];
  adminAccounts: AdminAccount[];
  requests: ApprovalRequest[];
  teacherRequests: TeacherChangeRequest[];
  studentRequests: StudentChangeRequest[];
  academicYears: AcademicYearRecord[];
  calendarEvents: AcademicCalendarEvent[];
  classSections: ClassSectionRoomConfig[];
  academicSubjects: AcademicSubjectConfig[];
  teacherAssignments: TeacherSubjectAssignment[];
  teacherAttendance: TeacherAttendanceLog[];
  teacherSchoolAssignments: TeacherSchoolAssignment[];
  routineSlots: RoutineSlot[];
  masterRoutines: MasterRoutineRecord[];
  substitutePermissions: SubstitutePermissionRecord[];
  dailyLessons: DailyLessonHomeworkItem[];
  lessonPlans: LessonPlanItem[];
  classworks: ClassworkItem[];
  assignments: AssignmentItem[];
  examRoutines: ExamRoutineRecord[];
  exams: ExamRecord[];
  subjectSubmissions: SubjectResultSubmission[];
  resultAuditLogs: ResultAuditEntry[];
  gradingRules: GradingRuleItem[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  kioskScans: KioskScanEvent[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  dailyOpsList: SchoolDailyOperationsState[];
  holidayPlans: HolidayPlanRecord[];
  teacherLeaves: TeacherLeaveRecord[];
  schoolSetupConfigs: Record<string, SchoolSetupConfig>;
  schoolSubjects: SchoolSubjectRecord[];
  masterSubjectFramework: MasterSubjectFrameworkItem[];
  subjectLockConfigs: SubjectYearLockConfig[];
  teacherSubjectPermissions: Record<string, TeacherSubjectPermissionConfig>;
  promotionHistory: PromotionReleaseHistoryEntry[];
  officialDocuments: OfficialDocumentRecord[];
  leaveRequests: LeaveRequestItem[];
  messages: TeacherMessageItem[];
  contactAdminMessages: ContactAdminMessage[];
  passwordOverrides: Record<string, string>;
  deletedStudentIds: string[];
  deletedTeacherIds: string[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'psms-shared-db.json');
const TOKEN_KEY_FILE = path.join(DATA_DIR, '.psms-token-key');

let cachedSigningKey: string | null = null;
function resolvePortalSigningKey(): string {
  const fromEnv = process.env.PORTAL_TOKEN_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (cachedSigningKey) return cachedSigningKey;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(TOKEN_KEY_FILE)) {
      const existing = fs.readFileSync(TOKEN_KEY_FILE, 'utf8').trim();
      if (existing.length >= 32) {
        cachedSigningKey = existing;
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(TOKEN_KEY_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    cachedSigningKey = generated;
    return generated;
  } catch {
    cachedSigningKey = crypto.randomBytes(32).toString('hex');
    return cachedSigningKey;
  }
}

function createEmptySharedDb(): SharedDatabaseSchema {
  return {
    schemaVersion: 2,
    lastSyncedAt: new Date().toISOString(),
    settings: createDefaultSettingsState('bn', 'light'),
    auditLogs: [],
    deploymentLinks: createDefaultDeploymentLinksRecord(),
    smsLogs: [],
    schools: [],
    teachers: [],
    students: [],
    parents: [],
    adminAccounts: [
      {
        id: 'adm-1',
        name: 'মোঃ মোমিন খান',
        username: BOOT_CENTRAL_ADMIN_EMAIL,
        email: BOOT_CENTRAL_ADMIN_EMAIL,
        mobile: '01331712797',
        accessLevel: 'Super Central Admin',
        isMainOwner: true,
        permissions: ['*', 'schools', 'teachers', 'students', 'verification', 'approval', 'notices', 'exams', 'documents', 'reports', 'security'],
        status: 'active',
        lastLogin: 'Verified Portal Session',
        twoFactorEnabled: true,
      },
    ],
    requests: [],
    teacherRequests: [],
    studentRequests: [],
    academicYears: [],
    calendarEvents: [],
    classSections: [],
    academicSubjects: [],
    teacherAssignments: [],
    teacherAttendance: [],
    teacherSchoolAssignments: [],
    routineSlots: [],
    masterRoutines: [],
    substitutePermissions: [],
    dailyLessons: [],
    lessonPlans: [],
    classworks: [],
    assignments: [],
    examRoutines: [],
    exams: [],
    subjectSubmissions: [],
    resultAuditLogs: [],
    gradingRules: [],
    fees: [],
    notices: [],
    kioskScans: [],
    attendanceHistory: [],
    dailyOpsList: [],
    holidayPlans: [],
    teacherLeaves: [],
    schoolSetupConfigs: {},
    schoolSubjects: [],
    masterSubjectFramework: [],
    subjectLockConfigs: [],
    teacherSubjectPermissions: {},
    promotionHistory: [],
    officialDocuments: [],
    leaveRequests: [],
    messages: [],
    contactAdminMessages: [],
    passwordOverrides: {},
    deletedStudentIds: [],
    deletedTeacherIds: [],
  };
}

function arrOrEmpty<T>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function objOrEmpty<T extends Record<string, unknown>>(val: unknown): T {
  return val && typeof val === 'object' && !Array.isArray(val) ? (val as T) : ({} as T);
}

function ensureDbFile(): SharedDatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createEmptySharedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SharedDatabaseSchema>;
    const defaults = createDefaultDeploymentLinksRecord();
    const empty = createEmptySharedDb();
    const rawLinks = parsed.deploymentLinks ?? defaults;
    const normalizedLinks: DeploymentLinksRecord = {
      webAppUrl:
        rawLinks.webAppUrl && !isRetiredDeploymentUrl(rawLinks.webAppUrl)
          ? rawLinks.webAppUrl
          : VERIFIED_PUBLISHED_WEB_APP_URL,
      androidApkUrl:
        rawLinks.androidApkUrl && !isRetiredDeploymentUrl(rawLinks.androidApkUrl)
          ? rawLinks.androidApkUrl
          : VERIFIED_GITHUB_APK_RELEASE_URL,
      githubRepoUrl:
        rawLinks.githubRepoUrl && !isRetiredDeploymentUrl(rawLinks.githubRepoUrl)
          ? rawLinks.githubRepoUrl
          : VERIFIED_GITHUB_REPO_URL,
      apiBaseUrl:
        rawLinks.apiBaseUrl && !isRetiredDeploymentUrl(rawLinks.apiBaseUrl)
          ? rawLinks.apiBaseUrl
          : VERIFIED_SHARED_API_BASE_URL,
      updatedAt: rawLinks.updatedAt,
      updatedBy: rawLinks.updatedBy,
    };
    return {
      schemaVersion: Math.max(2, parsed.schemaVersion ?? 2),
      lastSyncedAt: parsed.lastSyncedAt ?? new Date().toISOString(),
      settings: parsed.settings ?? createDefaultSettingsState('bn', 'light'),
      auditLogs: arrOrEmpty(parsed.auditLogs),
      deploymentLinks: normalizedLinks,
      smsLogs: arrOrEmpty(parsed.smsLogs),
      schools: arrOrEmpty(parsed.schools),
      teachers: arrOrEmpty(parsed.teachers),
      students: arrOrEmpty(parsed.students),
      parents: arrOrEmpty(parsed.parents),
      adminAccounts:
        Array.isArray(parsed.adminAccounts) && parsed.adminAccounts.length > 0
          ? parsed.adminAccounts
          : empty.adminAccounts,
      requests: arrOrEmpty(parsed.requests),
      teacherRequests: arrOrEmpty(parsed.teacherRequests),
      studentRequests: arrOrEmpty(parsed.studentRequests),
      academicYears: arrOrEmpty(parsed.academicYears),
      calendarEvents: arrOrEmpty(parsed.calendarEvents),
      classSections: arrOrEmpty(parsed.classSections),
      academicSubjects: arrOrEmpty(parsed.academicSubjects),
      teacherAssignments: arrOrEmpty(parsed.teacherAssignments),
      teacherAttendance: arrOrEmpty(parsed.teacherAttendance),
      teacherSchoolAssignments: arrOrEmpty(parsed.teacherSchoolAssignments),
      routineSlots: arrOrEmpty(parsed.routineSlots),
      masterRoutines: arrOrEmpty(parsed.masterRoutines),
      substitutePermissions: arrOrEmpty(parsed.substitutePermissions),
      dailyLessons: arrOrEmpty(parsed.dailyLessons),
      lessonPlans: arrOrEmpty(parsed.lessonPlans),
      classworks: arrOrEmpty(parsed.classworks),
      assignments: arrOrEmpty(parsed.assignments),
      examRoutines: arrOrEmpty(parsed.examRoutines),
      exams: arrOrEmpty(parsed.exams),
      subjectSubmissions: arrOrEmpty(parsed.subjectSubmissions),
      resultAuditLogs: arrOrEmpty(parsed.resultAuditLogs),
      gradingRules: arrOrEmpty(parsed.gradingRules),
      fees: arrOrEmpty(parsed.fees),
      notices: arrOrEmpty(parsed.notices),
      kioskScans: arrOrEmpty(parsed.kioskScans),
      attendanceHistory: arrOrEmpty(parsed.attendanceHistory),
      dailyOpsList: arrOrEmpty(parsed.dailyOpsList),
      holidayPlans: arrOrEmpty(parsed.holidayPlans),
      teacherLeaves: arrOrEmpty(parsed.teacherLeaves),
      schoolSetupConfigs: objOrEmpty(parsed.schoolSetupConfigs),
      schoolSubjects: arrOrEmpty(parsed.schoolSubjects),
      masterSubjectFramework: arrOrEmpty(parsed.masterSubjectFramework),
      subjectLockConfigs: arrOrEmpty(parsed.subjectLockConfigs),
      teacherSubjectPermissions: objOrEmpty(parsed.teacherSubjectPermissions),
      promotionHistory: arrOrEmpty(parsed.promotionHistory),
      officialDocuments: arrOrEmpty(parsed.officialDocuments),
      leaveRequests: arrOrEmpty(parsed.leaveRequests),
      messages: arrOrEmpty(parsed.messages),
      contactAdminMessages: arrOrEmpty(parsed.contactAdminMessages),
      passwordOverrides: objOrEmpty(parsed.passwordOverrides),
      deletedStudentIds: arrOrEmpty(parsed.deletedStudentIds),
      deletedTeacherIds: arrOrEmpty(parsed.deletedTeacherIds),
    };
  } catch {
    const fallback = createEmptySharedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function saveDbFile(db: SharedDatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  db.lastSyncedAt = new Date().toISOString();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

function sanitizeSchoolForOutput(s: SchoolRecord): SchoolRecord {
  const { loginPassword: _lp, ...rest } = s;
  return rest as SchoolRecord;
}

function sanitizeParentForOutput(p: ParentAccountRecord): ParentAccountRecord {
  return { ...p, password: '' };
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((entry) => entry.id === item.id);
  if (idx === -1) return [...list, item];
  const next = list.slice();
  next[idx] = { ...next[idx], ...item };
  return next;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  const extraCorsOrigins = [
    process.env.LIVE_WEB_APP_URL ?? '',
    process.env.VITE_LIVE_WEB_APP_URL ?? '',
    process.env.API_BASE_URL ?? '',
    process.env.VITE_API_BASE_URL ?? '',
  ].filter(Boolean);

  app.use((req, res, next) => {
    const allowedOrigin = resolveAllowedCorsOrigin(
      req.headers.origin,
      (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host,
      extraCorsOrigins
    );
    res.setHeader('Vary', 'Origin');
    if (allowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(allowedOrigin ? 204 : 403).end();
      return;
    }
    next();
  });

  const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  let configuredFirebaseProjectId = '';
  let configuredFirestoreDatabaseId = '(default)';
  let configuredFirebaseApiKey = (process.env.VITE_FIREBASE_API_KEY ?? '').trim();
  try {
    const cfgRaw = fs.readFileSync(firebaseConfigPath, 'utf8');
    const cfgParsed = JSON.parse(cfgRaw) as {
      projectId?: string;
      firestoreDatabaseId?: string;
      apiKey?: string;
    };
    configuredFirebaseProjectId = (cfgParsed.projectId ?? '').trim();
    configuredFirestoreDatabaseId = (cfgParsed.firestoreDatabaseId ?? '').trim() || '(default)';
    if (!configuredFirebaseApiKey && typeof cfgParsed.apiKey === 'string') {
      configuredFirebaseApiKey = cfgParsed.apiKey.trim();
    }
  } catch {
    configuredFirebaseProjectId = '';
    configuredFirestoreDatabaseId = '(default)';
  }

  const adminApp =
    configuredFirebaseProjectId && configuredFirebaseProjectId !== 'remixed-project-id'
      ? getAdminApps().length
        ? getAdminApp()
        : initializeAdminApp({ projectId: configuredFirebaseProjectId })
      : null;

  const userProfileCache = new Map<
    string,
    { cachedAt: number; role: VerifiedCaller['role']; schoolId?: string }
  >();

  async function resolveAuthoritativeFirestoreUserRole(
    uid: string,
    idToken: string
  ): Promise<{ role: VerifiedCaller['role']; schoolId?: string }> {
    const cached = userProfileCache.get(uid);
    if (cached && Date.now() - cached.cachedAt < 60_000) {
      return { role: cached.role, schoolId: cached.schoolId };
    }
    if (!configuredFirebaseProjectId) {
      return { role: 'authenticated_user' };
    }
    try {
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        configuredFirebaseProjectId
      )}/databases/${encodeURIComponent(
        configuredFirestoreDatabaseId
      )}/documents/users/${encodeURIComponent(uid)}`;
      const resp = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(3000),
      });
      if (!resp.ok) {
        return { role: 'authenticated_user' };
      }
      const docJson = (await resp.json()) as {
        fields?: {
          role?: { stringValue?: string };
          status?: { stringValue?: string };
          isActive?: { booleanValue?: boolean };
          schoolId?: { stringValue?: string };
        };
      };
      const fields = docJson.fields;
      const status = fields?.status?.stringValue;
      const isActive = fields?.isActive?.booleanValue;
      const rawRole = fields?.role?.stringValue;
      const schoolId = fields?.schoolId?.stringValue;
      if (status !== 'active' || isActive === false) {
        return { role: 'authenticated_user' };
      }
      const normalizedRole: VerifiedCaller['role'] =
        rawRole === 'central_admin' ||
        rawRole === 'school_admin' ||
        rawRole === 'teacher' ||
        rawRole === 'guardian'
          ? rawRole
          : 'authenticated_user';
      userProfileCache.set(uid, { cachedAt: Date.now(), role: normalizedRole, schoolId });
      return { role: normalizedRole, schoolId };
    } catch {
      return { role: 'authenticated_user' };
    }
  }

  function enrichCallerFromDbByEmailOrId(
    email: string,
    db: SharedDatabaseSchema
  ): {
    role?: 'school_admin' | 'teacher' | 'guardian';
    schoolId?: string;
    teacherId?: string;
    parentId?: string;
    guardianMobile?: string;
    linkedStudentIds?: string[];
  } {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return {};
    const matchedSchool = db.schools.find(
      (s) =>
        s.email.trim().toLowerCase() === cleanEmail &&
        s.status !== 'deactivated' &&
        s.status !== 'rejected' &&
        s.status !== 'archived'
    );
    if (matchedSchool) {
      return { role: 'school_admin', schoolId: matchedSchool.id };
    }
    const matchedTeacher = db.teachers.find(
      (t) =>
        (t.email ?? '').trim().toLowerCase() === cleanEmail &&
        t.status !== 'deactivated' &&
        t.status !== 'rejected' &&
        t.status !== 'archived' &&
        t.status !== 'suspended'
    );
    if (matchedTeacher) {
      return {
        role: 'teacher',
        schoolId: matchedTeacher.schoolId,
        teacherId: matchedTeacher.id,
      };
    }
    const matchedParent = db.parents.find(
      (p) =>
        (p.email ?? '').trim().toLowerCase() === cleanEmail &&
        evaluateParentAccountAccess(p).allowed
    );
    if (matchedParent) {
      const firstStudent = db.students.find((s) =>
        matchedParent.linkedChildIds.includes(s.id)
      );
      return {
        role: 'guardian',
        parentId: matchedParent.id,
        guardianMobile: matchedParent.mobile,
        linkedStudentIds: matchedParent.linkedChildIds,
        schoolId: matchedParent.schoolId ?? firstStudent?.schoolId,
      };
    }
    return {};
  }

  async function authenticateCaller(
    req: express.Request
  ): Promise<VerifiedCaller | null> {
    const token = extractBearerToken(req.headers.authorization, req.body?.idToken);
    if (!token) return null;

    if (token.startsWith('psms1.')) {
      const payload = verifyPortalBearerToken(token, resolvePortalSigningKey());
      if (!payload) return null;
      const db = ensureDbFile();
      if (payload.role === 'school_admin' && payload.schoolId) {
        const sch = db.schools.find((s) => s.id === payload.schoolId);
        if (
          sch &&
          (sch.status === 'deactivated' || sch.status === 'rejected' || sch.status === 'archived')
        ) {
          return null;
        }
      }
      if (payload.role === 'teacher' && payload.teacherId) {
        const tch = db.teachers.find((t) => t.id === payload.teacherId);
        if (
          tch &&
          (tch.status === 'deactivated' ||
            tch.status === 'rejected' ||
            tch.status === 'archived' ||
            tch.status === 'suspended')
        ) {
          return null;
        }
      }
      if (payload.role === 'guardian' && payload.parentId) {
        const par = db.parents.find((p) => p.id === payload.parentId);
        if (par && !evaluateParentAccountAccess(par).allowed) {
          return null;
        }
      }
      return {
        authenticated: true,
        authKind: 'portal_token',
        uid: payload.uid,
        email: payload.email ?? '',
        emailVerified: true,
        isCentralAdmin: false,
        role: payload.role,
        displayName: payload.displayName,
        schoolId: payload.schoolId,
        teacherId: payload.teacherId,
        parentId: payload.parentId,
        guardianMobile: payload.guardianMobile,
        linkedStudentIds: payload.linkedStudentIds,
      };
    }

    if (!adminApp) return null;
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
      const email = (decoded.email ?? '').trim();
      const emailVerified = Boolean(decoded.email_verified);
      if (!emailVerified) return null;

      if (isCentralAdminEmail(email)) {
        return {
          authenticated: true,
          authKind: 'firebase',
          uid: decoded.uid,
          email,
          emailVerified,
          isCentralAdmin: true,
          role: 'central_admin',
          displayName: typeof decoded.name === 'string' ? decoded.name : 'Super Central Admin',
        };
      }

      const resolved = await resolveAuthoritativeFirestoreUserRole(decoded.uid, token);
      const db = ensureDbFile();
      const dbMatch =
        resolved.role === 'authenticated_user'
          ? enrichCallerFromDbByEmailOrId(email, db)
          : {};
      const finalRole =
        resolved.role !== 'authenticated_user'
          ? resolved.role
          : dbMatch.role ?? 'authenticated_user';
      return {
        authenticated: true,
        authKind: 'firebase',
        uid: decoded.uid,
        email,
        emailVerified,
        isCentralAdmin: finalRole === 'central_admin',
        role: finalRole,
        schoolId: resolved.schoolId ?? dbMatch.schoolId,
        teacherId: dbMatch.teacherId,
        parentId: dbMatch.parentId,
        guardianMobile: dbMatch.guardianMobile,
        linkedStudentIds: dbMatch.linkedStudentIds,
      };
    } catch {
      return null;
    }
  }

  const authRateLimiter = createSlidingWindowRateLimiter({
    maxRequests: 40,
    windowMs: 15 * 60 * 1000,
  });
  const mutationRateLimiter = createSlidingWindowRateLimiter({
    maxRequests: 240,
    windowMs: 15 * 60 * 1000,
  });
  const bulkSmsRateLimiter = createSlidingWindowRateLimiter({
    maxRequests: 15,
    windowMs: 15 * 60 * 1000,
  });

  app.post('/api/auth/verify-session', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ verified: false, error: 'Too many verification requests. Try again shortly.' });
      return;
    }

    const token = extractBearerToken(req.headers.authorization, req.body?.idToken);
    if (!token) {
      res.status(401).json({
        verified: false,
        error: 'Missing authentication token.',
      });
      return;
    }
    if (token.startsWith('psms1.')) {
      const payload = verifyPortalBearerToken(token, resolvePortalSigningKey());
      if (!payload) {
        res.status(401).json({ verified: false, error: 'Invalid or expired portal token.' });
        return;
      }
      res.json({
        verified: true,
        uid: payload.uid,
        email: payload.email ?? null,
        emailVerified: true,
        role: payload.role,
        schoolId: payload.schoolId ?? null,
        projectId: configuredFirebaseProjectId,
      });
      return;
    }

    if (!adminApp) {
      res.status(503).json({
        verified: false,
        error: 'Firebase projectId is not configured on backend.',
      });
      return;
    }
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
      res.json({
        verified: true,
        uid: decoded.uid,
        email: decoded.email ?? null,
        emailVerified: Boolean(decoded.email_verified),
        projectId: configuredFirebaseProjectId,
      });
    } catch (err) {
      res.status(401).json({
        verified: false,
        error: err instanceof Error ? err.message : 'Invalid Firebase ID token.',
      });
    }
  });

  // === Unified Cross-Platform Authentication (Web & Android APK — 3+1 Roles, Student Login Blocked) ===
  app.post('/api/portal/login', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        errorBn: 'অনেকবার চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
        errorEn: 'Too many login attempts. Please try again later.',
      });
      return;
    }

    const body = (req.body ?? {}) as { identifier?: string; password?: string };
    const identifier = String(body.identifier ?? '').trim();
    const password = String(body.password ?? '').trim();
    const idLower = identifier.toLowerCase();

    if (!identifier || !password) {
      res.status(400).json({
        ok: false,
        errorBn: 'অনুগ্রহ করে ইউজারনেম / মোবাইল নম্বর / ইমেইল এবং পাসওয়ার্ড দিন।',
        errorEn: 'Please provide identifier and password.',
      });
      return;
    }

    const db = ensureDbFile();

    // Explicitly block Student login with HTTP 403
    const matchedStudent = db.students.find(
      (s) =>
        s.permanentId.toLowerCase() === idLower ||
        s.id.toLowerCase() === idLower ||
        (s.digitalIdSerial ?? '').toLowerCase() === idLower
    );
    if (matchedStudent) {
      res.status(403).json({
        ok: false,
        errorCode: 'STUDENT_LOGIN_DISABLED',
        errorBn:
          'শিক্ষার্থীর জন্য আলাদা লগইন ব্যবস্থা নেই। বিদ্যালয়, শিক্ষক অথবা Parent পোর্টালের মাধ্যমে শিক্ষার্থীর তথ্য পরিচালনা করুন।',
        errorEn:
          'Separate Student login is disabled. Student records are managed via School Admin, Teacher, or Parent accounts.',
      });
      return;
    }

    const outcome = resolveUnifiedPortalLogin({
      identifier,
      password,
      schools: db.schools,
      teachers: db.teachers,
      students: db.students,
      parents: db.parents,
      passwordOverrides: db.passwordOverrides,
    });

    if (outcome.kind === 'error') {
      const isBlockedAccount = /pending|suspended|deactivated|inactive|rejected|approval/i.test(outcome.errorEn);
      const isPendingOnly =
        isBlockedAccount &&
        /pending|under_review|revision|reverification/i.test(outcome.errorEn) &&
        !/suspended|deactivated|inactive|rejected|archived/i.test(outcome.errorEn);
      const isNotFound = /no matching/i.test(outcome.errorEn);
      if (idLower.includes('@') && idLower.includes('.')) {
        res.json({
          ok: true,
          kind: 'firebase_email',
          email: identifier,
        });
        return;
      }
      if (isPendingOnly && configuredFirebaseApiKey) {
        const recovery = findRecoveryTargetByIdentifier({
          identifier,
          schools: db.schools,
          teachers: db.teachers,
          parents: db.parents,
          admins: db.adminAccounts,
        });
        if (recovery.hasEmail && recovery.email) {
          try {
            const verifyResp = await fetch(
              `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
                configuredFirebaseApiKey
              )}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  email: recovery.email,
                  password,
                  returnSecureToken: false,
                }),
                signal: AbortSignal.timeout(4000),
              }
            );
            if (verifyResp.ok) {
              // Caller proved knowledge of the Firebase password; let client sign in and verify live Firestore approval.
              res.json({
                ok: true,
                kind: 'firebase_email',
                email: recovery.email,
              });
              return;
            }
          } catch {
            // Ignore timeout / network error and fall back to status block response
          }
        }
      }
      res.status(isBlockedAccount ? 403 : isNotFound ? 404 : 401).json({
        ok: false,
        errorCode: isBlockedAccount
          ? 'ACCOUNT_BLOCKED'
          : isNotFound
            ? 'NOT_FOUND_LOCALLY'
            : 'INVALID_CREDENTIALS',
        errorBn: outcome.errorBn,
        errorEn: outcome.errorEn,
      });
      return;
    }

    if (outcome.kind === 'firebase_email') {
      res.json({
        ok: true,
        kind: 'firebase_email',
        email: outcome.email,
      });
      return;
    }

    const role =
      outcome.role === 'school_admin' ||
      outcome.role === 'teacher' ||
      outcome.role === 'guardian'
        ? outcome.role
        : 'guardian';

    let resolvedSchoolId = outcome.schoolId;
    let resolvedEmail = '';
    if (role === 'school_admin' && outcome.schoolId) {
      resolvedEmail =
        db.schools.find((s) => s.id === outcome.schoolId)?.email ?? '';
    } else if (role === 'teacher' && outcome.teacherId) {
      resolvedEmail =
        db.teachers.find((t) => t.id === outcome.teacherId)?.email ?? '';
    } else if (role === 'guardian') {
      const parentObj = outcome.parentId
        ? db.parents.find((p) => p.id === outcome.parentId)
        : undefined;
      resolvedEmail = parentObj?.email ?? '';
      if (!resolvedSchoolId && outcome.linkedStudentIds?.[0]) {
        resolvedSchoolId = db.students.find(
          (s) => s.id === outcome.linkedStudentIds?.[0]
        )?.schoolId;
      }
    }

    const uid =
      role === 'school_admin'
        ? `portal-school-${outcome.schoolId}`
        : role === 'teacher'
          ? `portal-teacher-${outcome.teacherId}`
          : outcome.parentId
            ? `portal-parent-${outcome.parentId}`
            : `portal-guardian-${(outcome.guardianMobile || identifier).replace(/[^a-zA-Z0-9_-]/g, '')}`;

    const portalToken = signPortalBearerToken(
      {
        uid,
        role,
        displayName: outcome.displayName,
        email: resolvedEmail || undefined,
        schoolId: resolvedSchoolId,
        teacherId: outcome.teacherId,
        parentId: outcome.parentId,
        guardianMobile: outcome.guardianMobile,
        linkedStudentIds: outcome.linkedStudentIds,
      },
      resolvePortalSigningKey()
    );

    res.json({
      ok: true,
      kind: 'portal_authenticated',
      portalToken,
      email: resolvedEmail || undefined,
      warningDefaultPassword: isDefaultFactoryPortalPassword(password),
      session: {
        uid,
        role,
        displayName: outcome.displayName,
        email: resolvedEmail || undefined,
        provider: 'institutional_portal',
        schoolId: resolvedSchoolId,
        teacherId: outcome.teacherId,
        parentId: outcome.parentId,
        guardianMobile: outcome.guardianMobile,
        studentId: outcome.studentId ?? outcome.linkedStudentIds?.[0],
        linkedStudentIds: outcome.linkedStudentIds,
        signedInAtIso: new Date().toISOString(),
      },
    });
  });

  app.post('/api/portal/register', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        errorBn: 'অনেকবার রেজিস্ট্রেশন চেষ্টা করা হয়েছে। অনুগ্রহ করে পরে চেষ্টা করুন।',
        errorEn: 'Too many registration attempts.',
      });
      return;
    }

    const caller = await authenticateCaller(req);
    const body = (req.body ?? {}) as {
      entityType?: 'school' | 'teacher' | 'guardian';
      payload?: Record<string, unknown>;
    };
    const entityType = body.entityType;
    const payload = body.payload;
    if (!entityType || !payload || typeof payload !== 'object') {
      res.status(400).json({ ok: false, errorBn: 'সঠিক রেজিস্ট্রেশন তথ্য দিন।', errorEn: 'Invalid registration payload.' });
      return;
    }

    const db = ensureDbFile();

    if (entityType === 'school') {
      const incoming = payload as unknown as SchoolRecord & { loginPassword?: string };
      const codeLower = String(incoming.code ?? '').trim().toLowerCase();
      const emailLower = String(incoming.email ?? '').trim().toLowerCase();
      const usernameLower = String(incoming.adminUsername ?? '').trim().toLowerCase();
      const duplicate = db.schools.find(
        (s) =>
          (codeLower && s.code.toLowerCase() === codeLower) ||
          (emailLower && s.email.toLowerCase() === emailLower) ||
          (usernameLower && s.adminUsername.toLowerCase() === usernameLower)
      );
      if (duplicate) {
        res.status(409).json({
          ok: false,
          errorBn: 'এই বিদ্যালয় কোড, ইমেইল বা ইউজারনেম দিয়ে ইতোমধ্যে একটি বিদ্যালয় নিবন্ধিত আছে।',
          errorEn: 'A school with this code, email, or admin username already exists.',
        });
        return;
      }

      const rawPassword = String(incoming.loginPassword ?? '').trim();
      const hashedPassword = rawPassword
        ? isSaltedPortalSecretHash(rawPassword)
          ? rawPassword
          : hashPortalSecret(rawPassword)
        : '';
      const serverAllowedActive = Boolean(caller?.isCentralAdmin);
      const savedSchool: SchoolRecord = {
        ...incoming,
        ownerUid:
          typeof incoming.ownerUid === 'string' && incoming.ownerUid.trim()
            ? incoming.ownerUid.trim()
            : undefined,
        status: serverAllowedActive && incoming.status === 'active' ? 'active' : 'pending',
        approvalStatus: serverAllowedActive && incoming.approvalStatus === 'approved' ? 'approved' : 'pending',
        verificationStatus: serverAllowedActive && incoming.verificationStatus === 'verified' ? 'verified' : 'pending',
        loginPassword: hashedPassword || undefined,
      };
      db.schools = upsertById(db.schools, savedSchool);
      if (hashedPassword) {
        db.passwordOverrides[buildPasswordOverrideKey('school_admin', savedSchool.id)] = hashedPassword;
      }
      if (savedSchool.status === 'pending') {
        const reqItem: ApprovalRequest = {
          id: `REQ-SCH-${savedSchool.id}`,
          type: 'school',
          verificationCategory: 'school',
          typeLabelBn: 'নতুন বিদ্যালয় অনুমোদন',
          typeLabelEn: 'New School Registration',
          applicantName: savedSchool.headTeacher || savedSchool.nameEn,
          schoolName: savedSchool.nameBn,
          schoolId: savedSchool.id,
          targetEntityId: savedSchool.id,
          schoolType: savedSchool.schoolType,
          addressSource: savedSchool.addressSource,
          submittedAt: new Date().toISOString().slice(0, 10),
          verificationStatus: 'pending',
          status: 'pending',
          priority: 'normal',
          details: `${savedSchool.nameBn} (${savedSchool.code})`,
        };
        db.requests = upsertById(db.requests, reqItem);
      }
      saveDbFile(db);
      res.status(201).json({ ok: true, entity: sanitizeSchoolForOutput(savedSchool) });
      return;
    }

    if (entityType === 'teacher') {
      const incoming = payload as unknown as TeacherRecord & { password?: string };
      const codeLower = String(incoming.teacherCode ?? '').trim().toLowerCase();
      const mobileLower = String(incoming.mobile ?? '').trim().toLowerCase();
      const emailLower = String(incoming.email ?? '').trim().toLowerCase();
      const duplicate = db.teachers.find(
        (t) =>
          (codeLower && t.teacherCode.toLowerCase() === codeLower) ||
          (mobileLower && t.mobile.toLowerCase() === mobileLower) ||
          (emailLower && (t.email ?? '').toLowerCase() === emailLower)
      );
      if (duplicate) {
        res.status(409).json({
          ok: false,
          errorBn: 'এই শিক্ষক কোড, মোবাইল বা ইমেইল দিয়ে ইতোমধ্যে অ্যাকাউন্ট রয়েছে।',
          errorEn: 'A teacher account with this code, mobile, or email already exists.',
        });
        return;
      }

      const rawPassword = String(incoming.password ?? '').trim();
      const { password: _dropPass, ...cleanTeacher } = incoming;
      const canActivateDirectly =
        Boolean(caller?.isCentralAdmin) ||
        (caller?.role === 'school_admin' && caller.schoolId === cleanTeacher.schoolId);
      const savedTeacher: TeacherRecord = {
        ...cleanTeacher,
        ownerUid:
          typeof cleanTeacher.ownerUid === 'string' && cleanTeacher.ownerUid.trim()
            ? cleanTeacher.ownerUid.trim()
            : undefined,
        status: canActivateDirectly && cleanTeacher.status === 'active' ? 'active' : 'pending',
        approvalStatus: canActivateDirectly && cleanTeacher.approvalStatus === 'approved' ? 'approved' : 'pending',
        verificationStatus: canActivateDirectly && cleanTeacher.verificationStatus === 'verified' ? 'verified' : 'pending',
      };
      db.teachers = upsertById(db.teachers, savedTeacher);
      if (rawPassword) {
        db.passwordOverrides[buildPasswordOverrideKey('teacher', savedTeacher.id)] =
          isSaltedPortalSecretHash(rawPassword) ? rawPassword : hashPortalSecret(rawPassword);
      }
      if (savedTeacher.status === 'pending') {
        const reqItem: ApprovalRequest = {
          id: `REQ-TCH-${savedTeacher.id}`,
          type: 'teacher',
          verificationCategory: 'teacher',
          typeLabelBn: 'নতুন শিক্ষক নিবন্ধন',
          typeLabelEn: 'New Teacher Registration',
          applicantName: savedTeacher.nameBn,
          schoolName: savedTeacher.schoolNameBn,
          schoolId: savedTeacher.schoolId,
          targetEntityId: savedTeacher.id,
          submittedAt: new Date().toISOString().slice(0, 10),
          verificationStatus: 'pending',
          status: 'pending',
          priority: 'normal',
          details: `${savedTeacher.nameBn} (${savedTeacher.teacherCode})`,
        };
        db.requests = upsertById(db.requests, reqItem);
      }
      saveDbFile(db);
      res.status(201).json({ ok: true, entity: savedTeacher });
      return;
    }

    // Guardian / Parent registration
    const incomingParent = payload as unknown as ParentAccountRecord & { linkCode?: string };
    const usernameLower = String(incomingParent.username ?? '').trim().toLowerCase();
    const mobileLower = String(incomingParent.mobile ?? '').trim().toLowerCase();
    const emailLower = String(incomingParent.email ?? '').trim().toLowerCase();
    const duplicateParent = db.parents.find(
      (p) =>
        (usernameLower && p.username.toLowerCase() === usernameLower) ||
        (mobileLower && p.mobile.toLowerCase() === mobileLower) ||
        (emailLower && (p.email ?? '').toLowerCase() === emailLower)
    );
    if (duplicateParent) {
      res.status(409).json({
        ok: false,
        errorBn: 'এই মোবাইল, ইউজারনেম বা ইমেইল দিয়ে ইতোমধ্যে Parent অ্যাকাউন্ট নিবন্ধিত আছে।',
        errorEn: 'A Parent account with this mobile, username, or email already exists.',
      });
      return;
    }

    const rawPass = String(incomingParent.password ?? '').trim();
    const isPreHashed = isSaltedPortalSecretHash(rawPass);
    if (!rawPass || (!isPreHashed && rawPass.length < 6)) {
      res.status(400).json({
        ok: false,
        errorBn: 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
        errorEn: 'Password must be at least 6 characters.',
      });
      return;
    }
    const hashedPass = isPreHashed ? rawPass : hashPortalSecret(rawPass);
    const autoLinkedIds = db.students
      .filter(
        (s) =>
          (incomingParent.linkedChildIds ?? []).includes(s.id) ||
          (s.guardianMobile && s.guardianMobile.toLowerCase() === mobileLower) ||
          (incomingParent.linkCode &&
            s.guardianLinkCode?.toLowerCase() === String(incomingParent.linkCode).trim().toLowerCase())
      )
      .map((s) => s.id);

    const canActivateParentDirectly = Boolean(
      caller?.isCentralAdmin || caller?.role === 'school_admin'
    );
    const parentVerificationStatus: ParentAccountRecord['verificationStatus'] =
      canActivateParentDirectly &&
      (incomingParent.verificationStatus === 'verified' ||
        incomingParent.verificationStatus === 'active' ||
        incomingParent.verificationStatus === 'approved')
        ? 'verified'
        : 'pending';

    const firstLinkedForSchool = db.students.find((s) => autoLinkedIds.includes(s.id));
    const resolvedParentSchoolId =
      (typeof incomingParent.schoolId === 'string' && incomingParent.schoolId.trim()
        ? incomingParent.schoolId.trim()
        : undefined) ?? firstLinkedForSchool?.schoolId;

    const savedParent: ParentAccountRecord = {
      id: incomingParent.id,
      ownerUid:
        typeof incomingParent.ownerUid === 'string' && incomingParent.ownerUid.trim()
          ? incomingParent.ownerUid.trim()
          : undefined,
      ...(resolvedParentSchoolId ? { schoolId: resolvedParentSchoolId } : {}),
      name: String(incomingParent.name ?? 'Parent').trim(),
      username: String(incomingParent.username ?? '').trim(),
      uniqueIdCode: String(incomingParent.uniqueIdCode ?? incomingParent.id).trim(),
      email: incomingParent.email?.trim() || undefined,
      mobile: String(incomingParent.mobile ?? '').trim(),
      address:
        typeof incomingParent.address === 'string' && incomingParent.address.trim()
          ? incomingParent.address.trim()
          : undefined,
      gender:
        incomingParent.gender === 'Female' ||
        incomingParent.gender === 'Male' ||
        incomingParent.gender === 'Other'
          ? incomingParent.gender
          : 'Other',
      photoUrl: incomingParent.photoUrl,
      password: hashedPass,
      linkedChildIds: Array.from(new Set(autoLinkedIds)),
      verificationStatus: parentVerificationStatus,
      createdAt: incomingParent.createdAt || new Date().toISOString().slice(0, 10),
    };
    db.parents = upsertById(db.parents, savedParent);
    db.passwordOverrides[buildPasswordOverrideKey('guardian', savedParent.id)] = hashedPass;
    db.passwordOverrides[buildPasswordOverrideKey('guardian', savedParent.mobile)] = hashedPass;

    const firstLinkedStudent = firstLinkedForSchool;
    if (savedParent.verificationStatus !== 'verified') {
      const parentReq: ApprovalRequest = {
        id: `REQ-PAR-${savedParent.id}`,
        type: 'guardian',
        typeLabelBn: 'নতুন অভিভাবক (Parent) অনুমোদন',
        typeLabelEn: 'New Parent Registration',
        applicantName: savedParent.name,
        schoolName: firstLinkedStudent?.schoolNameBn ?? 'অভিভাবক নিবন্ধন',
        schoolId: firstLinkedStudent?.schoolId ?? 'global',
        targetEntityId: savedParent.id,
        submittedAt: savedParent.createdAt || new Date().toISOString().slice(0, 10),
        verificationStatus: 'pending',
        status: 'pending',
        priority: 'normal',
        details: `${savedParent.name} (${savedParent.mobile}${savedParent.email ? ` • ${savedParent.email}` : ''})`,
      };
      db.requests = upsertById(db.requests, parentReq);
      saveDbFile(db);
      res.status(201).json({
        ok: true,
        pendingApproval: true,
        entity: sanitizeParentForOutput(savedParent),
      });
      return;
    }

    saveDbFile(db);

    const uid = `portal-parent-${savedParent.id}`;
    const portalToken = signPortalBearerToken(
      {
        uid,
        role: 'guardian',
        displayName: savedParent.name,
        email: savedParent.email,
        schoolId: firstLinkedStudent?.schoolId,
        parentId: savedParent.id,
        guardianMobile: savedParent.mobile,
        linkedStudentIds: savedParent.linkedChildIds,
      },
      resolvePortalSigningKey()
    );

    res.status(201).json({
      ok: true,
      entity: sanitizeParentForOutput(savedParent),
      portalToken,
      session: {
        uid,
        role: 'guardian',
        displayName: savedParent.name,
        email: savedParent.email,
        provider: 'institutional_portal',
        schoolId: firstLinkedStudent?.schoolId,
        parentId: savedParent.id,
        guardianMobile: savedParent.mobile,
        studentId: savedParent.linkedChildIds[0],
        linkedStudentIds: savedParent.linkedChildIds,
        signedInAtIso: new Date().toISOString(),
      },
    });
  });

  app.post('/api/portal/change-password', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ ok: false, errorBn: 'অনেকবার চেষ্টা করা হয়েছে।', errorEn: 'Too many attempts.' });
      return;
    }

    const body = (req.body ?? {}) as {
      role?: 'school_admin' | 'teacher' | 'guardian';
      accountId?: string;
      identifier?: string;
      currentPassword?: string;
      newPassword?: string;
    };
    const identifier = String(body.identifier ?? '').trim();
    const currentPassword = String(body.currentPassword ?? '').trim();
    const newPassword = String(body.newPassword ?? '').trim();

    if (!identifier || !currentPassword || newPassword.length < 6) {
      res.status(400).json({
        ok: false,
        errorBn: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে এবং বর্তমান পাসওয়ার্ড সঠিক হতে হবে।',
        errorEn: 'Valid current password and 6+ character new password required.',
      });
      return;
    }

    const db = ensureDbFile();
    const check = resolveUnifiedPortalLogin({
      identifier,
      password: currentPassword,
      schools: db.schools,
      teachers: db.teachers,
      students: db.students,
      parents: db.parents,
      passwordOverrides: db.passwordOverrides,
    });
    if (check.kind !== 'portal_authenticated') {
      res.status(401).json({
        ok: false,
        errorBn: check.kind === 'error' ? check.errorBn : 'বর্তমান পাসওয়ার্ড সঠিক নয়।',
        errorEn: check.kind === 'error' ? check.errorEn : 'Current password verification failed.',
      });
      return;
    }

    const resolvedRole: 'school_admin' | 'teacher' | 'guardian' =
      check.role === 'school_admin' || check.role === 'teacher' || check.role === 'guardian'
        ? check.role
        : 'guardian';
    const resolvedAccountId =
      resolvedRole === 'school_admin'
        ? check.schoolId || String(body.accountId ?? '').trim() || identifier
        : resolvedRole === 'teacher'
          ? check.teacherId || String(body.accountId ?? '').trim() || identifier
          : check.parentId || check.guardianMobile || String(body.accountId ?? '').trim() || identifier;

    const hashed = hashPortalSecret(newPassword);
    db.passwordOverrides[buildPasswordOverrideKey(resolvedRole, resolvedAccountId)] = hashed;
    if (resolvedRole === 'school_admin') {
      db.schools = db.schools.map((s) =>
        s.id === resolvedAccountId ? { ...s, loginPassword: hashed } : s
      );
    } else if (resolvedRole === 'guardian') {
      db.parents = db.parents.map((p) =>
        p.id === resolvedAccountId ? { ...p, password: hashed } : p
      );
      db.passwordOverrides[buildPasswordOverrideKey('guardian', identifier)] = hashed;
    }
    saveDbFile(db);

    res.json({ ok: true, role: resolvedRole, accountId: resolvedAccountId });
  });

  app.post('/api/portal/activate-legacy', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ ok: false, errorBn: 'অনেকবার চেষ্টা করা হয়েছে।', errorEn: 'Too many attempts.' });
      return;
    }

    const token = extractBearerToken(req.headers.authorization, req.body?.idToken);
    if (!token || !adminApp) {
      res.status(401).json({ ok: false, errorBn: 'Firebase টোকেন প্রয়োজন।', errorEn: 'Firebase ID token required.' });
      return;
    }

    let decodedUid = '';
    let decodedEmail = '';
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
      decodedUid = decoded.uid;
      decodedEmail = (decoded.email ?? '').trim().toLowerCase();
    } catch {
      res.status(401).json({ ok: false, errorBn: 'অবৈধ Firebase টোকেন।', errorEn: 'Invalid Firebase ID token.' });
      return;
    }

    if (!decodedUid || !decodedEmail) {
      res.status(400).json({ ok: false, errorBn: 'বৈধ ইমেইল পাওয়া যায়নি।', errorEn: 'Valid email claim missing.' });
      return;
    }

    const body = (req.body ?? {}) as { identifier?: string };
    const cleanId = String(body.identifier ?? '').trim().toLowerCase();
    const db = ensureDbFile();

    const matchedSchool = db.schools.find(
      (s) =>
        (s.email || '').trim().toLowerCase() === decodedEmail ||
        (cleanId &&
          (s.code.toLowerCase() === cleanId ||
            s.id.toLowerCase() === cleanId ||
            s.adminUsername.toLowerCase() === cleanId))
    );
    if (matchedSchool) {
      if (matchedSchool.ownerUid && matchedSchool.ownerUid !== decodedUid) {
        res.status(409).json({ ok: false, errorBn: 'এই বিদ্যালয়টি অন্য অ্যাকাউন্টের সাথে যুক্ত রয়েছে।', errorEn: 'School is already linked to another account.' });
        return;
      }
      db.schools = db.schools.map((s) =>
        s.id === matchedSchool.id
          ? { ...s, ownerUid: decodedUid, email: s.email || decodedEmail }
          : s
      );
      saveDbFile(db);
      res.json({
        ok: true,
        role: 'school_admin',
        entityId: matchedSchool.id,
        schoolId: matchedSchool.id,
        displayName: matchedSchool.headTeacher || matchedSchool.nameEn || matchedSchool.nameBn,
        approved: matchedSchool.status === 'active' || matchedSchool.status === 'approved',
      });
      return;
    }

    const matchedTeacher = db.teachers.find(
      (t) =>
        (t.email || '').trim().toLowerCase() === decodedEmail ||
        (cleanId &&
          (t.teacherCode.toLowerCase() === cleanId ||
            t.id.toLowerCase() === cleanId ||
            (t.username || '').trim().toLowerCase() === cleanId))
    );
    if (matchedTeacher) {
      if (matchedTeacher.ownerUid && matchedTeacher.ownerUid !== decodedUid) {
        res.status(409).json({ ok: false, errorBn: 'এই শিক্ষক অ্যাকাউন্টটি অন্য ইউজারের সাথে যুক্ত রয়েছে।', errorEn: 'Teacher is already linked to another account.' });
        return;
      }
      db.teachers = db.teachers.map((t) =>
        t.id === matchedTeacher.id
          ? { ...t, ownerUid: decodedUid, email: t.email || decodedEmail }
          : t
      );
      saveDbFile(db);
      res.json({
        ok: true,
        role: 'teacher',
        entityId: matchedTeacher.id,
        schoolId: matchedTeacher.schoolId,
        teacherId: matchedTeacher.id,
        displayName: matchedTeacher.nameEn || matchedTeacher.nameBn,
        approved: matchedTeacher.status === 'active',
      });
      return;
    }

    const matchedParent = db.parents.find(
      (p) =>
        (p.email || '').trim().toLowerCase() === decodedEmail ||
        (cleanId &&
          (p.uniqueIdCode.toLowerCase() === cleanId ||
            p.id.toLowerCase() === cleanId ||
            p.username.toLowerCase() === cleanId ||
            p.mobile.toLowerCase() === cleanId))
    );
    if (matchedParent) {
      if (matchedParent.ownerUid && matchedParent.ownerUid !== decodedUid) {
        res.status(409).json({ ok: false, errorBn: 'এই Parent অ্যাকাউন্টটি অন্য ইউজারের সাথে যুক্ত রয়েছে।', errorEn: 'Parent is already linked to another account.' });
        return;
      }
      db.parents = db.parents.map((p) =>
        p.id === matchedParent.id
          ? { ...p, ownerUid: decodedUid, email: p.email || decodedEmail }
          : p
      );
      saveDbFile(db);
      res.json({
        ok: true,
        role: 'guardian',
        entityId: matchedParent.id,
        parentId: matchedParent.id,
        displayName: matchedParent.name,
        approved: matchedParent.verificationStatus === 'verified',
      });
      return;
    }

    res.status(404).json({
      ok: false,
      errorBn: 'প্রদত্ত তথ্য বা Gmail-এর সাথে মিল থাকা কোনো রেকর্ড পাওয়া যায়নি।',
      errorEn: 'No matching entity record found for this account.',
    });
  });

  app.post('/api/portal/reconcile-firebase-user', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization, req.body?.idToken);
    if (!token || !adminApp) {
      res.status(401).json({
        ok: false,
        matched: false,
        blocked: false,
        errorBn: 'Firebase সেশন যাচাই করা যায়নি।',
        errorEn: 'Missing or unverified Firebase ID token.',
      });
      return;
    }

    let decodedUid = '';
    let decodedEmail = '';
    let emailVerified = false;
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
      decodedUid = decoded.uid;
      decodedEmail = (decoded.email ?? '').trim().toLowerCase();
      emailVerified = Boolean(decoded.email_verified);
    } catch {
      res.status(401).json({
        ok: false,
        matched: false,
        blocked: false,
        errorBn: 'অবৈধ Firebase টোকেন।',
        errorEn: 'Invalid Firebase ID token.',
      });
      return;
    }

    if (!decodedUid || (!emailVerified && !isCentralAdminEmail(decodedEmail))) {
      res.status(403).json({
        ok: false,
        matched: false,
        blocked: true,
        errorBn: 'আপনার Gmail এখনো ভেরিফাই করা হয়নি।',
        errorEn: 'Email verification required before reconciling account status.',
      });
      return;
    }

    const db = ensureDbFile();
    const reconciled = reconcileApprovedPortalEntity({
      uid: decodedUid,
      email: decodedEmail,
      schools: db.schools as unknown as Array<Record<string, unknown>>,
      teachers: db.teachers as unknown as Array<Record<string, unknown>>,
      parents: db.parents as unknown as Array<Record<string, unknown>>,
    });

    if (reconciled.matched && !reconciled.blocked && reconciled.entityCollection && reconciled.entityId) {
      let updatedDb = false;
      if (reconciled.entityCollection === 'schools') {
        db.schools = db.schools.map((s) => {
          if (s.id === reconciled.entityId && (!s.ownerUid || !s.email)) {
            updatedDb = true;
            return { ...s, ownerUid: s.ownerUid || decodedUid, email: s.email || decodedEmail };
          }
          return s;
        });
      } else if (reconciled.entityCollection === 'teachers') {
        db.teachers = db.teachers.map((t) => {
          if (t.id === reconciled.entityId && (!t.ownerUid || !t.email)) {
            updatedDb = true;
            return { ...t, ownerUid: t.ownerUid || decodedUid, email: t.email || decodedEmail };
          }
          return t;
        });
      } else if (reconciled.entityCollection === 'parents') {
        db.parents = db.parents.map((p) => {
          if (p.id === reconciled.entityId && (!p.ownerUid || !p.email)) {
            updatedDb = true;
            return { ...p, ownerUid: p.ownerUid || decodedUid, email: p.email || decodedEmail };
          }
          return p;
        });
      }
      if (updatedDb) {
        saveDbFile(db);
      }
    }

    res.json({
      ok: true,
      ...reconciled,
    });
  });

  app.post('/api/portal/recovery-lookup', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        emailSent: false,
        errorBn: 'অনেকবার পাসওয়ার্ড রিসেট চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।',
        errorEn: 'Too many password reset attempts. Please try again shortly.',
      });
      return;
    }

    const body = (req.body ?? {}) as { identifier?: string };
    const cleanId = String(body.identifier ?? '').trim();
    if (!cleanId) {
      res.status(400).json({
        ok: false,
        emailSent: false,
        errorBn: 'আপনার ইমেইল, ইউজারনেম, কোড বা মোবাইল নম্বর লিখুন।',
        errorEn: 'Please enter your email, username, institutional code, or mobile number.',
      });
      return;
    }

    const db = ensureDbFile();
    const match = findRecoveryTargetByIdentifier({
      identifier: cleanId,
      schools: db.schools,
      teachers: db.teachers,
      parents: db.parents,
      admins: db.adminAccounts,
    });

    const looksLikeEmail = cleanId.includes('@') && cleanId.includes('.');
    const targetEmail = (match.email || (looksLikeEmail ? cleanId : '')).trim();
    const maskedHint = match.maskedEmail || (targetEmail ? maskEmailAddress(targetEmail) : undefined);

    if (!targetEmail) {
      res.status(200).json({
        ok: false,
        emailSent: false,
        found: match.found,
        hasEmail: false,
        role: match.role,
        displayName: match.displayName,
        errorBn: match.found
          ? 'এই অ্যাকাউন্টের সাথে এখনো কোনো Gmail/ইমেইল যুক্ত নেই। নিচের "Activate Account" বা আপনার বিদ্যালয়/কেন্দ্রীয় অ্যাডমিনের মাধ্যমে পাসওয়ার্ড রিসেট করুন।'
          : 'প্রদত্ত ইউজারনেম, আইডি বা মোবাইল নম্বরের কোনো নিবন্ধিত অ্যাকাউন্ট পাওয়া যায়নি।',
        errorEn: match.found
          ? 'No Gmail/email is linked to this account yet. Use "Activate Account" below or contact your School/Central Admin.'
          : 'No registered account found matching this username, ID, or mobile number.',
      });
      return;
    }

    if (!configuredFirebaseApiKey) {
      res.status(503).json({
        ok: false,
        emailSent: false,
        found: match.found,
        hasEmail: true,
        maskedEmail: maskedHint,
        errorBn: 'সার্ভারে পাসওয়ার্ড রিসেট কনফিগারেশন পাওয়া যায়নি। সরাসরি নিবন্ধিত Gmail দিয়ে চেষ্টা করুন।',
        errorEn: 'Password reset service is unavailable on server.',
      });
      return;
    }

    try {
      const oobResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(
          configuredFirebaseApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestType: 'PASSWORD_RESET',
            email: targetEmail,
          }),
          signal: AbortSignal.timeout(6000),
        }
      );
      const oobJson = (await oobResp.json().catch(() => ({}))) as {
        email?: string;
        error?: { message?: string };
      };

      if (oobResp.ok) {
        res.json({
          ok: true,
          emailSent: true,
          found: match.found,
          hasEmail: true,
          maskedEmail: maskedHint,
          role: match.role,
          displayName: match.displayName,
        });
        return;
      }

      const firebaseErr = String(oobJson.error?.message ?? '');
      if (firebaseErr.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
        res.status(429).json({
          ok: false,
          emailSent: false,
          found: match.found,
          hasEmail: true,
          maskedEmail: maskedHint,
          errorBn: 'অনেকবার চেষ্টা করা হয়েছে — অনুগ্রহ করে কয়েক মিনিট পর আবার চেষ্টা করুন।',
          errorEn: 'Too many reset attempts. Please wait a few minutes and try again.',
        });
        return;
      }

      if (firebaseErr.includes('EMAIL_NOT_FOUND')) {
        res.status(200).json({
          ok: false,
          emailSent: false,
          found: match.found,
          hasEmail: true,
          maskedEmail: maskedHint,
          needsLegacyActivation: match.found,
          errorBn: match.found
            ? `এই অ্যাকাউন্ট (${maskedHint}) এখনো Firebase-এ অ্যাক্টিভেট করা হয়নি। নিচের "Activate Account" অপশন থেকে Gmail ও নতুন পাসওয়ার্ড সেট করুন।`
            : 'এই ইমেইল ঠিকানার কোনো নিবন্ধিত Firebase অ্যাকাউন্ট পাওয়া যায়নি।',
          errorEn: match.found
            ? `This account (${maskedHint}) is not yet activated in Firebase Auth. Use "Activate Account" below.`
            : 'No registered Firebase account found for this email address.',
        });
        return;
      }

      res.status(400).json({
        ok: false,
        emailSent: false,
        found: match.found,
        hasEmail: true,
        maskedEmail: maskedHint,
        errorBn: `পাসওয়ার্ড রিসেট ইমেইল পাঠানো যায়নি (${firebaseErr || 'Error'})।`,
        errorEn: `Could not send password reset email (${firebaseErr || 'Error'}).`,
      });
    } catch {
      res.status(502).json({
        ok: false,
        emailSent: false,
        found: match.found,
        hasEmail: true,
        maskedEmail: maskedHint,
        errorBn: 'পাসওয়ার্ড রিসেট সার্ভারে সংযোগ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।',
        errorEn: 'Unable to reach password reset service.',
      });
    }
  });

  // === Shared Role- & School-Scoped Database Bootstrap & Mutations ===
  app.get('/api/data/bootstrap', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({
        error: 'Authentication required to load shared institutional data.',
      });
      return;
    }

    const db = ensureDbFile();
    const safeSchools = db.schools.map(sanitizeSchoolForOutput);

    if (caller.isCentralAdmin) {
      res.json({
        ok: true,
        lastSyncedAt: db.lastSyncedAt,
        data: {
          schools: safeSchools,
          teachers: db.teachers,
          students: db.students,
          parents: db.parents.map(sanitizeParentForOutput),
          adminAccounts: db.adminAccounts,
          requests: db.requests,
          teacherRequests: db.teacherRequests,
          studentRequests: db.studentRequests,
          academicYears: db.academicYears,
          calendarEvents: db.calendarEvents,
          classSections: db.classSections,
          academicSubjects: db.academicSubjects,
          teacherAssignments: db.teacherAssignments,
          teacherAttendance: db.teacherAttendance,
          teacherSchoolAssignments: db.teacherSchoolAssignments,
          routineSlots: db.routineSlots,
          masterRoutines: db.masterRoutines,
          substitutePermissions: db.substitutePermissions,
          dailyLessons: db.dailyLessons,
          lessonPlans: db.lessonPlans,
          classworks: db.classworks,
          assignments: db.assignments,
          examRoutines: db.examRoutines,
          exams: db.exams,
          subjectSubmissions: db.subjectSubmissions,
          resultAuditLogs: db.resultAuditLogs,
          gradingRules: db.gradingRules,
          fees: db.fees,
          notices: db.notices,
          kioskScans: db.kioskScans,
          attendanceHistory: db.attendanceHistory,
          dailyOpsList: db.dailyOpsList,
          holidayPlans: db.holidayPlans,
          teacherLeaves: db.teacherLeaves,
          schoolSetupConfigs: db.schoolSetupConfigs,
          schoolSubjects: db.schoolSubjects,
          masterSubjectFramework: db.masterSubjectFramework,
          subjectLockConfigs: db.subjectLockConfigs,
          teacherSubjectPermissions: db.teacherSubjectPermissions,
          promotionHistory: db.promotionHistory,
          officialDocuments: db.officialDocuments,
          leaveRequests: db.leaveRequests,
          messages: db.messages,
          contactAdminMessages: db.contactAdminMessages,
          deletedStudentIds: db.deletedStudentIds,
          deletedTeacherIds: db.deletedTeacherIds,
        },
      });
      return;
    }

    if (caller.role === 'school_admin' || caller.role === 'teacher') {
      const targetSchoolIds = new Set<string>();
      if (caller.schoolId) targetSchoolIds.add(caller.schoolId);
      if (caller.teacherId) {
        db.teacherSchoolAssignments
          .filter((tsa) => tsa.teacherId === caller.teacherId && tsa.approvalStatus === 'approved')
          .forEach((tsa) => targetSchoolIds.add(tsa.schoolId));
      }
      const inSchool = (sid?: string) => Boolean(sid && targetSchoolIds.has(sid));
      const schoolStudentIds = new Set(
        db.students.filter((s) => inSchool(s.schoolId)).map((s) => s.id)
      );
      const schoolTeacherIds = new Set(
        db.teachers.filter((t) => inSchool(t.schoolId)).map((t) => t.id)
      );
      const schoolExamIds = new Set(
        db.exams.filter((e) => !e.schoolId || inSchool(e.schoolId) || e.centralPublished).map((e) => e.id)
      );

      const scopedSetupConfigs: Record<string, SchoolSetupConfig> = {};
      for (const [k, v] of Object.entries(db.schoolSetupConfigs)) {
        if (inSchool(k) || inSchool(v?.schoolId)) scopedSetupConfigs[k] = v;
      }
      const scopedTeacherPerms: Record<string, TeacherSubjectPermissionConfig> = {};
      for (const [k, v] of Object.entries(db.teacherSubjectPermissions)) {
        if (inSchool(k) || inSchool(v?.schoolId)) scopedTeacherPerms[k] = v;
      }

      res.json({
        ok: true,
        lastSyncedAt: db.lastSyncedAt,
        data: {
          schools: safeSchools,
          teachers: db.teachers.filter((t) => inSchool(t.schoolId)),
          students: db.students.filter((s) => inSchool(s.schoolId)),
          parents: db.parents
            .filter(
              (p) =>
                (p.schoolId && inSchool(p.schoolId)) ||
                p.linkedChildIds.some((id) => schoolStudentIds.has(id)) ||
                db.students.some((s) => inSchool(s.schoolId) && s.guardianUserId === p.id)
            )
            .map(sanitizeParentForOutput),
          requests: db.requests.filter((r) => inSchool(r.schoolId)),
          teacherRequests: db.teacherRequests.filter((r) => inSchool(r.schoolId)),
          studentRequests: db.studentRequests.filter((r) => inSchool(r.schoolId)),
          academicYears: db.academicYears,
          calendarEvents: db.calendarEvents,
          classSections: db.classSections,
          academicSubjects: db.academicSubjects,
          teacherAssignments: db.teacherAssignments.filter((ta) => schoolTeacherIds.has(ta.teacherId)),
          teacherAttendance: db.teacherAttendance.filter((ta) => schoolTeacherIds.has(ta.teacherId)),
          teacherSchoolAssignments: db.teacherSchoolAssignments.filter(
            (tsa) => inSchool(tsa.schoolId) || (caller.teacherId && tsa.teacherId === caller.teacherId)
          ),
          routineSlots: db.routineSlots.filter((rs) => !rs.schoolId || inSchool(rs.schoolId)),
          masterRoutines: db.masterRoutines.filter((mr) => inSchool(mr.schoolId)),
          substitutePermissions: db.substitutePermissions.filter((sp) => inSchool(sp.schoolId)),
          dailyLessons: db.dailyLessons.filter((dl) => inSchool(dl.schoolId)),
          lessonPlans: db.lessonPlans,
          classworks: db.classworks.filter((cw) => schoolTeacherIds.has(cw.teacherId)),
          assignments: db.assignments.filter((asg) => schoolStudentIds.has(asg.studentId)),
          examRoutines: db.examRoutines.filter((er) => inSchool(er.schoolId)),
          exams: db.exams.filter((e) => !e.schoolId || inSchool(e.schoolId) || e.isCentralControlled),
          subjectSubmissions: db.subjectSubmissions.filter((ss) => inSchool(ss.schoolId)),
          resultAuditLogs: db.resultAuditLogs.filter((ra) => inSchool(ra.schoolId)),
          gradingRules: db.gradingRules,
          fees: db.fees.filter((f) => inSchool(f.schoolId) || schoolStudentIds.has(f.studentId)),
          notices: db.notices.filter(
            (n) => !n.schoolId || n.audience === 'all' || n.noticeType === 'central' || inSchool(n.schoolId)
          ),
          kioskScans: db.kioskScans.filter(
            (k) => !k.schoolId || inSchool(k.schoolId) || schoolStudentIds.has(k.studentId)
          ),
          attendanceHistory: db.attendanceHistory.filter((a) => inSchool(a.schoolId)),
          dailyOpsList: db.dailyOpsList.filter((d) => inSchool(d.schoolId)),
          holidayPlans: db.holidayPlans.filter((h) => inSchool(h.schoolId)),
          teacherLeaves: db.teacherLeaves.filter((l) => inSchool(l.schoolId)),
          schoolSetupConfigs: scopedSetupConfigs,
          schoolSubjects: db.schoolSubjects.filter((s) => inSchool(s.schoolId)),
          masterSubjectFramework: db.masterSubjectFramework,
          subjectLockConfigs: db.subjectLockConfigs.filter((s) => inSchool(s.schoolId)),
          teacherSubjectPermissions: scopedTeacherPerms,
          promotionHistory: db.promotionHistory.filter((p) => inSchool(p.schoolId)),
          officialDocuments: db.officialDocuments.filter((d) => inSchool(d.schoolId)),
          leaveRequests: db.leaveRequests.filter((l) => schoolStudentIds.has(l.studentId)),
          messages: db.messages.filter((m) => schoolStudentIds.has(m.studentId)),
          deletedStudentIds: db.deletedStudentIds,
          deletedTeacherIds: db.deletedTeacherIds,
          schoolExamIds: Array.from(schoolExamIds),
        },
      });
      return;
    }

    // Guardian / Parent scope
    const selfParent = caller.parentId
      ? db.parents.find((p) => p.id === caller.parentId)
      : db.parents.find(
          (p) =>
            (caller.email && p.email?.toLowerCase() === caller.email.toLowerCase()) ||
            (caller.guardianMobile && p.mobile === caller.guardianMobile)
        );
    const linkedIds = new Set<string>([
      ...(caller.linkedStudentIds ?? []),
      ...(selfParent?.linkedChildIds ?? []),
    ]);
    db.students.forEach((s) => {
      if (caller.guardianMobile && s.guardianMobile === caller.guardianMobile) {
        linkedIds.add(s.id);
      }
    });
    const myStudents = db.students.filter((s) => linkedIds.has(s.id));
    const childSchoolIds = new Set(myStudents.map((s) => s.schoolId));
    const childClasses = new Set(myStudents.map((s) => s.className));

    res.json({
      ok: true,
      lastSyncedAt: db.lastSyncedAt,
      data: {
        schools: safeSchools.filter(
          (s) => childSchoolIds.has(s.id) || s.status === 'active'
        ),
        teachers: db.teachers
          .filter((t) => childSchoolIds.has(t.schoolId) && t.status === 'active')
          .map((t) => ({
            id: t.id,
            teacherCode: t.teacherCode,
            schoolId: t.schoolId,
            schoolNameBn: t.schoolNameBn,
            nameBn: t.nameBn,
            nameEn: t.nameEn,
            designation: t.designation,
            qualification: t.qualification,
            joiningDate: t.joiningDate,
            subjects: t.subjects,
            assignedClasses: t.assignedClasses,
            mobile: t.mobile,
            status: t.status,
            performanceScore: t.performanceScore,
            photoUrl: t.photoUrl,
          })),
        students: myStudents,
        parents: selfParent ? [sanitizeParentForOutput(selfParent)] : [],
        academicYears: db.academicYears,
        calendarEvents: db.calendarEvents,
        classSections: db.classSections,
        academicSubjects: db.academicSubjects,
        routineSlots: db.routineSlots.filter((r) => !r.schoolId || childSchoolIds.has(r.schoolId)),
        masterRoutines: db.masterRoutines.filter(
          (mr) => childSchoolIds.has(mr.schoolId) && (mr.status === 'Published' || mr.status === 'Active')
        ),
        dailyLessons: db.dailyLessons.filter(
          (dl) => childSchoolIds.has(dl.schoolId) && dl.status === 'published' && childClasses.has(dl.className)
        ),
        assignments: db.assignments.filter((a) => linkedIds.has(a.studentId)),
        examRoutines: db.examRoutines.filter(
          (er) => childSchoolIds.has(er.schoolId) && er.status === 'Published'
        ),
        exams: db.exams.filter(
          (e) =>
            (!e.schoolId || childSchoolIds.has(e.schoolId)) &&
            (e.status === 'published' || e.centralPublished)
        ),
        gradingRules: db.gradingRules,
        fees: db.fees.filter((f) => linkedIds.has(f.studentId)),
        notices: db.notices.filter(
          (n) => !n.schoolId || n.audience === 'all' || n.audience === 'guardians' || childSchoolIds.has(n.schoolId)
        ),
        kioskScans: db.kioskScans.filter((k) => linkedIds.has(k.studentId)),
        attendanceHistory: db.attendanceHistory.filter((a) => linkedIds.has(a.studentId)),
        holidayPlans: db.holidayPlans.filter((h) => childSchoolIds.has(h.schoolId)),
        leaveRequests: db.leaveRequests.filter((l) => linkedIds.has(l.studentId)),
        messages: db.messages.filter((m) => linkedIds.has(m.studentId)),
        schoolSubjects: db.schoolSubjects.filter((s) => childSchoolIds.has(s.schoolId)),
      },
    });
  });

  const ARRAY_COLLECTION_KEYS = new Set<keyof SharedDatabaseSchema>([
    'schools',
    'teachers',
    'students',
    'parents',
    'adminAccounts',
    'requests',
    'teacherRequests',
    'studentRequests',
    'academicYears',
    'calendarEvents',
    'classSections',
    'academicSubjects',
    'teacherAssignments',
    'teacherAttendance',
    'teacherSchoolAssignments',
    'routineSlots',
    'masterRoutines',
    'substitutePermissions',
    'dailyLessons',
    'lessonPlans',
    'classworks',
    'assignments',
    'examRoutines',
    'exams',
    'subjectSubmissions',
    'resultAuditLogs',
    'gradingRules',
    'fees',
    'notices',
    'kioskScans',
    'attendanceHistory',
    'dailyOpsList',
    'holidayPlans',
    'teacherLeaves',
    'schoolSubjects',
    'masterSubjectFramework',
    'subjectLockConfigs',
    'promotionHistory',
    'officialDocuments',
    'leaveRequests',
    'messages',
    'contactAdminMessages',
  ]);

  const SCHOOL_ADMIN_MUTABLE = new Set<string>([
    'schools',
    'teachers',
    'students',
    'parents',
    'requests',
    'teacherRequests',
    'studentRequests',
    'academicYears',
    'calendarEvents',
    'classSections',
    'academicSubjects',
    'teacherAssignments',
    'teacherAttendance',
    'teacherSchoolAssignments',
    'routineSlots',
    'masterRoutines',
    'substitutePermissions',
    'dailyLessons',
    'lessonPlans',
    'classworks',
    'assignments',
    'examRoutines',
    'exams',
    'subjectSubmissions',
    'resultAuditLogs',
    'gradingRules',
    'fees',
    'notices',
    'kioskScans',
    'attendanceHistory',
    'dailyOpsList',
    'holidayPlans',
    'teacherLeaves',
    'schoolSetupConfigs',
    'schoolSubjects',
    'subjectLockConfigs',
    'teacherSubjectPermissions',
    'promotionHistory',
    'officialDocuments',
    'leaveRequests',
    'messages',
    'contactAdminMessages',
  ]);

  const TEACHER_MUTABLE = new Set<string>([
    'teachers',
    'students',
    'requests',
    'teacherRequests',
    'studentRequests',
    'teacherAttendance',
    'teacherSchoolAssignments',
    'routineSlots',
    'substitutePermissions',
    'dailyLessons',
    'lessonPlans',
    'classworks',
    'assignments',
    'exams',
    'subjectSubmissions',
    'resultAuditLogs',
    'kioskScans',
    'attendanceHistory',
    'teacherLeaves',
    'schoolSubjects',
    'notices',
    'leaveRequests',
    'messages',
    'officialDocuments',
    'contactAdminMessages',
  ]);

  const GUARDIAN_MUTABLE = new Set<string>([
    'parents',
    'assignments',
    'leaveRequests',
    'messages',
    'students',
    'notices',
    'contactAdminMessages',
  ]);

  app.post('/api/data/mutate', async (req, res) => {
    const rate = mutationRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ ok: false, error: 'Too many write requests. Try again shortly.' });
      return;
    }

    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({
        ok: false,
        error: 'Authentication required to persist changes.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      collection?: string;
      action?: 'upsert' | 'upsert_many' | 'delete' | 'set_map_entry' | 'replace_school_scope';
      item?: Record<string, unknown>;
      items?: Array<Record<string, unknown>>;
      id?: string;
      schoolId?: string;
      mapKey?: string;
    };

    const collection = String(body.collection ?? '').trim();
    const action = body.action ?? 'upsert';
    if (!collection) {
      res.status(400).json({ ok: false, error: 'Collection name is required.' });
      return;
    }

    // Strict RBAC check
    if (!caller.isCentralAdmin) {
      const allowedSet =
        caller.role === 'school_admin'
          ? SCHOOL_ADMIN_MUTABLE
          : caller.role === 'teacher'
            ? TEACHER_MUTABLE
            : caller.role === 'guardian'
              ? GUARDIAN_MUTABLE
              : null;
      if (!allowedSet || !allowedSet.has(collection)) {
        res.status(403).json({
          ok: false,
          error: `Role "${caller.role}" is not permitted to mutate "${collection}".`,
        });
        return;
      }

      const targetSchoolId = String(
        body.schoolId || body.item?.schoolId || (collection === 'schools' ? body.item?.id || body.id : '') || ''
      ).trim();
      if (
        (caller.role === 'school_admin' || caller.role === 'teacher') &&
        caller.schoolId &&
        targetSchoolId &&
        targetSchoolId !== 'global' &&
        targetSchoolId !== caller.schoolId
      ) {
        res.status(403).json({
          ok: false,
          error: 'Cross-school modification denied.',
        });
        return;
      }

      if (caller.role === 'teacher' && action === 'delete') {
        res.status(403).json({
          ok: false,
          error: 'Teachers cannot permanently delete institutional records.',
        });
        return;
      }

      if (collection === 'parents' && caller.role === 'school_admin') {
        if (action === 'delete' || action === 'replace_school_scope') {
          res.status(403).json({
            ok: false,
            error: 'School Admins cannot delete or bulk-replace Parent accounts.',
          });
          return;
        }
        const checkDb = ensureDbFile();
        const candidateItems = Array.isArray(body.items)
          ? body.items
          : body.item
            ? [body.item]
            : [];
        const ownsParent = (raw: Record<string, unknown>): boolean => {
          const pid = String(raw.id ?? '').trim();
          const itemSchool = String(raw.schoolId ?? '').trim();
          if (itemSchool && itemSchool === caller.schoolId) return true;
          const existing = pid ? checkDb.parents.find((p) => p.id === pid) : undefined;
          if (existing?.schoolId && existing.schoolId === caller.schoolId) return true;
          const linkedIds = Array.isArray(raw.linkedChildIds)
            ? (raw.linkedChildIds as unknown[]).map(String)
            : existing?.linkedChildIds ?? [];
          const hasChildInSchool =
            linkedIds.some((cid) =>
              checkDb.students.some((s) => s.id === cid && s.schoolId === caller.schoolId)
            ) ||
            (pid
              ? checkDb.students.some((s) => s.guardianUserId === pid && s.schoolId === caller.schoolId)
              : false);
          return hasChildInSchool;
        };
        if (candidateItems.length > 0 && !candidateItems.every(ownsParent)) {
          res.status(403).json({
            ok: false,
            error: 'Cross-school Parent modification denied.',
          });
          return;
        }
      }
    }

    const db = ensureDbFile();

    const sanitizeMutationItem = (raw: Record<string, unknown>): Record<string, unknown> => {
      const copy = { ...raw };
      if (collection === 'schools' && typeof copy.loginPassword === 'string' && copy.loginPassword.trim()) {
        copy.loginPassword = isSaltedPortalSecretHash(copy.loginPassword)
          ? copy.loginPassword
          : hashPortalSecret(copy.loginPassword);
      }
      if (collection === 'parents' && typeof copy.password === 'string' && copy.password.trim()) {
        copy.password = isSaltedPortalSecretHash(copy.password)
          ? copy.password
          : hashPortalSecret(copy.password);
      }
      return copy;
    };

    if (collection === 'schoolSetupConfigs' || collection === 'teacherSubjectPermissions') {
      const key = String(body.mapKey || body.schoolId || body.item?.schoolId || '').trim();
      if (!key || !body.item) {
        res.status(400).json({ ok: false, error: 'mapKey and item required for config map update.' });
        return;
      }
      if (collection === 'schoolSetupConfigs') {
        db.schoolSetupConfigs[key] = body.item as unknown as SchoolSetupConfig;
      } else {
        db.teacherSubjectPermissions[key] = body.item as unknown as TeacherSubjectPermissionConfig;
      }
      saveDbFile(db);
      res.json({ ok: true, collection, action, lastSyncedAt: db.lastSyncedAt });
      return;
    }

    if (!ARRAY_COLLECTION_KEYS.has(collection as keyof SharedDatabaseSchema)) {
      res.status(400).json({ ok: false, error: `Unknown collection "${collection}".` });
      return;
    }

    const key = collection as keyof SharedDatabaseSchema;
    const currentList = (db[key] as unknown as Array<{ id: string; schoolId?: string }>) ?? [];

    if (action === 'delete') {
      const targetId = String(body.id || body.item?.id || '').trim();
      if (!targetId) {
        res.status(400).json({ ok: false, error: 'Target id is required for delete.' });
        return;
      }
      (db[key] as unknown as Array<{ id: string }>) = currentList.filter(
        (entry) => entry.id !== targetId
      );
      if (collection === 'students' && !db.deletedStudentIds.includes(targetId)) {
        db.deletedStudentIds = [...db.deletedStudentIds, targetId];
      }
      if (collection === 'teachers' && !db.deletedTeacherIds.includes(targetId)) {
        db.deletedTeacherIds = [...db.deletedTeacherIds, targetId];
      }
      saveDbFile(db);
      res.json({ ok: true, collection, action, mutatedCount: 1, lastSyncedAt: db.lastSyncedAt });
      return;
    }

    if (action === 'replace_school_scope') {
      const scopeSchoolId = String(body.schoolId || '').trim();
      const incomingItems = Array.isArray(body.items) ? body.items : [];
      if (!scopeSchoolId) {
        res.status(400).json({ ok: false, error: 'schoolId required for replace_school_scope.' });
        return;
      }
      const preservedOtherSchools = currentList.filter(
        (entry) => entry.schoolId && entry.schoolId !== scopeSchoolId
      );
      (db[key] as unknown as Array<Record<string, unknown>>) = [
        ...preservedOtherSchools,
        ...incomingItems.map((it) => sanitizeMutationItem(it)),
      ];
      saveDbFile(db);
      res.json({
        ok: true,
        collection,
        action,
        mutatedCount: incomingItems.length,
        lastSyncedAt: db.lastSyncedAt,
      });
      return;
    }

    const itemsToUpsert =
      action === 'upsert_many'
        ? Array.isArray(body.items)
          ? body.items
          : []
        : body.item
          ? [body.item]
          : [];

    if (itemsToUpsert.length === 0) {
      res.status(400).json({ ok: false, error: 'item or items array required for upsert.' });
      return;
    }

    let updated = currentList as Array<{ id: string }>;
    for (const rawItem of itemsToUpsert) {
      const sanitized = sanitizeMutationItem(rawItem) as {
        id: string;
        schoolId?: string;
        status?: string;
        loginPassword?: string;
        password?: string;
      };
      if (!sanitized.id || typeof sanitized.id !== 'string') continue;

      if (collection === 'schools' && !caller.isCentralAdmin) {
        const existing = updated.find((s) => s.id === sanitized.id) as SchoolRecord | undefined;
        if (existing) {
          sanitized.status = existing.status;
          (sanitized as Partial<SchoolRecord>).resultPublishAllowed = existing.resultPublishAllowed;
        }
      }

      if (collection === 'schools' && typeof sanitized.loginPassword === 'string' && sanitized.loginPassword) {
        db.passwordOverrides[buildPasswordOverrideKey('school_admin', sanitized.id)] =
          sanitized.loginPassword;
      }
      if (collection === 'parents' && typeof sanitized.password === 'string' && sanitized.password) {
        db.passwordOverrides[buildPasswordOverrideKey('guardian', sanitized.id)] =
          sanitized.password;
      }

      updated = upsertById(updated, sanitized);
    }

    (db[key] as unknown as Array<{ id: string }>) = updated;
    saveDbFile(db);
    res.json({
      ok: true,
      collection,
      action,
      mutatedCount: itemsToUpsert.length,
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  app.get('/api/health', (_req, res) => {
    const db = ensureDbFile();
    res.json({
      status: 'ok',
      platform: 'unified-web-and-android-apk',
      database: 'persistent-json-store',
      firebaseProjectId: configuredFirebaseProjectId || null,
      lastSyncedAt: db.lastSyncedAt,
      settingsVersion: db.settings.version,
      serverTime: new Date().toISOString(),
    });
  });

  app.get('/api/settings', async (req, res) => {
    const db = ensureDbFile();
    const caller = await authenticateCaller(req);
    const visibleAuditLogs = caller?.isCentralAdmin
      ? db.auditLogs
      : caller?.role === 'school_admin' && caller.schoolId
        ? db.auditLogs.filter((entry) => !entry.schoolId || entry.schoolId === caller.schoolId)
        : [];
    const safeSettings = caller
      ? db.settings
      : {
          ...db.settings,
          accountRecoveryEmail: '',
          accountRecoveryPhone: '',
        };
    res.json({
      settings: safeSettings,
      auditLogs: visibleAuditLogs,
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  app.patch('/api/settings', async (req, res) => {
    const rate = mutationRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ error: 'Too many settings update requests.' });
      return;
    }

    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({
        error: 'Authentication required to modify shared server settings.',
        errorBn: 'সার্ভার সেটিংস পরিবর্তনের জন্য ভেরিফায়েড সাইন-ইন প্রয়োজন।',
      });
      return;
    }

    const db = ensureDbFile();
    const { settings, featureToggle, auditEntry } = req.body as {
      settings?: Partial<SystemSettingsState>;
      featureToggle?: {
        actorName: string;
        key: FeatureToggleKey;
        nextValue: boolean;
        reason?: string;
      };
      auditEntry?: AuditLogEntry;
    };

    if (caller.role !== 'central_admin' && caller.role !== 'school_admin') {
      res.status(403).json({
        error: 'Only verified Central Admin or School Admin can update shared server settings.',
        errorBn: 'শুধুমাত্র অনুমোদিত অ্যাডমিন সার্ভার সেটিংস পরিবর্তন করতে পারবেন।',
      });
      return;
    }

    if (featureToggle) {
      const outcome = toggleSystemFeatureSafely(
        db.settings,
        caller.role,
        featureToggle.actorName || caller.email || caller.uid,
        featureToggle.key,
        featureToggle.nextValue,
        featureToggle.reason
      );
      if (!outcome.allowed) {
        res.status(403).json({
          error: outcome.errorEn ?? 'Unauthorized role for system feature toggle',
          errorBn: outcome.errorBn,
        });
        return;
      }
      db.settings = outcome.nextState;
      if (outcome.auditEntry) {
        db.auditLogs = [outcome.auditEntry, ...db.auditLogs].slice(0, 250);
      }
    } else if (settings) {
      db.settings = {
        ...db.settings,
        ...(caller.isCentralAdmin ? settings : { appearance: settings.appearance ?? db.settings.appearance }),
        version: db.settings.version + 1,
        updatedAt: new Date().toISOString(),
        updatedBy: caller.email || caller.uid,
      };
    }

    if (auditEntry && auditEntry.what) {
      db.auditLogs = [
        {
          ...auditEntry,
          role: caller.role,
          schoolId: caller.isCentralAdmin ? auditEntry.schoolId : caller.schoolId,
        },
        ...db.auditLogs,
      ].slice(0, 250);
    }

    saveDbFile(db);
    res.json({
      ok: true,
      settings: db.settings,
      auditLogs: caller.isCentralAdmin ? db.auditLogs : [],
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  app.post('/api/audit', async (req, res) => {
    const rate = mutationRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({ error: 'Too many audit log requests.' });
      return;
    }

    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Verified sign-in required to record server audit events.' });
      return;
    }

    const db = ensureDbFile();
    const entry = req.body as AuditLogEntry;
    if (entry && entry.what) {
      const stamped: AuditLogEntry = {
        ...entry,
        role: caller.role === 'authenticated_user' ? 'guardian' : caller.role,
        who: String(entry.who || caller.email || caller.uid).slice(0, 120),
        schoolId: caller.isCentralAdmin ? entry.schoolId : caller.schoolId,
      };
      db.auditLogs = [stamped, ...db.auditLogs].slice(0, 250);
      saveDbFile(db);
    }
    res.json({ ok: true, count: db.auditLogs.length });
  });

  const apkReleaseCache = new Map<string, { checkedAt: number; ready: boolean; actionsUrl: string }>();

  async function inspectApkReleaseAvailability(
    apkUrl: string,
    githubRepoUrl: string
  ): Promise<{ releaseReady: boolean; actionsUrl: string }> {
    const cleanRepo = (githubRepoUrl || '').replace(/\/+$/, '');
    const defaultActionsUrl = cleanRepo ? `${cleanRepo}/actions` : '';
    const match = apkUrl.match(/^https:\/\/github\.com\/([^/]+)\/([^/]+)\/releases\/(?:latest\/download|download\/[^/]+)\/([^/?#]+)/i);
    if (!match) {
      return { releaseReady: Boolean(apkUrl), actionsUrl: defaultActionsUrl };
    }
    const [, owner, repo, assetName] = match;
    const actionsUrl = `https://github.com/${owner}/${repo}/actions`;
    const cacheKey = `${owner}/${repo}/${assetName}`;
    const cached = apkReleaseCache.get(cacheKey);
    if (cached && Date.now() - cached.checkedAt < 60_000) {
      return { releaseReady: cached.ready, actionsUrl: cached.actionsUrl };
    }
    try {
      const resp = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, {
        headers: { 'User-Agent': 'PSMS-Bangladesh-Server' },
        signal: AbortSignal.timeout(2500),
      });
      if (resp.status === 404) {
        apkReleaseCache.set(cacheKey, { checkedAt: Date.now(), ready: false, actionsUrl });
        return { releaseReady: false, actionsUrl };
      }
      if (resp.ok) {
        const data = (await resp.json()) as { assets?: Array<{ name?: string }> };
        const hasAsset = Array.isArray(data.assets)
          ? data.assets.some((a) => (a.name || '').toLowerCase() === assetName.toLowerCase())
          : true;
        apkReleaseCache.set(cacheKey, { checkedAt: Date.now(), ready: hasAsset, actionsUrl });
        return { releaseReady: hasAsset, actionsUrl };
      }
    } catch {
      // Network offline or timeout
    }
    return { releaseReady: true, actionsUrl };
  }

  app.get('/api/deployment', async (_req, res) => {
    const db = ensureDbFile();
    const resolved = resolveDeploymentLinksState(db.deploymentLinks, {
      webAppUrl: process.env.LIVE_WEB_APP_URL ?? process.env.VITE_LIVE_WEB_APP_URL,
      androidApkUrl: process.env.ANDROID_APK_URL ?? process.env.VITE_ANDROID_APK_URL,
      githubRepoUrl: process.env.GITHUB_REPO_URL ?? process.env.VITE_GITHUB_REPO_URL,
      apiBaseUrl: process.env.API_BASE_URL ?? process.env.VITE_API_BASE_URL,
    });
    const releaseCheck = resolved.androidApk.available
      ? await inspectApkReleaseAvailability(resolved.androidApk.url, resolved.githubRepo.url)
      : { releaseReady: false, actionsUrl: resolved.githubRepo.url ? `${resolved.githubRepo.url}/actions` : '' };
    res.json({
      deployment: resolved,
      androidApkReleaseReady: releaseCheck.releaseReady,
      androidApkActionsUrl: releaseCheck.actionsUrl,
      raw: db.deploymentLinks ?? createEmptyDeploymentLinksRecord(),
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  app.patch('/api/deployment', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({
        error: 'Verified Super Central Admin sign-in is required to update deployment links.',
        errorBn: 'ডিপ্লয়মেন্ট লিংক পরিবর্তনের জন্য ভেরিফায়েড সুপার অ্যাডমিন সাইন-ইন প্রয়োজন।',
      });
      return;
    }
    if (!caller.isCentralAdmin) {
      res.status(403).json({
        error: 'Only Central Admin can modify published deployment links.',
        errorBn: 'শুধুমাত্র কেন্দ্রীয় অ্যাডমিন ডিপ্লয়মেন্ট লিংক পরিবর্তন করতে পারবেন।',
      });
      return;
    }

    const db = ensureDbFile();
    const body = req.body as {
      actorName?: string;
      webAppUrl?: string;
      androidApkUrl?: string;
      githubRepoUrl?: string;
      apiBaseUrl?: string;
    };

    const webCheck = validateDeploymentUrl(body.webAppUrl, 'web');
    const apkCheck = validateDeploymentUrl(body.androidApkUrl, 'apk');
    const ghCheck = validateDeploymentUrl(body.githubRepoUrl, 'github');
    const apiCheck = validateDeploymentUrl(body.apiBaseUrl, 'api');

    const firstInvalid = [webCheck, apkCheck, ghCheck, apiCheck].find((c) => !c.valid);
    if (firstInvalid) {
      res.status(400).json({
        error: firstInvalid.errorEn ?? 'Invalid deployment URL',
        errorBn: firstInvalid.errorBn ?? 'অবৈধ ডিপ্লয়মেন্ট URL',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const actor = body.actorName?.trim() || 'Super Central Admin';
    db.deploymentLinks = {
      webAppUrl: webCheck.normalized,
      androidApkUrl: apkCheck.normalized,
      githubRepoUrl: ghCheck.normalized,
      apiBaseUrl: apiCheck.normalized,
      updatedAt: nowIso,
      updatedBy: actor,
    };

    const auditEntry: AuditLogEntry = {
      id: `AUD-DEP-${Date.now()}`,
      who: actor,
      role: 'central_admin',
      when: nowIso.replace('T', ' ').slice(0, 16),
      what: 'Updated Unified Web + Android Deployment Links',
      targetName: 'Deployment / App Links',
      requestId: 'DEP-SYNC',
      oldValue: 'Previous config',
      newValue: `${webCheck.normalized ? 'Web Live' : 'Web Unset'} · ${apkCheck.normalized ? 'APK Ready' : 'APK Unset'} · ${ghCheck.normalized ? 'GitHub Connected' : 'GitHub Unset'}`,
    };
    db.auditLogs = [auditEntry, ...db.auditLogs].slice(0, 250);
    saveDbFile(db);

    const resolved = resolveDeploymentLinksState(db.deploymentLinks, {
      webAppUrl: process.env.LIVE_WEB_APP_URL ?? process.env.VITE_LIVE_WEB_APP_URL,
      androidApkUrl: process.env.ANDROID_APK_URL ?? process.env.VITE_ANDROID_APK_URL,
      githubRepoUrl: process.env.GITHUB_REPO_URL ?? process.env.VITE_GITHUB_REPO_URL,
      apiBaseUrl: process.env.API_BASE_URL ?? process.env.VITE_API_BASE_URL,
    });
    res.json({
      ok: true,
      deployment: resolved,
      raw: db.deploymentLinks,
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  function resolveActiveSmsProvider(): SmsGatewayProvider {
    const requested = (process.env.SMS_PROVIDER || 'auto').trim().toLowerCase();
    const hasTwilio = Boolean(
      process.env.TWILIO_ACCOUNT_SID?.trim() &&
        process.env.TWILIO_AUTH_TOKEN?.trim() &&
        process.env.TWILIO_FROM_NUMBER?.trim()
    );
    const hasBdGateway = Boolean(
      process.env.BD_SMS_API_URL?.trim() &&
        validateCustomSmsGatewayUrl(process.env.BD_SMS_API_URL) &&
        process.env.BD_SMS_API_KEY?.trim()
    );
    if (requested === 'twilio' && hasTwilio) return 'twilio';
    if (requested === 'bd_sms_gateway' && hasBdGateway) return 'bd_sms_gateway';
    if (requested === 'preview_sandbox') return 'preview_sandbox';
    if (hasTwilio) return 'twilio';
    if (hasBdGateway) return 'bd_sms_gateway';
    return 'preview_sandbox';
  }

  app.get('/api/sms/config-status', (_req, res) => {
    const activeProvider = resolveActiveSmsProvider();
    res.json({
      provider: activeProvider,
      twilioConfigured: Boolean(
        process.env.TWILIO_ACCOUNT_SID?.trim() &&
          process.env.TWILIO_AUTH_TOKEN?.trim() &&
          process.env.TWILIO_FROM_NUMBER?.trim()
      ),
      bdGatewayConfigured: Boolean(
        process.env.BD_SMS_API_URL?.trim() &&
          validateCustomSmsGatewayUrl(process.env.BD_SMS_API_URL) &&
          process.env.BD_SMS_API_KEY?.trim()
      ),
      fromLabel:
        process.env.BD_SMS_SENDER_ID?.trim() ||
        process.env.TWILIO_FROM_NUMBER?.trim() ||
        'PSMS-BD',
    });
  });

  app.get('/api/sms/history', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to inspect SMS history.' });
      return;
    }
    if (!caller.isCentralAdmin && caller.role !== 'school_admin' && caller.role !== 'teacher') {
      res.status(403).json({ error: 'Only verified Central Admin, School Admin, or Teacher can view SMS history.' });
      return;
    }
    const db = ensureDbFile();
    const requestedSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const effectiveSchoolId = caller.isCentralAdmin ? requestedSchoolId : caller.schoolId || '';
    const logs = (db.smsLogs ?? []).filter(
      (l) => (!effectiveSchoolId && caller.isCentralAdmin) || l.schoolId === effectiveSchoolId
    );
    res.json({ logs: logs.slice(0, 50) });
  });

  app.post('/api/sms/send-bulk', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({
        error: 'Verified sign-in is required before dispatching server Bulk SMS.',
      });
      return;
    }
    if (!caller.isCentralAdmin && caller.role !== 'school_admin' && caller.role !== 'teacher') {
      res.status(403).json({
        error: 'Only verified School Admin, Teacher, or Central Admin can dispatch bulk SMS.',
      });
      return;
    }

    const body = req.body as {
      schoolId?: string;
      category?: BulkSmsCategory;
      sentByName?: string;
      message?: string;
      targetsSummary?: string;
      recipients?: BulkSmsRecipient[];
    };

    const schoolId = (body.schoolId || '').trim().slice(0, 64);
    if (!schoolId) {
      res.status(400).json({ error: 'schoolId is required.' });
      return;
    }
    if (!caller.isCentralAdmin && caller.schoolId && caller.schoolId !== schoolId) {
      res.status(403).json({
        error: 'You can only dispatch Bulk SMS for your own assigned school.',
      });
      return;
    }

    const smsRate = bulkSmsRateLimiter.check(`${caller.uid}:${schoolId}`);
    if (!smsRate.allowed) {
      res.setHeader('Retry-After', String(smsRate.retryAfterSeconds));
      res.status(429).json({
        error: `Bulk SMS rate limit reached. Try again in ${smsRate.retryAfterSeconds}s.`,
      });
      return;
    }

    const verifiedSenderRole: Role = caller.isCentralAdmin
      ? 'central_admin'
      : caller.role === 'teacher'
        ? 'teacher'
        : 'school_admin';

    const msgCheck = sanitizeSmsBody(body.message || '');
    if (!msgCheck.ok) {
      res.status(400).json({ error: msgCheck.error || 'Invalid SMS message body.' });
      return;
    }

    const rawRecipients = Array.isArray(body.recipients) ? body.recipients.slice(0, 500) : [];
    const normalizedRecipients: Array<{ name: string; phone: string }> = [];
    const seen = new Set<string>();
    for (const r of rawRecipients) {
      const normalizedPhone = normalizeBangladeshMobile(r?.phone);
      if (!normalizedPhone || seen.has(normalizedPhone)) continue;
      seen.add(normalizedPhone);
      normalizedRecipients.push({
        name: String(r?.name || 'Guardian').trim().slice(0, 80) || 'Guardian',
        phone: normalizedPhone,
      });
    }

    if (normalizedRecipients.length === 0) {
      res.status(400).json({ error: 'At least one valid Bangladesh/E.164 recipient mobile number is required.' });
      return;
    }

    const provider = resolveActiveSmsProvider();
    const receipts: BulkSmsDeliveryReceipt[] = [];

    if (provider === 'twilio') {
      const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
      const token = process.env.TWILIO_AUTH_TOKEN!.trim();
      const from = process.env.TWILIO_FROM_NUMBER!.trim();
      const authHeader = 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64');

      for (const rcpt of normalizedRecipients) {
        try {
          const form = new URLSearchParams({ To: rcpt.phone, From: from, Body: msgCheck.text });
          const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
            method: 'POST',
            headers: {
              Authorization: authHeader,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
            signal: AbortSignal.timeout(8000),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { sid?: string; status?: string };
            receipts.push({
              name: rcpt.name,
              phoneMasked: maskPhoneNumber(rcpt.phone),
              status: data.status === 'queued' ? 'queued' : 'sent',
              sidOrRef: data.sid,
            });
          } else {
            const errText = await resp.text();
            receipts.push({
              name: rcpt.name,
              phoneMasked: maskPhoneNumber(rcpt.phone),
              status: 'failed',
              error: errText.slice(0, 120),
            });
          }
        } catch (err) {
          receipts.push({
            name: rcpt.name,
            phoneMasked: maskPhoneNumber(rcpt.phone),
            status: 'failed',
            error: err instanceof Error ? err.message : 'Twilio request failed',
          });
        }
      }
    } else if (provider === 'bd_sms_gateway') {
      const apiUrl = process.env.BD_SMS_API_URL!.trim();
      const apiKey = process.env.BD_SMS_API_KEY!.trim();
      const senderId = (process.env.BD_SMS_SENDER_ID || 'PSMS-BD').trim();
      for (const rcpt of normalizedRecipients) {
        try {
          const resp = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              api_key: apiKey,
              senderid: senderId,
              number: rcpt.phone.replace(/^\+/, ''),
              message: msgCheck.text,
            }),
            signal: AbortSignal.timeout(8000),
          });
          receipts.push({
            name: rcpt.name,
            phoneMasked: maskPhoneNumber(rcpt.phone),
            status: resp.ok ? 'sent' : 'failed',
            sidOrRef: resp.ok ? `BD-${Date.now().toString().slice(-6)}` : undefined,
          });
        } catch (err) {
          receipts.push({
            name: rcpt.name,
            phoneMasked: maskPhoneNumber(rcpt.phone),
            status: 'failed',
            error: err instanceof Error ? err.message : 'Gateway error',
          });
        }
      }
    } else {
      for (let i = 0; i < normalizedRecipients.length; i++) {
        const rcpt = normalizedRecipients[i];
        receipts.push({
          name: rcpt.name,
          phoneMasked: maskPhoneNumber(rcpt.phone),
          status: 'preview',
          sidOrRef: `SBX-${Date.now().toString().slice(-5)}-${i + 1}`,
        });
      }
    }

    const failedCount = receipts.filter((r) => r.status === 'failed').length;
    const deliveredCount = receipts.length - failedCount;
    const nowIso = new Date().toISOString();
    const category: BulkSmsCategory =
      body.category === 'absence_alert' || body.category === 'emergency_notice'
        ? body.category
        : 'general_notice';

    const logEntry: BulkSmsLogEntry = {
      id: `SMS-${Date.now()}-${Math.floor(Math.random() * 90 + 10)}`,
      category,
      schoolId,
      sentByRole: verifiedSenderRole,
      sentByName: String(body.sentByName || caller.email || 'School Admin').trim().slice(0, 100),
      message: msgCheck.text,
      recipientCount: receipts.length,
      deliveredCount,
      failedCount,
      provider,
      targetsSummary:
        String(body.targetsSummary || '').trim().slice(0, 120) ||
        `${receipts.length} recipients`,
      recipientsMasked: receipts.slice(0, 50),
      createdAtIso: nowIso,
    };

    const db = ensureDbFile();
    db.smsLogs = [logEntry, ...(db.smsLogs ?? [])].slice(0, 150);
    const auditEntry: AuditLogEntry = {
      id: `AUD-SMS-${Date.now()}`,
      who: logEntry.sentByName,
      role: verifiedSenderRole,
      when: nowIso.replace('T', ' ').slice(0, 16),
      what: `Bulk SMS Dispatch (${category} via ${provider})`,
      targetName: `${logEntry.targetsSummary} (${deliveredCount}/${receipts.length})`,
      schoolId,
      requestId: logEntry.id,
      oldValue: 'Queued',
      newValue: `${deliveredCount} Dispatched`,
    };
    db.auditLogs = [auditEntry, ...db.auditLogs].slice(0, 250);
    saveDbFile(db);

    res.json({
      ok: true,
      log: logEntry,
      provider,
      segmentCount: msgCheck.segmentCount,
    });
  });

  app.get('/api/backup/export', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to export system backup.' });
      return;
    }
    if (!caller.isCentralAdmin) {
      res.status(403).json({ error: 'Only Super Central Admin can export full server database backup.' });
      return;
    }
    const db = ensureDbFile();
    const { passwordOverrides: _po, ...safeDb } = db;
    const sanitizedExport = {
      ...safeDb,
      schools: safeDb.schools.map(sanitizeSchoolForOutput),
      parents: safeDb.parents.map(sanitizeParentForOutput),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="psms-unified-backup.json"');
    res.send(JSON.stringify(sanitizedExport, null, 2));
  });

  app.get('/api/locations/status', (_req, res) => {
    try {
      const reportPath = path.resolve(process.cwd(), 'public/data/bd-locations/validation_audit_report.json');
      if (!fs.existsSync(reportPath)) {
        res.status(404).json({ ok: false, error: 'Location audit report not generated yet.' });
        return;
      }
      const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      res.json({ ok: true, report });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/locations/pipeline/refresh', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    if (!caller.isCentralAdmin) {
      res.status(403).json({ ok: false, error: 'Only Super Central Admin can refresh the official location pipeline.' });
      return;
    }
    try {
      const { runBangladeshLocationPipeline } = await import('./scripts/bd-location-pipeline');
      const result = await runBangladeshLocationPipeline();
      res.json({ ok: true, auditReport: result.auditReport });
    } catch (err) {
      res.status(500).json({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);
  const enableHmr = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';

  if (!isProduction) {
    if (!enableHmr) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = void 0; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
const dataMap = new Map();
function createHotContext(ownerPath) {
  if (!dataMap.has(ownerPath)) dataMap.set(ownerPath, {});
  return {
    get data() { return dataMap.get(ownerPath); },
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`);
      });
    }
    const devSiteIconFiles = new Set([
      'favicon.ico',
      'favicon.png',
      'favicon-48x48.png',
      'favicon-32x32.png',
      'apple-touch-icon.png',
      'official-app-icon.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-512x512.png',
    ]);
    app.get('/manifest.webmanifest', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.type('application/manifest+json').json({
        id: '/',
        name: 'School Management System (PSMS Bangladesh)',
        short_name: 'PSMS BD',
        description:
          'Unified School Management System (Android App + Web Browser) with Central Admin, School Admin, Teacher, Student & Guardian portals.',
        theme_color: '#0284c7',
        background_color: '#FFFFFF',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        lang: 'bn',
        categories: ['education', 'productivity'],
        icons: [
          { src: '/pwa-192x192.png?v=20261204', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png?v=20261204', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: '/pwa-maskable-512x512.png?v=20261204',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      });
    });
    app.use((req, res, next) => {
      if (devSiteIconFiles.has(path.basename(req.path))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      next();
    });
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: enableHmr ? { server: httpServer } : false,
        watch: enableHmr ? {} : null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const noCachePaths = new Set([
      '/',
      '/index.html',
      '/sw.js',
      '/registerSW.js',
      '/manifest.webmanifest',
    ]);
    const applyNoStoreHeaders = (res: express.Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    };

    const iconFiles = new Set([
      'favicon.ico',
      'favicon.png',
      'favicon-48x48.png',
      'favicon-32x32.png',
      'apple-touch-icon.png',
      'official-app-icon.png',
      'pwa-192x192.png',
      'pwa-512x512.png',
      'pwa-maskable-512x512.png',
    ]);

    app.use((req, res, next) => {
      if (
        noCachePaths.has(req.path) ||
        iconFiles.has(path.basename(req.path)) ||
        /^\/workbox-[^/]+\.js$/i.test(req.path)
      ) {
        applyNoStoreHeaders(res);
      }
      next();
    });

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest' ||
            iconFiles.has(base) ||
            /^workbox-.*\.js$/i.test(base)
          ) {
            applyNoStoreHeaders(res);
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      applyNoStoreHeaders(res);
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`PSMS Unified Server (Web + Android API) running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PSMS server:', err);
  process.exit(1);
});
