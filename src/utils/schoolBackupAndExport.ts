import type {
  ExamRecord,
  FeeRecord,
  Language,
  LeaveRequestItem,
  NoticeItem,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
  TeacherMessageItem,
  TeacherRecord,
} from '../types';
import type {
  FeeWaiverRecord,
  SchoolExpenseRecord,
  TeacherDailyCode,
} from './schoolOperationsPackEngine';

export type DailyAttendanceCode = 'P' | 'A' | 'L' | '';

export interface MonthlyAttendanceStudentRow {
  studentId: string;
  roll: number;
  nameBn: string;
  nameEn: string;
  className: string;
  section: string;
  days: Record<number, DailyAttendanceCode>;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  markedDays: number;
  attendanceRatePct: number;
}

export interface MonthlyAttendanceMatrix {
  schoolId: string;
  year: number;
  month: number; // 1..12
  daysInMonth: number;
  dayNumbers: number[];
  rows: MonthlyAttendanceStudentRow[];
  totalPresent: number;
  totalAbsent: number;
  totalLate: number;
  overallRatePct: number;
}

export function getDaysInMonth(year: number, month: number): number {
  const safeYear = Number.isFinite(year) && year >= 2000 && year <= 2100 ? Math.trunc(year) : new Date().getFullYear();
  const safeMonth = Number.isFinite(month) && month >= 1 && month <= 12 ? Math.trunc(month) : new Date().getMonth() + 1;
  return new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
}

export function buildMonthlyAttendanceMatrix(input: {
  students: StudentRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  schoolId: string;
  year: number;
  month: number; // 1..12
  classFilter?: string;
}): MonthlyAttendanceMatrix {
  const safeYear = Math.trunc(input.year);
  const safeMonth = Math.max(1, Math.min(12, Math.trunc(input.month)));
  const daysInMonth = getDaysInMonth(safeYear, safeMonth);
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const monthPrefix = `${String(safeYear).padStart(4, '0')}-${String(safeMonth).padStart(2, '0')}-`;

  const cleanClassFilter = (input.classFilter ?? '').trim();
  const scopedStudents = input.students
    .filter((s) => s.schoolId === input.schoolId)
    .filter((s) => !cleanClassFilter || cleanClassFilter === 'all' || s.className === cleanClassFilter)
    .sort((a, b) => {
      if (a.className !== b.className) return a.className.localeCompare(b.className);
      if (a.section !== b.section) return (a.section || '').localeCompare(b.section || '');
      return (a.roll || 0) - (b.roll || 0);
    });

  // Index attendance entries for O(1) lookup by studentId -> dayNumber
  const entryMap = new Map<string, Map<number, DailyAttendanceCode>>();
  for (const entry of input.attendanceHistory) {
    if (entry.schoolId !== input.schoolId) continue;
    const dateIso = String(entry.dateIso || '').slice(0, 10);
    if (!dateIso.startsWith(monthPrefix)) continue;
    const dayNum = Number(dateIso.slice(8, 10));
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > daysInMonth) continue;
    const code: DailyAttendanceCode =
      entry.status === 'present' ? 'P' : entry.status === 'absent' ? 'A' : entry.status === 'late' ? 'L' : '';
    if (!code) continue;
    let studentDays = entryMap.get(entry.studentId);
    if (!studentDays) {
      studentDays = new Map<number, DailyAttendanceCode>();
      entryMap.set(entry.studentId, studentDays);
    }
    studentDays.set(dayNum, code);
  }

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalLate = 0;

  const rows: MonthlyAttendanceStudentRow[] = scopedStudents.map((stu) => {
    const stuDays = entryMap.get(stu.id);
    const days: Record<number, DailyAttendanceCode> = {};
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;

    for (const d of dayNumbers) {
      const code = stuDays?.get(d) ?? '';
      days[d] = code;
      if (code === 'P') presentCount += 1;
      else if (code === 'A') absentCount += 1;
      else if (code === 'L') lateCount += 1;
    }

    const markedDays = presentCount + absentCount + lateCount;
    const attendanceRatePct =
      markedDays > 0 ? Math.round(((presentCount + lateCount) / markedDays) * 100) : 0;

    totalPresent += presentCount;
    totalAbsent += absentCount;
    totalLate += lateCount;

    return {
      studentId: stu.id,
      roll: stu.roll || 0,
      nameBn: stu.nameBn,
      nameEn: stu.nameEn,
      className: stu.className,
      section: stu.section || '',
      days,
      presentCount,
      absentCount,
      lateCount,
      markedDays,
      attendanceRatePct,
    };
  });

  const totalMarked = totalPresent + totalAbsent + totalLate;
  const overallRatePct =
    totalMarked > 0 ? Math.round(((totalPresent + totalLate) / totalMarked) * 100) : 0;

  return {
    schoolId: input.schoolId,
    year: safeYear,
    month: safeMonth,
    daysInMonth,
    dayNumbers,
    rows,
    totalPresent,
    totalAbsent,
    totalLate,
    overallRatePct,
  };
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/**
 * Generates Excel-compatible UTF-8 BOM CSV for the Monthly Attendance Register.
 */
export function monthlyAttendanceMatrixToCsv(
  matrix: MonthlyAttendanceMatrix,
  lang: Language
): string {
  const headers = [
    lang === 'bn' ? 'রোল' : 'Roll',
    lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name',
    lang === 'bn' ? 'শ্রেণি' : 'Class',
    lang === 'bn' ? 'শাখা' : 'Section',
    ...matrix.dayNumbers.map((d) => String(d)),
    lang === 'bn' ? 'উপস্থিত (P)' : 'Present (P)',
    lang === 'bn' ? 'অনুপস্থিত (A)' : 'Absent (A)',
    lang === 'bn' ? 'বিলম্ব (L)' : 'Late (L)',
    lang === 'bn' ? 'হার (%)' : 'Rate (%)',
  ];

  const bodyLines = matrix.rows.map((row) =>
    [
      row.roll,
      lang === 'bn' ? row.nameBn || row.nameEn : row.nameEn || row.nameBn,
      row.className,
      row.section,
      ...matrix.dayNumbers.map((d) => row.days[d] || ''),
      row.presentCount,
      row.absentCount,
      row.lateCount,
      row.markedDays > 0 ? `${row.attendanceRatePct}%` : '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...bodyLines].join('\r\n')}`;
}

export interface SchoolOfflineBackupEnvelope {
  schemaVersion: 1;
  app: 'psms-bangladesh';
  exportedAtIso: string;
  schoolId: string;
  schoolCode: string;
  schoolNameBn: string;
  counts: {
    students: number;
    teachers: number;
    attendance: number;
    fees: number;
    notices: number;
    exams: number;
    leaveRequests: number;
    messages: number;
    expenses?: number;
    feeWaivers?: number;
    teacherAttendanceOverrides?: number;
  };
  checksum: string;
  data: {
    school: SchoolRecord;
    students: StudentRecord[];
    teachers: TeacherRecord[];
    attendance: StudentAttendanceHistoryEntry[];
    fees: FeeRecord[];
    notices: NoticeItem[];
    exams: ExamRecord[];
    leaveRequests: LeaveRequestItem[];
    messages: TeacherMessageItem[];
    expenses?: SchoolExpenseRecord[];
    feeWaivers?: FeeWaiverRecord[];
    teacherAttendanceOverrides?: Record<string, TeacherDailyCode>;
  };
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Creates a strictly single-school offline JSON backup envelope with integrity checksum.
 * Zero Firestore reads — operates purely on already-synced client state.
 */
export function buildSchoolOfflineBackupEnvelope(input: {
  school: SchoolRecord;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  attendanceHistory: StudentAttendanceHistoryEntry[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  exams: ExamRecord[];
  leaveRequests?: LeaveRequestItem[];
  messages?: TeacherMessageItem[];
  expenses?: SchoolExpenseRecord[];
  feeWaivers?: FeeWaiverRecord[];
  teacherAttendanceOverrides?: Record<string, TeacherDailyCode>;
  exportedAtIso?: string;
}): SchoolOfflineBackupEnvelope {
  const sid = input.school.id;
  const students = input.students.filter((s) => s.schoolId === sid);
  const studentIdSet = new Set(students.map((s) => s.id));
  const teachers = input.teachers.filter((t) => t.schoolId === sid);
  const teacherIdSet = new Set(teachers.map((t) => t.id));
  const attendance = input.attendanceHistory.filter((a) => a.schoolId === sid);
  const fees = input.fees.filter((f) => f.schoolId === sid || studentIdSet.has(f.studentId));
  const notices = input.notices.filter((n) => n.schoolId === sid || n.audience === 'all');
  const exams = input.exams.filter((e) => e.schoolId === sid);
  const leaveRequests = (input.leaveRequests ?? []).filter(
    (l) => l.schoolId === sid || studentIdSet.has(l.studentId)
  );
  const messages = (input.messages ?? []).filter(
    (m) => m.schoolId === sid || studentIdSet.has(m.studentId)
  );
  const expenses = (input.expenses ?? []).filter((e) => e.schoolId === sid);
  const feeWaivers = (input.feeWaivers ?? []).filter(
    (w) => w.schoolId === sid || studentIdSet.has(w.studentId)
  );
  const teacherAttendanceOverrides: Record<string, TeacherDailyCode> = {};
  if (input.teacherAttendanceOverrides) {
    Object.entries(input.teacherAttendanceOverrides).forEach(([k, v]) => {
      const tId = k.split(':')[0];
      if (teacherIdSet.has(tId) || teachers.length === 0) {
        teacherAttendanceOverrides[k] = v;
      }
    });
  }

  const data = {
    school: input.school,
    students,
    teachers,
    attendance,
    fees,
    notices,
    exams,
    leaveRequests,
    messages,
    ...(expenses.length > 0 ? { expenses } : {}),
    ...(feeWaivers.length > 0 ? { feeWaivers } : {}),
    ...(Object.keys(teacherAttendanceOverrides).length > 0
      ? { teacherAttendanceOverrides }
      : {}),
  };

  const checksum = fnv1aHex(JSON.stringify(data));

  return {
    schemaVersion: 1,
    app: 'psms-bangladesh',
    exportedAtIso: input.exportedAtIso ?? new Date().toISOString(),
    schoolId: sid,
    schoolCode: input.school.code || sid,
    schoolNameBn: input.school.nameBn,
    counts: {
      students: students.length,
      teachers: teachers.length,
      attendance: attendance.length,
      fees: fees.length,
      notices: notices.length,
      exams: exams.length,
      leaveRequests: leaveRequests.length,
      messages: messages.length,
      ...(expenses.length > 0 ? { expenses: expenses.length } : {}),
      ...(feeWaivers.length > 0 ? { feeWaivers: feeWaivers.length } : {}),
      ...(Object.keys(teacherAttendanceOverrides).length > 0
        ? { teacherAttendanceOverrides: Object.keys(teacherAttendanceOverrides).length }
        : {}),
    },
    checksum,
    data,
  };
}

const BACKUP_META_KEY_PREFIX = 'psms_school_last_backup_v1:';

export interface LastSchoolBackupMeta {
  exportedAtIso: string;
  checksum: string;
  totalRecords: number;
}

export function readLastSchoolBackupMeta(schoolId: string): LastSchoolBackupMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${BACKUP_META_KEY_PREFIX}${schoolId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastSchoolBackupMeta>;
    if (!parsed.exportedAtIso || typeof parsed.checksum !== 'string') return null;
    return {
      exportedAtIso: parsed.exportedAtIso,
      checksum: parsed.checksum,
      totalRecords: Number(parsed.totalRecords || 0),
    };
  } catch {
    return null;
  }
}

export function recordLastSchoolBackupMeta(
  schoolId: string,
  meta: LastSchoolBackupMeta
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${BACKUP_META_KEY_PREFIX}${schoolId}`, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors silently
  }
}

export type VerifySchoolBackupResult =
  | { ok: true; envelope: SchoolOfflineBackupEnvelope; totalRecords: number }
  | { ok: false; code: 'INVALID_JSON' | 'INVALID_SCHEMA' | 'SCHOOL_MISMATCH' | 'CHECKSUM_MISMATCH'; reasonEn: string; reasonBn: string };

/**
 * Validates a downloaded school JSON backup envelope before restoring/importing.
 * Enforces schemaVersion, app identifier, exact schoolId match, and FNV-1a checksum integrity.
 */
export function verifySchoolOfflineBackupEnvelope(
  rawJson: string,
  expectedSchoolId: string
): VerifySchoolBackupResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      code: 'INVALID_JSON',
      reasonEn: 'Invalid JSON file.',
      reasonBn: 'ফাইলটি সঠিক JSON ফরম্যাটে নেই।',
    };
  }
  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      reasonEn: 'Backup format is invalid.',
      reasonBn: 'ব্যাকআপ ফরম্যাট সঠিক নয়।',
    };
  }
  const env = parsed as Partial<SchoolOfflineBackupEnvelope>;
  if (env.app !== 'psms-bangladesh' || env.schemaVersion !== 1 || !env.data || typeof env.checksum !== 'string') {
    return {
      ok: false,
      code: 'INVALID_SCHEMA',
      reasonEn: 'Unsupported or corrupted PSMS backup file.',
      reasonBn: 'অসমর্থিত বা ক্ষতিগ্রস্ত PSMS ব্যাকআপ ফাইল।',
    };
  }
  if (!env.schoolId || env.schoolId !== expectedSchoolId) {
    return {
      ok: false,
      code: 'SCHOOL_MISMATCH',
      reasonEn: 'Backup belongs to a different school.',
      reasonBn: 'এই ব্যাকআপ ফাইলটি অন্য বিদ্যালয়ের।',
    };
  }
  const computed = fnv1aHex(JSON.stringify(env.data));
  if (computed !== env.checksum) {
    return {
      ok: false,
      code: 'CHECKSUM_MISMATCH',
      reasonEn: 'Integrity checksum mismatch — file may be modified.',
      reasonBn: 'চেকসাম মেলেনি — ফাইলটি পরিবর্তিত বা ক্ষতিগ্রস্ত হতে পারে।',
    };
  }
  const fullEnv = env as SchoolOfflineBackupEnvelope;
  const totalRecords =
    (fullEnv.data.students?.length ?? 0) +
    (fullEnv.data.teachers?.length ?? 0) +
    (fullEnv.data.attendance?.length ?? 0) +
    (fullEnv.data.fees?.length ?? 0) +
    (fullEnv.data.notices?.length ?? 0) +
    (fullEnv.data.exams?.length ?? 0) +
    (fullEnv.data.leaveRequests?.length ?? 0) +
    (fullEnv.data.messages?.length ?? 0) +
    (fullEnv.data.expenses?.length ?? 0) +
    (fullEnv.data.feeWaivers?.length ?? 0) +
    Object.keys(fullEnv.data.teacherAttendanceOverrides ?? {}).length;
  return { ok: true, envelope: fullEnv, totalRecords };
}

/**
 * Generates a single Excel-ready UTF-8 BOM CSV combining a guardian's child attendance & fee summary.
 */
export function buildGuardianSummaryCsv(input: {
  child: StudentRecord;
  attendanceHistory: StudentAttendanceHistoryEntry[];
  fees: FeeRecord[];
  lang: Language;
}): string {
  const { child, attendanceHistory, fees, lang } = input;
  const stuAttendance = attendanceHistory
    .filter((a) => a.studentId === child.id)
    .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''));
  const stuFees = fees.filter((f) => f.studentId === child.id);

  const lines: string[] = [];
  lines.push(
    [
      lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name',
      lang === 'bn' ? 'শ্রেণি' : 'Class',
      lang === 'bn' ? 'রোল' : 'Roll',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(
    [
      lang === 'bn' ? child.nameBn || child.nameEn : child.nameEn || child.nameBn,
      child.className,
      child.roll,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push('');
  lines.push(
    [
      lang === 'bn' ? 'হাজিরা তারিখ' : 'Attendance Date',
      lang === 'bn' ? 'অবস্থা' : 'Status',
      lang === 'bn' ? 'সময়' : 'Scan Time',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  for (const a of stuAttendance) {
    const statusLabel =
      lang === 'bn'
        ? a.status === 'present'
          ? 'উপস্থিত'
          : a.status === 'late'
            ? 'বিলম্ব'
            : 'অনুপস্থিত'
        : a.status;
    lines.push([a.dateIso, statusLabel, a.scanTime || ''].map(escapeCsvCell).join(','));
  }
  lines.push('');
  lines.push(
    [
      lang === 'bn' ? 'রসিদ নং' : 'Receipt No',
      lang === 'bn' ? 'বিবরণ' : 'Category',
      lang === 'bn' ? 'মাস' : 'Month',
      lang === 'bn' ? 'মোট (৳)' : 'Total (BDT)',
      lang === 'bn' ? 'পরিশোধিত (৳)' : 'Paid (BDT)',
      lang === 'bn' ? 'বকেয়া (৳)' : 'Due (BDT)',
      lang === 'bn' ? 'মাধ্যম' : 'Method',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  for (const f of stuFees) {
    const due = Math.max(0, (f.totalAmount || 0) - (f.paidAmount || 0));
    lines.push(
      [
        f.receiptNo,
        lang === 'bn' ? f.categoryBn : f.categoryEn,
        f.month,
        f.totalAmount,
        f.paidAmount,
        due,
        f.method,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export const WEEKLY_BACKUP_INTERVAL_DAYS = 7;

export interface BackupReminderStatus {
  isDue: boolean;
  reason: 'never' | 'overdue' | 'fresh';
  daysSinceBackup: number | null;
}

/**
 * Pure helper determining whether a School Admin should be nudged to download
 * a free offline JSON backup (defaults to every 7 days).
 */
export function getSchoolBackupReminderStatus(
  lastBackup: LastSchoolBackupMeta | null,
  nowMs: number = Date.now(),
  intervalDays: number = WEEKLY_BACKUP_INTERVAL_DAYS
): BackupReminderStatus {
  if (!lastBackup || !lastBackup.exportedAtIso) {
    return { isDue: true, reason: 'never', daysSinceBackup: null };
  }
  const exportedMs = Date.parse(lastBackup.exportedAtIso);
  if (!Number.isFinite(exportedMs)) {
    return { isDue: true, reason: 'never', daysSinceBackup: null };
  }
  const diffDays = Math.max(0, Math.floor((nowMs - exportedMs) / (1000 * 60 * 60 * 24)));
  if (diffDays >= intervalDays) {
    return { isDue: true, reason: 'overdue', daysSinceBackup: diffDays };
  }
  return { isDue: false, reason: 'fresh', daysSinceBackup: diffDays };
}

// ---------------------------------------------------------------------------
// Optional Passphrase-Encrypted Offline Backup (Web Crypto AES-GCM, 100% Free)
// ---------------------------------------------------------------------------

export interface EncryptedBackupEnvelope {
  format: 'psms-school-backup-encrypted-v1';
  schoolId: string;
  exportedAtIso: string;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  cipherB64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupJsonWithPassphrase(
  plainJson: string,
  passphrase: string,
  schoolId: string
): Promise<EncryptedBackupEnvelope> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    throw new Error('Passphrase must be at least 6 characters.');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const iterations = 100000;
  const key = await deriveAesKey(cleanPass, salt, iterations);
  const enc = new TextEncoder();
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(plainJson)
  );
  return {
    format: 'psms-school-backup-encrypted-v1',
    schoolId,
    exportedAtIso: new Date().toISOString(),
    kdf: 'PBKDF2-SHA256',
    iterations,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(new Uint8Array(cipherBuffer)),
  };
}

export async function decryptBackupJsonWithPassphrase(
  envelopeJson: string,
  passphrase: string
): Promise<{ ok: true; plainJson: string; schoolId: string } | { ok: false; error: string }> {
  try {
    const parsed = JSON.parse(envelopeJson) as Partial<EncryptedBackupEnvelope>;
    if (
      parsed.format !== 'psms-school-backup-encrypted-v1' ||
      !parsed.saltB64 ||
      !parsed.ivB64 ||
      !parsed.cipherB64 ||
      !parsed.schoolId
    ) {
      return { ok: false, error: 'Invalid encrypted backup envelope.' };
    }
    const salt = base64ToBytes(parsed.saltB64);
    const iv = base64ToBytes(parsed.ivB64);
    const cipher = base64ToBytes(parsed.cipherB64);
    const key = await deriveAesKey(passphrase.trim(), salt, parsed.iterations || 100000);
    const plainBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      cipher as BufferSource
    );
    return {
      ok: true,
      plainJson: new TextDecoder().decode(plainBuffer),
      schoolId: parsed.schoolId,
    };
  } catch {
    return { ok: false, error: 'Wrong passphrase or corrupted encrypted backup.' };
  }
}


