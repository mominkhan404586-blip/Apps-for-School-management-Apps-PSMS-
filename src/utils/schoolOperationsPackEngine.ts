import type { Language, StudentRecord, TeacherAttendanceLog, TeacherRecord } from '../types';

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function withBom(csv: string): string {
  return `\uFEFF${csv}`;
}

// ---------------------------------------------------------------------------
// #7: Monthly School Expenses & Income vs Expense Report
// ---------------------------------------------------------------------------

export type SchoolExpenseCategory =
  | 'salary'
  | 'utility'
  | 'maintenance'
  | 'stationery'
  | 'exam'
  | 'event'
  | 'other';

export interface SchoolExpenseRecord {
  id: string;
  schoolId: string;
  date: string; // YYYY-MM-DD
  month: string; // YYYY-MM
  category: SchoolExpenseCategory;
  title: string;
  amount: number;
  voucherNo: string;
  paidTo?: string;
  note?: string;
  createdAtIso: string;
}

export interface IncomeVsExpenseSummary {
  month: string;
  totalIncome: number;
  totalWaivers: number;
  totalExpense: number;
  netBalance: number;
  byCategory: Record<SchoolExpenseCategory, number>;
}

const ALL_EXPENSE_CATEGORIES: SchoolExpenseCategory[] = [
  'salary',
  'utility',
  'maintenance',
  'stationery',
  'exam',
  'event',
  'other',
];

export const EXPENSE_CATEGORY_LABELS: Record<SchoolExpenseCategory, { bn: string; en: string }> = {
  salary: { bn: 'বেতন ও ভাতা', en: 'Salary & Allowance' },
  utility: { bn: 'বিদ্যুৎ/পানি/ইন্টারনেট', en: 'Utilities & Internet' },
  maintenance: { bn: 'মেরামত ও রক্ষণাবেক্ষণ', en: 'Maintenance & Repair' },
  stationery: { bn: 'স্টেশনারি ও কাগজপত্র', en: 'Stationery & Supplies' },
  exam: { bn: 'পরীক্ষা পরিচালনা', en: 'Exam Expenses' },
  event: { bn: 'অনুষ্ঠান ও ক্রীড়া', en: 'Events & Sports' },
  other: { bn: 'অন্যান্য খরচ', en: 'Other' },
};

// ---------------------------------------------------------------------------
// #8: Fee Waiver / Discount Management
// ---------------------------------------------------------------------------

export interface FeeWaiverRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  className: string;
  month: string; // YYYY-MM
  reason: string;
  amount: number;
  approvedBy: string;
  createdAtIso: string;
}

export function buildIncomeVsExpenseSummary(input: {
  schoolId: string;
  monthFilter?: string;
  collectedFees: Array<{ schoolId?: string; month: string; paidAmount: number }>;
  expenses: SchoolExpenseRecord[];
  waivers: FeeWaiverRecord[];
}): IncomeVsExpenseSummary {
  const monthTarget = (input.monthFilter ?? 'all').trim();
  const matchesMonth = (m: string) => !monthTarget || monthTarget === 'all' || m === monthTarget;

  const totalIncome = input.collectedFees
    .filter((f) => (!f.schoolId || f.schoolId === input.schoolId) && matchesMonth(f.month))
    .reduce((sum, f) => sum + Math.max(0, Number(f.paidAmount) || 0), 0);

  const totalWaivers = input.waivers
    .filter((w) => w.schoolId === input.schoolId && matchesMonth(w.month))
    .reduce((sum, w) => sum + Math.max(0, Number(w.amount) || 0), 0);

  const byCategory: Record<SchoolExpenseCategory, number> = {
    salary: 0,
    utility: 0,
    maintenance: 0,
    stationery: 0,
    exam: 0,
    event: 0,
    other: 0,
  };

  let totalExpense = 0;
  for (const exp of input.expenses) {
    if (exp.schoolId !== input.schoolId || !matchesMonth(exp.month)) continue;
    const amt = Math.max(0, Number(exp.amount) || 0);
    totalExpense += amt;
    const cat = ALL_EXPENSE_CATEGORIES.includes(exp.category) ? exp.category : 'other';
    byCategory[cat] += amt;
  }

  return {
    month: monthTarget || 'all',
    totalIncome,
    totalWaivers,
    totalExpense,
    netBalance: totalIncome - totalExpense,
    byCategory,
  };
}

export function schoolExpensesToCsv(expenses: SchoolExpenseRecord[], lang: Language): string {
  const headers =
    lang === 'bn'
      ? ['তারিখ', 'ভাউচার নং', 'খাত', 'বিবরণ', 'প্রাপক', 'পরিমাণ (৳)', 'মন্তব্য']
      : ['Date', 'Voucher No', 'Category', 'Title', 'Paid To', 'Amount (BDT)', 'Note'];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const e of expenses) {
    lines.push(
      [
        e.date,
        e.voucherNo,
        EXPENSE_CATEGORY_LABELS[e.category]?.[lang] ?? e.category,
        e.title,
        e.paidTo || '',
        e.amount,
        e.note || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return withBom(lines.join('\r\n'));
}

export function feeWaiversToCsv(waivers: FeeWaiverRecord[], lang: Language): string {
  const headers =
    lang === 'bn'
      ? ['মাস', 'শিক্ষার্থীর নাম', 'শ্রেণি', 'কারণ', 'মওকুফ (৳)', 'অনুমোদনকারী']
      : ['Month', 'Student Name', 'Class', 'Reason', 'Waiver (BDT)', 'Approved By'];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const w of waivers) {
    lines.push(
      [w.month, w.studentName, w.className, w.reason, w.amount, w.approvedBy]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return withBom(lines.join('\r\n'));
}

// ---------------------------------------------------------------------------
// #9: Teacher Monthly Attendance Matrix
// ---------------------------------------------------------------------------

export type TeacherDailyCode = 'P' | 'L' | 'LV' | 'A' | '';

export interface TeacherMonthlyAttendanceRow {
  teacherId: string;
  teacherCode: string;
  nameBn: string;
  nameEn: string;
  designation: string;
  days: Record<number, TeacherDailyCode>;
  presentCount: number;
  lateCount: number;
  leaveCount: number;
  absentCount: number;
  ratePct: number;
}

export interface TeacherMonthlyAttendanceMatrix {
  schoolId: string;
  year: number;
  month: number;
  daysInMonth: number;
  dayNumbers: number[];
  rows: TeacherMonthlyAttendanceRow[];
}

export function buildTeacherMonthlyAttendanceMatrix(input: {
  schoolId: string;
  teachers: TeacherRecord[];
  logs: TeacherAttendanceLog[];
  overrides?: Record<string, TeacherDailyCode>; // key = `${teacherId}:${YYYY-MM-DD}`
  year: number;
  month: number;
}): TeacherMonthlyAttendanceMatrix {
  const safeYear = Math.trunc(input.year);
  const safeMonth = Math.max(1, Math.min(12, Math.trunc(input.month)));
  const daysInMonth = new Date(Date.UTC(safeYear, safeMonth, 0)).getUTCDate();
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const monthPrefix = `${String(safeYear).padStart(4, '0')}-${String(safeMonth).padStart(2, '0')}-`;

  const scopedTeachers = input.teachers
    .filter((t) => t.schoolId === input.schoolId)
    .sort((a, b) => (a.teacherCode || a.nameEn || '').localeCompare(b.teacherCode || b.nameEn || ''));

  const logIndex = new Map<string, TeacherDailyCode>();
  for (const log of input.logs) {
    const dateIso = String(log.date || '').slice(0, 10);
    if (!dateIso.startsWith(monthPrefix)) continue;
    const code: TeacherDailyCode =
      log.status === 'present'
        ? 'P'
        : log.status === 'late'
          ? 'L'
          : log.status === 'leave'
            ? 'LV'
            : '';
    if (code) {
      logIndex.set(`${log.teacherId}:${dateIso}`, code);
    }
  }

  const overrides = input.overrides ?? {};

  const rows: TeacherMonthlyAttendanceRow[] = scopedTeachers.map((t) => {
    const days: Record<number, TeacherDailyCode> = {};
    let presentCount = 0;
    let lateCount = 0;
    let leaveCount = 0;
    let absentCount = 0;

    for (const d of dayNumbers) {
      const dateIso = `${monthPrefix}${String(d).padStart(2, '0')}`;
      const key = `${t.id}:${dateIso}`;
      const code = key in overrides ? overrides[key] : logIndex.get(key) ?? '';
      days[d] = code;
      if (code === 'P') presentCount += 1;
      else if (code === 'L') lateCount += 1;
      else if (code === 'LV') leaveCount += 1;
      else if (code === 'A') absentCount += 1;
    }

    const tracked = presentCount + lateCount + leaveCount + absentCount;
    const ratePct = tracked > 0 ? Math.round(((presentCount + lateCount) / tracked) * 100) : 0;

    return {
      teacherId: t.id,
      teacherCode: t.teacherCode || '',
      nameBn: t.nameBn || t.nameEn || '',
      nameEn: t.nameEn || t.nameBn || '',
      designation: t.designation || '',
      days,
      presentCount,
      lateCount,
      leaveCount,
      absentCount,
      ratePct,
    };
  });

  return {
    schoolId: input.schoolId,
    year: safeYear,
    month: safeMonth,
    daysInMonth,
    dayNumbers,
    rows,
  };
}

export function teacherAttendanceMatrixToCsv(
  matrix: TeacherMonthlyAttendanceMatrix,
  lang: Language
): string {
  const headers = [
    lang === 'bn' ? 'কোড' : 'Code',
    lang === 'bn' ? 'শিক্ষকের নাম' : 'Teacher Name',
    lang === 'bn' ? 'পদবি' : 'Designation',
    ...matrix.dayNumbers.map((d) => String(d)),
    'P',
    'L',
    'LV',
    'A',
    lang === 'bn' ? 'হার (%)' : 'Rate (%)',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of matrix.rows) {
    lines.push(
      [
        r.teacherCode,
        lang === 'bn' ? r.nameBn : r.nameEn,
        r.designation,
        ...matrix.dayNumbers.map((d) => r.days[d] || ''),
        r.presentCount,
        r.lateCount,
        r.leaveCount,
        r.absentCount,
        r.ratePct,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return withBom(lines.join('\r\n'));
}

// ---------------------------------------------------------------------------
// #10: Exam Seat Plan Generator
// ---------------------------------------------------------------------------

export interface SeatPlanRoom {
  roomLabel: string;
  students: StudentRecord[];
  startRoll: number | null;
  endRoll: number | null;
}

const EXCLUDED_SEAT_STATUSES = new Set([
  'deactivated',
  'archived',
  'withdrawn',
  'rejected',
  'suspended',
]);

export function buildExamSeatPlanRooms(input: {
  students: StudentRecord[];
  schoolId: string;
  classFilter?: string;
  sectionFilter?: string;
  roomLabels: string[];
  seatsPerRoom: number;
}): SeatPlanRoom[] {
  const classTarget = (input.classFilter ?? 'all').trim();
  const sectionTarget = (input.sectionFilter ?? 'all').trim();
  const safeCap = Math.max(1, Math.min(200, Math.trunc(input.seatsPerRoom || 30)));
  const cleanRooms = input.roomLabels.map((r) => r.trim()).filter(Boolean);

  const eligible = input.students
    .filter((s) => s.schoolId === input.schoolId)
    .filter((s) => !EXCLUDED_SEAT_STATUSES.has(s.status))
    .filter((s) => !classTarget || classTarget === 'all' || s.className === classTarget)
    .filter((s) => !sectionTarget || sectionTarget === 'all' || s.section === sectionTarget)
    .sort((a, b) => {
      if (a.className !== b.className) return (a.className || '').localeCompare(b.className || '');
      if (a.section !== b.section) return (a.section || '').localeCompare(b.section || '');
      return (a.roll || 0) - (b.roll || 0);
    });

  if (eligible.length === 0) return [];

  const rooms: SeatPlanRoom[] = [];
  for (let i = 0; i < eligible.length; i += safeCap) {
    const chunk = eligible.slice(i, i + safeCap);
    const roomIndex = rooms.length;
    const roomLabel = cleanRooms[roomIndex] || `Room ${101 + roomIndex}`;
    rooms.push({
      roomLabel,
      students: chunk,
      startRoll: chunk[0]?.roll ?? null,
      endRoll: chunk[chunk.length - 1]?.roll ?? null,
    });
  }
  return rooms;
}
