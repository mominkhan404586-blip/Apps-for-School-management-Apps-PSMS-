import type { FeeRecord, StudentRecord } from '../types';

export interface MonthlyFeeTrendPoint {
  monthKey: string;
  monthLabel: string;
  assessed: number;
  collected: number;
  pending: number;
  collectionRatePct: number;
  recordCount: number;
}

export interface FeeStatusBreakdownItem {
  key: 'paid' | 'partial' | 'pending';
  labelBn: string;
  labelEn: string;
  count: number;
  amount: number;
}

export interface DefaulterClassRow {
  className: string;
  assessed: number;
  collected: number;
  pending: number;
  defaulterCount: number;
  totalRecords: number;
  collectionRatePct: number;
}

export interface FeeAnalyticsSummary {
  totalAssessed: number;
  totalCollected: number;
  totalPending: number;
  collectionRatePct: number;
  paidRecordCount: number;
  partialRecordCount: number;
  unpaidRecordCount: number;
  defaulterStudentCount: number;
  monthlyTrends: MonthlyFeeTrendPoint[];
  statusBreakdown: FeeStatusBreakdownItem[];
  topDefaulterClasses: DefaulterClassRow[];
}

const MONTH_NAME_ORDER: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function resolveMonthSortOrder(rawMonth: string, paidDate: string): string {
  const trimmed = (rawMonth || '').trim();
  if (/^\d{4}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 7);
  }
  const lower = trimmed.toLowerCase();
  const yearMatch = trimmed.match(/(20\d{2})/);
  const fallbackYear =
    yearMatch?.[1] ||
    (paidDate && /^\d{4}/.test(paidDate) ? paidDate.slice(0, 4) : '9999');

  for (const [token, num] of Object.entries(MONTH_NAME_ORDER)) {
    if (lower.includes(token)) {
      return `${fallbackYear}-${String(num).padStart(2, '0')}`;
    }
  }
  if (paidDate && /^\d{4}-\d{2}/.test(paidDate)) {
    return paidDate.slice(0, 7);
  }
  return `${fallbackYear}-99-${trimmed.toLowerCase()}`;
}

export function buildFeeAnalyticsSummary(
  fees: FeeRecord[],
  students: Pick<StudentRecord, 'id' | 'className' | 'status'>[] = []
): FeeAnalyticsSummary {
  let totalAssessed = 0;
  let totalCollected = 0;
  let paidRecordCount = 0;
  let partialRecordCount = 0;
  let unpaidRecordCount = 0;

  let paidAmountSum = 0;
  let partialAmountSum = 0;
  let unpaidAmountSum = 0;

  const defaulterStudentIds = new Set<string>();
  const studentById = new Map(students.map((s) => [s.id, s]));

  const monthBuckets = new Map<
    string,
    {
      sortKey: string;
      monthLabel: string;
      assessed: number;
      collected: number;
      recordCount: number;
    }
  >();

  const classBuckets = new Map<
    string,
    {
      className: string;
      assessed: number;
      collected: number;
      pending: number;
      defaulterIds: Set<string>;
      totalRecords: number;
    }
  >();

  for (const fee of fees) {
    const assessed = Math.max(0, Number(fee.totalAmount) || 0);
    const collected = Math.min(assessed, Math.max(0, Number(fee.paidAmount) || 0));
    const due = Math.max(0, assessed - collected);

    totalAssessed += assessed;
    totalCollected += collected;

    if (due === 0 && assessed > 0) {
      paidRecordCount += 1;
      paidAmountSum += collected;
    } else if (collected > 0 && due > 0) {
      partialRecordCount += 1;
      partialAmountSum += assessed;
      if (fee.studentId) defaulterStudentIds.add(fee.studentId);
    } else {
      unpaidRecordCount += 1;
      unpaidAmountSum += assessed;
      if (fee.studentId) defaulterStudentIds.add(fee.studentId);
    }

    const rawMonthLabel = (fee.month || '').trim() || (fee.paidDate ? fee.paidDate.slice(0, 7) : 'Unspecified');
    const sortKey = resolveMonthSortOrder(rawMonthLabel, fee.paidDate);
    const mKey = rawMonthLabel.toLowerCase();
    const mBucket = monthBuckets.get(mKey) ?? {
      sortKey,
      monthLabel: rawMonthLabel,
      assessed: 0,
      collected: 0,
      recordCount: 0,
    };
    mBucket.assessed += assessed;
    mBucket.collected += collected;
    mBucket.recordCount += 1;
    monthBuckets.set(mKey, mBucket);

    const linkedStudent = studentById.get(fee.studentId);
    const className = (fee.className || linkedStudent?.className || 'Unassigned').trim();
    const cBucket = classBuckets.get(className) ?? {
      className,
      assessed: 0,
      collected: 0,
      pending: 0,
      defaulterIds: new Set<string>(),
      totalRecords: 0,
    };
    cBucket.assessed += assessed;
    cBucket.collected += collected;
    cBucket.pending += due;
    cBucket.totalRecords += 1;
    if (due > 0 && fee.studentId) {
      cBucket.defaulterIds.add(fee.studentId);
    }
    classBuckets.set(className, cBucket);
  }

  const totalPending = Math.max(0, totalAssessed - totalCollected);
  const collectionRatePct =
    totalAssessed > 0 ? Math.round((totalCollected / totalAssessed) * 100) : 0;

  const monthlyTrends: MonthlyFeeTrendPoint[] = Array.from(monthBuckets.values())
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
    .map((m) => {
      const pending = Math.max(0, m.assessed - m.collected);
      return {
        monthKey: m.sortKey,
        monthLabel: m.monthLabel,
        assessed: m.assessed,
        collected: m.collected,
        pending,
        collectionRatePct: m.assessed > 0 ? Math.round((m.collected / m.assessed) * 100) : 0,
        recordCount: m.recordCount,
      };
    });

  const statusBreakdown: FeeStatusBreakdownItem[] = [
    {
      key: 'paid',
      labelBn: 'পরিশোধিত',
      labelEn: 'Paid',
      count: paidRecordCount,
      amount: paidAmountSum,
    },
    {
      key: 'partial',
      labelBn: 'আংশিক পরিশোধ',
      labelEn: 'Partial',
      count: partialRecordCount,
      amount: partialAmountSum,
    },
    {
      key: 'pending',
      labelBn: 'বকেয়া',
      labelEn: 'Pending / Unpaid',
      count: unpaidRecordCount,
      amount: unpaidAmountSum,
    },
  ];

  const topDefaulterClasses: DefaulterClassRow[] = Array.from(classBuckets.values())
    .map((c) => ({
      className: c.className,
      assessed: c.assessed,
      collected: c.collected,
      pending: c.pending,
      defaulterCount: c.defaulterIds.size,
      totalRecords: c.totalRecords,
      collectionRatePct: c.assessed > 0 ? Math.round((c.collected / c.assessed) * 100) : 0,
    }))
    .sort((a, b) => {
      if (b.pending !== a.pending) return b.pending - a.pending;
      if (b.defaulterCount !== a.defaulterCount) return b.defaulterCount - a.defaulterCount;
      return a.className.localeCompare(b.className);
    });

  return {
    totalAssessed,
    totalCollected,
    totalPending,
    collectionRatePct,
    paidRecordCount,
    partialRecordCount,
    unpaidRecordCount,
    defaulterStudentCount: defaulterStudentIds.size,
    monthlyTrends,
    statusBreakdown,
    topDefaulterClasses,
  };
}
