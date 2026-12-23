import type {
  ExamMarkEntry,
  ExamRecord,
  GradingRuleItem,
  NotificationItem,
  NoticeItem,
  ResultAuditEntry,
  Role,
  SchoolRecord,
  StudentRecord,
} from '../types';
import {
  DEFAULT_NCTB_GRADING_RULES,
  calculateCustomGradeAndGPA,
  computeEntryTotalMarks,
} from './academicEngine';

export type ResultPublicationStatus =
  | 'draft'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'unpublished'
  | 'republished';

export interface ExamSubjectMarkingScheme {
  subjectEn: string;
  subjectBn: string;
  fullMarks: number;
  passMarks: number;
  writtenMax: number;
  mcqMax: number;
  oralMax: number;
  continuousMax: number;
}

export type SpecialMarkStatus = 'present' | 'absent' | 'exempted' | 'not_applicable';

export type RankingCriteria = 'total_marks' | 'gpa' | 'weighted_score';

export interface ResultPublicationSettings {
  schoolId: string;
  publishIndividualMarksheet: boolean;
  publishMasterResultSheet: boolean;
  publicPortalEnabled: boolean;
  publishStatistics: boolean;
  showMeritList: boolean;
  publishAnnouncement: boolean;
  rankingCriteria: RankingCriteria;
  smsNotificationEnabled: boolean;
  showSubjectPosition: boolean;
  requireAdminUnlockAfterSubmit: boolean;
  headTeacherLabelBn: string;
  headTeacherLabelEn: string;
  classTeacherLabelBn: string;
  classTeacherLabelEn: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ResultMarkSnapshotEntry {
  studentId: string;
  studentName: string;
  roll: number;
  className: string;
  subjectBn: string;
  subjectEn: string;
  written: number;
  mcq: number;
  oral: number;
  continuous: number;
  fullMarks: number;
  passMarks: number;
  absent?: boolean;
  markStatus?: SpecialMarkStatus;
  remarks?: string;
}

export interface ResultVersionDiffItem {
  studentId: string;
  studentName: string;
  roll: number;
  subjectEn: string;
  oldTotal: number;
  newTotal: number;
  oldAbsent: boolean;
  newAbsent: boolean;
}

export interface ResultVersionSnapshot {
  versionNumber: number;
  verificationId: string;
  status: ResultPublicationStatus;
  publishedAt: string;
  publishedBy: string;
  publishedByRole: Role;
  revisionReason: string;
  entries: ResultMarkSnapshotEntry[];
  settingsSnapshot: Pick<
    ResultPublicationSettings,
    | 'showMeritList'
    | 'publishStatistics'
    | 'publicPortalEnabled'
    | 'showSubjectPosition'
    | 'headTeacherLabelBn'
    | 'headTeacherLabelEn'
    | 'classTeacherLabelBn'
    | 'classTeacherLabelEn'
  > & {
    publishIndividualMarksheet?: boolean;
    publishMasterResultSheet?: boolean;
    publishAnnouncement?: boolean;
    rankingCriteria?: RankingCriteria;
  };
  changedCount: number;
  diffs?: ResultVersionDiffItem[];
}

export interface ResultPublicationRecord {
  id: string;
  schoolId: string;
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  className: string;
  academicYear: string;
  status: ResultPublicationStatus;
  approvedAt?: string;
  approvedBy?: string;
  scheduledPublishAt?: string;
  publishedAt?: string;
  publishedBy?: string;
  unpublishedAt?: string;
  unpublishedBy?: string;
  currentVersion: number;
  currentVerificationId?: string;
  versions: ResultVersionSnapshot[];
  updatedAt: string;
}

export interface MarksEntryDraftRow {
  studentId: string;
  written: number;
  mcq: number;
  oral: number;
  continuous: number;
  absent: boolean;
  markStatus?: SpecialMarkStatus;
  remarks?: string;
  updatedAt: string;
}

export interface MarksEntryDraftRecord {
  key: string;
  schoolId: string;
  examId: string;
  className: string;
  subjectBn: string;
  subjectEn: string;
  teacherId: string;
  rows: Record<string, MarksEntryDraftRow>;
  updatedAt: string;
  syncStatus: 'local_draft' | 'pending_sync' | 'synced';
}

export interface MarkRowValidationIssue {
  studentId: string;
  field: 'written' | 'mcq' | 'oral' | 'continuous' | 'total';
  messageBn: string;
  messageEn: string;
}

export interface MasterSheetSubjectCell {
  subjectEn: string;
  subjectBn: string;
  obtained: number;
  fullMarks: number;
  passMarks: number;
  letterGrade: string;
  gpa: number;
  passed: boolean;
  absent: boolean;
  markStatus?: SpecialMarkStatus;
}

export interface MasterSheetRow {
  studentId: string;
  permanentId?: string;
  roll: number;
  studentName: string;
  studentNameEn?: string;
  className: string;
  section?: string;
  gender?: string;
  subjects: MasterSheetSubjectCell[];
  totalObtained: number;
  totalFull: number;
  percentage: number;
  gpa: number;
  letterGrade: string;
  passed: boolean;
  anyAbsent: boolean;
  position: number | null;
}

export interface MasterResultSheet {
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  className: string;
  academicYear: string;
  subjects: Array<{ subjectEn: string; subjectBn: string; fullMarks: number; passMarks: number }>;
  rows: MasterSheetRow[];
  summary: {
    totalExaminees: number;
    presentCount: number;
    absentCount: number;
    passedCount: number;
    failedCount: number;
    passRatePct: number;
    highestTotal: number;
    lowestTotal: number;
    highestGpa: number;
    averagePct: number;
  };
}

export interface MeritListEntry {
  rank: number;
  studentId: string;
  permanentId?: string;
  roll: number;
  studentName: string;
  studentNameEn?: string;
  className: string;
  section?: string;
  totalObtained: number;
  totalFull: number;
  percentage: number;
  gpa: number;
  letterGrade: string;
  isTied: boolean;
}

export interface MeritListReport {
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  className: string;
  sectionFilter: string;
  academicYear: string;
  rankingCriteria: RankingCriteria;
  entries: MeritListEntry[];
  unrankedCount: number;
}

export interface DigitalMarksheetData {
  verificationId: string;
  qrVerifyUrl: string;
  versionNumber: number;
  publishedAt: string;
  isPublished: boolean;
  schoolId: string;
  schoolCode: string;
  schoolNameBn: string;
  schoolNameEn: string;
  schoolLogoUrl?: string;
  schoolAddress?: string;
  schoolEiin?: string;
  studentId: string;
  permanentId?: string;
  studentNameBn: string;
  studentNameEn?: string;
  fatherName?: string;
  motherName?: string;
  className: string;
  section?: string;
  roll: number;
  academicYear: string;
  examId: string;
  examTitleBn: string;
  examTitleEn: string;
  subjects: Array<MasterSheetSubjectCell & { written: number; mcq: number; oral: number; continuous: number; subjectRank: number | null }>;
  totalObtained: number;
  totalFull: number;
  percentage: number;
  gpa: number;
  letterGrade: string;
  passed: boolean;
  anyAbsent: boolean;
  position: number | null;
  showMeritList: boolean;
  headTeacherLabelBn: string;
  headTeacherLabelEn: string;
  classTeacherLabelBn: string;
  classTeacherLabelEn: string;
}

export interface ResultStatisticsReport {
  totalExaminees: number;
  passedCount: number;
  failedCount: number;
  absentCount: number;
  passRatePct: number;
  highestMarks: number;
  highestMarksStudent: string;
  highestGpa: number;
  highestGpaStudent: string;
  averagePct: number;
  subjectStats: Array<{
    subjectEn: string;
    subjectBn: string;
    appeared: number;
    passed: number;
    failed: number;
    absent: number;
    passRatePct: number;
    avgMarks: number;
    fullMarks: number;
    highestMarks: number;
    isWeak: boolean;
  }>;
  classBreakdown: Array<{
    className: string;
    total: number;
    passed: number;
    failed: number;
    passRatePct: number;
  }>;
  gradeDistribution: Array<{
    grade: string;
    count: number;
    pct: number;
  }>;
  weakSubjects: Array<{ subjectEn: string; subjectBn: string; passRatePct: number }>;
  comparisonWithPrevious: {
    hasPrevious: boolean;
    previousTitleBn?: string;
    previousTitleEn?: string;
    previousPassRatePct: number;
    passRateDelta: number;
    previousAvgPct: number;
    avgPctDelta: number;
  };
}

export interface ParentChildResultBundle {
  childId: string;
  publishedExams: Array<{
    examId: string;
    examTitleBn: string;
    examTitleEn: string;
    academicYear: string;
    publishedAt: string;
    verificationId: string;
    versionNumber: number;
    totalObtained: number;
    totalFull: number;
    percentage: number;
    gpa: number;
    letterGrade: string;
    passed: boolean;
    anyAbsent: boolean;
    position: number | null;
    showMeritList: boolean;
    subjects: MasterSheetSubjectCell[];
  }>;
  latestResult: ParentChildResultBundle['publishedExams'][number] | null;
  previousResult: ParentChildResultBundle['publishedExams'][number] | null;
  deltaFromPrevious: {
    hasPrevious: boolean;
    percentageDelta: number;
    gpaDelta: number;
    totalDelta: number;
  };
  hiddenUnpublishedCount: number;
}

export function createDefaultResultPublicationSettings(schoolId: string): ResultPublicationSettings {
  return {
    schoolId,
    publishIndividualMarksheet: true,
    publishMasterResultSheet: true,
    publicPortalEnabled: true,
    publishStatistics: true,
    showMeritList: true,
    publishAnnouncement: true,
    rankingCriteria: 'total_marks',
    smsNotificationEnabled: false,
    showSubjectPosition: false,
    requireAdminUnlockAfterSubmit: true,
    headTeacherLabelBn: 'প্রধান শিক্ষকের স্বাক্ষর',
    headTeacherLabelEn: 'Head Teacher Signature',
    classTeacherLabelBn: 'শ্রেণিশিক্ষকের স্বাক্ষর',
    classTeacherLabelEn: 'Class Teacher Signature',
  };
}

export function resolveEffectiveMarkStatus(
  entry: { absent?: boolean; markStatus?: SpecialMarkStatus } | undefined
): SpecialMarkStatus {
  if (!entry) return 'absent';
  if (
    entry.markStatus === 'present' ||
    entry.markStatus === 'absent' ||
    entry.markStatus === 'exempted' ||
    entry.markStatus === 'not_applicable'
  ) {
    return entry.markStatus;
  }
  return entry.absent ? 'absent' : 'present';
}

/**
 * Deterministic Standard Competition Ranking (1, 2, 2, 4, 5):
 * Equal academic scores ALWAYS share the same rank — ties are NEVER broken by roll number.
 */
export function assignCompetitionRanks<T extends { studentId: string; passed: boolean; totalObtained: number; gpa: number; percentage: number }>(
  rows: T[],
  criteria: RankingCriteria = 'total_marks'
): Map<string, number | null> {
  const rankMap = new Map<string, number | null>();
  const eligible = rows.filter((r) => r.passed);
  rows.filter((r) => !r.passed).forEach((r) => rankMap.set(r.studentId, null));

  const getTuple = (r: T): [number, number, number] => {
    if (criteria === 'gpa') return [r.gpa, r.totalObtained, r.percentage];
    if (criteria === 'weighted_score') return [r.percentage, r.gpa, r.totalObtained];
    return [r.totalObtained, r.percentage, r.gpa];
  };

  const sorted = [...eligible].sort((a, b) => {
    const ta = getTuple(a);
    const tb = getTuple(b);
    if (tb[0] !== ta[0]) return tb[0] - ta[0];
    if (tb[1] !== ta[1]) return tb[1] - ta[1];
    return tb[2] - ta[2];
  });

  let prevTuple: [number, number, number] | null = null;
  let currentRank = 0;
  sorted.forEach((r, idx) => {
    const t = getTuple(r);
    const isSame =
      prevTuple !== null &&
      prevTuple[0] === t[0] &&
      prevTuple[1] === t[1] &&
      prevTuple[2] === t[2];
    if (!isSame) {
      currentRank = idx + 1;
      prevTuple = t;
    }
    rankMap.set(r.studentId, currentRank);
  });

  return rankMap;
}

export function buildResultPublicationId(schoolId: string, examId: string): string {
  const safeSch = String(schoolId || 'SCH').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
  const safeEx = String(examId || 'EXM').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  return `respub_${safeSch}_${safeEx}`.slice(0, 96);
}

export function buildResultVerificationId(
  schoolCode: string,
  examId: string,
  versionNumber: number
): string {
  const sc = String(schoolCode || 'PSMS').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'PSMS';
  const ex = String(examId || 'EXM').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-6) || 'EXAM01';
  const v = Math.max(1, Math.trunc(versionNumber));
  return `VER-${sc}-${ex}-V${v}`;
}

export function buildStudentVerificationId(
  baseVerificationId: string,
  studentRoll: number,
  studentId: string
): string {
  const rollStr = String(Math.max(0, Math.trunc(studentRoll))).padStart(2, '0');
  const tail = String(studentId || 'ST').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(-4) || '0000';
  return `${baseVerificationId}-R${rollStr}${tail}`;
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and safely quotes CSV fields.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value == null ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Strict visibility gate: parents and students MUST NEVER see unpublished, draft,
 * approved-but-unreleased, or future-scheduled results.
 */
export function isResultVisibleToGuardian(
  publication: ResultPublicationRecord | undefined,
  exam: ExamRecord | undefined,
  nowIso: string = new Date().toISOString()
): boolean {
  if (publication) {
    if (publication.status === 'unpublished' || publication.status === 'draft' || publication.status === 'approved') {
      return false;
    }
    if (publication.status === 'published' || publication.status === 'republished') {
      return true;
    }
    if (publication.status === 'scheduled') {
      if (!publication.scheduledPublishAt) return false;
      const schedMs = Date.parse(publication.scheduledPublishAt);
      const nowMs = Date.parse(nowIso);
      if (Number.isNaN(schedMs) || Number.isNaN(nowMs)) return false;
      return nowMs >= schedMs;
    }
    return false;
  }
  return exam?.status === 'published' && exam?.centralPublished !== false;
}

export function isResultVisibleInPublicPortal(
  publication: ResultPublicationRecord | undefined,
  exam: ExamRecord | undefined,
  settings: ResultPublicationSettings,
  nowIso: string = new Date().toISOString()
): boolean {
  if (!settings.publicPortalEnabled) return false;
  return isResultVisibleToGuardian(publication, exam, nowIso);
}

/**
 * Derives locked fullMarks/passMarks/component limits strictly from Exam Settings
 * so teachers cannot arbitrarily modify them during marks entry.
 */
export function resolveExamSubjectMarkingScheme(
  exam: ExamRecord,
  subjectEn: string,
  subjectBn: string
): ExamSubjectMarkingScheme {
  const sample = exam.entries.find(
    (e) =>
      e.subjectEn.trim().toLowerCase() === subjectEn.trim().toLowerCase() ||
      e.subjectBn.trim() === subjectBn.trim()
  );
  const fullMarks = Math.max(1, Number(sample?.fullMarks ?? exam.fullMarks ?? 100));
  const passMarks = Math.max(
    1,
    Math.min(fullMarks, Number(sample?.passMarks ?? Math.round(fullMarks * 0.33)))
  );
  const hasComponentMax = sample && (Number(sample.mcq ?? 0) > 0 || Number(sample.oral ?? 0) > 0 || Number(sample.continuous ?? 0) > 0);
  if (hasComponentMax) {
    return {
      subjectEn,
      subjectBn,
      fullMarks,
      passMarks,
      writtenMax: fullMarks,
      mcqMax: fullMarks,
      oralMax: fullMarks,
      continuousMax: fullMarks,
    };
  }
  return {
    subjectEn,
    subjectBn,
    fullMarks,
    passMarks,
    writtenMax: fullMarks,
    mcqMax: fullMarks,
    oralMax: fullMarks,
    continuousMax: fullMarks,
  };
}

export function validateMarkRowAgainstExamSettings(
  row: Pick<MarksEntryDraftRow, 'studentId' | 'written' | 'mcq' | 'oral' | 'continuous' | 'absent' | 'markStatus'>,
  scheme: ExamSubjectMarkingScheme
): MarkRowValidationIssue[] {
  const issues: MarkRowValidationIssue[] = [];
  const status = resolveEffectiveMarkStatus(row);
  if (status === 'absent' || status === 'exempted' || status === 'not_applicable') return issues;

  const fields: Array<{ key: 'written' | 'mcq' | 'oral' | 'continuous'; val: number; max: number; labelBn: string; labelEn: string }> = [
    { key: 'written', val: Number(row.written), max: scheme.writtenMax, labelBn: 'লিখিত', labelEn: 'Written' },
    { key: 'mcq', val: Number(row.mcq), max: scheme.mcqMax, labelBn: 'MCQ', labelEn: 'MCQ' },
    { key: 'oral', val: Number(row.oral), max: scheme.oralMax, labelBn: 'মৌখিক', labelEn: 'Oral' },
    { key: 'continuous', val: Number(row.continuous), max: scheme.continuousMax, labelBn: 'ধারাবাহিক', labelEn: 'CA' },
  ];

  let total = 0;
  for (const f of fields) {
    if (!Number.isFinite(f.val) || f.val < 0) {
      issues.push({
        studentId: row.studentId,
        field: f.key,
        messageBn: `${f.labelBn} নম্বর ঋণাত্মক হতে পারবে না।`,
        messageEn: `${f.labelEn} marks cannot be negative.`,
      });
    } else if (f.val > f.max) {
      issues.push({
        studentId: row.studentId,
        field: f.key,
        messageBn: `${f.labelBn} নম্বর পূর্ণমান (${f.max}) অতিক্রম করেছে।`,
        messageEn: `${f.labelEn} marks exceed full marks (${f.max}).`,
      });
    } else {
      total += f.val;
    }
  }

  if (total > scheme.fullMarks) {
    issues.push({
      studentId: row.studentId,
      field: 'total',
      messageBn: `মোট নম্বর (${total}) নির্ধারিত পূর্ণমান (${scheme.fullMarks}) অতিক্রম করেছে!`,
      messageEn: `Total marks (${total}) exceed exam full marks (${scheme.fullMarks})!`,
    });
  }
  return issues;
}

export function snapshotExamEntries(exam: ExamRecord): ResultMarkSnapshotEntry[] {
  return exam.entries.map((e) => {
    const ext = e as ExamMarkEntry & { absent?: boolean; markStatus?: SpecialMarkStatus; remarks?: string };
    const status = resolveEffectiveMarkStatus(ext);
    const nonScored = status === 'absent' || status === 'exempted' || status === 'not_applicable';
    return {
      studentId: e.studentId,
      studentName: e.studentName,
      roll: e.roll,
      className: e.className ?? exam.className,
      subjectBn: e.subjectBn,
      subjectEn: e.subjectEn,
      written: nonScored ? 0 : Number(e.written) || 0,
      mcq: nonScored ? 0 : Number(e.mcq) || 0,
      oral: nonScored ? 0 : Number(e.oral) || 0,
      continuous: nonScored ? 0 : Number(e.continuous) || 0,
      fullMarks: Math.max(1, Number(e.fullMarks) || exam.fullMarks || 100),
      passMarks: Math.max(1, Number(e.passMarks) || Math.round((Number(e.fullMarks) || 100) * 0.33)),
      absent: status === 'absent',
      markStatus: status,
      ...(ext.remarks ? { remarks: String(ext.remarks).slice(0, 160) } : {}),
    };
  });
}

export function detectPostPublishMarkDiffs(
  previousEntries: ResultMarkSnapshotEntry[],
  currentEntries: ResultMarkSnapshotEntry[]
): ResultVersionDiffItem[] {
  const prevMap = new Map<string, ResultMarkSnapshotEntry>();
  for (const e of previousEntries) {
    prevMap.set(`${e.studentId}::${e.subjectEn.trim().toLowerCase()}`, e);
  }
  const diffs: ResultVersionDiffItem[] = [];
  for (const cur of currentEntries) {
    const key = `${cur.studentId}::${cur.subjectEn.trim().toLowerCase()}`;
    const prev = prevMap.get(key);
    const curTotal = cur.absent ? 0 : cur.written + cur.mcq + cur.oral + cur.continuous;
    const prevTotal = prev
      ? prev.absent
        ? 0
        : prev.written + prev.mcq + prev.oral + prev.continuous
      : 0;
    const oldAbsent = Boolean(prev?.absent);
    const newAbsent = Boolean(cur.absent);
    if (!prev || prevTotal !== curTotal || oldAbsent !== newAbsent) {
      diffs.push({
        studentId: cur.studentId,
        studentName: cur.studentName,
        roll: cur.roll,
        subjectEn: cur.subjectEn,
        oldTotal: prevTotal,
        newTotal: curTotal,
        oldAbsent,
        newAbsent,
      });
    }
  }
  return diffs;
}

/**
 * Immutable Versioned Publication Builder:
 * NEVER overwrites previously published snapshots; appends a new version (v1, v2, v3...).
 */
export function createPublishedResultVersion(params: {
  existing?: ResultPublicationRecord;
  school: Pick<SchoolRecord, 'id' | 'code'>;
  exam: ExamRecord;
  settings: ResultPublicationSettings;
  actorName: string;
  actorRole: Role;
  revisionReason: string;
  status?: 'published' | 'republished';
  nowIso?: string;
}): {
  ok: boolean;
  errorBn?: string;
  errorEn?: string;
  record?: ResultPublicationRecord;
  version?: ResultVersionSnapshot;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const prevVersions = params.existing?.versions ?? [];
  const isRepublish = prevVersions.length > 0;
  const trimmedReason = (params.revisionReason || '').trim();

  if (isRepublish && !trimmedReason) {
    return {
      ok: false,
      errorBn: 'প্রকাশিত ফলাফল পুনঃপ্রকাশের আগে সংশোধনের কারণ উল্লেখ করা বাধ্যতামূলক।',
      errorEn: 'A revision reason is mandatory before re-publishing a revised result.',
    };
  }

  const nextVersionNumber = prevVersions.length + 1;
  const verificationId = buildResultVerificationId(
    params.school.code || params.school.id,
    params.exam.id,
    nextVersionNumber
  );
  const currentEntries = snapshotExamEntries(params.exam);
  const latestPrev = prevVersions[prevVersions.length - 1];
  const diffs = latestPrev ? detectPostPublishMarkDiffs(latestPrev.entries, currentEntries) : [];

  const nextStatus: ResultPublicationStatus =
    params.status ?? (isRepublish ? 'republished' : 'published');

  const version: ResultVersionSnapshot = {
    versionNumber: nextVersionNumber,
    verificationId,
    status: nextStatus,
    publishedAt: nowIso,
    publishedBy: params.actorName,
    publishedByRole: params.actorRole,
    revisionReason: trimmedReason || (isRepublish ? 'সংশোধিত পুনঃপ্রকাশ' : 'প্রাথমিক ফলাফল প্রকাশ'),
    entries: currentEntries,
    settingsSnapshot: {
      publishIndividualMarksheet: params.settings.publishIndividualMarksheet,
      publishMasterResultSheet: params.settings.publishMasterResultSheet,
      publicPortalEnabled: params.settings.publicPortalEnabled,
      publishStatistics: params.settings.publishStatistics,
      showMeritList: params.settings.showMeritList,
      publishAnnouncement: params.settings.publishAnnouncement,
      rankingCriteria: params.settings.rankingCriteria,
      showSubjectPosition: params.settings.showSubjectPosition,
      headTeacherLabelBn: params.settings.headTeacherLabelBn,
      headTeacherLabelEn: params.settings.headTeacherLabelEn,
      classTeacherLabelBn: params.settings.classTeacherLabelBn,
      classTeacherLabelEn: params.settings.classTeacherLabelEn,
    },
    changedCount: diffs.length,
    diffs: isRepublish ? diffs : undefined,
  };

  const record: ResultPublicationRecord = {
    id: params.existing?.id ?? buildResultPublicationId(params.school.id, params.exam.id),
    schoolId: params.school.id,
    examId: params.exam.id,
    examTitleBn: params.exam.titleBn,
    examTitleEn: params.exam.titleEn,
    className: params.exam.className,
    academicYear: params.exam.academicYear ?? String(new Date().getFullYear()),
    status: nextStatus,
    approvedAt: params.existing?.approvedAt ?? nowIso,
    approvedBy: params.existing?.approvedBy ?? params.actorName,
    publishedAt: nowIso,
    publishedBy: params.actorName,
    currentVersion: nextVersionNumber,
    currentVerificationId: verificationId,
    versions: [...prevVersions, version],
    updatedAt: nowIso,
  };

  return { ok: true, record, version };
}

/**
 * Mandatory audit trail builder when an Admin edits student marks.
 */
export function buildAdminMarkEditAuditEntry(params: {
  schoolId: string;
  examId: string;
  className: string;
  subjectEn: string;
  studentName: string;
  roll: number;
  oldTotal: number;
  newTotal: number;
  actorName: string;
  actorRole: Role;
  reason: string;
  nowIso?: string;
}): { ok: boolean; errorBn?: string; errorEn?: string; entry?: ResultAuditEntry } {
  const cleanReason = (params.reason || '').trim();
  if (!cleanReason) {
    return {
      ok: false,
      errorBn: 'নম্বর পরিবর্তনের কারণ লেখা বাধ্যতামূলক (অডিট লগের জন্য)।',
      errorEn: 'A reason is required for the Audit Log when modifying marks.',
    };
  }
  const ts = params.nowIso ?? new Date().toISOString();
  return {
    ok: true,
    entry: {
      id: `raud-${Date.now().toString(36)}-${Math.floor(Math.random() * 900 + 100)}`,
      schoolId: params.schoolId,
      examId: params.examId,
      className: params.className,
      subjectEn: params.subjectEn,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: 'marks_entered',
      timestamp: ts.replace('T', ' ').slice(0, 16),
      note: `${params.studentName} (Roll ${params.roll}): ${params.oldTotal} → ${params.newTotal} | Reason: ${cleanReason}`,
    },
  };
}

/**
 * Builds the roll-sorted Master Result Sheet (respecting showMeritList & Absent markers).
 */
export function buildMasterResultSheet(params: {
  exam: Pick<ExamRecord, 'id' | 'titleBn' | 'titleEn' | 'className' | 'academicYear'>;
  entries: Array<ExamMarkEntry & { absent?: boolean; markStatus?: SpecialMarkStatus }>;
  students: StudentRecord[];
  gradingRules?: GradingRuleItem[];
  showMeritList: boolean;
  rankingCriteria?: RankingCriteria;
  classNameFilter?: string;
  sectionFilter?: string;
  alwaysComputeInternalMerit?: boolean;
}): MasterResultSheet {
  const rules = params.gradingRules && params.gradingRules.length > 0
    ? params.gradingRules
    : DEFAULT_NCTB_GRADING_RULES;
  const targetClass = params.classNameFilter || params.exam.className;

  const filteredEntries = params.entries.filter(
    (e) => !targetClass || targetClass === 'all' || (e.className ?? params.exam.className) === targetClass
  );

  // Collect ordered subjects
  const subjectMap = new Map<string, { subjectEn: string; subjectBn: string; fullMarks: number; passMarks: number }>();
  for (const e of filteredEntries) {
    const key = e.subjectEn.trim().toLowerCase();
    if (!subjectMap.has(key)) {
      subjectMap.set(key, {
        subjectEn: e.subjectEn,
        subjectBn: e.subjectBn,
        fullMarks: Math.max(1, Number(e.fullMarks) || 100),
        passMarks: Math.max(1, Number(e.passMarks) || 33),
      });
    }
  }
  const subjects = Array.from(subjectMap.values());

  // Group entries by student
  const byStudent = new Map<string, Array<ExamMarkEntry & { absent?: boolean }>>();
  for (const e of filteredEntries) {
    const arr = byStudent.get(e.studentId) ?? [];
    arr.push(e);
    byStudent.set(e.studentId, arr);
  }

  const studentById = new Map<string, StudentRecord>();
  for (const s of params.students) studentById.set(s.id, s);

  const rawRows: MasterSheetRow[] = Array.from(byStudent.entries()).map(([studentId, stuEntries]) => {
    const stu = studentById.get(studentId);
    const subjectCells: MasterSheetSubjectCell[] = subjects.map((sub) => {
      const match = stuEntries.find(
        (e) => e.subjectEn.trim().toLowerCase() === sub.subjectEn.trim().toLowerCase()
      );
      if (!match) {
        return {
          subjectEn: sub.subjectEn,
          subjectBn: sub.subjectBn,
          obtained: 0,
          fullMarks: sub.fullMarks,
          passMarks: sub.passMarks,
          letterGrade: '—',
          gpa: 0,
          passed: false,
          absent: true,
        };
      }
      const status = resolveEffectiveMarkStatus(match);
      const fullMarks = Math.max(1, Number(match.fullMarks) || sub.fullMarks);
      const passMarks = Math.max(1, Number(match.passMarks) || sub.passMarks);
      if (status === 'exempted' || status === 'not_applicable') {
        return {
          subjectEn: sub.subjectEn,
          subjectBn: sub.subjectBn,
          obtained: 0,
          fullMarks,
          passMarks,
          letterGrade: status === 'exempted' ? 'EX' : 'N/A',
          gpa: 0,
          passed: true,
          absent: false,
          markStatus: status,
        };
      }
      if (status === 'absent') {
        return {
          subjectEn: sub.subjectEn,
          subjectBn: sub.subjectBn,
          obtained: 0,
          fullMarks,
          passMarks,
          letterGrade: 'Abs',
          gpa: 0,
          passed: false,
          absent: true,
          markStatus: 'absent',
        };
      }
      const obtained = computeEntryTotalMarks(match);
      const g = calculateCustomGradeAndGPA(obtained, fullMarks, passMarks, rules);
      return {
        subjectEn: sub.subjectEn,
        subjectBn: sub.subjectBn,
        obtained,
        fullMarks,
        passMarks,
        letterGrade: g.letterGrade,
        gpa: g.gpa,
        passed: g.passed,
        absent: false,
        markStatus: 'present',
      };
    });

    const countedCells = subjectCells.filter(
      (c) => c.markStatus !== 'exempted' && c.markStatus !== 'not_applicable'
    );
    const totalObtained = countedCells.reduce((s, c) => s + c.obtained, 0);
    const totalFull = countedCells.reduce((s, c) => s + c.fullMarks, 0);
    const percentage = totalFull > 0 ? Number(((totalObtained / totalFull) * 100).toFixed(1)) : 0;
    const anyAbsent = countedCells.some((c) => c.absent);
    const allPassed = countedCells.length > 0 && countedCells.every((c) => c.passed && !c.absent);
    const gpa = allPassed
      ? Number((countedCells.reduce((s, c) => s + c.gpa, 0) / countedCells.length).toFixed(2))
      : 0;
    const overallGrade = anyAbsent && !allPassed
      ? 'Abs/F'
      : allPassed
        ? calculateCustomGradeAndGPA(percentage, 100, 33, rules).letterGrade
        : 'F';

    return {
      studentId,
      permanentId: stu?.permanentId,
      roll: stu?.roll ?? stuEntries[0]?.roll ?? 0,
      studentName: stu?.nameBn ?? stuEntries[0]?.studentName ?? studentId,
      studentNameEn: stu?.nameEn,
      className: stu?.className ?? stuEntries[0]?.className ?? params.exam.className,
      section: stu?.section,
      gender: stu?.gender,
      subjects: subjectCells,
      totalObtained,
      totalFull,
      percentage,
      gpa,
      letterGrade: overallGrade,
      passed: allPassed,
      anyAbsent,
      position: null,
    };
  });

  const scopedRows =
    params.sectionFilter && params.sectionFilter !== 'all'
      ? rawRows.filter((r) => (r.section || '') === params.sectionFilter)
      : rawRows;

  // Deterministic Competition Ranking (1, 2, 2, 4, 5) — NEVER broken by roll number
  if (params.showMeritList || params.alwaysComputeInternalMerit) {
    const rankMap = assignCompetitionRanks(scopedRows, params.rankingCriteria ?? 'total_marks');
    scopedRows.forEach((r) => {
      r.position = rankMap.get(r.studentId) ?? null;
    });
  }

  // Always sort Master Result Sheet strictly by Roll Number ascending
  const rows = scopedRows.sort((a, b) => a.roll - b.roll);

  const totalExaminees = rows.length;
  const absentCount = rows.filter((r) => r.anyAbsent).length;
  const presentCount = totalExaminees - absentCount;
  const passedCount = rows.filter((r) => r.passed).length;
  const failedCount = totalExaminees - passedCount;
  const passRatePct = totalExaminees > 0 ? Math.round((passedCount / totalExaminees) * 100) : 0;
  const highestTotal = rows.reduce((m, r) => Math.max(m, r.totalObtained), 0);
  const lowestTotal = rows.length > 0 ? rows.reduce((m, r) => Math.min(m, r.totalObtained), rows[0].totalObtained) : 0;
  const highestGpa = rows.reduce((m, r) => Math.max(m, r.gpa), 0);
  const averagePct =
    totalExaminees > 0
      ? Number((rows.reduce((s, r) => s + r.percentage, 0) / totalExaminees).toFixed(1))
      : 0;

  return {
    examId: params.exam.id,
    examTitleBn: params.exam.titleBn,
    examTitleEn: params.exam.titleEn,
    className: targetClass,
    academicYear: params.exam.academicYear ?? String(new Date().getFullYear()),
    subjects,
    rows,
    summary: {
      totalExaminees,
      presentCount,
      absentCount,
      passedCount,
      failedCount,
      passRatePct,
      highestTotal,
      lowestTotal,
      highestGpa,
      averagePct,
    },
  };
}

/**
 * Generates formula-injection-safe UTF-8 CSV (opens natively in Excel with Bangla text).
 */
export function exportMasterResultSheetToCsv(
  sheet: MasterResultSheet,
  showMeritList: boolean
): string {
  const headers = [
    'Roll',
    'Student Name',
    'Permanent ID',
    ...sheet.subjects.map((s) => `${s.subjectEn} (${s.fullMarks})`),
    'Total Obtained',
    'Full Marks',
    'Percentage (%)',
    'GPA',
    'Grade',
    'Result',
    ...(showMeritList ? ['Position'] : []),
    'Absent',
  ];

  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...sheet.rows.map((r) =>
      [
        r.roll,
        r.studentName,
        r.permanentId ?? '',
        ...r.subjects.map((s) =>
          s.markStatus === 'exempted'
            ? 'EX'
            : s.markStatus === 'not_applicable'
              ? 'N/A'
              : s.absent
                ? 'ABS'
                : s.obtained
        ),
        r.totalObtained,
        r.totalFull,
        `${r.percentage}%`,
        r.gpa.toFixed(2),
        r.letterGrade,
        r.passed ? 'Pass' : 'Fail',
        ...(showMeritList ? [r.position ?? '-'] : []),
        r.anyAbsent ? 'Yes' : 'No',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    ),
  ];

  return `\uFEFF${lines.join('\n')}`;
}

/**
 * Dedicated Merit List builder using Competition Ranking (1, 2, 2, 4, 5).
 * Always calculates internally regardless of public `showMeritList` display toggle.
 */
export function buildMeritListReport(params: {
  exam: Pick<ExamRecord, 'id' | 'titleBn' | 'titleEn' | 'className' | 'academicYear'>;
  entries: Array<ExamMarkEntry & { absent?: boolean; markStatus?: SpecialMarkStatus }>;
  students: StudentRecord[];
  gradingRules?: GradingRuleItem[];
  rankingCriteria?: RankingCriteria;
  classNameFilter?: string;
  sectionFilter?: string;
  topN?: number;
}): MeritListReport {
  const criteria = params.rankingCriteria ?? 'total_marks';
  const master = buildMasterResultSheet({
    exam: params.exam,
    entries: params.entries,
    students: params.students,
    gradingRules: params.gradingRules,
    showMeritList: true,
    rankingCriteria: criteria,
    classNameFilter: params.classNameFilter,
    sectionFilter: params.sectionFilter,
    alwaysComputeInternalMerit: true,
  });

  const rankedRows = master.rows
    .filter((r) => r.passed && r.position != null)
    .sort((a, b) => (a.position ?? 999999) - (b.position ?? 999999) || a.roll - b.roll);

  const rankCounts = new Map<number, number>();
  rankedRows.forEach((r) => {
    const pos = r.position!;
    rankCounts.set(pos, (rankCounts.get(pos) ?? 0) + 1);
  });

  const limited =
    params.topN && params.topN > 0 ? rankedRows.slice(0, params.topN) : rankedRows;

  return {
    examId: params.exam.id,
    examTitleBn: params.exam.titleBn,
    examTitleEn: params.exam.titleEn,
    className: master.className,
    sectionFilter: params.sectionFilter || 'all',
    academicYear: master.academicYear,
    rankingCriteria: criteria,
    entries: limited.map((r) => ({
      rank: r.position!,
      studentId: r.studentId,
      permanentId: r.permanentId,
      roll: r.roll,
      studentName: r.studentName,
      studentNameEn: r.studentNameEn,
      className: r.className,
      section: r.section,
      totalObtained: r.totalObtained,
      totalFull: r.totalFull,
      percentage: r.percentage,
      gpa: r.gpa,
      letterGrade: r.letterGrade,
      isTied: (rankCounts.get(r.position!) ?? 0) > 1,
    })),
    unrankedCount: master.rows.length - rankedRows.length,
  };
}

export function exportMeritListToCsv(report: MeritListReport): string {
  const headers = [
    'Merit Position',
    'Tied',
    'Roll',
    'Student Name',
    'Permanent ID',
    'Class',
    'Section',
    'Total Obtained',
    'Full Marks',
    'Percentage (%)',
    'GPA',
    'Grade',
    'Ranking Criteria',
  ];
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...report.entries.map((e) =>
      [
        e.rank,
        e.isTied ? 'Yes' : 'No',
        e.roll,
        e.studentName,
        e.permanentId ?? '',
        e.className,
        e.section ?? '',
        e.totalObtained,
        e.totalFull,
        `${e.percentage}%`,
        e.gpa.toFixed(2),
        e.letterGrade,
        report.rankingCriteria,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    ),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

export function exportStatisticsToCsv(stats: ResultStatisticsReport, examTitle: string): string {
  const headers = [
    'Exam',
    'Subject',
    'Appeared',
    'Passed',
    'Failed',
    'Absent',
    'Pass Rate (%)',
    'Avg Marks',
    'Full Marks',
    'Highest Marks',
    'Weak Subject (<60%)',
  ];
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...stats.subjectStats.map((s) =>
      [
        examTitle,
        s.subjectEn,
        s.appeared,
        s.passed,
        s.failed,
        s.absent,
        `${s.passRatePct}%`,
        s.avgMarks,
        s.fullMarks,
        s.highestMarks,
        s.isWeak ? 'Yes' : 'No',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    ),
  ];
  return `\uFEFF${lines.join('\n')}`;
}

export function buildStudentDigitalMarksheet(params: {
  school?: Pick<SchoolRecord, 'id' | 'code' | 'nameBn' | 'nameEn' | 'logoUrl' | 'fullAddress' | 'eiin'>;
  exam: ExamRecord;
  student: StudentRecord;
  allStudents: StudentRecord[];
  publication?: ResultPublicationRecord;
  settings: ResultPublicationSettings;
  gradingRules?: GradingRuleItem[];
  originUrl?: string;
  forcePreview?: boolean;
}): DigitalMarksheetData | null {
  const latestVersion =
    params.publication && params.publication.versions.length > 0
      ? params.publication.versions[params.publication.versions.length - 1]
      : undefined;

  const isPublished = isResultVisibleToGuardian(params.publication, params.exam);
  if (!isPublished && !params.forcePreview) {
    return null;
  }

  const effectiveEntries =
    isPublished && latestVersion
      ? latestVersion.entries
      : snapshotExamEntries(params.exam);

  const effSettings = latestVersion?.settingsSnapshot ?? params.settings;
  const master = buildMasterResultSheet({
    exam: params.exam,
    entries: effectiveEntries,
    students: params.allStudents,
    gradingRules: params.gradingRules,
    showMeritList: effSettings.showMeritList,
    rankingCriteria: (effSettings as { rankingCriteria?: RankingCriteria }).rankingCriteria ?? params.settings.rankingCriteria ?? 'total_marks',
    classNameFilter: params.student.className,
  });

  const row = master.rows.find((r) => r.studentId === params.student.id);
  if (!row) return null;

  const versionNumber = latestVersion?.versionNumber ?? 1;
  const baseVerId =
    latestVersion?.verificationId ??
    buildResultVerificationId(params.school?.code || params.school?.id || 'PSMS', params.exam.id, versionNumber);
  const verificationId = buildStudentVerificationId(baseVerId, row.roll, params.student.id);
  const cleanOrigin = (params.originUrl || '').replace(/\/+$/, '');
  const qrVerifyUrl = cleanOrigin
    ? `${cleanOrigin}/?verifyResult=${encodeURIComponent(verificationId)}`
    : `https://psms.app/?verifyResult=${encodeURIComponent(verificationId)}`;

  // Match component breakdown for marksheet rows
  const subjectBreakdown = row.subjects.map((cell) => {
    const rawEntry = effectiveEntries.find(
      (e) =>
        e.studentId === params.student.id &&
        e.subjectEn.trim().toLowerCase() === cell.subjectEn.trim().toLowerCase()
    );
    let subjectRank: number | null = null;
    const isExemptOrNa = cell.markStatus === 'exempted' || cell.markStatus === 'not_applicable';
    if (effSettings.showSubjectPosition && !cell.absent && !isExemptOrNa) {
      const peers = effectiveEntries
        .filter((e) => {
          const st = resolveEffectiveMarkStatus(e);
          return (
            (e.className ?? params.exam.className) === params.student.className &&
            e.subjectEn.trim().toLowerCase() === cell.subjectEn.trim().toLowerCase() &&
            st === 'present'
          );
        })
        .map((e) => ({ id: e.studentId, tot: computeEntryTotalMarks(e) }))
        .sort((a, b) => b.tot - a.tot);
      const myPeer = peers.find((p) => p.id === params.student.id);
      if (myPeer) {
        const higherCount = peers.filter((p) => p.tot > myPeer.tot).length;
        subjectRank = higherCount + 1;
      }
    }
    return {
      ...cell,
      written: cell.absent ? 0 : Number(rawEntry?.written ?? 0),
      mcq: cell.absent ? 0 : Number(rawEntry?.mcq ?? 0),
      oral: cell.absent ? 0 : Number(rawEntry?.oral ?? 0),
      continuous: cell.absent ? 0 : Number(rawEntry?.continuous ?? 0),
      subjectRank,
    };
  });

  return {
    verificationId,
    qrVerifyUrl,
    versionNumber,
    publishedAt: latestVersion?.publishedAt ?? params.exam.publishedAt ?? new Date().toISOString(),
    isPublished,
    schoolId: params.school?.id ?? params.student.schoolId,
    schoolCode: params.school?.code ?? params.student.schoolId,
    schoolNameBn: params.school?.nameBn ?? params.student.schoolNameBn,
    schoolNameEn: params.school?.nameEn ?? params.student.schoolNameBn,
    schoolLogoUrl: params.school?.logoUrl,
    schoolAddress: params.school?.fullAddress,
    schoolEiin: params.school?.eiin,
    studentId: params.student.id,
    permanentId: params.student.permanentId,
    studentNameBn: params.student.nameBn,
    studentNameEn: params.student.nameEn,
    fatherName: params.student.fatherName,
    motherName: params.student.motherName,
    className: params.student.className,
    section: params.student.section,
    roll: row.roll,
    academicYear: params.exam.academicYear ?? String(new Date().getFullYear()),
    examId: params.exam.id,
    examTitleBn: params.exam.titleBn,
    examTitleEn: params.exam.titleEn,
    subjects: subjectBreakdown,
    totalObtained: row.totalObtained,
    totalFull: row.totalFull,
    percentage: row.percentage,
    gpa: row.gpa,
    letterGrade: row.letterGrade,
    passed: row.passed,
    anyAbsent: row.anyAbsent,
    position: effSettings.showMeritList ? row.position : null,
    showMeritList: effSettings.showMeritList,
    headTeacherLabelBn: effSettings.headTeacherLabelBn,
    headTeacherLabelEn: effSettings.headTeacherLabelEn,
    classTeacherLabelBn: effSettings.classTeacherLabelBn,
    classTeacherLabelEn: effSettings.classTeacherLabelEn,
  };
}

/**
 * Public Result Portal & QR Verification lookup.
 * Strictly returns ONLY verified, published results — never leaks drafts or unpublished records.
 */
export function lookupPublicResultByRollOrCode(params: {
  queryVerificationId?: string;
  schoolId?: string;
  examId?: string;
  className?: string;
  roll?: number;
  schools: SchoolRecord[];
  exams: ExamRecord[];
  students: StudentRecord[];
  publications: ResultPublicationRecord[];
  settingsBySchool: Record<string, ResultPublicationSettings>;
  gradingRules?: GradingRuleItem[];
  originUrl?: string;
}): {
  found: boolean;
  reasonBn?: string;
  reasonEn?: string;
  marksheet?: DigitalMarksheetData;
} {
  const verQuery = (params.queryVerificationId ?? '').trim().toUpperCase();
  if (verQuery) {
    for (const pub of params.publications) {
      const settings =
        params.settingsBySchool[pub.schoolId] ?? createDefaultResultPublicationSettings(pub.schoolId);
      const exam = params.exams.find((e) => e.id === pub.examId);
      if (!exam || !isResultVisibleToGuardian(pub, exam)) continue;
      const school = params.schools.find((s) => s.id === pub.schoolId);
      // Match against latest version OR any historical immutable version!
      for (const ver of [...pub.versions].reverse()) {
        if (!verQuery.startsWith(ver.verificationId.toUpperCase()) && verQuery !== ver.verificationId.toUpperCase()) {
          continue;
        }
        const stuCandidates = params.students.filter((s) => s.schoolId === pub.schoolId);
        for (const stu of stuCandidates) {
          const stuVerId = buildStudentVerificationId(ver.verificationId, stu.roll, stu.id).toUpperCase();
          if (stuVerId === verQuery) {
            const ms = buildStudentDigitalMarksheet({
              school,
              exam: { ...exam, entries: ver.entries },
              student: stu,
              allStudents: params.students,
              publication: { ...pub, versions: [ver] },
              settings,
              gradingRules: params.gradingRules,
              originUrl: params.originUrl,
            });
            if (ms) return { found: true, marksheet: ms };
          }
        }
      }
    }
    return {
      found: false,
      reasonBn: 'এই ভেরিফিকেশন আইডি দিয়ে কোনো প্রকাশিত ও যাচাইকৃত ফলাফল পাওয়া যায়নি।',
      reasonEn: 'No verified published marksheet matched this Verification ID.',
    };
  }

  // Roll-based public portal lookup
  if (!params.schoolId || !params.examId || !params.roll) {
    return {
      found: false,
      reasonBn: 'বিদ্যালয়, পরীক্ষা এবং রোল নম্বর নির্বাচন করুন।',
      reasonEn: 'Please select a school, exam, and enter a roll number.',
    };
  }
  const settings =
    params.settingsBySchool[params.schoolId] ?? createDefaultResultPublicationSettings(params.schoolId);
  const exam = params.exams.find((e) => e.id === params.examId && e.schoolId === params.schoolId);
  const pub = params.publications.find((p) => p.schoolId === params.schoolId && p.examId === params.examId);
  if (!isResultVisibleInPublicPortal(pub, exam, settings)) {
    return {
      found: false,
      reasonBn: 'এই পরীক্ষার ফলাফল এখনো পাবলিক পোর্টালে প্রকাশিত হয়নি।',
      reasonEn: 'This exam result is not yet published on the Public Result Portal.',
    };
  }
  const student = params.students.find(
    (s) =>
      s.schoolId === params.schoolId &&
      (!params.className || s.className === params.className) &&
      Number(s.roll) === Number(params.roll)
  );
  if (!student || !exam) {
    return {
      found: false,
      reasonBn: 'প্রদত্ত রোল নম্বরের কোনো শিক্ষার্থী পাওয়া যায়নি।',
      reasonEn: 'No student matched the provided roll number.',
    };
  }
  const school = params.schools.find((s) => s.id === params.schoolId);
  const ms = buildStudentDigitalMarksheet({
    school,
    exam,
    student,
    allStudents: params.students,
    publication: pub,
    settings,
    gradingRules: params.gradingRules,
    originUrl: params.originUrl,
  });
  if (!ms) {
    return {
      found: false,
      reasonBn: 'এই শিক্ষার্থীর ফলাফল পাওয়া যায়নি।',
      reasonEn: 'Result not found for this student.',
    };
  }
  return { found: true, marksheet: ms };
}

/**
 * Comprehensive Result Statistics, Pass/Fail Charts, Grade Distribution, Weak Subjects & YoY Comparison.
 */
export function computeResultStatisticsReport(params: {
  exam: ExamRecord;
  entries?: Array<ExamMarkEntry & { absent?: boolean }>;
  students: StudentRecord[];
  gradingRules?: GradingRuleItem[];
  previousExam?: ExamRecord;
}): ResultStatisticsReport {
  const entries = params.entries ?? snapshotExamEntries(params.exam);
  const masterAll = buildMasterResultSheet({
    exam: params.exam,
    entries,
    students: params.students,
    gradingRules: params.gradingRules,
    showMeritList: false,
    classNameFilter: 'all',
  });

  let highestMarks = 0;
  let highestMarksStudent = '—';
  let highestGpa = 0;
  let highestGpaStudent = '—';
  for (const r of masterAll.rows) {
    if (r.totalObtained > highestMarks) {
      highestMarks = r.totalObtained;
      highestMarksStudent = `${r.studentName} (Roll ${r.roll})`;
    }
    if (r.gpa > highestGpa) {
      highestGpa = r.gpa;
      highestGpaStudent = `${r.studentName} (Roll ${r.roll})`;
    }
  }

  // Subject-wise pass rate & weak subject detection
  const subjectStats = masterAll.subjects.map((sub) => {
    const cells = masterAll.rows
      .map((r) => r.subjects.find((c) => c.subjectEn.toLowerCase() === sub.subjectEn.toLowerCase()))
      .filter(
        (c): c is MasterSheetSubjectCell =>
          Boolean(c) && c?.markStatus !== 'exempted' && c?.markStatus !== 'not_applicable'
      );
    const appeared = cells.length;
    const absent = cells.filter((c) => c.absent).length;
    const passed = cells.filter((c) => c.passed && !c.absent).length;
    const failed = appeared - passed;
    const passRatePct = appeared > 0 ? Math.round((passed / appeared) * 100) : 0;
    const nonAbs = cells.filter((c) => !c.absent);
    const avgMarks =
      nonAbs.length > 0
        ? Number((nonAbs.reduce((s, c) => s + c.obtained, 0) / nonAbs.length).toFixed(1))
        : 0;
    const subHighest = nonAbs.reduce((m, c) => Math.max(m, c.obtained), 0);
    return {
      subjectEn: sub.subjectEn,
      subjectBn: sub.subjectBn,
      appeared,
      passed,
      failed,
      absent,
      passRatePct,
      avgMarks,
      fullMarks: sub.fullMarks,
      highestMarks: subHighest,
      isWeak: passRatePct < 60,
    };
  });

  const weakSubjects = subjectStats
    .filter((s) => s.isWeak || s.passRatePct < 70)
    .sort((a, b) => a.passRatePct - b.passRatePct)
    .slice(0, 4)
    .map((s) => ({ subjectEn: s.subjectEn, subjectBn: s.subjectBn, passRatePct: s.passRatePct }));

  // Class-wise breakdown
  const classNames = Array.from(new Set(masterAll.rows.map((r) => r.className))).sort();
  const classBreakdown = classNames.map((cn) => {
    const rows = masterAll.rows.filter((r) => r.className === cn);
    const passed = rows.filter((r) => r.passed).length;
    return {
      className: cn,
      total: rows.length,
      passed,
      failed: rows.length - passed,
      passRatePct: rows.length > 0 ? Math.round((passed / rows.length) * 100) : 0,
    };
  });

  // Grade distribution
  const gradeBuckets = ['A+', 'A', 'A-', 'B', 'C', 'D', 'F', 'Abs/F'];
  const gradeCounts = new Map<string, number>();
  for (const g of gradeBuckets) gradeCounts.set(g, 0);
  for (const r of masterAll.rows) {
    gradeCounts.set(r.letterGrade, (gradeCounts.get(r.letterGrade) ?? 0) + 1);
  }
  const gradeDistribution = gradeBuckets
    .map((grade) => {
      const count = gradeCounts.get(grade) ?? 0;
      const pct = masterAll.summary.totalExaminees > 0
        ? Math.round((count / masterAll.summary.totalExaminees) * 100)
        : 0;
      return { grade, count, pct };
    })
    .filter((g) => g.count > 0 || g.grade !== 'Abs/F');

  // Previous exam / YoY comparison
  let comparisonWithPrevious: ResultStatisticsReport['comparisonWithPrevious'] = {
    hasPrevious: false,
    previousPassRatePct: 0,
    passRateDelta: 0,
    previousAvgPct: 0,
    avgPctDelta: 0,
  };
  if (params.previousExam && params.previousExam.entries.length > 0) {
    const prevMaster = buildMasterResultSheet({
      exam: params.previousExam,
      entries: snapshotExamEntries(params.previousExam),
      students: params.students,
      gradingRules: params.gradingRules,
      showMeritList: false,
      classNameFilter: 'all',
    });
    comparisonWithPrevious = {
      hasPrevious: true,
      previousTitleBn: params.previousExam.titleBn,
      previousTitleEn: params.previousExam.titleEn,
      previousPassRatePct: prevMaster.summary.passRatePct,
      passRateDelta: masterAll.summary.passRatePct - prevMaster.summary.passRatePct,
      previousAvgPct: prevMaster.summary.averagePct,
      avgPctDelta: Number((masterAll.summary.averagePct - prevMaster.summary.averagePct).toFixed(1)),
    };
  }

  return {
    totalExaminees: masterAll.summary.totalExaminees,
    passedCount: masterAll.summary.passedCount,
    failedCount: masterAll.summary.failedCount,
    absentCount: masterAll.summary.absentCount,
    passRatePct: masterAll.summary.passRatePct,
    highestMarks,
    highestMarksStudent,
    highestGpa,
    highestGpaStudent,
    averagePct: masterAll.summary.averagePct,
    subjectStats,
    classBreakdown,
    gradeDistribution,
    weakSubjects,
    comparisonWithPrevious,
  };
}

/**
 * Generates Announcement Notice, In-App Notifications, and optional SMS text upon publication.
 */
export function buildResultAnnouncementPayloads(params: {
  school: SchoolRecord;
  exam: ExamRecord;
  publication: ResultPublicationRecord;
  settings: ResultPublicationSettings;
  actorName: string;
  baseUrl?: string;
}): {
  notice: NoticeItem;
  notifications: NotificationItem[];
  smsPreviewText?: string;
} {
  const pubDateLabel = (params.publication.publishedAt ?? new Date().toISOString()).slice(0, 10);
  const directLink = params.baseUrl
    ? `${params.baseUrl.replace(/\/+$/, '')}/?verifyResult=${encodeURIComponent(params.publication.currentVerificationId ?? '')}`
    : '';
  const isRepublish = params.publication.currentVersion > 1;
  const notice: NoticeItem = {
    id: `ntc-res-${params.exam.id}-v${params.publication.currentVersion}`,
    schoolId: params.school.id,
    titleBn: isRepublish
      ? `সংশোধিত ফলাফল পুনঃপ্রকাশিত (v${params.publication.currentVersion}): ${params.exam.titleBn}`
      : `ফলাফল প্রকাশিত: ${params.exam.titleBn}`,
    titleEn: isRepublish
      ? `Revised Results Re-Published (v${params.publication.currentVersion}): ${params.exam.titleEn}`
      : `Results Published: ${params.exam.titleEn}`,
    bodyBn: `${params.school.nameBn}-এর ${params.exam.className} শ্রেণির ${params.exam.titleBn} পরীক্ষার ফলাফল ${pubDateLabel} তারিখে প্রকাশিত হয়েছে। অভিভাবক ড্যাশবোর্ড থেকে নিজ সন্তানের ডিজিটাল মার্কশিট ও QR যাচাইকৃত সনদ দেখুন।${directLink ? `\nসরাসরি লিংক: ${directLink}` : ''}`,
    bodyEn: `${params.exam.titleEn} (${params.exam.className}) results for ${params.school.nameEn} have been published on ${pubDateLabel}. Guardians may view individual digital marksheets with QR verification from their dashboard.${directLink ? `\nDirect Link: ${directLink}` : ''}`,
    category: 'exam',
    audience: 'all',
    date: pubDateLabel,
    author: params.actorName,
    authorRole: 'school_admin',
    noticeType: 'school',
    status: 'Published',
    audienceGroup: 'all',
  };

  const roles: Role[] = ['school_admin', 'teacher', 'guardian'];
  const notifications: NotificationItem[] = roles.map((r) => ({
    id: `not-res-${params.exam.id}-v${params.publication.currentVersion}-${r}`,
    roleTarget: r,
    schoolId: params.school.id,
    category: 'exam_result',
    priority: 'important',
    type: 'success',
    read: false,
    time: 'এইমাত্র',
    dateLabel: pubDateLabel,
    createdAtIso: params.publication.publishedAt ?? new Date().toISOString(),
    targetTab: r === 'guardian' ? 'results' : r === 'teacher' ? 'assessment' : 'results',
    targetExamId: params.exam.id,
    titleBn: notice.titleBn,
    titleEn: notice.titleEn,
    messageBn: notice.bodyBn,
    messageEn: notice.bodyEn,
  }));

  const smsPreviewText = params.settings.smsNotificationEnabled
    ? `${params.school.nameBn}: ${params.exam.titleBn} (${params.exam.className}) ফলাফল প্রকাশিত হয়েছে। Ver ID: ${params.publication.currentVerificationId ?? ''}`
    : undefined;

  return { notice, notifications, smsPreviewText };
}

/**
 * Multi-child safe Parent Result View Model: strictly hides unpublished exams.
 */
export function computeParentChildResultBundle(params: {
  child: StudentRecord;
  exams: ExamRecord[];
  allStudents: StudentRecord[];
  publications: ResultPublicationRecord[];
  settingsBySchool: Record<string, ResultPublicationSettings>;
  gradingRules?: GradingRuleItem[];
  nowIso?: string;
}): ParentChildResultBundle {
  const schoolExams = params.exams.filter(
    (e) => !e.schoolId || e.schoolId === params.child.schoolId
  );
  const settings =
    params.settingsBySchool[params.child.schoolId] ??
    createDefaultResultPublicationSettings(params.child.schoolId);

  let hiddenUnpublishedCount = 0;
  const publishedExams: ParentChildResultBundle['publishedExams'] = [];

  for (const exam of schoolExams) {
    const pub = params.publications.find((p) => p.examId === exam.id && p.schoolId === params.child.schoolId);
    const hasChildEntry = exam.entries.some((e) => e.studentId === params.child.id);
    if (!hasChildEntry) continue;
    if (!isResultVisibleToGuardian(pub, exam, params.nowIso)) {
      hiddenUnpublishedCount += 1;
      continue;
    }
    const ms = buildStudentDigitalMarksheet({
      exam,
      student: params.child,
      allStudents: params.allStudents,
      publication: pub,
      settings,
      gradingRules: params.gradingRules,
    });
    if (!ms) continue;
    publishedExams.push({
      examId: exam.id,
      examTitleBn: ms.examTitleBn,
      examTitleEn: ms.examTitleEn,
      academicYear: ms.academicYear,
      publishedAt: ms.publishedAt,
      verificationId: ms.verificationId,
      versionNumber: ms.versionNumber,
      totalObtained: ms.totalObtained,
      totalFull: ms.totalFull,
      percentage: ms.percentage,
      gpa: ms.gpa,
      letterGrade: ms.letterGrade,
      passed: ms.passed,
      anyAbsent: ms.anyAbsent,
      position: ms.position,
      showMeritList: ms.showMeritList,
      subjects: ms.subjects,
    });
  }

  publishedExams.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const latestResult = publishedExams[0] ?? null;
  const previousResult = publishedExams[1] ?? null;
  const deltaFromPrevious =
    latestResult && previousResult
      ? {
          hasPrevious: true,
          percentageDelta: Number((latestResult.percentage - previousResult.percentage).toFixed(1)),
          gpaDelta: Number((latestResult.gpa - previousResult.gpa).toFixed(2)),
          totalDelta: latestResult.totalObtained - previousResult.totalObtained,
        }
      : { hasPrevious: false, percentageDelta: 0, gpaDelta: 0, totalDelta: 0 };

  return {
    childId: params.child.id,
    publishedExams,
    latestResult,
    previousResult,
    deltaFromPrevious,
    hiddenUnpublishedCount,
  };
}

// === Offline-Safe Local Draft Storage Helpers for Teachers ===

const MARKS_DRAFT_PREFIX = 'psms_marks_draft_v1::';

export function buildMarksDraftKey(
  schoolId: string,
  examId: string,
  className: string,
  subjectEn: string
): string {
  return `${MARKS_DRAFT_PREFIX}${schoolId}::${examId}::${className}::${subjectEn.trim().toLowerCase()}`;
}

export function saveLocalMarksDraft(record: MarksEntryDraftRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(record.key, JSON.stringify(record));
  } catch {
    // Graceful degradation on quota exceeded
  }
}

export function loadLocalMarksDraft(key: string): MarksEntryDraftRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as MarksEntryDraftRecord) : null;
  } catch {
    return null;
  }
}

export function removeLocalMarksDraft(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function listPendingMarksDraftSyncs(): MarksEntryDraftRecord[] {
  if (typeof window === 'undefined') return [];
  const list: MarksEntryDraftRecord[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(MARKS_DRAFT_PREFIX)) {
        const parsed = loadLocalMarksDraft(k);
        if (parsed && parsed.syncStatus === 'pending_sync') {
          list.push(parsed);
        }
      }
    }
  } catch {
    // ignore
  }
  return list;
}
