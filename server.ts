import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getApp as getAdminApp, getApps as getAdminApps, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { GoogleGenAI } from '@google/genai';
import type {
  AcademicCalendarEvent,
  AcademicSubjectConfig,
  AcademicYearRecord,
  AdminAccount,
  ApprovalRequest,
  AssignmentItem,
  AuditLogEntry,
  BeneficiaryRecord,
  BenefitDistributionRecord,
  BenefitProgramRecord,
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
  StudentEnrollmentRecord,
  StudentRecord,
  SubjectResultSubmission,
  SubjectYearLockConfig,
  SubstitutePermissionRecord,
  TeacherAttendanceLog,
  TeacherAssignmentHistoryEntry,
  TeacherChangeRequest,
  TeacherLeaveRecord,
  TeacherMessageItem,
  TeacherRecord,
  TeacherSchoolAssignment,
  TeacherSubjectAssignment,
  TeacherSubjectPermissionConfig,
  UserAccountLifecycleRecord,
  UserLoginEventRecord,
  UserSecurityDeviceRecord,
} from './src/types';
import {
  computeSchoolEnrollmentStatistics,
  validateBenefitDistribution,
} from './src/utils/classManagementEngine';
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
  mergeFirebaseAndDbCallerIdentity,
  resolveAllowedCorsOrigin,
  signPortalBearerToken,
  verifyPortalBearerToken,
  type ResolvedFirestoreIdentity,
  type VerifiedCaller,
} from './src/utils/serverSecurity';
import {
  hashPortalSecret,
  isDefaultFactoryPortalPassword,
  isSaltedPortalSecretHash,
  verifyPortalSecret,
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
import {
  evaluateParentAccountAccess,
} from './src/utils/parentLifecycle';
import {
  buildStudentEnrollmentRecord,
  checkDuplicateStudent,
  resolveSchoolActiveAdmissionStructure,
} from './src/utils/adminAndTeacherIdentityEngine';
import {
  isKnownInstitutionType,
  syncSchoolRecordFromSetup,
} from './src/utils/centralSubjectAndStructureEngine';
import {
  canLoginWithLifecycleStatus,
  computeGraceDeletionDates,
  evaluatePasswordStrength,
  evaluateSelfDeactivationOrDeletionGuard,
  parseDeviceLabelFromUserAgent,
  validatePersonalProfilePatch,
} from './src/utils/accountLifecycleEngine';
import {
  createDefaultOnboardingProgress,
  sanitizeOnboardingProgress,
  type OnboardingProgressRecord,
} from './src/utils/onboardingEngine';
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
import {
  buildRecycledAccountRecord,
  buildUnifiedAccountDirectory,
  canActorManageAccount,
  filterRecycledAccountsForActor,
  isProtectedMainOwnerAccount,
  validateRestoreCandidate,
  type ManagedAccountRole,
  type RecycledAccountRecord,
} from './src/utils/accountRecycleBinEngine';

interface SharedDatabaseSchema {
  schemaVersion: number;
  lastSyncedAt: string;
  processedOperationIds?: string[];
  settings: SystemSettingsState;
  auditLogs: AuditLogEntry[];
  deploymentLinks?: DeploymentLinksRecord;
  smsLogs?: BulkSmsLogEntry[];
  publicDocumentSnapshots?: Array<{
    serialNumber: string;
    schoolId: string;
    docTitleBn: string;
    docTitleEn: string;
    schoolNameBn: string;
    studentNameBn: string;
    issueDate: string;
    version: number;
    category: string;
    status: 'issued' | 'cancelled' | 'reissued';
    valid: boolean;
    updatedAt: string;
  }>;
  publicResultSnapshots?: Array<{
    publicationId: string;
    schoolId: string;
    schoolCode: string;
    schoolNameBn: string;
    schoolNameEn: string;
    schoolLogoUrl?: string;
    schoolAddress?: string;
    schoolEiin?: string;
    examId: string;
    examTitleBn: string;
    examTitleEn: string;
    academicYear: string;
    className: string;
    versionNumber: number;
    publishedAt: string;
    showMeritList: boolean;
    headTeacherLabelBn: string;
    headTeacherLabelEn: string;
    classTeacherLabelBn: string;
    classTeacherLabelEn: string;
    publicPortalEnabled: boolean;
    status: 'published' | 'republished';
    // Strictly PII-stripped student marksheets (NO phone, email, DOB, address, internal studentId)
    records: Array<{
      verificationId: string;
      studentNameBn: string;
      studentNameEn?: string;
      className: string;
      section?: string;
      roll: number;
      subjects: Array<{
        subjectEn: string;
        subjectBn: string;
        obtained: number;
        fullMarks: number;
        passMarks: number;
        letterGrade: string;
        gpa: number;
        passed: boolean;
        absent: boolean;
        written: number;
        mcq: number;
        oral: number;
        continuous: number;
      }>;
      totalObtained: number;
      totalFull: number;
      percentage: number;
      gpa: number;
      letterGrade: string;
      passed: boolean;
      anyAbsent: boolean;
      position: number | null;
    }>;
  }>;
  publicResultLookupLogs?: Array<{
    ipKey: string;
    timestamp: string;
    mode: 'roll' | 'verify';
    found: boolean;
    suspicious: boolean;
  }>;
  schools: SchoolRecord[];
  teachers: TeacherRecord[];
  students: StudentRecord[];
  studentEnrollments: StudentEnrollmentRecord[];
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
  benefitPrograms: BenefitProgramRecord[];
  beneficiaryRecords: BeneficiaryRecord[];
  benefitDistributions: BenefitDistributionRecord[];
  teacherAssignmentHistory: TeacherAssignmentHistoryEntry[];
  leaveRequests: LeaveRequestItem[];
  messages: TeacherMessageItem[];
  contactAdminMessages: ContactAdminMessage[];
  passwordOverrides: Record<string, string>;
  deletedStudentIds: string[];
  deletedTeacherIds: string[];
  accountLifecycles?: Record<string, UserAccountLifecycleRecord>;
  onboardingStates?: Record<string, OnboardingProgressRecord>;
  securityDevices?: Record<string, UserSecurityDeviceRecord[]>;
  loginHistory?: Record<string, UserLoginEventRecord[]>;
  sessionEpochs?: Record<string, number>;
  lastLogoutAllMs?: Record<string, number>;
  personalProfiles?: Record<string, Record<string, unknown>>;
  schoolExpenses?: Record<string, Array<Record<string, unknown>>>;
  feeWaivers?: Record<string, Array<Record<string, unknown>>>;
  teacherAttendanceOverrides?: Record<string, Record<string, string>>;
  recycleBinAccounts?: RecycledAccountRecord[];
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
    studentEnrollments: [],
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
    benefitPrograms: [],
    beneficiaryRecords: [],
    benefitDistributions: [],
    teacherAssignmentHistory: [],
    leaveRequests: [],
    messages: [],
    contactAdminMessages: [],
    passwordOverrides: {},
    deletedStudentIds: [],
    deletedTeacherIds: [],
    accountLifecycles: {},
    onboardingStates: {},
    securityDevices: {},
    loginHistory: {},
    sessionEpochs: {},
    lastLogoutAllMs: {},
    personalProfiles: {},
    recycleBinAccounts: [],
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
      studentEnrollments: arrOrEmpty(parsed.studentEnrollments),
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
      benefitPrograms: arrOrEmpty(parsed.benefitPrograms),
      beneficiaryRecords: arrOrEmpty(parsed.beneficiaryRecords),
      benefitDistributions: arrOrEmpty(parsed.benefitDistributions),
      teacherAssignmentHistory: arrOrEmpty(parsed.teacherAssignmentHistory),
      leaveRequests: arrOrEmpty(parsed.leaveRequests),
      messages: arrOrEmpty(parsed.messages),
      contactAdminMessages: arrOrEmpty(parsed.contactAdminMessages),
      passwordOverrides: objOrEmpty(parsed.passwordOverrides),
      deletedStudentIds: arrOrEmpty(parsed.deletedStudentIds),
      deletedTeacherIds: arrOrEmpty(parsed.deletedTeacherIds),
      accountLifecycles: objOrEmpty(parsed.accountLifecycles),
      onboardingStates: objOrEmpty(parsed.onboardingStates),
      securityDevices: objOrEmpty(parsed.securityDevices),
      loginHistory: objOrEmpty(parsed.loginHistory),
      sessionEpochs: objOrEmpty(parsed.sessionEpochs),
      lastLogoutAllMs: objOrEmpty(parsed.lastLogoutAllMs),
      personalProfiles: objOrEmpty(parsed.personalProfiles),
      processedOperationIds: arrOrEmpty(parsed.processedOperationIds),
      recycleBinAccounts: arrOrEmpty(parsed.recycleBinAccounts),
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

function recalculateServerSchoolStudentCount(dbRef: SharedDatabaseSchema, schoolId?: string): void {
  const cleanId = String(schoolId || '').trim();
  if (!cleanId) return;
  const idx = dbRef.schools.findIndex((s) => s.id === cleanId);
  if (idx === -1) return;
  const count = dbRef.students.filter((st) => {
    const statusStr = String(st.status || '');
    return (
      st.schoolId === cleanId &&
      (statusStr === 'active' || statusStr === 'approved' || statusStr === 'verified')
    );
  }).length;
  dbRef.schools[idx] = { ...dbRef.schools[idx], studentCount: count };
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
    {
      cachedAt: number;
      role: VerifiedCaller['role'];
      schoolId?: string;
      teacherId?: string;
      parentId?: string;
      studentId?: string;
      linkedStudentIds?: string[];
    }
  >();

  function decodeFirestoreRestValue(raw: unknown): unknown {
    if (!raw || typeof raw !== 'object') return undefined;
    const val = raw as Record<string, unknown>;
    if (typeof val.stringValue === 'string') return val.stringValue;
    if (typeof val.booleanValue === 'boolean') return val.booleanValue;
    if (typeof val.integerValue === 'string' || typeof val.integerValue === 'number') {
      return Number(val.integerValue);
    }
    if (typeof val.doubleValue === 'number') return val.doubleValue;
    if (val.nullValue !== undefined) return null;
    if (val.arrayValue && typeof val.arrayValue === 'object') {
      const vals = (val.arrayValue as { values?: unknown[] }).values;
      return Array.isArray(vals) ? vals.map((item) => decodeFirestoreRestValue(item)) : [];
    }
    if (val.mapValue && typeof val.mapValue === 'object') {
      const fields = (val.mapValue as { fields?: Record<string, unknown> }).fields;
      const out: Record<string, unknown> = {};
      if (fields && typeof fields === 'object') {
        for (const [k, v] of Object.entries(fields)) {
          out[k] = decodeFirestoreRestValue(v);
        }
      }
      return out;
    }
    return undefined;
  }

  async function queryFirestoreCollectionByFieldRest(
    idToken: string,
    collectionId: 'schools' | 'teachers' | 'parents',
    fieldPath: 'ownerUid' | 'email',
    fieldValue: string
  ): Promise<Array<Record<string, unknown>>> {
    if (!configuredFirebaseProjectId || !fieldValue.trim()) return [];
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      configuredFirebaseProjectId
    )}/databases/${encodeURIComponent(configuredFirestoreDatabaseId)}/documents:runQuery`;
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath },
                op: 'EQUAL',
                value: { stringValue: fieldValue.trim() },
              },
            },
            limit: 5,
          },
        }),
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) return [];
      const rows = (await resp.json().catch(() => [])) as Array<{
        document?: { name?: string; fields?: Record<string, unknown> };
      }>;
      if (!Array.isArray(rows)) return [];
      const out: Array<Record<string, unknown>> = [];
      for (const row of rows) {
        const docNode = row?.document;
        if (!docNode?.fields) continue;
        const parsed: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(docNode.fields)) {
          parsed[k] = decodeFirestoreRestValue(v);
        }
        const docId = typeof docNode.name === 'string' ? docNode.name.split('/').pop() || '' : '';
        if (docId) parsed._docId = docId;
        out.push(parsed);
      }
      return out;
    } catch {
      return [];
    }
  }

  async function reconcileCallerFromFirestoreEntities(
    uid: string,
    idToken: string,
    email?: string
  ): Promise<ReturnType<typeof reconcileApprovedPortalEntity>> {
    const rawEmail = (email ?? '').trim();
    const emailVariants = Array.from(new Set([rawEmail.toLowerCase(), rawEmail].filter(Boolean)));
    const fetchEntities = async (col: 'schools' | 'teachers' | 'parents') => {
      const lists = await Promise.all([
        queryFirestoreCollectionByFieldRest(idToken, col, 'ownerUid', uid),
        ...emailVariants.map((em) => queryFirestoreCollectionByFieldRest(idToken, col, 'email', em)),
      ]);
      const merged: Array<Record<string, unknown>> = [];
      const seen = new Set<string>();
      for (const batch of lists) {
        for (const item of batch) {
          const key = String(item._docId || item.schoolId || item.teacherId || item.parentId || '');
          if (key && seen.has(key)) continue;
          if (key) seen.add(key);
          merged.push(item);
        }
      }
      return merged;
    };
    const [schools, teachers, parents] = await Promise.all([
      fetchEntities('schools'),
      fetchEntities('teachers'),
      fetchEntities('parents'),
    ]);
    return reconcileApprovedPortalEntity({
      uid,
      email: rawEmail,
      schools,
      teachers,
      parents,
    });
  }

  async function fetchFirestoreDocFieldsRest(
    idToken: string,
    collectionId: string,
    docId: string
  ): Promise<Record<string, unknown> | null> {
    if (!configuredFirebaseProjectId || !collectionId || !docId) return null;
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      configuredFirebaseProjectId
    )}/databases/${encodeURIComponent(
      configuredFirestoreDatabaseId
    )}/documents/${encodeURIComponent(collectionId)}/${encodeURIComponent(docId)}`;
    try {
      const resp = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${idToken}` },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) return null;
      const docJson = (await resp.json().catch(() => null)) as {
        fields?: Record<string, unknown>;
      } | null;
      if (!docJson?.fields) return null;
      const parsed: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(docJson.fields)) {
        parsed[k] = decodeFirestoreRestValue(v);
      }
      return parsed;
    } catch {
      return null;
    }
  }

  async function resolveAuthoritativeFirestoreUserRole(
    uid: string,
    idToken: string,
    email?: string
  ): Promise<ResolvedFirestoreIdentity> {
    const cached = userProfileCache.get(uid);
    if (cached && Date.now() - cached.cachedAt < 60_000) {
      return {
        role: cached.role,
        schoolId: cached.schoolId,
        teacherId: cached.teacherId,
        parentId: cached.parentId,
        studentId: cached.studentId,
        linkedStudentIds: cached.linkedStudentIds,
      };
    }
    if (!configuredFirebaseProjectId) {
      return { role: 'authenticated_user' };
    }
    try {
      const [userFields, adminFields] = await Promise.all([
        fetchFirestoreDocFieldsRest(idToken, 'users', uid),
        fetchFirestoreDocFieldsRest(idToken, 'admins', uid),
      ]);

      if (adminFields) {
        const adminEmail = typeof adminFields.email === 'string' ? adminFields.email.trim().toLowerCase() : '';
        const tokenEmail = (email ?? '').trim().toLowerCase();
        if (!adminEmail || !tokenEmail || adminEmail === tokenEmail) {
          userProfileCache.set(uid, {
            cachedAt: Date.now(),
            role: 'central_admin',
          });
          return { role: 'central_admin' };
        }
      }

      if (userFields) {
        const status = typeof userFields.status === 'string' ? userFields.status : undefined;
        const isActive = typeof userFields.isActive === 'boolean' ? userFields.isActive : undefined;
        const rawRole = typeof userFields.role === 'string' ? userFields.role : undefined;
        let schoolId = typeof userFields.schoolId === 'string' ? userFields.schoolId : undefined;
        let teacherId = typeof userFields.teacherId === 'string' ? userFields.teacherId : undefined;
        let parentId = typeof userFields.parentId === 'string' ? userFields.parentId : undefined;
        const studentId = typeof userFields.studentId === 'string' ? userFields.studentId : undefined;
        let linkedStudentIds: string[] | undefined = studentId ? [studentId] : undefined;

        if (status === 'active' && isActive !== false) {
          const normalizedRole: VerifiedCaller['role'] =
            rawRole === 'central_admin' ||
            rawRole === 'school_admin' ||
            rawRole === 'teacher' ||
            rawRole === 'guardian'
              ? rawRole
              : 'authenticated_user';
          if (normalizedRole !== 'authenticated_user') {
            if (normalizedRole === 'guardian' && parentId) {
              const parentFields = await fetchFirestoreDocFieldsRest(idToken, 'parents', parentId);
              if (parentFields) {
                if (!schoolId && typeof parentFields.schoolId === 'string' && parentFields.schoolId.trim()) {
                  schoolId = parentFields.schoolId.trim();
                }
                if (Array.isArray(parentFields.linkedChildIds)) {
                  const ids = parentFields.linkedChildIds.map((c) => String(c || '').trim()).filter(Boolean);
                  if (ids.length > 0) linkedStudentIds = ids;
                }
              }
            }
            const needsEntityEnrichment =
              email &&
              ((normalizedRole === 'school_admin' && !schoolId) ||
                (normalizedRole === 'teacher' && (!schoolId || !teacherId)) ||
                (normalizedRole === 'guardian' && (!parentId || !linkedStudentIds?.length)));
            if (needsEntityEnrichment) {
              const fsEntity = await reconcileCallerFromFirestoreEntities(uid, idToken, email);
              if (fsEntity.matched && !fsEntity.blocked) {
                schoolId = schoolId || fsEntity.schoolId;
                teacherId = teacherId || fsEntity.teacherId;
                parentId = parentId || fsEntity.parentId;
                if (!linkedStudentIds?.length && fsEntity.studentId) {
                  linkedStudentIds = [fsEntity.studentId];
                }
              }
            }
            userProfileCache.set(uid, {
              cachedAt: Date.now(),
              role: normalizedRole,
              schoolId,
              teacherId,
              parentId,
              studentId,
              linkedStudentIds,
            });
            return { role: normalizedRole, schoolId, teacherId, parentId, studentId, linkedStudentIds };
          }
        }
      }

      if (email) {
        const fsEntity = await reconcileCallerFromFirestoreEntities(uid, idToken, email);
        const reconciledRole: VerifiedCaller['role'] | null =
          fsEntity.role === 'central_admin' ||
          fsEntity.role === 'school_admin' ||
          fsEntity.role === 'teacher' ||
          fsEntity.role === 'guardian'
            ? fsEntity.role
            : null;
        if (fsEntity.matched && !fsEntity.blocked && reconciledRole) {
          let linkedStudentIds: string[] | undefined = fsEntity.studentId ? [fsEntity.studentId] : undefined;
          if (reconciledRole === 'guardian' && fsEntity.parentId) {
            const parentFields = await fetchFirestoreDocFieldsRest(idToken, 'parents', fsEntity.parentId);
            if (parentFields && Array.isArray(parentFields.linkedChildIds)) {
              const ids = parentFields.linkedChildIds.map((c) => String(c || '').trim()).filter(Boolean);
              if (ids.length > 0) linkedStudentIds = ids;
            }
          }
          userProfileCache.set(uid, {
            cachedAt: Date.now(),
            role: reconciledRole,
            schoolId: fsEntity.schoolId,
            teacherId: fsEntity.teacherId,
            parentId: fsEntity.parentId,
            studentId: fsEntity.studentId,
            linkedStudentIds,
          });
          return {
            role: reconciledRole,
            schoolId: fsEntity.schoolId,
            teacherId: fsEntity.teacherId,
            parentId: fsEntity.parentId,
            studentId: fsEntity.studentId,
            linkedStudentIds,
          };
        }
      }
      return { role: 'authenticated_user' };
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
      const activeEpoch = Number(db.sessionEpochs?.[payload.uid] ?? 1);
      if ((payload.sessionEpoch ?? 1) < activeEpoch) {
        return null;
      }
      const lifecycle = db.accountLifecycles?.[payload.uid];
      if (
        lifecycle &&
        (lifecycle.status === 'temporarily_deactivated' ||
          lifecycle.status === 'deletion_requested' ||
          lifecycle.status === 'pending_deletion' ||
          lifecycle.status === 'permanently_deleted')
      ) {
        return null;
      }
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
      let resolvedSchoolId = payload.schoolId;
      let resolvedLinkedStudentIds = payload.linkedStudentIds;
      if (payload.role === 'guardian' && payload.parentId) {
        const par = db.parents.find((p) => p.id === payload.parentId);
        if (par && !evaluateParentAccountAccess(par).allowed) {
          return null;
        }
        if (par) {
          resolvedSchoolId = resolvedSchoolId ?? par.schoolId;
          if (Array.isArray(par.linkedChildIds) && par.linkedChildIds.length > 0) {
            resolvedLinkedStudentIds = par.linkedChildIds;
          }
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
        schoolId: resolvedSchoolId,
        teacherId: payload.teacherId,
        parentId: payload.parentId,
        guardianMobile: payload.guardianMobile,
        linkedStudentIds: resolvedLinkedStudentIds,
        sessionEpoch: activeEpoch,
      };
    }

    if (!adminApp) return null;
    try {
      const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
      const email = (decoded.email ?? '').trim();
      const emailVerified = Boolean(decoded.email_verified);
      if (!emailVerified) return null;
      const db = ensureDbFile();
      const lastRevokeMs = Number(db.lastLogoutAllMs?.[decoded.uid] ?? 0);
      const authTimeMs = Number(decoded.auth_time ?? 0) * 1000;
      if (lastRevokeMs > 0 && authTimeMs > 0 && authTimeMs < lastRevokeMs - 2000) {
        return null;
      }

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
          sessionEpoch: Number(db.sessionEpochs?.[decoded.uid] ?? 1),
        };
      }

      const lifecycle = db.accountLifecycles?.[decoded.uid];
      if (
        lifecycle &&
        (lifecycle.status === 'temporarily_deactivated' ||
          lifecycle.status === 'deletion_requested' ||
          lifecycle.status === 'pending_deletion' ||
          lifecycle.status === 'permanently_deleted')
      ) {
        return null;
      }

      const resolved = await resolveAuthoritativeFirestoreUserRole(decoded.uid, token, email);
      const dbMatch = enrichCallerFromDbByEmailOrId(email, db);
      const merged = mergeFirebaseAndDbCallerIdentity(resolved, dbMatch);
      return {
        authenticated: true,
        authKind: 'firebase',
        uid: decoded.uid,
        email,
        emailVerified,
        isCentralAdmin: merged.role === 'central_admin',
        role: merged.role,
        schoolId: merged.schoolId,
        teacherId: merged.teacherId,
        parentId: merged.parentId,
        guardianMobile: merged.guardianMobile,
        linkedStudentIds: merged.linkedStudentIds,
        sessionEpoch: Number(db.sessionEpochs?.[decoded.uid] ?? 1),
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
  const aiAssistantRateLimiter = createSlidingWindowRateLimiter({
    maxRequests: 20,
    windowMs: 10 * 60 * 1000,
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
      const caller = await authenticateCaller(req);
      if (!caller || caller.authKind !== 'portal_token') {
        res.status(401).json({ verified: false, error: 'Invalid, expired, revoked, or suspended portal session.' });
        return;
      }
      res.json({
        verified: true,
        uid: caller.uid,
        email: caller.email || null,
        emailVerified: true,
        role: caller.role,
        schoolId: caller.schoolId ?? null,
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
        (s.permanentId ?? '').toLowerCase() === idLower ||
        (s.id ?? '').toLowerCase() === idLower ||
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

    const existingLifecycle = db.accountLifecycles?.[uid];
    if (existingLifecycle) {
      const loginGate = canLoginWithLifecycleStatus(
        existingLifecycle.status,
        existingLifecycle.deletionScheduledAt
      );
      if (loginGate.decision !== 'allow') {
        if (
          loginGate.decision === 'reactivation_required' ||
          loginGate.decision === 'deletion_grace_pending'
        ) {
          res.status(403).json({
            ok: false,
            errorCode: 'LIFECYCLE_RECOVERY_REQUIRED',
            errorBn: loginGate.messageBn,
            errorEn: loginGate.messageEn,
            lifecycleGate: {
              status: existingLifecycle.status,
              uid,
              email: resolvedEmail || '',
              displayName: outcome.displayName,
              role,
              schoolId: resolvedSchoolId,
              provider: 'institutional_portal',
              deletionRequestedAt: existingLifecycle.deletionRequestedAt,
              deletionScheduledAt: existingLifecycle.deletionScheduledAt,
            },
          });
          return;
        }
        res.status(403).json({
          ok: false,
          errorCode: 'ACCOUNT_PERMANENTLY_DELETED',
          errorBn: loginGate.messageBn,
          errorEn: loginGate.messageEn,
        });
        return;
      }
    }

    const activeEpoch = Number(db.sessionEpochs?.[uid] ?? 1);
    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const existingDevices = db.securityDevices?.[uid] ?? [];
    const deviceId = `dev_${parsedDevice.browser}_${parsedDevice.os}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const isUnknownDevice = existingDevices.length > 0 && !existingDevices.some((d) => d.deviceId === deviceId);
    const nowIso = new Date().toISOString();
    const updatedDevice: UserSecurityDeviceRecord = {
      deviceId,
      userId: uid,
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      os: parsedDevice.os,
      ipAddress: String(req.ip || req.socket?.remoteAddress || 'Web Client').slice(0, 64),
      status: 'active',
      sessionEpoch: activeEpoch,
      lastActiveAt: nowIso,
      createdAt: existingDevices.find((d) => d.deviceId === deviceId)?.createdAt ?? nowIso,
    };
    db.securityDevices = db.securityDevices ?? {};
    db.securityDevices[uid] = [
      updatedDevice,
      ...existingDevices.filter((d) => d.deviceId !== deviceId),
    ].slice(0, 20);
    const loginEvt: UserLoginEventRecord = {
      eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: uid,
      eventType: 'login_success',
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      ipAddress: updatedDevice.ipAddress,
      status: isUnknownDevice ? 'warning' : 'success',
      isUnknownDevice,
      note: isUnknownDevice ? 'Signed in from a newly observed browser/device' : undefined,
      timestamp: nowIso,
    };
    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[uid] = [loginEvt, ...(db.loginHistory[uid] ?? [])].slice(0, 40);
    saveDbFile(db);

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
        sessionEpoch: activeEpoch,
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
        signedInAtIso: nowIso,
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
    let reconciled = reconcileApprovedPortalEntity({
      uid: decodedUid,
      email: decodedEmail,
      schools: db.schools as unknown as Array<Record<string, unknown>>,
      teachers: db.teachers as unknown as Array<Record<string, unknown>>,
      parents: db.parents as unknown as Array<Record<string, unknown>>,
    });

    if (!reconciled.matched) {
      const fsReconciled = await reconcileCallerFromFirestoreEntities(decodedUid, token, decodedEmail);
      if (fsReconciled.matched) {
        reconciled = fsReconciled;
      }
    }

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
          studentEnrollments: db.studentEnrollments,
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
          benefitPrograms: db.benefitPrograms,
          beneficiaryRecords: db.beneficiaryRecords,
          benefitDistributions: db.benefitDistributions,
          teacherAssignmentHistory: db.teacherAssignmentHistory,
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
      if (caller.schoolId && caller.schoolId !== 'UNASSIGNED') {
        targetSchoolIds.add(caller.schoolId);
      }
      if (caller.teacherId) {
        db.teacherSchoolAssignments
          .filter(
            (tsa) =>
              tsa.teacherId === caller.teacherId &&
              tsa.approvalStatus === 'approved' &&
              String(tsa.employmentStatus) !== 'Removed'
          )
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
          teachers: db.teachers.filter(
            (t) => inSchool(t.schoolId) || (caller.role === 'teacher' && caller.teacherId && t.id === caller.teacherId)
          ),
          students: db.students.filter((s) => inSchool(s.schoolId)),
          studentEnrollments: db.studentEnrollments.filter((e) => inSchool(e.schoolId)),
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
          benefitPrograms: db.benefitPrograms.filter((bp) => inSchool(bp.schoolId)),
          beneficiaryRecords: db.beneficiaryRecords.filter((br) => inSchool(br.schoolId)),
          benefitDistributions: db.benefitDistributions.filter((bd) => inSchool(bd.schoolId)),
          teacherAssignmentHistory: db.teacherAssignmentHistory.filter((th) => inSchool(th.schoolId)),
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
        studentEnrollments: db.studentEnrollments.filter((e) => linkedIds.has(e.studentId)),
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
        beneficiaryRecords: db.beneficiaryRecords.filter((b) => linkedIds.has(b.studentId)),
        benefitDistributions: db.benefitDistributions.filter((d) => linkedIds.has(d.studentId)),
      },
    });
  });

  const ARRAY_COLLECTION_KEYS = new Set<keyof SharedDatabaseSchema>([
    'schools',
    'teachers',
    'students',
    'studentEnrollments',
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
    'benefitPrograms',
    'beneficiaryRecords',
    'benefitDistributions',
    'teacherAssignmentHistory',
    'leaveRequests',
    'messages',
    'contactAdminMessages',
  ]);

  const SCHOOL_ADMIN_MUTABLE = new Set<string>([
    'schools',
    'teachers',
    'students',
    'studentEnrollments',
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
    'benefitPrograms',
    'beneficiaryRecords',
    'benefitDistributions',
    'teacherAssignmentHistory',
    'leaveRequests',
    'messages',
    'contactAdminMessages',
  ]);

  const TEACHER_MUTABLE = new Set<string>([
    'teachers',
    'students',
    'studentEnrollments',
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
      operationId?: string;
      baseUpdatedAt?: string;
      forceOverwrite?: boolean;
    };

    const collection = String(body.collection ?? '').trim();
    const action = body.action ?? 'upsert';
    const operationId = typeof body.operationId === 'string' ? body.operationId.trim().slice(0, 120) : '';
    const baseUpdatedAt = typeof body.baseUpdatedAt === 'string' ? body.baseUpdatedAt.trim() : '';
    const forceOverwrite = body.forceOverwrite === true;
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

      const checkDb = ensureDbFile();
      const teacherApprovedSchoolIds = new Set<string>();
      if (caller.role === 'teacher') {
        if (caller.schoolId && caller.schoolId !== 'UNASSIGNED') {
          teacherApprovedSchoolIds.add(caller.schoolId);
        }
        if (caller.teacherId) {
          checkDb.teacherSchoolAssignments
            .filter(
              (tsa) =>
                tsa.teacherId === caller.teacherId &&
                tsa.approvalStatus === 'approved' &&
                String(tsa.employmentStatus) !== 'Removed'
            )
            .forEach((tsa) => teacherApprovedSchoolIds.add(tsa.schoolId));
        }
      }

      if (caller.role === 'school_admin' && !caller.schoolId) {
        res.status(403).json({
          ok: false,
          error: 'Scoped school membership is required to modify institutional records.',
        });
        return;
      }

      if (caller.role === 'teacher' && (action === 'delete' || action === 'replace_school_scope')) {
        res.status(403).json({
          ok: false,
          error: 'Teachers cannot delete or bulk-replace institutional records.',
        });
        return;
      }

      const teacherCandidateItems = Array.isArray(body.items) ? body.items : body.item ? [body.item] : [];
      const targetSchoolId = String(
        body.schoolId || body.item?.schoolId || (collection === 'schools' ? body.item?.id || body.id : '') || ''
      ).trim();

      if (caller.role === 'teacher' && collection === 'teacherSchoolAssignments') {
        if (!caller.teacherId || teacherCandidateItems.length === 0) {
          res.status(403).json({
            ok: false,
            error: 'Valid teacher identity and application payload are required.',
          });
          return;
        }
        for (const it of teacherCandidateItems) {
          if (String(it.teacherId ?? '').trim() !== caller.teacherId) {
            res.status(403).json({
              ok: false,
              error: 'Teachers can only submit or update their own school join applications.',
            });
            return;
          }
          const joinSid = String(it.schoolId || body.schoolId || '').trim();
          const targetSchool = checkDb.schools.find((s) => s.id === joinSid && s.status === 'active');
          if (!targetSchool) {
            res.status(403).json({
              ok: false,
              error: 'Target school is not active or does not exist.',
            });
            return;
          }
          const targetId = String(it.id ?? '').trim();
          const existingById = targetId
            ? checkDb.teacherSchoolAssignments.find((tsa) => tsa.id === targetId)
            : undefined;
          if (existingById && existingById.teacherId !== caller.teacherId) {
            res.status(403).json({
              ok: false,
              error: 'Teachers can only submit or update their own school join applications.',
            });
            return;
          }
          const existingJoin =
            existingById ||
            checkDb.teacherSchoolAssignments.find(
              (tsa) => tsa.teacherId === caller.teacherId && tsa.schoolId === joinSid
            );
          if (!existingJoin || existingJoin.approvalStatus !== 'approved') {
            it.approvalStatus = 'pending';
            it.employmentStatus = 'Inactive';
          } else {
            it.approvalStatus = existingJoin.approvalStatus;
            it.employmentStatus = existingJoin.employmentStatus;
          }
        }
      } else if (caller.role === 'teacher' && collection === 'teachers') {
        if (
          !caller.teacherId ||
          teacherCandidateItems.length === 0 ||
          teacherCandidateItems.some((it) => String(it.id ?? '').trim() !== caller.teacherId)
        ) {
          res.status(403).json({
            ok: false,
            error: 'Teachers can only update their own teacher profile.',
          });
          return;
        }
        const existingSelf = checkDb.teachers.find((t) => t.id === caller.teacherId);
        for (const it of teacherCandidateItems) {
          const itemSid = String(it.schoolId ?? '').trim();
          if (
            itemSid &&
            itemSid !== 'UNASSIGNED' &&
            itemSid !== existingSelf?.schoolId &&
            !teacherApprovedSchoolIds.has(itemSid)
          ) {
            res.status(403).json({
              ok: false,
              error: 'Cross-school modification denied.',
            });
            return;
          }
          if (existingSelf) {
            it.status = existingSelf.status;
            it.approvalStatus = existingSelf.approvalStatus;
            it.verificationStatus = existingSelf.verificationStatus;
            it.teacherCode = existingSelf.teacherCode;
          }
        }
      } else {
        if (caller.role === 'teacher' && teacherApprovedSchoolIds.size === 0) {
          res.status(403).json({
            ok: false,
            error: 'Approved school membership is required to modify institutional records.',
          });
          return;
        }

        if (
          caller.role === 'school_admin' &&
          targetSchoolId &&
          targetSchoolId !== caller.schoolId
        ) {
          res.status(403).json({
            ok: false,
            error: 'Cross-school modification denied.',
          });
          return;
        }

        if (
          caller.role === 'teacher' &&
          ((targetSchoolId && !teacherApprovedSchoolIds.has(targetSchoolId)) ||
            teacherCandidateItems.some((it) => {
              const sid = String(it.schoolId || body.schoolId || '').trim();
              return sid && !teacherApprovedSchoolIds.has(sid);
            }))
        ) {
          res.status(403).json({
            ok: false,
            error: 'Cross-school modification denied.',
          });
          return;
        }
      }

      if (caller.role === 'guardian') {
        if (action === 'delete' || action === 'replace_school_scope') {
          res.status(403).json({
            ok: false,
            error: 'Guardians cannot delete or bulk-replace records.',
          });
          return;
        }
        const gItems = Array.isArray(body.items) ? body.items : body.item ? [body.item] : [];
        const linkedChildren = new Set(caller.linkedStudentIds ?? []);
        if (collection === 'parents') {
          const validOwnParent =
            caller.parentId &&
            gItems.length > 0 &&
            gItems.every((it) => String(it.id ?? '').trim() === caller.parentId);
          if (!validOwnParent) {
            res.status(403).json({
              ok: false,
              error: 'Guardians can only update their own parent profile.',
            });
            return;
          }
        } else if (collection === 'leaveRequests') {
          const validLeave =
            gItems.length > 0 &&
            gItems.every((it) => {
              const sid = String(it.studentId ?? '').trim();
              const pid = String(it.parentId ?? it.guardianUserId ?? '').trim();
              return (sid && linkedChildren.has(sid)) || (caller.parentId && pid === caller.parentId);
            });
          if (!validLeave) {
            res.status(403).json({
              ok: false,
              error: 'Guardians can only submit leave requests for linked children.',
            });
            return;
          }
        } else if (collection === 'assignments') {
          const validAssignment =
            gItems.length > 0 &&
            gItems.every((it) => {
              const sid = String(it.studentId ?? '').trim();
              return Boolean(sid && linkedChildren.has(sid));
            });
          if (!validAssignment) {
            res.status(403).json({
              ok: false,
              error: 'Guardians can only update assignment submissions for linked children.',
            });
            return;
          }
        } else if (collection === 'messages') {
          const validMessage =
            gItems.length > 0 &&
            gItems.every((it) => {
              const fromId = String(it.senderId ?? it.fromId ?? it.parentId ?? '').trim();
              return (
                !fromId ||
                fromId === caller.uid ||
                (caller.parentId && fromId === caller.parentId) ||
                linkedChildren.has(fromId)
              );
            });
          if (!validMessage) {
            res.status(403).json({
              ok: false,
              error: 'Unauthorized guardian message sender.',
            });
            return;
          }
        }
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
        const bearerToken = extractBearerToken(req.headers.authorization, req.body?.idToken);
        const ownsParent = async (raw: Record<string, unknown>): Promise<boolean> => {
          const pid = String(raw.id ?? '').trim();
          const itemSchool = String(raw.schoolId ?? body.schoolId ?? '').trim();
          if (itemSchool && itemSchool === caller.schoolId) return true;
          if (itemSchool && itemSchool !== caller.schoolId) return false;
          const existing = pid ? checkDb.parents.find((p) => p.id === pid) : undefined;
          if (existing?.schoolId && existing.schoolId === caller.schoolId) return true;
          if (existing?.schoolId && existing.schoolId !== caller.schoolId) return false;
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
          if (hasChildInSchool) return true;
          if (caller.authKind === 'firebase' && bearerToken && pid) {
            const fsParent = await fetchFirestoreDocFieldsRest(bearerToken, 'parents', pid);
            const fsSchool = typeof fsParent?.schoolId === 'string' ? fsParent.schoolId.trim() : '';
            if (fsSchool) return fsSchool === caller.schoolId;
            if (fsParent && Array.isArray(fsParent.linkedChildIds)) {
              for (const cid of fsParent.linkedChildIds.map((c) => String(c || '').trim()).filter(Boolean).slice(0, 5)) {
                const stuDoc = await fetchFirestoreDocFieldsRest(bearerToken, 'students', cid);
                if (typeof stuDoc?.schoolId === 'string' && stuDoc.schoolId.trim() === caller.schoolId) {
                  return true;
                }
              }
            }
          }
          return false;
        };
        if (candidateItems.length > 0) {
          const ownershipChecks = await Promise.all(candidateItems.map(ownsParent));
          if (!ownershipChecks.every(Boolean)) {
            res.status(403).json({
              ok: false,
              error: 'Cross-school Parent modification denied.',
            });
            return;
          }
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
      if (!caller.isCentralAdmin && caller.schoolId && caller.schoolId !== key) {
        res.status(403).json({ ok: false, error: 'Cross-school configuration update denied.' });
        return;
      }
      const itemSchoolId = String(body.item.schoolId || key).trim();
      if (itemSchoolId !== key) {
        res.status(400).json({
          ok: false,
          error: `School configuration mismatch: payload schoolId "${itemSchoolId}" does not match target "${key}".`,
        });
        return;
      }
      if (collection === 'schoolSetupConfigs') {
        const rawSetup = body.item as unknown as SchoolSetupConfig;
        if (rawSetup.schoolType && !isKnownInstitutionType(rawSetup.schoolType)) {
          res.status(400).json({
            ok: false,
            error: `Unsupported institution type "${rawSetup.schoolType}".`,
          });
          return;
        }
        const normalizedClasses = Array.isArray(rawSetup.selectedClasses)
          ? Array.from(new Set(rawSetup.selectedClasses.map((c) => String(c || '').trim()).filter(Boolean)))
          : [];
        const cleanSetup: SchoolSetupConfig = {
          ...rawSetup,
          schoolId: key,
          selectedClasses: normalizedClasses,
          updatedAt: rawSetup.updatedAt || new Date().toISOString(),
        };
        db.schoolSetupConfigs[key] = cleanSetup;
        const schIdx = db.schools.findIndex((s) => s.id === key);
        if (schIdx !== -1) {
          db.schools[schIdx] = syncSchoolRecordFromSetup(db.schools[schIdx], cleanSetup);
        }
      } else {
        db.teacherSubjectPermissions[key] = {
          ...(body.item as unknown as TeacherSubjectPermissionConfig),
          schoolId: key,
        };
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
      const deletedTarget = currentList.find((entry) => entry.id === targetId);
      if (
        !caller.isCentralAdmin &&
        caller.schoolId &&
        deletedTarget?.schoolId &&
        deletedTarget.schoolId !== caller.schoolId
      ) {
        res.status(403).json({ ok: false, error: 'Cross-school delete denied.' });
        return;
      }
      (db[key] as unknown as Array<{ id: string }>) = currentList.filter(
        (entry) => entry.id !== targetId
      );
      if (collection === 'students') {
        if (!db.deletedStudentIds.includes(targetId)) {
          db.deletedStudentIds = [...db.deletedStudentIds, targetId];
        }
        db.studentEnrollments = db.studentEnrollments.filter((e) => e.studentId !== targetId);
        recalculateServerSchoolStudentCount(db, deletedTarget?.schoolId || body.schoolId);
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
      if (!caller.isCentralAdmin && caller.schoolId && scopeSchoolId !== caller.schoolId) {
        res.status(403).json({ ok: false, error: 'Cross-school scope replacement denied.' });
        return;
      }
      const preservedOtherSchools = currentList.filter(
        (entry) => entry.schoolId && entry.schoolId !== scopeSchoolId
      );
      (db[key] as unknown as Array<Record<string, unknown>>) = [
        ...preservedOtherSchools,
        ...incomingItems.map((it) => sanitizeMutationItem(it)),
      ];
      if (collection === 'students') {
        recalculateServerSchoolStudentCount(db, scopeSchoolId);
      }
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

    if (collection === 'students' && caller.role === 'teacher') {
      const teacherRec = caller.teacherId
        ? db.teachers.find((t) => t.id === caller.teacherId)
        : undefined;
      if (teacherRec && teacherRec.status !== 'active') {
        res.status(403).json({ ok: false, error: 'Inactive teacher cannot admit or modify students.' });
        return;
      }
    }

    let updated = currentList as Array<{ id: string }>;
    if (operationId) {
      const scopedOpKey = `${caller.isCentralAdmin ? 'central' : caller.schoolId || caller.role}:${operationId}`;
      if (Array.isArray(db.processedOperationIds) && db.processedOperationIds.includes(scopedOpKey)) {
        res.json({
          ok: true,
          duplicate: true,
          operationId,
          collection,
          action,
          mutatedCount: 0,
          lastSyncedAt: db.lastSyncedAt,
        });
        return;
      }
    }
    const affectedSchoolIds = new Set<string>();
    for (const rawItem of itemsToUpsert) {
      const sanitized = sanitizeMutationItem(rawItem) as {
        id: string;
        schoolId?: string;
        status?: string;
        loginPassword?: string;
        password?: string;
        uniqueIdCode?: string;
        username?: string;
        adminUsername?: string;
        permanentId?: string;
        className?: string;
        section?: string;
        roll?: number;
        birthRegNo?: string;
      };
      if (!sanitized.id || typeof sanitized.id !== 'string') continue;

      if (
        !caller.isCentralAdmin &&
        caller.schoolId &&
        sanitized.schoolId &&
        sanitized.schoolId !== caller.schoolId
      ) {
        const isValidatedTeacherJoinApp =
          caller.role === 'teacher' &&
          collection === 'teacherSchoolAssignments' &&
          Boolean(caller.teacherId) &&
          String((sanitized as Record<string, unknown>).teacherId ?? '').trim() === caller.teacherId;
        const isTeacherApprovedSecondarySchool =
          caller.role === 'teacher' &&
          Boolean(caller.teacherId) &&
          db.teacherSchoolAssignments.some(
            (tsa) =>
              tsa.teacherId === caller.teacherId &&
              tsa.schoolId === sanitized.schoolId &&
              tsa.approvalStatus === 'approved' &&
              String(tsa.employmentStatus) !== 'Removed'
          );
        if (!isValidatedTeacherJoinApp && !isTeacherApprovedSecondarySchool) {
          res.status(403).json({ ok: false, error: 'Cross-school record write denied.' });
          return;
        }
      }

      if (!caller.isCentralAdmin) {
        const existingRec = updated.find((entry) => entry.id === sanitized.id) as
          | Record<string, unknown>
          | undefined;
        if (existingRec) {
          if (typeof existingRec.uniqueIdCode === 'string' && existingRec.uniqueIdCode) {
            sanitized.uniqueIdCode = existingRec.uniqueIdCode;
          }
          if (typeof existingRec.username === 'string' && existingRec.username) {
            sanitized.username = existingRec.username;
          }
          if (collection === 'schools' && typeof existingRec.adminUsername === 'string' && existingRec.adminUsername) {
            sanitized.adminUsername = existingRec.adminUsername;
          }
          if (collection === 'students' && typeof existingRec.permanentId === 'string' && existingRec.permanentId) {
            sanitized.permanentId = existingRec.permanentId;
          }
          if (caller.role === 'teacher' && collection === 'teachers') {
            sanitized.status = existingRec.status as string | undefined;
            sanitized.schoolId = existingRec.schoolId as string | undefined;
            (sanitized as Record<string, unknown>).verificationStatus = existingRec.verificationStatus;
          }
          if (caller.role === 'guardian' && collection === 'parents') {
            sanitized.schoolId = existingRec.schoolId as string | undefined;
            (sanitized as Record<string, unknown>).verificationStatus = existingRec.verificationStatus;
            (sanitized as Record<string, unknown>).linkedChildIds = existingRec.linkedChildIds;
          }
        }
      }

      if (collection === 'schools' && !caller.isCentralAdmin) {
        const existing = updated.find((s) => s.id === sanitized.id) as SchoolRecord | undefined;
        if (existing) {
          sanitized.status = existing.status;
          (sanitized as Partial<SchoolRecord>).resultPublishAllowed = existing.resultPublishAllowed;
          (sanitized as Partial<SchoolRecord>).studentCount = existing.studentCount;
        }
      }

      if (collection === 'students') {
        const stuPayload = sanitized as unknown as StudentRecord;
        const existingStu = (updated as unknown as StudentRecord[]).find((s) => s.id === stuPayload.id);
        if (existingStu?.schoolId) affectedSchoolIds.add(existingStu.schoolId);
        if (stuPayload.schoolId) affectedSchoolIds.add(stuPayload.schoolId);

        if (!existingStu && stuPayload.schoolId) {
          const targetSchool = db.schools.find((s) => s.id === stuPayload.schoolId);
          if (targetSchool) {
            if (caller.role === 'teacher' && targetSchool.status !== 'active' && targetSchool.status !== 'approved') {
              res.status(403).json({ ok: false, error: 'Teachers can only admit students into active schools.' });
              return;
            }
            if (caller.role === 'teacher' && caller.teacherId) {
              const assignment = db.teacherSchoolAssignments.find(
                (a) =>
                  a.teacherId === caller.teacherId &&
                  a.schoolId === targetSchool.id &&
                  a.approvalStatus === 'approved'
              );
              if (assignment && assignment.permissions && !assignment.permissions.addStudent) {
                res.status(403).json({ ok: false, error: 'Teacher does not have student admission permission for this school.' });
                return;
              }
            }
            const hasLocalConfiguredStructure =
              (Array.isArray(targetSchool.approvedClasses) && targetSchool.approvedClasses.length > 0) ||
              Boolean(db.schoolSetupConfigs[targetSchool.id]?.selectedClasses?.length);
            if (hasLocalConfiguredStructure) {
              const activeStructure = resolveSchoolActiveAdmissionStructure(
                targetSchool,
                db.schoolSetupConfigs[targetSchool.id]
              );
              if (activeStructure.classes.length > 0 && !activeStructure.classes.includes(stuPayload.className)) {
                res.status(400).json({
                  ok: false,
                  error: `Class "${stuPayload.className}" is not configured for school "${targetSchool.id}".`,
                });
                return;
              }
            }
          }
          const dupCheck = checkDuplicateStudent(updated as unknown as StudentRecord[], {
            schoolId: stuPayload.schoolId,
            className: stuPayload.className,
            section: stuPayload.section,
            roll: stuPayload.roll,
            birthRegNo: stuPayload.birthRegNo,
          });
          if (dupCheck.isDuplicate) {
            res.status(409).json({
              ok: false,
              error: dupCheck.warningEn || 'Duplicate student admission rejected.',
            });
            return;
          }
        }
      }

      if (collection === 'benefitDistributions') {
        const distPayload = sanitized as unknown as BenefitDistributionRecord;
        const targetBeneficiary = db.beneficiaryRecords.find((b) => b.id === distPayload.beneficiaryId);
        if (targetBeneficiary) {
          const check = validateBenefitDistribution({
            beneficiary: targetBeneficiary,
            periodKey: distPayload.periodKey,
            existingDistributions: db.benefitDistributions.filter((d) => d.id !== distPayload.id),
            distributedAt: distPayload.distributedAt,
          });
          if (!check.ok) {
            res.status(409).json({ ok: false, error: check.reasonEn });
            return;
          }
        }
      }

      if (collection === 'studentEnrollments') {
        const enrPayload = sanitized as unknown as StudentEnrollmentRecord;
        if (
          (enrPayload.status === 'active' || enrPayload.status === 'approved') &&
          enrPayload.isCurrent !== false &&
          enrPayload.schoolId &&
          enrPayload.className
        ) {
          const rollConflict = db.studentEnrollments.find(
            (e) =>
              e.id !== enrPayload.id &&
              e.studentId !== enrPayload.studentId &&
              e.schoolId === enrPayload.schoolId &&
              e.academicYear === enrPayload.academicYear &&
              e.className === enrPayload.className &&
              (e.section || 'A') === (enrPayload.section || 'A') &&
              e.roll === enrPayload.roll &&
              (e.status === 'active' || e.status === 'approved') &&
              e.isCurrent !== false
          );
          if (rollConflict) {
            res.status(409).json({
              ok: false,
              error: `Roll ${enrPayload.roll} is already assigned in ${enrPayload.className} (${enrPayload.section}) for ${enrPayload.academicYear}.`,
            });
            return;
          }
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

      if (action === 'upsert' && itemsToUpsert.length === 1 && baseUpdatedAt && !forceOverwrite) {
        const existingForConflict = updated.find((entry) => entry.id === sanitized.id) as
          | Record<string, unknown>
          | undefined;
        if (existingForConflict) {
          const srvTs =
            typeof existingForConflict._serverUpdatedAt === 'string'
              ? existingForConflict._serverUpdatedAt
              : typeof existingForConflict.updatedAt === 'string'
                ? existingForConflict.updatedAt
                : undefined;
          const baseMs = Date.parse(baseUpdatedAt);
          const srvMs = srvTs ? Date.parse(srvTs) : NaN;
          if (Number.isFinite(baseMs) && Number.isFinite(srvMs) && srvMs > baseMs) {
            res.status(409).json({
              ok: false,
              errorCode: 'SYNC_CONFLICT',
              error: 'Record was updated on another device. Please review and resolve the conflict.',
              serverItem: existingForConflict,
            });
            return;
          }
        }
      }

      (sanitized as Record<string, unknown>)._serverUpdatedAt = new Date().toISOString();
      updated = upsertById(updated, sanitized);
    }

    (db[key] as unknown as Array<{ id: string }>) = updated;
    if (collection === 'students') {
      for (const rawItem of itemsToUpsert) {
        const stu = rawItem as unknown as StudentRecord;
        if (!stu?.id || !stu?.schoolId) continue;
        const targetYear = stu.academicYear || '2026';
        const existingEnrIdx = db.studentEnrollments.findIndex(
          (e) =>
            e.studentId === stu.id &&
            e.schoolId === stu.schoolId &&
            (!e.academicYear || e.academicYear === targetYear) &&
            e.isCurrent !== false &&
            e.status !== 'promoted'
        );
        const actorRole: StudentEnrollmentRecord['admittedByRole'] =
          stu.admittedByTeacherId
            ? 'teacher'
            : caller.isCentralAdmin
              ? 'central_admin'
              : 'school_admin';
        const nextEnr = buildStudentEnrollmentRecord(stu, actorRole, stu.admittedByTeacherId);
        if (existingEnrIdx >= 0) {
          const prevEnr = db.studentEnrollments[existingEnrIdx];
          db.studentEnrollments[existingEnrIdx] = {
            ...prevEnr,
            schoolId: stu.schoolId,
            academicYear: targetYear,
            className: stu.className,
            section: stu.section,
            roll: stu.roll,
            gender: stu.gender,
            status: nextEnr.status,
            isCurrent: nextEnr.status === 'active' || nextEnr.status === 'pending',
            admissionType: prevEnr.admissionType || nextEnr.admissionType,
            updatedAt: nextEnr.updatedAt,
          };
        } else if (
          !db.studentEnrollments.some(
            (e) => e.studentId === stu.id && e.academicYear === targetYear && e.schoolId === stu.schoolId
          )
        ) {
          db.studentEnrollments.unshift(nextEnr);
        }
      }
      affectedSchoolIds.forEach((sid) => recalculateServerSchoolStudentCount(db, sid));
    }
    if (operationId) {
      const scopedOpKey = `${caller.isCentralAdmin ? 'central' : caller.schoolId || caller.role}:${operationId}`;
      const existingOps = Array.isArray(db.processedOperationIds) ? db.processedOperationIds : [];
      if (!existingOps.includes(scopedOpKey)) {
        db.processedOperationIds = [...existingOps, scopedOpKey].slice(-1000);
      }
    }
    saveDbFile(db);
    res.json({
      ok: true,
      collection,
      action,
      ...(operationId ? { operationId } : {}),
      mutatedCount: itemsToUpsert.length,
      lastSyncedAt: db.lastSyncedAt,
    });
  });

  app.get('/api/school/statistics', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (!caller.isCentralAdmin && caller.role !== 'school_admin' && caller.role !== 'teacher')) {
      res.status(caller ? 403 : 401).json({ ok: false, error: 'Authorized institutional access required.' });
      return;
    }
    const db = ensureDbFile();
    const requestedSchoolId = String(req.query.schoolId || caller.schoolId || '').trim();
    if (!caller.isCentralAdmin && caller.schoolId && requestedSchoolId && requestedSchoolId !== caller.schoolId) {
      res.status(403).json({ ok: false, error: 'Cross-school statistics access denied.' });
      return;
    }
    const academicYear = String(req.query.academicYear || new Date().getFullYear()).trim();
    const stats = computeSchoolEnrollmentStatistics({
      schoolId: requestedSchoolId,
      academicYear,
      students: db.students,
      enrollments: db.studentEnrollments,
      beneficiaryRecords: db.beneficiaryRecords,
      benefitDistributions: db.benefitDistributions,
    });
    res.json({ ok: true, statistics: stats });
  });

  // Strict Super Admin ONLY Account Profile & Unique ID Manager Endpoint
  app.all('/api/admin/user-profile', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    if (!caller.isCentralAdmin) {
      res.status(403).json({
        ok: false,
        error: 'Forbidden: Only Super Admin can access Account Profile & Unique ID management.',
      });
      return;
    }
    const db = ensureDbFile();
    if (req.method === 'GET') {
      res.json({
        ok: true,
        schools: db.schools.map(sanitizeSchoolForOutput),
        teachers: db.teachers,
        students: db.students,
        parents: db.parents.map(sanitizeParentForOutput),
        adminAccounts: db.adminAccounts,
      });
      return;
    }
    res.json({
      ok: true,
      message: 'Super Admin user-profile verification succeeded.',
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

  app.get('/api/app/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      const distVersionPath = path.resolve(process.cwd(), 'dist/version.json');
      const publicVersionPath = path.resolve(process.cwd(), 'public/version.json');
      const target = fs.existsSync(distVersionPath) ? distVersionPath : publicVersionPath;
      if (fs.existsSync(target)) {
        const parsed = JSON.parse(fs.readFileSync(target, 'utf-8'));
        res.json(parsed);
        return;
      }
    } catch {
      // fall through to safe default
    }
    res.json({
      version: '2026.1.1',
      buildId: '2026.1.1-runtime',
      releasedAtIso: new Date().toISOString(),
      titleBn: 'PSMS বাংলাদেশ',
      titleEn: 'PSMS Bangladesh',
      notesBn: [],
      notesEn: [],
      mandatory: false,
    });
  });

  app.get('/api/ai/status', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    res.json({
      configured: apiKey.length >= 10,
      model: 'gemini-helium',
    });
  });

  app.get('/api/operations/ledger', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const requestedSchoolId = String(req.query.schoolId ?? '').trim().slice(0, 64);
    if (!requestedSchoolId) {
      res.status(400).json({ error: 'schoolId is required.' });
      return;
    }
    if (
      !caller.isCentralAdmin &&
      (caller.schoolId !== requestedSchoolId ||
        (caller.role !== 'school_admin' && caller.role !== 'teacher'))
    ) {
      res.status(403).json({ error: 'Forbidden: school isolation violation.' });
      return;
    }
    const db = ensureDbFile();
    res.json({
      ok: true,
      schoolId: requestedSchoolId,
      expenses: db.schoolExpenses?.[requestedSchoolId] ?? [],
      feeWaivers: db.feeWaivers?.[requestedSchoolId] ?? [],
      teacherAttendanceOverrides: db.teacherAttendanceOverrides?.[requestedSchoolId] ?? {},
    });
  });

  app.put('/api/operations/ledger', async (req, res) => {
    const rateCheck = mutationRateLimiter.check(req.ip || 'unknown');
    if (!rateCheck.allowed) {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
      return;
    }
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      schoolId?: string;
      expenses?: Array<Record<string, unknown>>;
      feeWaivers?: Array<Record<string, unknown>>;
      teacherAttendanceOverrides?: Record<string, string>;
    };
    const schoolId = String(body.schoolId ?? '').trim().slice(0, 64);
    if (!schoolId) {
      res.status(400).json({ error: 'schoolId is required.' });
      return;
    }
    if (
      !caller.isCentralAdmin &&
      (caller.role !== 'school_admin' || caller.schoolId !== schoolId)
    ) {
      res.status(403).json({ error: 'Only Central Admin or this school admin can update ledger.' });
      return;
    }
    const VALID_EXPENSE_CATEGORIES = new Set([
      'salary',
      'utility',
      'maintenance',
      'stationery',
      'exam',
      'event',
      'other',
    ]);
    const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
    const isoDateRe = /^\d{4}-\d{2}-\d{2}$/;
    const isoMonthRe = /^\d{4}-\d{2}$/;
    const safeStr = (v: unknown, maxLen: number): string =>
      typeof v === 'string' ? v.trim().slice(0, maxLen) : '';
    const db = ensureDbFile();
    if (Array.isArray(body.expenses)) {
      db.schoolExpenses = db.schoolExpenses ?? {};
      const cleanedExpenses: Array<Record<string, unknown>> = [];
      for (const item of body.expenses.slice(0, 1000)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const amount = Number(item.amount);
        const id = safeStr(item.id, 80);
        const title = safeStr(item.title, 200);
        const date = safeStr(item.date, 10);
        const month = safeStr(item.month, 7) || (isoDateRe.test(date) ? date.slice(0, 7) : '');
        const rawCat = safeStr(item.category, 32);
        if (!id || !title || !isoDateRe.test(date) || !isoMonthRe.test(month)) continue;
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) continue;
        cleanedExpenses.push({
          id,
          schoolId,
          date,
          month,
          category: VALID_EXPENSE_CATEGORIES.has(rawCat) ? rawCat : 'other',
          title,
          amount: Math.round(amount),
          voucherNo: safeStr(item.voucherNo, 40) || 'V-001',
          ...(safeStr(item.paidTo, 120) ? { paidTo: safeStr(item.paidTo, 120) } : {}),
          ...(safeStr(item.note, 300) ? { note: safeStr(item.note, 300) } : {}),
          createdAtIso: safeStr(item.createdAtIso, 40) || new Date().toISOString(),
        });
      }
      db.schoolExpenses[schoolId] = cleanedExpenses;
    }
    if (Array.isArray(body.feeWaivers)) {
      db.feeWaivers = db.feeWaivers ?? {};
      const cleanedWaivers: Array<Record<string, unknown>> = [];
      for (const item of body.feeWaivers.slice(0, 1000)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const amount = Number(item.amount);
        const id = safeStr(item.id, 80);
        const studentId = safeStr(item.studentId, 80);
        const studentName = safeStr(item.studentName, 160);
        const month = safeStr(item.month, 7);
        const reason = safeStr(item.reason, 200);
        if (!id || !studentId || !studentName || !isoMonthRe.test(month) || !reason) continue;
        if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) continue;
        cleanedWaivers.push({
          id,
          schoolId,
          studentId,
          studentName,
          className: safeStr(item.className, 60),
          month,
          reason,
          amount: Math.round(amount),
          approvedBy: safeStr(item.approvedBy, 120) || 'School Admin',
          createdAtIso: safeStr(item.createdAtIso, 40) || new Date().toISOString(),
        });
      }
      db.feeWaivers[schoolId] = cleanedWaivers;
    }
    if (
      body.teacherAttendanceOverrides &&
      typeof body.teacherAttendanceOverrides === 'object' &&
      !Array.isArray(body.teacherAttendanceOverrides)
    ) {
      const sanitized: Record<string, string> = {};
      const validCodes = new Set(['P', 'L', 'LV', 'A']);
      for (const [k, v] of Object.entries(body.teacherAttendanceOverrides).slice(0, 5000)) {
        if (
          FORBIDDEN_KEYS.has(k) ||
          k.length === 0 ||
          k.length > 120 ||
          typeof v !== 'string' ||
          !validCodes.has(v)
        ) {
          continue;
        }
        sanitized[k] = v;
      }
      db.teacherAttendanceOverrides = db.teacherAttendanceOverrides ?? {};
      db.teacherAttendanceOverrides[schoolId] = sanitized;
    }
    db.lastSyncedAt = new Date().toISOString();
    saveDbFile(db);
    res.json({ ok: true, schoolId, lastSyncedAt: db.lastSyncedAt });
  });

  app.post('/api/ai/teaching-assistant', async (req, res) => {
    const rateCheck = aiAssistantRateLimiter.check(req.ip || 'unknown');
    if (!rateCheck.allowed) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a few minutes.' });
      return;
    }
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!caller.isCentralAdmin && caller.role !== 'school_admin' && caller.role !== 'teacher') {
      res.status(403).json({ error: 'Only staff accounts can use the teaching assistant.' });
      return;
    }

    const body = (req.body ?? {}) as {
      mode?: 'questions' | 'lesson_plan' | 'parent_note';
      className?: string;
      subject?: string;
      topic?: string;
      lang?: 'bn' | 'en';
    };
    const topic = String(body.topic ?? '').trim().slice(0, 200);
    const className = String(body.className ?? 'Class 5').trim().slice(0, 60);
    const subject = String(body.subject ?? 'General').trim().slice(0, 80);
    const mode = body.mode === 'lesson_plan' || body.mode === 'parent_note' ? body.mode : 'questions';
    const lang = body.lang === 'en' ? 'en' : 'bn';
    if (!topic) {
      res.status(400).json({ error: 'Topic is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
    if (apiKey.length < 10) {
      res.status(503).json({
        configured: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const langLabel = lang === 'bn' ? 'Bengali' : 'English';
      const taskLabel =
        mode === 'questions'
          ? '3 short questions, 2 MCQs, and 1 creative/descriptive question'
          : mode === 'lesson_plan'
            ? 'a structured 40-minute lesson plan with learning outcomes, warm-up, main teaching, practice, and recap'
            : 'a polite, supportive, actionable message to a parent about practicing this topic at home';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are a helpful Bangladesh primary & secondary school teaching assistant. Respond strictly in clear ${langLabel}, suitable for print and classroom use.`,
        input: `Create ${taskLabel} for ${className}, subject: "${subject}", topic: "${topic}".`,
      });

      const rawOutputs = (interaction as unknown as {
        outputs?: Array<{ type?: string; text?: string }>;
        output_text?: string;
      });
      const extractedText =
        typeof rawOutputs.output_text === 'string' && rawOutputs.output_text.trim()
          ? rawOutputs.output_text.trim()
          : (rawOutputs.outputs ?? [])
              .filter((o) => o && typeof o.text === 'string')
              .map((o) => o.text!)
              .join('\n')
              .trim();

      if (!extractedText) {
        res.status(502).json({ error: 'Empty response from AI model.' });
        return;
      }
      res.json({ ok: true, source: 'gemini', model: 'gemini-helium', text: extractedText });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI request failed.',
      });
    }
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

  // ── Rate-Limited Public Result Portal & QR Verification API ────────────────
  const publicResultRateBuckets = new Map<string, { count: number; resetAt: number }>();

  function checkPublicResultRateLimit(ipKey: string): { allowed: boolean; suspicious: boolean } {
    const now = Date.now();
    const bucket = publicResultRateBuckets.get(ipKey);
    if (!bucket || now >= bucket.resetAt) {
      publicResultRateBuckets.set(ipKey, { count: 1, resetAt: now + 60_000 });
      return { allowed: true, suspicious: false };
    }
    bucket.count += 1;
    if (bucket.count > 20) {
      return { allowed: false, suspicious: true };
    }
    return { allowed: true, suspicious: bucket.count > 12 };
  }

  app.post('/api/public-results/sync', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to publish public results.' });
      return;
    }
    const body = req.body as Record<string, unknown>;
    const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim().slice(0, 64) : '';
    const publicationId = typeof body.publicationId === 'string' ? body.publicationId.trim().slice(0, 96) : '';
    const examId = typeof body.examId === 'string' ? body.examId.trim().slice(0, 64) : '';
    if (!schoolId || !publicationId || !examId) {
      res.status(400).json({ error: 'Missing required publication identifiers.' });
      return;
    }
    if (!caller.isCentralAdmin && !(caller.role === 'school_admin' && caller.schoolId === schoolId)) {
      res.status(403).json({ error: 'Only the owning School Admin or Super Admin may sync public results.' });
      return;
    }
    const status = body.status === 'republished' ? 'republished' : 'published';
    const rawRecords = Array.isArray(body.records) ? body.records.slice(0, 500) : [];
    // Strictly allowlist only non-PII academic fields
    const sanitizedRecords = rawRecords.map((r: Record<string, unknown>) => ({
      verificationId: String(r.verificationId || '').trim().toUpperCase().slice(0, 120),
      studentNameBn: String(r.studentNameBn || '').slice(0, 120),
      ...(r.studentNameEn ? { studentNameEn: String(r.studentNameEn).slice(0, 120) } : {}),
      className: String(r.className || '').slice(0, 64),
      ...(r.section ? { section: String(r.section).slice(0, 32) } : {}),
      roll: Math.max(0, Math.trunc(Number(r.roll) || 0)),
      subjects: Array.isArray(r.subjects)
        ? r.subjects.slice(0, 30).map((s: Record<string, unknown>) => ({
            subjectEn: String(s.subjectEn || '').slice(0, 80),
            subjectBn: String(s.subjectBn || '').slice(0, 120),
            obtained: Number(s.obtained) || 0,
            fullMarks: Math.max(1, Number(s.fullMarks) || 100),
            passMarks: Math.max(1, Number(s.passMarks) || 33),
            letterGrade: String(s.letterGrade || '').slice(0, 12),
            gpa: Number(s.gpa) || 0,
            passed: Boolean(s.passed),
            absent: Boolean(s.absent),
            ...(s.markStatus === 'present' ||
            s.markStatus === 'absent' ||
            s.markStatus === 'exempted' ||
            s.markStatus === 'not_applicable'
              ? { markStatus: s.markStatus }
              : {}),
            written: Number(s.written) || 0,
            mcq: Number(s.mcq) || 0,
            oral: Number(s.oral) || 0,
            continuous: Number(s.continuous) || 0,
          }))
        : [],
      totalObtained: Number(r.totalObtained) || 0,
      totalFull: Math.max(1, Number(r.totalFull) || 100),
      percentage: Number(r.percentage) || 0,
      gpa: Number(r.gpa) || 0,
      letterGrade: String(r.letterGrade || '').slice(0, 12),
      passed: Boolean(r.passed),
      anyAbsent: Boolean(r.anyAbsent),
      position: r.position == null ? null : Math.max(1, Math.trunc(Number(r.position) || 1)),
    }));

    const db = ensureDbFile();
    const list = db.publicResultSnapshots ?? [];
    const entry = {
      publicationId,
      schoolId,
      schoolCode: String(body.schoolCode || schoolId).slice(0, 32),
      schoolNameBn: String(body.schoolNameBn || '').slice(0, 200),
      schoolNameEn: String(body.schoolNameEn || '').slice(0, 200),
      ...(typeof body.schoolLogoUrl === 'string' && body.schoolLogoUrl.startsWith('data:image/')
        ? { schoolLogoUrl: body.schoolLogoUrl.slice(0, 180_000) }
        : {}),
      ...(body.schoolAddress ? { schoolAddress: String(body.schoolAddress).slice(0, 240) } : {}),
      ...(body.schoolEiin ? { schoolEiin: String(body.schoolEiin).slice(0, 32) } : {}),
      examId,
      examTitleBn: String(body.examTitleBn || '').slice(0, 200),
      examTitleEn: String(body.examTitleEn || '').slice(0, 200),
      academicYear: String(body.academicYear || '').slice(0, 32),
      className: String(body.className || '').slice(0, 64),
      versionNumber: Math.max(1, Math.trunc(Number(body.versionNumber) || 1)),
      publishedAt: String(body.publishedAt || new Date().toISOString()).slice(0, 64),
      showMeritList: Boolean(body.showMeritList),
      headTeacherLabelBn: String(body.headTeacherLabelBn || 'প্রধান শিক্ষকের স্বাক্ষর').slice(0, 100),
      headTeacherLabelEn: String(body.headTeacherLabelEn || 'Head Teacher Signature').slice(0, 100),
      classTeacherLabelBn: String(body.classTeacherLabelBn || 'শ্রেণিশিক্ষকের স্বাক্ষর').slice(0, 100),
      classTeacherLabelEn: String(body.classTeacherLabelEn || 'Class Teacher Signature').slice(0, 100),
      publicPortalEnabled: body.publicPortalEnabled !== false,
      status: status as 'published' | 'republished',
      records: sanitizedRecords,
    };
    db.publicResultSnapshots = [...list.filter((item) => item.publicationId !== publicationId), entry];
    saveDbFile(db);
    res.json({ ok: true, count: sanitizedRecords.length, publicationId });
  });

  app.delete('/api/public-results/:pubId', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const pubId = String(req.params.pubId || '').trim().slice(0, 96);
    const db = ensureDbFile();
    const existing = (db.publicResultSnapshots ?? []).find((s) => s.publicationId === pubId);
    if (!existing) {
      res.json({ ok: true, removed: false });
      return;
    }
    if (!caller.isCentralAdmin && !(caller.role === 'school_admin' && caller.schoolId === existing.schoolId)) {
      res.status(403).json({ error: 'Forbidden.' });
      return;
    }
    db.publicResultSnapshots = (db.publicResultSnapshots ?? []).filter((s) => s.publicationId !== pubId);
    saveDbFile(db);
    res.json({ ok: true, removed: true });
  });

  app.get('/api/public-results/catalog', (_req, res) => {
    const db = ensureDbFile();
    const active = (db.publicResultSnapshots ?? []).filter(
      (s) => s.publicPortalEnabled && (s.status === 'published' || s.status === 'republished')
    );
    res.json({
      items: active.map((s) => ({
        schoolId: s.schoolId,
        schoolNameBn: s.schoolNameBn,
        schoolNameEn: s.schoolNameEn,
        examId: s.examId,
        examTitleBn: s.examTitleBn,
        examTitleEn: s.examTitleEn,
        academicYear: s.academicYear,
        className: s.className,
        publishedAt: s.publishedAt,
        versionNumber: s.versionNumber,
      })),
    });
  });

  app.post('/api/public-results/lookup', (req, res) => {
    const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const gate = checkPublicResultRateLimit(ipKey);
    const body = (req.body || {}) as Record<string, unknown>;
    const verQuery = typeof body.verificationId === 'string' ? body.verificationId.trim().toUpperCase().slice(0, 120) : '';
    const db = ensureDbFile();

    const recordLookupLog = (mode: 'roll' | 'verify', found: boolean, suspicious: boolean) => {
      if (!suspicious && found) return;
      const logs = db.publicResultLookupLogs ?? [];
      db.publicResultLookupLogs = [
        { ipKey, timestamp: new Date().toISOString(), mode, found, suspicious },
        ...logs,
      ].slice(0, 200);
      saveDbFile(db);
    };

    if (!gate.allowed) {
      recordLookupLog(verQuery ? 'verify' : 'roll', false, true);
      res.status(429).json({
        found: false,
        error: 'অনুরোধের সীমা অতিক্রম করেছে। এক মিনিট পর আবার চেষ্টা করুন।',
        errorEn: 'Too many result lookups. Please try again in a minute.',
      });
      return;
    }

    const active = (db.publicResultSnapshots ?? []).filter(
      (s) => s.publicPortalEnabled && (s.status === 'published' || s.status === 'republished')
    );

    if (verQuery) {
      for (const snap of active) {
        const rec = snap.records.find((r) => r.verificationId.toUpperCase() === verQuery);
        if (rec) {
          recordLookupLog('verify', true, gate.suspicious);
          res.json({
            found: true,
            marksheet: {
              ...rec,
              qrVerifyUrl: `/?verifyResult=${encodeURIComponent(rec.verificationId)}`,
              versionNumber: snap.versionNumber,
              publishedAt: snap.publishedAt,
              isPublished: true,
              schoolId: snap.schoolId,
              schoolCode: snap.schoolCode,
              schoolNameBn: snap.schoolNameBn,
              schoolNameEn: snap.schoolNameEn,
              schoolLogoUrl: snap.schoolLogoUrl,
              schoolAddress: snap.schoolAddress,
              schoolEiin: snap.schoolEiin,
              academicYear: snap.academicYear,
              examId: snap.examId,
              examTitleBn: snap.examTitleBn,
              examTitleEn: snap.examTitleEn,
              showMeritList: snap.showMeritList,
              position: snap.showMeritList ? rec.position : null,
              headTeacherLabelBn: snap.headTeacherLabelBn,
              headTeacherLabelEn: snap.headTeacherLabelEn,
              classTeacherLabelBn: snap.classTeacherLabelBn,
              classTeacherLabelEn: snap.classTeacherLabelEn,
            },
          });
          return;
        }
      }
      recordLookupLog('verify', false, gate.suspicious);
      res.status(404).json({
        found: false,
        error: 'এই ভেরিফিকেশন আইডি দিয়ে কোনো প্রকাশিত ও যাচাইকৃত ফলাফল পাওয়া যায়নি।',
        errorEn: 'No verified published marksheet matched this Verification ID.',
      });
      return;
    }

    const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim().slice(0, 64) : '';
    const examId = typeof body.examId === 'string' ? body.examId.trim().slice(0, 64) : '';
    const academicYear = typeof body.academicYear === 'string' ? body.academicYear.trim().slice(0, 32) : '';
    const className = typeof body.className === 'string' ? body.className.trim().slice(0, 64) : '';
    const roll = Math.trunc(Number(body.roll));

    if (!schoolId || !examId || !Number.isFinite(roll) || roll < 1) {
      res.status(400).json({
        found: false,
        error: 'বিদ্যালয়, পরীক্ষা এবং বৈধ রোল নম্বর প্রদান করুন।',
        errorEn: 'School, exam, and a valid roll number are required.',
      });
      return;
    }

    const snap = active.find(
      (s) =>
        s.schoolId === schoolId &&
        s.examId === examId &&
        (!academicYear || s.academicYear === academicYear) &&
        (!className || s.className === className)
    );
    const rec = snap?.records.find((r) => r.roll === roll);
    if (!snap || !rec) {
      recordLookupLog('roll', false, gate.suspicious);
      res.status(404).json({
        found: false,
        error: 'প্রদত্ত তথ্যে কোনো প্রকাশিত ফলাফল পাওয়া যায়নি।',
        errorEn: 'No published result matched the provided criteria.',
      });
      return;
    }

    recordLookupLog('roll', true, gate.suspicious);
    res.json({
      found: true,
      marksheet: {
        ...rec,
        qrVerifyUrl: `/?verifyResult=${encodeURIComponent(rec.verificationId)}`,
        versionNumber: snap.versionNumber,
        publishedAt: snap.publishedAt,
        isPublished: true,
        schoolId: snap.schoolId,
        schoolCode: snap.schoolCode,
        schoolNameBn: snap.schoolNameBn,
        schoolNameEn: snap.schoolNameEn,
        schoolLogoUrl: snap.schoolLogoUrl,
        schoolAddress: snap.schoolAddress,
        schoolEiin: snap.schoolEiin,
        academicYear: snap.academicYear,
        examId: snap.examId,
        examTitleBn: snap.examTitleBn,
        examTitleEn: snap.examTitleEn,
        showMeritList: snap.showMeritList,
        position: snap.showMeritList ? rec.position : null,
        headTeacherLabelBn: snap.headTeacherLabelBn,
        headTeacherLabelEn: snap.headTeacherLabelEn,
        classTeacherLabelBn: snap.classTeacherLabelBn,
        classTeacherLabelEn: snap.classTeacherLabelEn,
      },
    });
  });

  app.post('/api/public-documents/sync', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ error: 'Authentication required to sync document verification record.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const schoolId = typeof body.schoolId === 'string' ? body.schoolId.trim().slice(0, 64) : '';
    const serialNumber =
      typeof body.serialNumber === 'string' ? body.serialNumber.trim().toUpperCase().slice(0, 96) : '';
    if (!schoolId || !serialNumber) {
      res.status(400).json({ error: 'schoolId and serialNumber are required.' });
      return;
    }
    const allowedSchoolStaff =
      caller.isCentralAdmin ||
      ((caller.role === 'school_admin' || caller.role === 'teacher') && caller.schoolId === schoolId);
    if (!allowedSchoolStaff) {
      res.status(403).json({ error: 'Only authorized staff of this school or Super Admin can sync documents.' });
      return;
    }
    const status: 'issued' | 'cancelled' | 'reissued' =
      body.status === 'cancelled'
        ? 'cancelled'
        : body.status === 'reissued'
          ? 'reissued'
          : 'issued';
    // Strictly allowlist non-PII summary fields (NO father/mother/DOB/phone/address/marks)
    const entry = {
      serialNumber,
      schoolId,
      docTitleBn: String(body.docTitleBn || 'বিদ্যালয় সনদপত্র').slice(0, 160),
      docTitleEn: String(body.docTitleEn || 'School Document').slice(0, 160),
      schoolNameBn: String(body.schoolNameBn || '').slice(0, 200),
      studentNameBn: String(body.studentNameBn || '').slice(0, 160),
      issueDate: String(body.issueDate || '').slice(0, 32),
      version: Math.max(1, Math.trunc(Number(body.version) || 1)),
      category: String(body.category || 'certificate').slice(0, 48),
      status,
      valid: status === 'issued',
      updatedAt: new Date().toISOString(),
    };
    const db = ensureDbFile();
    const prev = db.publicDocumentSnapshots ?? [];
    db.publicDocumentSnapshots = [
      ...prev.filter((d) => d.serialNumber.toUpperCase() !== serialNumber),
      entry,
    ].slice(-5000);
    saveDbFile(db);
    res.json({ ok: true, serialNumber, status: entry.status, valid: entry.valid });
  });

  app.get('/api/public-documents/verify', (req, res) => {
    const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    const gate = checkPublicResultRateLimit(`doc_${ipKey}`);
    if (!gate.allowed) {
      res.status(429).json({
        found: false,
        valid: false,
        status: 'Rate Limited',
        error: 'অনুরোধের সীমা অতিক্রম করেছে। এক মিনিট পর আবার চেষ্টা করুন।',
      });
      return;
    }
    const serial = String(req.query.serial || '').trim().toUpperCase().slice(0, 96);
    if (!serial) {
      res.status(400).json({ found: false, valid: false, status: 'Not Found' });
      return;
    }
    const db = ensureDbFile();
    const match = (db.publicDocumentSnapshots ?? []).find(
      (d) => d.serialNumber.toUpperCase() === serial
    );
    if (!match) {
      res.status(404).json({
        found: false,
        valid: false,
        status: 'Not Found',
        documentNumber: serial,
      });
      return;
    }
    const displayStatus =
      match.status === 'cancelled'
        ? 'Cancelled'
        : match.status === 'reissued'
          ? 'Reissued'
          : 'Valid';
    res.json({
      found: true,
      valid: match.valid && match.status === 'issued',
      status: displayStatus,
      documentNumber: match.serialNumber,
      docTitleBn: match.docTitleBn,
      docTitleEn: match.docTitleEn,
      schoolNameBn: match.schoolNameBn,
      studentNameBn: match.studentNameBn,
      issueDate: match.issueDate,
      version: match.version,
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

  // === Account Security, Onboarding, Profile & Lifecycle Routes ===

  app.get('/api/account/overview', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = ensureDbFile();
    const roleForOnboarding: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';
    const rawOnboarding = db.onboardingStates?.[caller.uid];
    const onboarding = rawOnboarding
      ? sanitizeOnboardingProgress(rawOnboarding, caller.uid, roleForOnboarding)
      : createDefaultOnboardingProgress(caller.uid, roleForOnboarding);

    res.json({
      ok: true,
      uid: caller.uid,
      profileExtras: db.personalProfiles?.[caller.uid] ?? {},
      lifecycle: db.accountLifecycles?.[caller.uid] ?? {
        userId: caller.uid,
        email: caller.email,
        role: roleForOnboarding,
        schoolId: caller.schoolId,
        status: 'active',
        sessionEpoch: Number(db.sessionEpochs?.[caller.uid] ?? 1),
        updatedAt: new Date().toISOString(),
      },
      sessionEpoch: Number(db.sessionEpochs?.[caller.uid] ?? 1),
      devices: db.securityDevices?.[caller.uid] ?? [],
      loginEvents: db.loginHistory?.[caller.uid] ?? [],
      onboarding,
    });
  });

  app.get('/api/account/onboarding', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const db = ensureDbFile();
    const roleForOnboarding: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';
    const existing = db.onboardingStates?.[caller.uid];
    const progress = existing
      ? sanitizeOnboardingProgress(existing, caller.uid, roleForOnboarding)
      : createDefaultOnboardingProgress(caller.uid, roleForOnboarding);
    res.json({ ok: true, progress });
  });

  app.post('/api/account/onboarding', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const roleForOnboarding: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';
    const sanitized = sanitizeOnboardingProgress(
      (req.body ?? {}) as Partial<OnboardingProgressRecord>,
      caller.uid,
      roleForOnboarding
    );
    const db = ensureDbFile();
    db.onboardingStates = db.onboardingStates ?? {};
    db.onboardingStates[caller.uid] = sanitized;
    saveDbFile(db);
    res.json({ ok: true, progress: sanitized });
  });

  app.post('/api/account/profile', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const role: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';
    const validation = validatePersonalProfilePatch(role, (req.body ?? {}) as Record<string, unknown>);
    if (!validation.valid) {
      res.status(400).json({
        ok: false,
        errorBn: validation.errorBn,
        errorEn: validation.errorEn,
      });
      return;
    }

    const db = ensureDbFile();
    db.personalProfiles = db.personalProfiles ?? {};
    const prev = db.personalProfiles[caller.uid] ?? {};
    db.personalProfiles[caller.uid] = {
      ...prev,
      ...validation.sanitized,
      updatedAt: new Date().toISOString(),
    };

    if (role === 'school_admin' && caller.schoolId) {
      const idx = db.schools.findIndex((s) => s.id === caller.schoolId);
      if (idx !== -1) {
        db.schools[idx] = {
          ...db.schools[idx],
          headTeacher: validation.sanitized.displayName || db.schools[idx].headTeacher,
          mobile: validation.sanitized.phone || db.schools[idx].mobile,
          ...(validation.sanitized.photoUrl
            ? { headTeacherPhotoUrl: validation.sanitized.photoUrl }
            : {}),
        };
      }
    } else if (role === 'teacher' && caller.teacherId) {
      const idx = db.teachers.findIndex((t) => t.id === caller.teacherId);
      if (idx !== -1) {
        db.teachers[idx] = {
          ...db.teachers[idx],
          nameBn: validation.sanitized.displayName || db.teachers[idx].nameBn,
          mobile: validation.sanitized.phone || db.teachers[idx].mobile,
          presentAddress: validation.sanitized.presentAddress || db.teachers[idx].presentAddress,
          ...(validation.sanitized.photoUrl ? { photoUrl: validation.sanitized.photoUrl } : {}),
        };
      }
    } else if (role === 'guardian' && caller.parentId) {
      const idx = db.parents.findIndex((p) => p.id === caller.parentId);
      if (idx !== -1) {
        db.parents[idx] = {
          ...db.parents[idx],
          name: validation.sanitized.displayName || db.parents[idx].name,
          mobile: validation.sanitized.phone || db.parents[idx].mobile,
          address: validation.sanitized.presentAddress || db.parents[idx].address,
          ...(validation.sanitized.photoUrl ? { photoUrl: validation.sanitized.photoUrl } : {}),
          updatedAt: new Date().toISOString(),
        };
      }
    }

    saveDbFile(db);
    res.json({
      ok: true,
      profileExtras: db.personalProfiles[caller.uid],
      blockedLockedFieldsAttempted: validation.blockedLockedFieldsAttempted,
    });
  });

  app.post('/api/account/change-password', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ ok: false, errorBn: 'কিছুক্ষণ পর আবার চেষ্টা করুন।', errorEn: 'Rate limited.' });
      return;
    }
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, errorBn: 'লগইন প্রয়োজন।', errorEn: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { currentPassword?: string; newPassword?: string };
    const currentPassword = String(body.currentPassword ?? '').trim();
    const newPassword = String(body.newPassword ?? '').trim();
    const strength = evaluatePasswordStrength(newPassword);
    if (!strength.meetsMinimum) {
      res.status(400).json({
        ok: false,
        errorBn: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
        errorEn: 'New password must be at least 6 characters long.',
      });
      return;
    }

    const db = ensureDbFile();
    if (caller.authKind === 'portal_token') {
      let storedSecret: string | undefined;
      let overrideKey = '';
      if (caller.role === 'school_admin' && caller.schoolId) {
        overrideKey = buildPasswordOverrideKey('school_admin', caller.schoolId);
        const sch = db.schools.find((s) => s.id === caller.schoolId);
        storedSecret = db.passwordOverrides[overrideKey] || sch?.loginPassword || 'school@123';
      } else if (caller.role === 'teacher' && caller.teacherId) {
        overrideKey = buildPasswordOverrideKey('teacher', caller.teacherId);
        storedSecret = db.passwordOverrides[overrideKey] || 'teacher@123';
      } else if (caller.role === 'guardian' && caller.parentId) {
        overrideKey = buildPasswordOverrideKey('guardian', caller.parentId);
        const par = db.parents.find((p) => p.id === caller.parentId);
        storedSecret = db.passwordOverrides[overrideKey] || par?.password;
      } else if (caller.role === 'guardian' && caller.guardianMobile) {
        overrideKey = buildPasswordOverrideKey('guardian', caller.guardianMobile);
        storedSecret = db.passwordOverrides[overrideKey] || 'parent@123';
      }
      if (!verifyPortalSecret(currentPassword, storedSecret)) {
        res.status(403).json({
          ok: false,
          errorBn: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়।',
          errorEn: 'Current password verification failed.',
        });
        return;
      }
      const hashed = hashPortalSecret(newPassword);
      if (overrideKey) {
        db.passwordOverrides[overrideKey] = hashed;
      }
      if (caller.role === 'guardian' && caller.parentId) {
        const idx = db.parents.findIndex((p) => p.id === caller.parentId);
        if (idx !== -1) {
          db.parents[idx] = { ...db.parents[idx], password: hashed, updatedAt: new Date().toISOString() };
        }
      }
    }

    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const nowIso = new Date().toISOString();
    const pwEvt: UserLoginEventRecord = {
      eventId: `evt_${Date.now()}_pw`,
      userId: caller.uid,
      eventType: 'password_changed',
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      ipAddress: String(req.ip || 'Web Client').slice(0, 64),
      status: 'success',
      note: 'Password updated securely',
      timestamp: nowIso,
    };
    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[caller.uid] = [pwEvt, ...(db.loginHistory[caller.uid] ?? [])].slice(0, 40);
    const auditRole: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';
    const pwAudit: AuditLogEntry = {
      id: `AUD-PW-${Date.now()}`,
      when: nowIso,
      who: caller.displayName || caller.email || caller.uid,
      role: auditRole,
      what: 'Account Password Changed',
      targetName: caller.email || caller.uid,
      requestId: `PW-${Date.now()}`,
      oldValue: 'Active Credential',
      newValue: 'Updated Securely',
    };
    db.auditLogs = [pwAudit, ...db.auditLogs].slice(0, 400);
    saveDbFile(db);

    res.json({
      ok: true,
      messageBn: 'পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।',
      messageEn: 'Password updated successfully.',
    });
  });

  app.post('/api/account/record-security-event', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      eventType?: UserLoginEventRecord['eventType'];
      status?: 'success' | 'blocked' | 'warning';
      note?: string;
      deviceId?: string;
      twoFactorEnabled?: boolean;
      mobileVerified?: boolean;
    };
    const db = ensureDbFile();
    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const nowIso = new Date().toISOString();
    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim().slice(0, 120)
        : `dev_${parsedDevice.browser}_${parsedDevice.os}`.replace(/[^a-zA-Z0-9_-]/g, '_');
    const existingDevices = db.securityDevices?.[caller.uid] ?? [];
    const isUnknownDevice =
      existingDevices.length > 0 && !existingDevices.some((d) => d.deviceId === deviceId);
    const epoch = Number(db.sessionEpochs?.[caller.uid] ?? 1);
    const updatedDevice: UserSecurityDeviceRecord = {
      deviceId,
      userId: caller.uid,
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      os: parsedDevice.os,
      ipAddress: String(req.ip || 'Web Client').slice(0, 64),
      status: 'active',
      sessionEpoch: epoch,
      lastActiveAt: nowIso,
      createdAt: existingDevices.find((d) => d.deviceId === deviceId)?.createdAt ?? nowIso,
    };
    db.securityDevices = db.securityDevices ?? {};
    db.securityDevices[caller.uid] = [
      updatedDevice,
      ...existingDevices.filter((d) => d.deviceId !== deviceId),
    ].slice(0, 20);

    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[caller.uid] = [
      {
        eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        userId: caller.uid,
        eventType: body.eventType || 'login_success',
        deviceName: parsedDevice.deviceName,
        browser: parsedDevice.browser,
        ipAddress: updatedDevice.ipAddress,
        status: body.status || (isUnknownDevice ? 'warning' : 'success'),
        isUnknownDevice,
        note: body.note ? String(body.note).slice(0, 240) : undefined,
        timestamp: nowIso,
      },
      ...(db.loginHistory[caller.uid] ?? []),
    ].slice(0, 40);

    if (typeof body.twoFactorEnabled === 'boolean' || typeof body.mobileVerified === 'boolean') {
      db.accountLifecycles = db.accountLifecycles ?? {};
      const existingLc = db.accountLifecycles[caller.uid] ?? {
        userId: caller.uid,
        email: caller.email,
        role:
          caller.role === 'central_admin' ||
          caller.role === 'school_admin' ||
          caller.role === 'teacher'
            ? caller.role
            : 'guardian',
        schoolId: caller.schoolId,
        status: 'active',
        sessionEpoch: epoch,
        updatedAt: nowIso,
      };
      db.accountLifecycles[caller.uid] = {
        ...existingLc,
        ...(typeof body.twoFactorEnabled === 'boolean'
          ? { twoFactorEnabled: body.twoFactorEnabled }
          : {}),
        ...(typeof body.mobileVerified === 'boolean'
          ? { mobileVerified: body.mobileVerified }
          : {}),
        updatedAt: nowIso,
      };
    }

    saveDbFile(db);
    res.json({
      ok: true,
      devices: db.securityDevices[caller.uid],
      loginEvents: db.loginHistory[caller.uid],
      lifecycle: db.accountLifecycles?.[caller.uid],
    });
  });

  app.post('/api/account/revoke-all-sessions', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as { currentDeviceId?: string };
    const currentDeviceId = String(body.currentDeviceId ?? '').trim();
    const db = ensureDbFile();
    const nextEpoch = Number(db.sessionEpochs?.[caller.uid] ?? 1) + 1;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    db.sessionEpochs = db.sessionEpochs ?? {};
    db.sessionEpochs[caller.uid] = nextEpoch;
    db.lastLogoutAllMs = db.lastLogoutAllMs ?? {};
    db.lastLogoutAllMs[caller.uid] = nowMs;

    const existingDevices = db.securityDevices?.[caller.uid] ?? [];
    db.securityDevices = db.securityDevices ?? {};
    db.securityDevices[caller.uid] = existingDevices.map((d) =>
      currentDeviceId && d.deviceId === currentDeviceId
        ? { ...d, sessionEpoch: nextEpoch, lastActiveAt: nowIso }
        : { ...d, status: 'revoked' }
    );

    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const revokeEvt: UserLoginEventRecord = {
      eventId: `evt_${nowMs}_logout_all`,
      userId: caller.uid,
      eventType: 'logout_all_devices',
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      ipAddress: String(req.ip || 'Web Client').slice(0, 64),
      status: 'success',
      note: 'Revoked active sessions across all devices',
      timestamp: nowIso,
    };
    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[caller.uid] = [revokeEvt, ...(db.loginHistory[caller.uid] ?? [])].slice(0, 40);

    saveDbFile(db);

    if (caller.authKind === 'firebase' && adminApp) {
      try {
        await getAdminAuth(adminApp).revokeRefreshTokens(caller.uid);
      } catch {
        // Spark plan Admin SDK may lack IAM token revocation permission; DB epoch & auth_time check handles server revocation.
      }
    }

    res.json({
      ok: true,
      sessionEpoch: nextEpoch,
      devices: db.securityDevices[caller.uid],
      loginEvents: db.loginHistory[caller.uid],
      messageBn: 'সকল ডিভাইস থেকে সক্রিয় সেশন বাতিল করা হয়েছে। অনুগ্রহ করে পুনরায় লগইন করুন।',
      messageEn: 'All active device sessions have been revoked. Please sign in again.',
    });
  });

  app.post('/api/account/lifecycle', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller) {
      res.status(401).json({ ok: false, errorBn: 'লগইন প্রয়োজন।', errorEn: 'Authentication required.' });
      return;
    }
    const body = (req.body ?? {}) as {
      action?: 'temporarily_deactivate' | 'request_permanent_deletion';
      currentPassword?: string;
      replacementAdminEmail?: string;
      reason?: string;
    };
    const action = body.action;
    if (action !== 'temporarily_deactivate' && action !== 'request_permanent_deletion') {
      res.status(400).json({ ok: false, errorBn: 'অকার্যকর অনুরোধ।', errorEn: 'Invalid lifecycle action.' });
      return;
    }

    const db = ensureDbFile();
    if (caller.authKind === 'portal_token') {
      const pw = String(body.currentPassword ?? '').trim();
      let storedSecret: string | undefined;
      if (caller.role === 'school_admin' && caller.schoolId) {
        const key = buildPasswordOverrideKey('school_admin', caller.schoolId);
        storedSecret =
          db.passwordOverrides[key] ||
          db.schools.find((s) => s.id === caller.schoolId)?.loginPassword ||
          'school@123';
      } else if (caller.role === 'teacher' && caller.teacherId) {
        const key = buildPasswordOverrideKey('teacher', caller.teacherId);
        storedSecret = db.passwordOverrides[key] || 'teacher@123';
      } else if (caller.role === 'guardian' && caller.parentId) {
        const key = buildPasswordOverrideKey('guardian', caller.parentId);
        storedSecret =
          db.passwordOverrides[key] ||
          db.parents.find((p) => p.id === caller.parentId)?.password;
      } else if (caller.role === 'guardian' && caller.guardianMobile) {
        const key = buildPasswordOverrideKey('guardian', caller.guardianMobile);
        storedSecret = db.passwordOverrides[key] || 'parent@123';
      }
      if (!verifyPortalSecret(pw, storedSecret)) {
        res.status(403).json({
          ok: false,
          errorBn: 'পরিচয় যাচাই ব্যর্থ হয়েছে। সঠিক পাসওয়ার্ড দিন।',
          errorEn: 'Identity verification failed. Enter your current password.',
        });
        return;
      }
    }

    const role: Role =
      caller.role === 'central_admin' ||
      caller.role === 'school_admin' ||
      caller.role === 'teacher'
        ? caller.role
        : 'guardian';

    const activeSuperAdminsCount = Math.max(
      1,
      db.adminAccounts.filter(
        (a) => a.accessLevel === 'Super Central Admin' && a.status === 'active'
      ).length
    );

    const targetSchool = caller.schoolId
      ? db.schools.find((s) => s.id === caller.schoolId)
      : undefined;
    const explicitActiveAdmins = (targetSchool?.schoolAdmins ?? []).filter(
      (a) => a.status === 'active'
    ).length;
    const activeHeadTeachersForSchool = caller.schoolId
      ? db.teachers.filter(
          (t) =>
            t.schoolId === caller.schoolId &&
            t.status === 'active' &&
            (t.designation.toLowerCase().includes('head') ||
              t.designation.includes('প্রধান'))
        ).length
      : 0;
    const activeSchoolAdminsForSchoolCount = caller.schoolId
      ? explicitActiveAdmins > 0
        ? explicitActiveAdmins
        : Math.max(1, activeHeadTeachersForSchool)
      : 1;

    const guard = evaluateSelfDeactivationOrDeletionGuard({
      action,
      role,
      email: caller.email,
      otherActiveSuperAdminsCount: Math.max(0, activeSuperAdminsCount - 1),
      otherActiveSchoolAdminsCount: Math.max(0, activeSchoolAdminsForSchoolCount - 1),
      replacementAdminEmail: body.replacementAdminEmail,
    });

    const requiresSuccessionHandover =
      guard.reasonCode === 'LAST_SUPER_ADMIN_REQUIRES_SUCCESSION' ||
      guard.reasonCode === 'LAST_SCHOOL_ADMIN_REQUIRES_HANDOVER';

    if (!guard.allowed) {
      res.status(403).json({
        ok: false,
        errorBn: guard.reasonBn,
        errorEn: guard.reasonEn,
        requiresSuccessionHandover,
      });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const nextEpoch = Number(db.sessionEpochs?.[caller.uid] ?? 1) + 1;
    db.sessionEpochs = db.sessionEpochs ?? {};
    db.sessionEpochs[caller.uid] = nextEpoch;
    db.lastLogoutAllMs = db.lastLogoutAllMs ?? {};
    db.lastLogoutAllMs[caller.uid] = now.getTime();

    const grace =
      action === 'request_permanent_deletion' ? computeGraceDeletionDates(nowIso) : null;

    const record: UserAccountLifecycleRecord = {
      userId: caller.uid,
      email: caller.email,
      role,
      schoolId: caller.schoolId,
      status: action === 'temporarily_deactivate' ? 'temporarily_deactivated' : 'pending_deletion',
      ...(action === 'temporarily_deactivate' ? { deactivatedAt: nowIso } : {}),
      ...(grace
        ? {
            deletionRequestedAt: grace.deletionRequestedAt,
            deletionScheduledAt: grace.deletionScheduledAt,
          }
        : {}),
      reason: body.reason ? String(body.reason).trim().slice(0, 300) : undefined,
      replacementAdminEmail: body.replacementAdminEmail
        ? String(body.replacementAdminEmail).trim().toLowerCase().slice(0, 254)
        : undefined,
      sessionEpoch: nextEpoch,
      twoFactorEnabled: db.accountLifecycles?.[caller.uid]?.twoFactorEnabled,
      mobileVerified: db.accountLifecycles?.[caller.uid]?.mobileVerified,
      updatedAt: nowIso,
    };

    db.accountLifecycles = db.accountLifecycles ?? {};
    db.accountLifecycles[caller.uid] = record;

    if (db.securityDevices?.[caller.uid]) {
      db.securityDevices[caller.uid] = db.securityDevices[caller.uid].map((d) => ({
        ...d,
        status: 'revoked',
      }));
    }

    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const lifecycleEvt: UserLoginEventRecord = {
      eventId: `evt_${now.getTime()}_lc`,
      userId: caller.uid,
      eventType:
        action === 'temporarily_deactivate'
          ? 'account_temporarily_deactivated'
          : 'account_deletion_requested',
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      ipAddress: String(req.ip || 'Web Client').slice(0, 64),
      status: 'warning',
      note: guard.schoolDataPreservedSummaryEn,
      timestamp: nowIso,
    };
    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[caller.uid] = [lifecycleEvt, ...(db.loginHistory[caller.uid] ?? [])].slice(0, 40);

    const lifecycleAudit: AuditLogEntry = {
      id: `AUD-LC-${now.getTime()}`,
      who: caller.email || caller.uid,
      role,
      when: nowIso.replace('T', ' ').slice(0, 16),
      what:
        action === 'temporarily_deactivate'
          ? 'Self-Service Account Temporarily Deactivated'
          : 'Self-Service Account Deletion Scheduled (30-Day Grace)',
      targetName: `${caller.email || caller.uid} (${role})`,
      schoolId: caller.schoolId,
      requestId: `LC-${now.getTime()}`,
      oldValue: 'active',
      newValue:
        action === 'temporarily_deactivate'
          ? 'temporarily_deactivated'
          : `pending_deletion (${grace?.deletionScheduledAt?.slice(0, 10) ?? ''})`,
    };
    db.auditLogs = [lifecycleAudit, ...db.auditLogs].slice(0, 400);

    saveDbFile(db);
    res.json({
      ok: true,
      lifecycle: record,
      notificationSent: true,
      preservedScopeNoteBn: guard.schoolDataPreservedSummaryBn,
      preservedScopeNoteEn: guard.schoolDataPreservedSummaryEn,
    });
  });

  app.post('/api/account/lifecycle-recover', async (req, res) => {
    const rate = authRateLimiter.check(req.ip || 'unknown');
    if (!rate.allowed) {
      res.status(429).json({ ok: false, errorBn: 'কিছুক্ষণ পর চেষ্টা করুন।', errorEn: 'Rate limited.' });
      return;
    }
    const body = (req.body ?? {}) as {
      action?: 'reactivate' | 'cancel_deletion';
      identifier?: string;
      password?: string;
    };
    const action = body.action;
    if (action !== 'reactivate' && action !== 'cancel_deletion') {
      res.status(400).json({ ok: false, errorBn: 'অকার্যকর অনুরোধ।', errorEn: 'Invalid recovery action.' });
      return;
    }

    const db = ensureDbFile();
    let targetUid = '';
    let resolvedRole: Role = 'guardian';
    let resolvedEmail = '';
    let resolvedDisplayName = 'User';
    let resolvedSchoolId: string | undefined;
    let resolvedTeacherId: string | undefined;
    let resolvedParentId: string | undefined;
    let resolvedGuardianMobile: string | undefined;
    let resolvedLinkedStudentIds: string[] | undefined;
    let isPortalTokenAuth = false;

    const bearer = extractBearerToken(req.headers.authorization, (req.body as Record<string, unknown>)?.idToken);
    if (bearer && !bearer.startsWith('psms1.') && adminApp) {
      try {
        const decoded = await getAdminAuth(adminApp).verifyIdToken(bearer);
        if (!decoded.email_verified) {
          res.status(403).json({ ok: false, errorBn: 'ইমেইল যাচাইকৃত নয়।', errorEn: 'Email not verified.' });
          return;
        }
        targetUid = decoded.uid;
        resolvedEmail = decoded.email ?? '';
        resolvedDisplayName = typeof decoded.name === 'string' ? decoded.name : resolvedEmail;
        const lc = db.accountLifecycles?.[targetUid];
        if (lc) {
          resolvedRole = lc.role;
          resolvedSchoolId = lc.schoolId;
        }
      } catch {
        res.status(401).json({ ok: false, errorBn: 'পরিচয় যাচাই ব্যর্থ।', errorEn: 'Invalid Firebase token.' });
        return;
      }
    } else {
      const identifier = String(body.identifier ?? '').trim();
      const password = String(body.password ?? '').trim();
      if (!identifier || !password) {
        res.status(400).json({
          ok: false,
          errorBn: 'অ্যাকাউন্ট পুনরুদ্ধার করতে আইডি/ইমেইল ও পাসওয়ার্ড দিন।',
          errorEn: 'Provide identifier and password to recover your account.',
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
      if (outcome.kind !== 'portal_authenticated') {
        res.status(403).json({
          ok: false,
          errorBn: outcome.kind === 'error' ? outcome.errorBn : 'সঠিক পাসওয়ার্ড দিয়ে যাচাই করুন।',
          errorEn: outcome.kind === 'error' ? outcome.errorEn : 'Invalid credentials.',
        });
        return;
      }
      isPortalTokenAuth = true;
      resolvedRole =
        outcome.role === 'school_admin' || outcome.role === 'teacher' || outcome.role === 'guardian'
          ? outcome.role
          : 'guardian';
      resolvedDisplayName = outcome.displayName;
      resolvedSchoolId = outcome.schoolId;
      resolvedTeacherId = outcome.teacherId;
      resolvedParentId = outcome.parentId;
      resolvedGuardianMobile = outcome.guardianMobile;
      resolvedLinkedStudentIds = outcome.linkedStudentIds;
      targetUid =
        resolvedRole === 'school_admin'
          ? `portal-school-${outcome.schoolId}`
          : resolvedRole === 'teacher'
            ? `portal-teacher-${outcome.teacherId}`
            : outcome.parentId
              ? `portal-parent-${outcome.parentId}`
              : `portal-guardian-${(outcome.guardianMobile || identifier).replace(/[^a-zA-Z0-9_-]/g, '')}`;
    }

    const currentLc = db.accountLifecycles?.[targetUid];
    if (
      currentLc &&
      (currentLc.status === 'deletion_requested' || currentLc.status === 'pending_deletion') &&
      currentLc.deletionScheduledAt &&
      Date.now() >= new Date(currentLc.deletionScheduledAt).getTime()
    ) {
      db.accountLifecycles = db.accountLifecycles ?? {};
      db.accountLifecycles[targetUid] = { ...currentLc, status: 'permanently_deleted', updatedAt: new Date().toISOString() };
      saveDbFile(db);
      res.status(403).json({
        ok: false,
        errorBn: '৩০ দিনের সময়সীমা শেষ হয়ে যাওয়ায় অ্যাকাউন্টটি আর পুনরুদ্ধার করা সম্ভব নয়।',
        errorEn: 'The 30-day recovery grace period has expired.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const epoch = Number(db.sessionEpochs?.[targetUid] ?? 1) + 1;
    db.sessionEpochs = db.sessionEpochs ?? {};
    db.sessionEpochs[targetUid] = epoch;
    db.accountLifecycles = db.accountLifecycles ?? {};
    db.accountLifecycles[targetUid] = {
      userId: targetUid,
      email: currentLc?.email || resolvedEmail,
      role: currentLc?.role || resolvedRole,
      schoolId: currentLc?.schoolId || resolvedSchoolId,
      status: 'active',
      ...(action === 'reactivate' ? { reactivatedAt: nowIso } : { deletionCancelledAt: nowIso }),
      deletionRequestedAt: undefined,
      deletionScheduledAt: undefined,
      sessionEpoch: epoch,
      twoFactorEnabled: currentLc?.twoFactorEnabled,
      mobileVerified: currentLc?.mobileVerified,
      updatedAt: nowIso,
    };

    const parsedDevice = parseDeviceLabelFromUserAgent(String(req.headers['user-agent'] ?? ''));
    const recoverEvt: UserLoginEventRecord = {
      eventId: `evt_${Date.now()}_recover`,
      userId: targetUid,
      eventType:
        action === 'reactivate' ? 'account_reactivated' : 'account_deletion_cancelled',
      deviceName: parsedDevice.deviceName,
      browser: parsedDevice.browser,
      ipAddress: String(req.ip || 'Web Client').slice(0, 64),
      status: 'success',
      note:
        action === 'reactivate'
          ? 'Account reactivated cleanly'
          : 'Permanent deletion cancelled within 30-day grace window',
      timestamp: nowIso,
    };
    db.loginHistory = db.loginHistory ?? {};
    db.loginHistory[targetUid] = [recoverEvt, ...(db.loginHistory[targetUid] ?? [])].slice(0, 40);

    const recoverAudit: AuditLogEntry = {
      id: `AUD-REC-${Date.now()}`,
      who: currentLc?.email || resolvedEmail || targetUid,
      role: currentLc?.role || resolvedRole,
      when: nowIso.replace('T', ' ').slice(0, 16),
      what:
        action === 'reactivate'
          ? 'Account Reactivated by Owner'
          : 'Scheduled Account Deletion Cancelled (Grace Window)',
      targetName: `${currentLc?.email || resolvedEmail || targetUid}`,
      schoolId: currentLc?.schoolId || resolvedSchoolId,
      requestId: `REC-${Date.now()}`,
      oldValue: currentLc?.status ?? 'inactive',
      newValue: 'active',
    };
    db.auditLogs = [recoverAudit, ...db.auditLogs].slice(0, 400);

    saveDbFile(db);

    const portalToken = isPortalTokenAuth
      ? signPortalBearerToken(
          {
            uid: targetUid,
            role: resolvedRole as 'school_admin' | 'teacher' | 'guardian',
            displayName: resolvedDisplayName,
            email: resolvedEmail || undefined,
            schoolId: resolvedSchoolId,
            teacherId: resolvedTeacherId,
            parentId: resolvedParentId,
            guardianMobile: resolvedGuardianMobile,
            linkedStudentIds: resolvedLinkedStudentIds,
            sessionEpoch: epoch,
          },
          resolvePortalSigningKey()
        )
      : undefined;

    res.json({
      ok: true,
      lifecycle: db.accountLifecycles[targetUid],
      notificationSent: true,
      ...(portalToken ? { portalToken } : {}),
    });
  });

  function buildCallerActorContext(
    caller: VerifiedCaller,
    db: SharedDatabaseSchema
  ) {
    const emailLower = (caller.email ?? '').trim().toLowerCase();
    const matchedAdmin =
      caller.role === 'central_admin'
        ? db.adminAccounts.find(
            (a) =>
              a.id === caller.uid ||
              (emailLower && a.email.trim().toLowerCase() === emailLower)
          )
        : undefined;
    const actorIsMainOwner = Boolean(
      caller.role === 'central_admin' &&
        (isCentralAdminEmail(caller.email) ||
          (matchedAdmin && isProtectedMainOwnerAccount(matchedAdmin)))
    );
    return {
      actorRole: caller.role as Role,
      actorId: caller.teacherId || caller.parentId || matchedAdmin?.id || caller.uid,
      actorEmail: caller.email,
      actorIsMainOwner,
      actorSchoolId: caller.schoolId,
    };
  }

  app.get('/api/admin/accounts/overview', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (caller.role !== 'central_admin' && caller.role !== 'school_admin')) {
      res.status(403).json({
        error: 'Account Management requires an active Central Admin or School Admin session.',
      });
      return;
    }
    const db = ensureDbFile();
    const actor = buildCallerActorContext(caller, db);
    const accounts = buildUnifiedAccountDirectory({
      admins: db.adminAccounts,
      teachers: db.teachers,
      parents: db.parents,
      schools: db.schools,
      actor,
    });
    const recycleBin = filterRecycledAccountsForActor(db.recycleBinAccounts ?? [], actor);
    res.json({
      ok: true,
      accounts,
      recycleBin,
      actorRole: caller.role,
      actorIsMainOwner: actor.actorIsMainOwner,
      actorSchoolId: caller.schoolId,
    });
  });

  app.post('/api/admin/accounts/status', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (caller.role !== 'central_admin' && caller.role !== 'school_admin')) {
      res.status(403).json({ error: 'Only authorized admins can change account status.' });
      return;
    }
    const role = String(req.body?.role ?? '') as ManagedAccountRole;
    const accountId = String(req.body?.accountId ?? '').trim();
    const action = String(req.body?.action ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim().slice(0, 300);
    if (!['admin', 'teacher', 'parent'].includes(role) || !accountId) {
      res.status(400).json({ error: 'Valid role and accountId are required.' });
      return;
    }
    if (action !== 'suspend' && action !== 'reactivate') {
      res.status(400).json({ error: 'Action must be suspend or reactivate.' });
      return;
    }

    const db = ensureDbFile();
    const actor = buildCallerActorContext(caller, db);
    const nowIso = new Date().toISOString();
    const targetStatus = action === 'suspend' ? 'suspended' : 'active';
    let targetName = accountId;
    let targetSchoolId: string | undefined;
    let targetUidKey: string | undefined;
    let oldStatus = 'unknown';

    if (role === 'admin') {
      const idx = db.adminAccounts.findIndex((a) => a.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      const target = db.adminAccounts[idx];
      const check = canActorManageAccount(actor, {
        targetRole: 'admin',
        targetId: target.id,
        targetEmail: target.email,
        targetIsMainOwner: isProtectedMainOwnerAccount(target),
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      oldStatus = target.status;
      targetName = target.name || target.username;
      targetUidKey = target.id;
      db.adminAccounts[idx] = { ...target, status: targetStatus };
    } else if (role === 'teacher') {
      const idx = db.teachers.findIndex((t) => t.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Teacher account not found.' });
        return;
      }
      const target = db.teachers[idx];
      const check = canActorManageAccount(actor, {
        targetRole: 'teacher',
        targetId: target.id,
        targetUid: (target as unknown as { ownerUid?: string; uid?: string }).uid ?? (target as unknown as { ownerUid?: string }).ownerUid,
        targetEmail: target.email,
        targetSchoolId: target.schoolId,
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      oldStatus = target.status;
      targetName = target.nameBn || target.nameEn || target.id;
      targetSchoolId = target.schoolId;
      targetUidKey = (target as unknown as { ownerUid?: string; uid?: string }).uid ?? target.id;
      db.teachers[idx] = {
        ...target,
        status: targetStatus,
        ...(action === 'suspend'
          ? { verificationNote: reason || 'Suspended by administrator' }
          : {}),
      };
    } else {
      const idx = db.parents.findIndex((p) => p.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Parent account not found.' });
        return;
      }
      const target = db.parents[idx];
      const parentSchoolId = target.schoolId;
      const check = canActorManageAccount(actor, {
        targetRole: 'parent',
        targetId: target.id,
        targetUid: target.ownerUid,
        targetEmail: target.email,
        targetSchoolId: parentSchoolId,
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      oldStatus = target.verificationStatus;
      targetName = target.name || target.mobile || target.id;
      targetSchoolId = parentSchoolId;
      targetUidKey = target.ownerUid || target.id;
      db.parents[idx] = {
        ...target,
        verificationStatus: action === 'suspend' ? 'suspended' : 'approved',
        ...(action === 'suspend'
          ? { suspensionReason: reason || 'Suspended by administrator', suspendedAt: nowIso }
          : { suspensionReason: undefined, suspendedAt: undefined, approvedAt: nowIso }),
      };
    }

    if (action === 'suspend' && targetUidKey) {
      db.sessionEpochs = db.sessionEpochs ?? {};
      db.sessionEpochs[targetUidKey] = Number(db.sessionEpochs[targetUidKey] ?? 1) + 1;
      db.lastLogoutAllMs = db.lastLogoutAllMs ?? {};
      db.lastLogoutAllMs[targetUidKey] = Date.now();
    }

    db.auditLogs = [
      {
        id: `AUD-ACC-${Date.now()}`,
        who: caller.email || caller.displayName || caller.uid,
        role: caller.role,
        when: nowIso.replace('T', ' ').slice(0, 16),
        what:
          action === 'suspend'
            ? `Account Suspended (${role})`
            : `Account Reactivated (${role})`,
        targetName,
        schoolId: targetSchoolId,
        requestId: `ACC-${Date.now()}`,
        oldValue: oldStatus,
        newValue: targetStatus,
      },
      ...db.auditLogs,
    ].slice(0, 400);

    saveDbFile(db);
    res.json({
      ok: true,
      role,
      accountId,
      status: targetStatus,
      authSyncStatus: 'pending_cloud_function',
      accounts: buildUnifiedAccountDirectory({
        admins: db.adminAccounts,
        teachers: db.teachers,
        parents: db.parents,
        schools: db.schools,
        actor,
      }),
      recycleBin: filterRecycledAccountsForActor(db.recycleBinAccounts ?? [], actor),
    });
  });

  app.post('/api/admin/accounts/soft-delete', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (caller.role !== 'central_admin' && caller.role !== 'school_admin')) {
      res.status(403).json({ error: 'Only authorized admins can move accounts to Recycle Bin.' });
      return;
    }
    const role = String(req.body?.role ?? '') as ManagedAccountRole;
    const accountId = String(req.body?.accountId ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim().slice(0, 300);
    if (!['admin', 'teacher', 'parent'].includes(role) || !accountId) {
      res.status(400).json({ error: 'Valid role and accountId are required.' });
      return;
    }

    const db = ensureDbFile();
    const actor = buildCallerActorContext(caller, db);
    const nowIso = new Date().toISOString();
    const schoolNameById = new Map<string, string>();
    for (const s of db.schools) {
      schoolNameById.set(s.id, s.nameBn || s.nameEn || s.code || s.id);
    }

    let recycled: RecycledAccountRecord;
    let revokeUidKey: string | undefined;

    if (role === 'admin') {
      const idx = db.adminAccounts.findIndex((a) => a.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Admin account not found.' });
        return;
      }
      const target = db.adminAccounts[idx];
      const check = canActorManageAccount(actor, {
        targetRole: 'admin',
        targetId: target.id,
        targetEmail: target.email,
        targetIsMainOwner: isProtectedMainOwnerAccount(target),
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      recycled = buildRecycledAccountRecord({
        accountId: target.id,
        uid: (target as unknown as { uid?: string }).uid,
        name: target.name || target.username,
        email: target.email,
        mobile: target.mobile,
        role: 'admin',
        subRole: target.accessLevel,
        schoolId: 'CENTRAL',
        schoolName: 'Central Portal',
        photoUrl: target.photoUrl,
        previousStatus: target.status,
        deletedByUid: caller.uid,
        deletedByName: caller.displayName || caller.email || 'Super Admin',
        deletedByRole: caller.role as Role,
        deletionReason: reason || 'Moved to Recycle Bin by Super Admin',
        authSyncStatus: 'pending_cloud_function',
        snapshot: target as unknown as Record<string, unknown>,
        nowIso,
      });
      revokeUidKey = (target as unknown as { uid?: string }).uid || target.id;
      db.adminAccounts.splice(idx, 1);
    } else if (role === 'teacher') {
      const idx = db.teachers.findIndex((t) => t.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Teacher account not found.' });
        return;
      }
      const target = db.teachers[idx];
      const targetUid =
        (target as unknown as { uid?: string }).uid ??
        (target as unknown as { ownerUid?: string }).ownerUid;
      const check = canActorManageAccount(actor, {
        targetRole: 'teacher',
        targetId: target.id,
        targetUid,
        targetEmail: target.email,
        targetSchoolId: target.schoolId,
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      recycled = buildRecycledAccountRecord({
        accountId: target.id,
        uid: targetUid,
        name: target.nameBn || target.nameEn || target.id,
        email: target.email,
        mobile: target.mobile,
        role: 'teacher',
        subRole: target.designation,
        schoolId: target.schoolId,
        schoolName: target.schoolNameBn || schoolNameById.get(target.schoolId) || target.schoolId,
        photoUrl: target.photoUrl,
        previousStatus: target.status,
        deletedByUid: caller.uid,
        deletedByName: caller.displayName || caller.email || 'Admin',
        deletedByRole: caller.role as Role,
        deletionReason: reason || 'Moved to Recycle Bin by Admin',
        authSyncStatus: 'pending_cloud_function',
        snapshot: target as unknown as Record<string, unknown>,
        nowIso,
      });
      revokeUidKey = targetUid || target.id;
      db.teachers.splice(idx, 1);
    } else {
      const idx = db.parents.findIndex((p) => p.id === accountId);
      if (idx === -1) {
        res.status(404).json({ error: 'Parent account not found.' });
        return;
      }
      const target = db.parents[idx];
      const parentSchoolId = target.schoolId;
      const check = canActorManageAccount(actor, {
        targetRole: 'parent',
        targetId: target.id,
        targetUid: target.ownerUid,
        targetEmail: target.email,
        targetSchoolId: parentSchoolId,
      });
      if (!check.allowed) {
        res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
        return;
      }
      recycled = buildRecycledAccountRecord({
        accountId: target.id,
        uid: target.ownerUid,
        name: target.name || target.mobile || target.id,
        email: target.email,
        mobile: target.mobile,
        role: 'parent',
        subRole: 'Guardian',
        schoolId: parentSchoolId,
        schoolName:
          (parentSchoolId ? schoolNameById.get(parentSchoolId) : undefined) || '—',
        photoUrl: target.photoUrl,
        previousStatus: target.verificationStatus,
        deletedByUid: caller.uid,
        deletedByName: caller.displayName || caller.email || 'Admin',
        deletedByRole: caller.role as Role,
        deletionReason: reason || 'Moved to Recycle Bin by Admin',
        authSyncStatus: 'pending_cloud_function',
        snapshot: target as unknown as Record<string, unknown>,
        nowIso,
      });
      revokeUidKey = target.ownerUid || target.id;
      db.parents.splice(idx, 1);
    }

    db.recycleBinAccounts = [recycled, ...(db.recycleBinAccounts ?? [])];

    if (revokeUidKey) {
      db.sessionEpochs = db.sessionEpochs ?? {};
      db.sessionEpochs[revokeUidKey] = Number(db.sessionEpochs[revokeUidKey] ?? 1) + 1;
      db.lastLogoutAllMs = db.lastLogoutAllMs ?? {};
      db.lastLogoutAllMs[revokeUidKey] = Date.now();
    }

    db.auditLogs = [
      {
        id: `AUD-RCY-${Date.now()}`,
        who: caller.email || caller.displayName || caller.uid,
        role: caller.role,
        when: nowIso.replace('T', ' ').slice(0, 16),
        what: `Account Moved to Recycle Bin (${role})`,
        targetName: recycled.name,
        schoolId: recycled.schoolId,
        requestId: recycled.recycleId,
        oldValue: recycled.previousStatus,
        newValue: 'recycle_bin',
      },
      ...db.auditLogs,
    ].slice(0, 400);

    saveDbFile(db);
    res.json({
      ok: true,
      recycled,
      authSyncStatus: 'pending_cloud_function',
      accounts: buildUnifiedAccountDirectory({
        admins: db.adminAccounts,
        teachers: db.teachers,
        parents: db.parents,
        schools: db.schools,
        actor,
      }),
      recycleBin: filterRecycledAccountsForActor(db.recycleBinAccounts ?? [], actor),
    });
  });

  app.post('/api/admin/accounts/restore', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (caller.role !== 'central_admin' && caller.role !== 'school_admin')) {
      res.status(403).json({ error: 'Only authorized admins can restore accounts.' });
      return;
    }
    const recycleId = String(req.body?.recycleId ?? '').trim();
    if (!recycleId) {
      res.status(400).json({ error: 'recycleId is required.' });
      return;
    }

    const db = ensureDbFile();
    const actor = buildCallerActorContext(caller, db);
    const list = db.recycleBinAccounts ?? [];
    const idx = list.findIndex((r) => r.recycleId === recycleId);
    if (idx === -1) {
      res.status(404).json({ error: 'Recycled account record not found.' });
      return;
    }
    const rec = list[idx];
    const check = canActorManageAccount(actor, {
      targetRole: rec.role,
      targetId: rec.accountId,
      targetUid: rec.uid,
      targetEmail: rec.email,
      targetSchoolId: rec.schoolId,
      targetIsMainOwner: false,
    });
    if (!check.allowed) {
      res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
      return;
    }

    const existingIds = new Set<string>([
      ...db.adminAccounts.map((a) => a.id),
      ...db.teachers.map((t) => t.id),
      ...db.parents.map((p) => p.id),
    ]);
    const validation = validateRestoreCandidate(rec, existingIds);
    if (!validation.ok) {
      res.status(409).json({ error: validation.errorEn, errorBn: validation.errorBn });
      return;
    }

    const snapshot = { ...rec.snapshot };
    if (rec.role === 'admin') {
      db.adminAccounts.push({
        ...(snapshot as unknown as AdminAccount),
        status: (rec.previousStatus === 'suspended' ? 'suspended' : 'active'),
      });
    } else if (rec.role === 'teacher') {
      db.teachers.push(snapshot as unknown as TeacherRecord);
    } else {
      db.parents.push(snapshot as unknown as ParentAccountRecord);
    }

    list.splice(idx, 1);
    db.recycleBinAccounts = list;

    const nowIso = new Date().toISOString();
    db.auditLogs = [
      {
        id: `AUD-RST-${Date.now()}`,
        who: caller.email || caller.displayName || caller.uid,
        role: caller.role,
        when: nowIso.replace('T', ' ').slice(0, 16),
        what: `Account Restored from Recycle Bin (${rec.role})`,
        targetName: rec.name,
        schoolId: rec.schoolId,
        requestId: rec.recycleId,
        oldValue: 'recycle_bin',
        newValue: rec.previousStatus || 'active',
      },
      ...db.auditLogs,
    ].slice(0, 400);

    saveDbFile(db);
    res.json({
      ok: true,
      restored: rec,
      authSyncStatus: 'pending_cloud_function',
      accounts: buildUnifiedAccountDirectory({
        admins: db.adminAccounts,
        teachers: db.teachers,
        parents: db.parents,
        schools: db.schools,
        actor,
      }),
      recycleBin: filterRecycledAccountsForActor(db.recycleBinAccounts ?? [], actor),
    });
  });

  app.post('/api/admin/accounts/permanent-delete', async (req, res) => {
    const caller = await authenticateCaller(req);
    if (!caller || (caller.role !== 'central_admin' && caller.role !== 'school_admin')) {
      res.status(403).json({ error: 'Only authorized admins can permanently delete accounts.' });
      return;
    }
    const recycleId = String(req.body?.recycleId ?? '').trim();
    const confirmPermanent = req.body?.confirmPermanent === true;
    if (!recycleId || !confirmPermanent) {
      res.status(400).json({
        error: 'recycleId and explicit confirmPermanent=true are required.',
      });
      return;
    }

    const db = ensureDbFile();
    const actor = buildCallerActorContext(caller, db);
    const list = db.recycleBinAccounts ?? [];
    const idx = list.findIndex((r) => r.recycleId === recycleId);
    if (idx === -1) {
      res.status(404).json({ error: 'Recycled account record not found.' });
      return;
    }
    const rec = list[idx];
    const check = canActorManageAccount(actor, {
      targetRole: rec.role,
      targetId: rec.accountId,
      targetUid: rec.uid,
      targetEmail: rec.email,
      targetSchoolId: rec.schoolId,
      targetIsMainOwner: false,
    });
    if (!check.allowed) {
      res.status(403).json({ error: check.reasonEn || 'Forbidden.', errorBn: check.reasonBn });
      return;
    }

    list.splice(idx, 1);
    db.recycleBinAccounts = list;

    const nowIso = new Date().toISOString();
    db.auditLogs = [
      {
        id: `AUD-PDL-${Date.now()}`,
        who: caller.email || caller.displayName || caller.uid,
        role: caller.role,
        when: nowIso.replace('T', ' ').slice(0, 16),
        what: `Account Permanently Deleted from Recycle Bin (${rec.role})`,
        targetName: rec.name,
        schoolId: rec.schoolId,
        requestId: rec.recycleId,
        oldValue: 'recycle_bin',
        newValue: 'permanently_deleted',
      },
      ...db.auditLogs,
    ].slice(0, 400);

    saveDbFile(db);
    res.json({
      ok: true,
      deletedRecycleId: rec.recycleId,
      deletedAccountId: rec.accountId,
      authSyncStatus: 'pending_cloud_function',
      recycleBin: filterRecycledAccountsForActor(db.recycleBinAccounts ?? [], actor),
    });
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
