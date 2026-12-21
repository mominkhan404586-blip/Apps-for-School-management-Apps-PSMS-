/**
 * Pure 1-Tap Rapid Class Roll-Call Engine (100% Spark-Free, zero external dependencies).
 * Saves Firestore write quota by committing ONLY newly recorded or changed attendance entries.
 */

import type { StudentAttendanceHistoryEntry, StudentRecord } from '../types';
import { normalizeScopeToken, normalizeSectionToken } from './studentScopeFilter';

export type QuickAttendanceStatus = 'present' | 'absent' | 'late';

export interface ClassSectionOption {
  key: string;
  className: string;
  section: string;
  count: number;
}

export interface RollCallSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  changed: number;
}

export function buildClassSectionKey(className: string, section?: string): string {
  return `${normalizeScopeToken(className)}__${normalizeSectionToken(section) || 'default'}`;
}

export function listActiveClassSectionOptions(
  students: readonly StudentRecord[],
  allowedClasses?: readonly string[]
): ClassSectionOption[] {
  const allowedSet =
    allowedClasses && allowedClasses.length > 0
      ? new Set(allowedClasses.map((c) => normalizeScopeToken(c)).filter(Boolean))
      : null;

  const grouped = new Map<string, ClassSectionOption>();
  for (const stu of students) {
    if (stu.status !== 'active') continue;
    const cls = (stu.className || '').trim();
    if (!cls) continue;
    if (allowedSet && !allowedSet.has(normalizeScopeToken(cls))) continue;
    const sec = (stu.section || '').trim();
    const key = buildClassSectionKey(cls, sec);
    const existing = grouped.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.set(key, {
        key,
        className: cls,
        section: sec || 'A',
        count: 1,
      });
    }
  }
  return Array.from(grouped.values()).sort((a, b) => {
    const clsCmp = a.className.localeCompare(b.className, undefined, { numeric: true });
    if (clsCmp !== 0) return clsCmp;
    return a.section.localeCompare(b.section);
  });
}

export function filterActiveStudentsForRollCall(
  students: readonly StudentRecord[],
  className: string,
  section?: string
): StudentRecord[] {
  const targetClass = normalizeScopeToken(className);
  const targetSection = normalizeSectionToken(section);
  return students
    .filter((stu) => {
      if (stu.status !== 'active') return false;
      if (normalizeScopeToken(stu.className) !== targetClass) return false;
      if (targetSection && targetSection !== 'all' && targetSection !== 'default') {
        const stuSec = normalizeSectionToken(stu.section);
        if (stuSec && stuSec !== targetSection) return false;
      }
      return true;
    })
    .sort((a, b) => (a.roll ?? 0) - (b.roll ?? 0));
}

export function findExistingAttendanceStatusForDate(
  attendanceHistory: readonly StudentAttendanceHistoryEntry[],
  studentId: string,
  dateIso: string
): QuickAttendanceStatus | undefined {
  const match = attendanceHistory.find(
    (entry) => entry.studentId === studentId && entry.dateIso === dateIso
  );
  if (!match) return undefined;
  if (match.status === 'present' || match.status === 'absent' || match.status === 'late') {
    return match.status;
  }
  return undefined;
}

export function buildInitialRollCallMap(
  roster: readonly StudentRecord[],
  attendanceHistory: readonly StudentAttendanceHistoryEntry[],
  dateIso: string
): Record<string, QuickAttendanceStatus> {
  const map: Record<string, QuickAttendanceStatus> = {};
  for (const stu of roster) {
    map[stu.id] = findExistingAttendanceStatusForDate(attendanceHistory, stu.id, dateIso) ?? 'present';
  }
  return map;
}

export function cycleQuickAttendanceStatus(current: QuickAttendanceStatus): QuickAttendanceStatus {
  if (current === 'present') return 'absent';
  if (current === 'absent') return 'late';
  return 'present';
}

export function setAllRollCallStatus(
  roster: readonly StudentRecord[],
  status: QuickAttendanceStatus
): Record<string, QuickAttendanceStatus> {
  const next: Record<string, QuickAttendanceStatus> = {};
  for (const stu of roster) {
    next[stu.id] = status;
  }
  return next;
}

export function computeRollCallUpdates(
  roster: readonly StudentRecord[],
  statusMap: Record<string, QuickAttendanceStatus>,
  attendanceHistory: readonly StudentAttendanceHistoryEntry[],
  dateIso: string,
  onlyChanged = true
): Array<{ student: StudentRecord; status: QuickAttendanceStatus }> {
  const updates: Array<{ student: StudentRecord; status: QuickAttendanceStatus }> = [];
  for (const stu of roster) {
    const desired = statusMap[stu.id] ?? 'present';
    if (onlyChanged) {
      const existing = findExistingAttendanceStatusForDate(attendanceHistory, stu.id, dateIso);
      if (existing === desired) continue;
    }
    updates.push({ student: stu, status: desired });
  }
  return updates;
}

export function summarizeRollCall(
  roster: readonly StudentRecord[],
  statusMap: Record<string, QuickAttendanceStatus>,
  attendanceHistory: readonly StudentAttendanceHistoryEntry[],
  dateIso: string
): RollCallSummary {
  let present = 0;
  let absent = 0;
  let late = 0;
  let changed = 0;
  for (const stu of roster) {
    const status = statusMap[stu.id] ?? 'present';
    if (status === 'absent') absent += 1;
    else if (status === 'late') late += 1;
    else present += 1;

    const existing = findExistingAttendanceStatusForDate(attendanceHistory, stu.id, dateIso);
    if (existing !== status) changed += 1;
  }
  return { total: roster.length, present, absent, late, changed };
}
