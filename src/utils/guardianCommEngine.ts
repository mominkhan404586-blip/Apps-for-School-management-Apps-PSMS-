/**
 * Pure Guardian Leave Request & Teacher-Guardian Message Engine (100% Spark-Free).
 * Bounds mirror `firebase-blueprint.json` and `firestore.rules` verbatim.
 */

import type { LeaveRequestItem, TeacherMessageItem } from '../types';

export const GUARDIAN_COMM_LIMITS = {
  idMax: 64,
  schoolIdMax: 64,
  studentIdMax: 64,
  studentNameMax: 120,
  reasonTypeMax: 80,
  dateRangeMax: 80,
  noteMax: 1000,
  senderNameMax: 120,
  messageTextMax: 1000,
  timeLabelMax: 64,
} as const;

export function sanitizeCommDocId(raw: string, prefix: string): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  if (!cleaned) {
    return `${prefix}-${Date.now()}`.slice(0, GUARDIAN_COMM_LIMITS.idMax);
  }
  return cleaned.slice(0, GUARDIAN_COMM_LIMITS.idMax);
}

function clampText(raw: unknown, max: number, fallback = ''): string {
  const val = String(raw ?? '').trim();
  if (!val) return fallback;
  return val.slice(0, max);
}

export interface FirestoreStudentLeavePayload {
  leaveId: string;
  schoolId: string;
  studentId: string;
  studentName: string;
  reasonType: string;
  dateRange: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  ownerUid: string;
}

export interface FirestoreGuardianMessagePayload {
  messageId: string;
  schoolId: string;
  studentId: string;
  sender: 'guardian' | 'teacher';
  senderName: string;
  text: string;
  time: string;
  ownerUid: string;
}

export function buildFirestoreLeaveRequestPayload(
  item: LeaveRequestItem,
  ownerUid: string,
  fallbackSchoolId = 'global'
): FirestoreStudentLeavePayload {
  const status: 'pending' | 'approved' | 'rejected' =
    item.status === 'approved' || item.status === 'rejected' ? item.status : 'pending';
  return {
    leaveId: sanitizeCommDocId(item.id, 'lv'),
    schoolId: sanitizeCommDocId(item.schoolId || fallbackSchoolId, 'global'),
    studentId: sanitizeCommDocId(item.studentId, 'stu'),
    studentName: clampText(item.studentName, GUARDIAN_COMM_LIMITS.studentNameMax, 'Student'),
    reasonType: clampText(item.reasonType, GUARDIAN_COMM_LIMITS.reasonTypeMax, 'Leave'),
    dateRange: clampText(item.dateRange, GUARDIAN_COMM_LIMITS.dateRangeMax, ''),
    note: clampText(item.note, GUARDIAN_COMM_LIMITS.noteMax, ''),
    status,
    ownerUid: sanitizeCommDocId(ownerUid, 'uid'),
  };
}

export function buildFirestoreGuardianMessagePayload(
  item: TeacherMessageItem,
  ownerUid: string,
  fallbackSchoolId = 'global'
): FirestoreGuardianMessagePayload {
  const sender: 'guardian' | 'teacher' = item.sender === 'teacher' ? 'teacher' : 'guardian';
  return {
    messageId: sanitizeCommDocId(item.id, 'msg'),
    schoolId: sanitizeCommDocId(item.schoolId || fallbackSchoolId, 'global'),
    studentId: sanitizeCommDocId(item.studentId, 'stu'),
    sender,
    senderName: clampText(item.senderName, GUARDIAN_COMM_LIMITS.senderNameMax, sender === 'teacher' ? 'Teacher' : 'Parent'),
    text: clampText(item.text, GUARDIAN_COMM_LIMITS.messageTextMax, ''),
    time: clampText(item.time, GUARDIAN_COMM_LIMITS.timeLabelMax, 'এইমাত্র'),
    ownerUid: sanitizeCommDocId(ownerUid, 'uid'),
  };
}

export function mapFirestoreLeaveToItem(raw: Record<string, unknown>): LeaveRequestItem | null {
  const id = String(raw.leaveId || raw.id || '').trim();
  const studentId = String(raw.studentId || '').trim();
  if (!id || !studentId) return null;
  const status: 'pending' | 'approved' | 'rejected' =
    raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
  return {
    id,
    schoolId: typeof raw.schoolId === 'string' ? raw.schoolId : undefined,
    studentId,
    studentName: String(raw.studentName || 'Student'),
    reasonType: String(raw.reasonType || 'Leave'),
    dateRange: String(raw.dateRange || ''),
    note: String(raw.note || ''),
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function mapFirestoreMessageToItem(raw: Record<string, unknown>): TeacherMessageItem | null {
  const id = String(raw.messageId || raw.id || '').trim();
  const studentId = String(raw.studentId || '').trim();
  const text = String(raw.text || '').trim();
  if (!id || !studentId || !text) return null;
  return {
    id,
    schoolId: typeof raw.schoolId === 'string' ? raw.schoolId : undefined,
    studentId,
    sender: raw.sender === 'teacher' ? 'teacher' : 'guardian',
    senderName: String(raw.senderName || (raw.sender === 'teacher' ? 'Teacher' : 'Parent')),
    text,
    time: String(raw.time || ''),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : undefined,
  };
}

export function mergeLeaveRequestsById(
  local: LeaveRequestItem[],
  remote: LeaveRequestItem[]
): LeaveRequestItem[] {
  const map = new Map<string, LeaveRequestItem>();
  for (const item of local) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of remote) {
    if (item?.id) map.set(item.id, { ...map.get(item.id), ...item });
  }
  return Array.from(map.values()).sort((a, b) => b.id.localeCompare(a.id));
}

export function mergeGuardianMessagesById(
  local: TeacherMessageItem[],
  remote: TeacherMessageItem[]
): TeacherMessageItem[] {
  const map = new Map<string, TeacherMessageItem>();
  for (const item of local) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of remote) {
    if (item?.id) map.set(item.id, { ...map.get(item.id), ...item });
  }
  // Chronological ascending order for chat thread readability.
  return Array.from(map.values()).sort((a, b) => a.id.localeCompare(b.id));
}

export interface GuardianMessageThread {
  studentId: string;
  studentNameBn: string;
  studentNameEn: string;
  className: string;
  roll?: number;
  messages: TeacherMessageItem[];
  lastMessage: TeacherMessageItem;
}

export function filterLeavesForSchool(
  leaves: LeaveRequestItem[],
  schoolId: string | undefined,
  allowedStudentIds?: ReadonlySet<string>
): LeaveRequestItem[] {
  return leaves
    .filter((lv) => {
      if (schoolId && lv.schoolId && lv.schoolId !== schoolId) return false;
      if (allowedStudentIds && !allowedStudentIds.has(lv.studentId)) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return b.id.localeCompare(a.id);
    });
}

export function countPendingLeaves(leaves: LeaveRequestItem[]): number {
  return leaves.reduce((acc, lv) => (lv.status === 'pending' ? acc + 1 : acc), 0);
}

export function groupMessageThreadsByStudent(
  messages: TeacherMessageItem[],
  students: Array<{ id: string; nameBn: string; nameEn: string; className: string; roll?: number; schoolId?: string }>,
  schoolId?: string
): GuardianMessageThread[] {
  const stuMap = new Map(students.map((s) => [s.id, s]));
  const grouped = new Map<string, TeacherMessageItem[]>();

  for (const msg of messages) {
    if (!msg?.studentId) continue;
    if (schoolId && msg.schoolId && msg.schoolId !== schoolId) continue;
    if (!stuMap.has(msg.studentId) && schoolId && msg.schoolId !== schoolId) continue;
    const list = grouped.get(msg.studentId) ?? [];
    list.push(msg);
    grouped.set(msg.studentId, list);
  }

  const threads: GuardianMessageThread[] = [];
  for (const [studentId, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) => a.id.localeCompare(b.id));
    const stu = stuMap.get(studentId);
    threads.push({
      studentId,
      studentNameBn: stu?.nameBn || studentId,
      studentNameEn: stu?.nameEn || stu?.nameBn || studentId,
      className: stu?.className || '',
      roll: stu?.roll,
      messages: sorted,
      lastMessage: sorted[sorted.length - 1],
    });
  }

  return threads.sort((a, b) => b.lastMessage.id.localeCompare(a.lastMessage.id));
}

