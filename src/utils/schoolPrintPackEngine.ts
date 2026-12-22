import type {
  ExamRecord,
  ExamRoutineRecord,
  ExamRoutineSlot,
  FeeRecord,
  Language,
  StudentRecord,
} from '../types';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function withBom(csvBody: string): string {
  return `\uFEFF${csvBody}`;
}

function compareStudentsByClassSectionRoll(a: StudentRecord, b: StudentRecord): number {
  if (a.className !== b.className) return (a.className || '').localeCompare(b.className || '');
  if (a.section !== b.section) return (a.section || '').localeCompare(b.section || '');
  return (a.roll || 0) - (b.roll || 0);
}

// ---------------------------------------------------------------------------
// #11: Batch Exam Admit Cards
// ---------------------------------------------------------------------------

export interface AdmitCardRoutineItem {
  examDate: string;
  startTime: string;
  subjectBn: string;
  subjectEn: string;
  room: string;
}

export interface AdmitCardEntry {
  student: StudentRecord;
  examTitleBn: string;
  examTitleEn: string;
  dateRange: string;
  academicYear: string;
  routineItems: AdmitCardRoutineItem[];
}

export function buildAdmitCardEntries(input: {
  students: StudentRecord[];
  exam: ExamRecord;
  examRoutines?: ExamRoutineRecord[];
  schoolId: string;
  classFilter?: string;
  sectionFilter?: string;
}): AdmitCardEntry[] {
  const classTarget = (input.classFilter ?? input.exam.className ?? 'all').trim();
  const sectionTarget = (input.sectionFilter ?? 'all').trim();
  const routines = input.examRoutines ?? [];

  const EXCLUDED_ADMIT_STATUSES = new Set([
    'deactivated',
    'archived',
    'withdrawn',
    'rejected',
    'suspended',
  ]);
  const scopedStudents = input.students
    .filter((s) => s.schoolId === input.schoolId)
    .filter((s) => !EXCLUDED_ADMIT_STATUSES.has(s.status))
    .filter((s) => !classTarget || classTarget === 'all' || s.className === classTarget)
    .filter((s) => !sectionTarget || sectionTarget === 'all' || s.section === sectionTarget)
    .sort(compareStudentsByClassSectionRoll);

  // Match routine slots strictly within the same school, preferring exact examId match then class match.
  const matchingRoutine =
    routines.find(
      (r) =>
        r.schoolId === input.schoolId &&
        r.examId === input.exam.id &&
        (classTarget === 'all' || !classTarget || r.className === classTarget)
    ) ??
    routines.find(
      (r) =>
        r.schoolId === input.schoolId &&
        r.examId === input.exam.id
    ) ??
    routines.find(
      (r) =>
        r.schoolId === input.schoolId &&
        Boolean(input.exam.className) &&
        r.className === input.exam.className
    );

  const slots: ExamRoutineSlot[] = matchingRoutine?.slots ? [...matchingRoutine.slots] : [];
  slots.sort((a, b) => {
    const dateCmp = (a.examDate || '').localeCompare(b.examDate || '');
    if (dateCmp !== 0) return dateCmp;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  const routineItems: AdmitCardRoutineItem[] = slots.map((slot) => ({
    examDate: slot.examDate || '',
    startTime: slot.startTime || '',
    subjectBn: slot.subjectBn || slot.subjectEn || '',
    subjectEn: slot.subjectEn || slot.subjectBn || '',
    room: slot.room || '',
  }));

  const academicYear = input.exam.academicYear || matchingRoutine?.academicYear || '';

  return scopedStudents.map((student) => ({
    student,
    examTitleBn: input.exam.titleBn || input.exam.titleEn,
    examTitleEn: input.exam.titleEn || input.exam.titleBn,
    dateRange: input.exam.dateRange || '',
    academicYear,
    routineItems,
  }));
}

// ---------------------------------------------------------------------------
// #12: Printable Student Roster & Emergency Contact List
// ---------------------------------------------------------------------------

export interface StudentRosterRow {
  studentId: string;
  permanentId: string;
  roll: number;
  nameBn: string;
  nameEn: string;
  className: string;
  section: string;
  gender: string;
  fatherName: string;
  motherName: string;
  guardianMobile: string;
  emergencyContact: string;
  bloodGroup: string;
  status: string;
}

export function buildStudentRosterRows(input: {
  students: StudentRecord[];
  schoolId: string;
  classFilter?: string;
  sectionFilter?: string;
  statusFilter?: string;
}): StudentRosterRow[] {
  const classTarget = (input.classFilter ?? 'all').trim();
  const sectionTarget = (input.sectionFilter ?? 'all').trim();
  const statusTarget = (input.statusFilter ?? 'all').trim().toLowerCase();

  return input.students
    .filter((s) => s.schoolId === input.schoolId)
    .filter((s) => !classTarget || classTarget === 'all' || s.className === classTarget)
    .filter((s) => !sectionTarget || sectionTarget === 'all' || s.section === sectionTarget)
    .filter((s) => !statusTarget || statusTarget === 'all' || String(s.status || '').toLowerCase() === statusTarget)
    .sort(compareStudentsByClassSectionRoll)
    .map((s) => ({
      studentId: s.id,
      permanentId: s.permanentId || '',
      roll: s.roll || 0,
      nameBn: s.nameBn || s.nameEn || '',
      nameEn: s.nameEn || s.nameBn || '',
      className: s.className || '',
      section: s.section || '',
      gender: s.gender || '',
      fatherName: s.fatherName || '',
      motherName: s.motherName || '',
      guardianMobile: s.guardianMobile || '',
      emergencyContact: s.emergencyContact || s.guardianMobile || '',
      bloodGroup: s.bloodGroup || '',
      status: s.status || 'active',
    }));
}

export function studentRosterToCsv(rows: StudentRosterRow[], lang: Language): string {
  const headers =
    lang === 'bn'
      ? [
          'রোল',
          'স্থায়ী আইডি',
          'শিক্ষার্থীর নাম',
          'শ্রেণি',
          'শাখা',
          'লিঙ্গ',
          'পিতার নাম',
          'মাতার নাম',
          'অভিভাবকের মোবাইল',
          'জরুরি যোগাযোগ',
          'রক্তের গ্রুপ',
          'অবস্থা',
        ]
      : [
          'Roll',
          'Permanent ID',
          'Student Name',
          'Class',
          'Section',
          'Gender',
          'Father Name',
          'Mother Name',
          'Guardian Mobile',
          'Emergency Contact',
          'Blood Group',
          'Status',
        ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.roll,
        r.permanentId,
        lang === 'bn' ? r.nameBn : r.nameEn,
        r.className,
        r.section,
        r.gender,
        r.fatherName,
        r.motherName,
        r.guardianMobile,
        r.emergencyContact,
        r.bloodGroup,
        r.status,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return withBom(lines.join('\r\n'));
}

// ---------------------------------------------------------------------------
// #13: Student-wise Pending Fee Defaulter Sheet
// ---------------------------------------------------------------------------

export interface DueFeeDefaulterRow {
  studentId: string;
  studentName: string;
  className: string;
  section: string;
  roll: number;
  guardianMobile: string;
  totalAssessed: number;
  totalPaid: number;
  totalDue: number;
  dueReceiptsCount: number;
  months: string[];
  categories: string[];
}

export function buildDueFeeDefaulterRows(input: {
  fees: FeeRecord[];
  students: StudentRecord[];
  schoolId: string;
  classFilter?: string;
  monthFilter?: string;
}): DueFeeDefaulterRow[] {
  const classTarget = (input.classFilter ?? 'all').trim();
  const monthTarget = (input.monthFilter ?? 'all').trim();

  const studentMap = new Map<string, StudentRecord>();
  for (const s of input.students) {
    if (s.schoolId === input.schoolId) {
      studentMap.set(s.id, s);
    }
  }

  const grouped = new Map<
    string,
    {
      studentId: string;
      studentName: string;
      className: string;
      section: string;
      roll: number;
      guardianMobile: string;
      totalAssessed: number;
      totalPaid: number;
      totalDue: number;
      dueReceiptsCount: number;
      monthSet: Set<string>;
      catSet: Set<string>;
    }
  >();

  for (const fee of input.fees) {
    if (fee.schoolId && fee.schoolId !== input.schoolId) continue;
    const stu = studentMap.get(fee.studentId);
    // Skip records belonging to another school's student if fee.schoolId is missing
    if (!fee.schoolId && !stu) continue;
    const effectiveClass = stu?.className || fee.className || '';
    if (classTarget && classTarget !== 'all' && effectiveClass !== classTarget) continue;
    if (monthTarget && monthTarget !== 'all' && fee.month !== monthTarget) continue;

    const assessed = Math.max(0, Number(fee.totalAmount) || 0);
    const paid = Math.max(0, Number(fee.paidAmount) || 0);
    const due = Math.max(0, assessed - paid);
    if (due <= 0) continue;

    let bucket = grouped.get(fee.studentId);
    if (!bucket) {
      bucket = {
        studentId: fee.studentId,
        studentName: stu ? stu.nameBn || stu.nameEn || fee.studentName : fee.studentName,
        className: effectiveClass,
        section: stu?.section || '',
        roll: stu?.roll || 0,
        guardianMobile: stu?.guardianMobile || stu?.emergencyContact || '',
        totalAssessed: 0,
        totalPaid: 0,
        totalDue: 0,
        dueReceiptsCount: 0,
        monthSet: new Set<string>(),
        catSet: new Set<string>(),
      };
      grouped.set(fee.studentId, bucket);
    }

    bucket.totalAssessed += assessed;
    bucket.totalPaid += paid;
    bucket.totalDue += due;
    bucket.dueReceiptsCount += 1;
    if (fee.month) bucket.monthSet.add(fee.month);
    const cat = fee.categoryBn || fee.categoryEn;
    if (cat) bucket.catSet.add(cat);
  }

  return Array.from(grouped.values())
    .map((b) => ({
      studentId: b.studentId,
      studentName: b.studentName,
      className: b.className,
      section: b.section,
      roll: b.roll,
      guardianMobile: b.guardianMobile,
      totalAssessed: b.totalAssessed,
      totalPaid: b.totalPaid,
      totalDue: b.totalDue,
      dueReceiptsCount: b.dueReceiptsCount,
      months: Array.from(b.monthSet).sort(),
      categories: Array.from(b.catSet),
    }))
    .sort((a, b) => {
      if (b.totalDue !== a.totalDue) return b.totalDue - a.totalDue;
      return (a.className || '').localeCompare(b.className || '') || a.roll - b.roll;
    });
}

export function dueFeeDefaultersToCsv(rows: DueFeeDefaulterRow[], lang: Language): string {
  const headers =
    lang === 'bn'
      ? [
          'রোল',
          'শিক্ষার্থীর নাম',
          'শ্রেণি',
          'শাখা',
          'অভিভাবকের মোবাইল',
          'বকেয়া মাস',
          'বকেয়া রসিদ সংখ্যা',
          'মোট ধার্য (৳)',
          'পরিশোধিত (৳)',
          'মোট বকেয়া (৳)',
        ]
      : [
          'Roll',
          'Student Name',
          'Class',
          'Section',
          'Guardian Mobile',
          'Due Months',
          'Unpaid Receipts',
          'Assessed (BDT)',
          'Paid (BDT)',
          'Total Due (BDT)',
        ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.roll,
        r.studentName,
        r.className,
        r.section,
        r.guardianMobile,
        r.months.join('; '),
        r.dueReceiptsCount,
        r.totalAssessed,
        r.totalPaid,
        r.totalDue,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return withBom(lines.join('\r\n'));
}
