import { KioskScanEvent, StudentAttendanceHistoryEntry } from '../types';

export interface AttendanceTrendDayBucket {
  dateIso: string;
  shortLabel: string;
  present: number;
  late: number;
  absent: number;
  total: number;
  attendanceRatePct: number;
}

export interface AttendanceTrendsSummary {
  days: AttendanceTrendDayBucket[];
  hasAnyRecords: boolean;
  totalRecordedMarks: number;
  averageRatePct: number;
  activeDaysCount: number;
}

const MONTH_SHORT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortLabel(dateIso: string): string {
  const parts = dateIso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return dateIso;
  const monthIdx = parts[1] - 1;
  return `${MONTH_SHORT_EN[monthIdx] ?? parts[1]} ${String(parts[2]).padStart(2, '0')}`;
}

function addDaysIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function computeLast30DaysAttendanceTrends(input: {
  attendanceHistory: StudentAttendanceHistoryEntry[];
  kioskScans: KioskScanEvent[];
  schoolId: string;
  totalActiveStudents?: number;
  referenceDateIso?: string;
}): AttendanceTrendsSummary {
  const endDateIso =
    input.referenceDateIso && /^\d{4}-\d{2}-\d{2}$/.test(input.referenceDateIso)
      ? input.referenceDateIso
      : new Date().toISOString().slice(0, 10);

  const dayList: string[] = [];
  for (let offset = -29; offset <= 0; offset += 1) {
    dayList.push(addDaysIso(endDateIso, offset));
  }
  const daySet = new Set(dayList);

  // Deduplicate per date + studentId with attendanceHistory taking precedence over kioskScans
  const dayStudentStatusMap = new Map<string, Map<string, 'present' | 'late' | 'absent'>>();

  for (const entry of input.attendanceHistory) {
    if (entry.schoolId !== input.schoolId) continue;
    if (!daySet.has(entry.dateIso)) continue;
    if (!dayStudentStatusMap.has(entry.dateIso)) {
      dayStudentStatusMap.set(entry.dateIso, new Map());
    }
    dayStudentStatusMap.get(entry.dateIso)!.set(entry.studentId, entry.status);
  }

  for (const scan of input.kioskScans) {
    if (scan.type !== 'entry') continue;
    if (scan.schoolId && scan.schoolId !== input.schoolId) continue;
    const scanDate = scan.dateIso ?? endDateIso;
    if (!daySet.has(scanDate)) continue;
    if (!dayStudentStatusMap.has(scanDate)) {
      dayStudentStatusMap.set(scanDate, new Map());
    }
    const perDay = dayStudentStatusMap.get(scanDate)!;
    if (!perDay.has(scan.studentId)) {
      perDay.set(scan.studentId, scan.attendanceState);
    }
  }

  let totalRecordedMarks = 0;
  let activeDaysCount = 0;
  let rateSum = 0;

  const days: AttendanceTrendDayBucket[] = dayList.map((dateIso) => {
    const perDay = dayStudentStatusMap.get(dateIso);
    let present = 0;
    let late = 0;
    let absent = 0;
    if (perDay) {
      for (const status of perDay.values()) {
        if (status === 'present') present += 1;
        else if (status === 'late') late += 1;
        else if (status === 'absent') absent += 1;
      }
    }
    const total = present + late + absent;
    totalRecordedMarks += total;
    const attendanceRatePct =
      total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 0;
    if (total > 0) {
      activeDaysCount += 1;
      rateSum += attendanceRatePct;
    }
    return {
      dateIso,
      shortLabel: formatShortLabel(dateIso),
      present,
      late,
      absent,
      total,
      attendanceRatePct,
    };
  });

  return {
    days,
    hasAnyRecords: totalRecordedMarks > 0,
    totalRecordedMarks,
    activeDaysCount,
    averageRatePct: activeDaysCount > 0 ? Math.round((rateSum / activeDaysCount) * 10) / 10 : 0,
  };
}
