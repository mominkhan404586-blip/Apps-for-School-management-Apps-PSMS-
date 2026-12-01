import type { FeeRecord, Language, Role, StudentRecord, TeacherRecord } from '../types';

export type SmsGatewayProvider = 'twilio' | 'bd_sms_gateway' | 'preview_sandbox';
export type BulkSmsCategory = 'absence_alert' | 'emergency_notice' | 'general_notice';
export type BulkSmsAudienceFilter =
  | 'all_guardians'
  | 'absent_guardians'
  | 'pending_fees'
  | 'class_guardians'
  | 'all_teachers';

export interface BulkSmsRecipient {
  name: string;
  phone: string;
  studentId?: string;
  studentName?: string;
  className?: string;
  pendingAmount?: number;
}

export interface BulkSmsDeliveryReceipt {
  name: string;
  phoneMasked: string;
  status: 'sent' | 'queued' | 'preview' | 'failed';
  sidOrRef?: string;
  error?: string;
}

export interface BulkSmsLogEntry {
  id: string;
  category: BulkSmsCategory;
  schoolId: string;
  sentByRole: Role;
  sentByName: string;
  message: string;
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  provider: SmsGatewayProvider;
  targetsSummary: string;
  recipientsMasked: BulkSmsDeliveryReceipt[];
  createdAtIso: string;
}

export function normalizeBangladeshMobile(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s\-().]/g, '').trim();
  if (!cleaned) return null;

  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    return `+88${cleaned}`;
  }
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}

export function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 6) return '***';
  if (trimmed.startsWith('+880') && trimmed.length >= 13) {
    return `${trimmed.slice(0, 6)}****${trimmed.slice(-4)}`;
  }
  return `${trimmed.slice(0, 3)}****${trimmed.slice(-4)}`;
}

export function sanitizeSmsBody(raw: string): {
  ok: boolean;
  text: string;
  segmentCount: number;
  hasUnicode: boolean;
  error?: string;
} {
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (!text) {
    return {
      ok: false,
      text: '',
      segmentCount: 0,
      hasUnicode: false,
      error: 'SMS message body cannot be empty.',
    };
  }
  if (text.length > 480) {
    return {
      ok: false,
      text: text.slice(0, 480),
      segmentCount: 0,
      hasUnicode: false,
      error: 'SMS message body exceeds 480 character limit.',
    };
  }
  const hasUnicode = /[^\u0000-\u007F]/.test(text);
  const perSegment = hasUnicode ? 70 : 160;
  const segmentCount = Math.max(1, Math.ceil(text.length / perSegment));
  return { ok: true, text, segmentCount, hasUnicode };
}

export function validateCustomSmsGatewayUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function buildPendingFeeStudentsSmsRecipients(params: {
  schoolId: string;
  students: StudentRecord[];
  fees: FeeRecord[];
  classFilter?: string;
}): {
  recipients: BulkSmsRecipient[];
  skippedMissingPhoneCount: number;
  totalPendingAmount: number;
} {
  const { schoolId, students, fees, classFilter } = params;
  const pendingByStudent = new Map<string, number>();

  for (const f of fees) {
    if (f.schoolId && f.schoolId !== schoolId) continue;
    const due = Math.max(0, (Number(f.totalAmount) || 0) - (Number(f.paidAmount) || 0));
    if (due <= 0 || !f.studentId) continue;
    pendingByStudent.set(f.studentId, (pendingByStudent.get(f.studentId) ?? 0) + due);
  }

  const seenPhones = new Set<string>();
  const recipients: BulkSmsRecipient[] = [];
  let skippedMissingPhoneCount = 0;
  let totalPendingAmount = 0;

  for (const s of students) {
    if (s.schoolId !== schoolId || s.status === 'deactivated') continue;
    if (classFilter && classFilter !== 'all' && s.className !== classFilter) continue;
    const due = pendingByStudent.get(s.id) ?? 0;
    if (due <= 0) continue;

    totalPendingAmount += due;
    const phone = normalizeBangladeshMobile(s.guardianMobile || s.emergencyContact);
    if (!phone) {
      skippedMissingPhoneCount += 1;
      continue;
    }
    if (seenPhones.has(phone)) continue;
    seenPhones.add(phone);

    recipients.push({
      name: `${s.nameBn} (${s.className})`,
      phone,
      studentId: s.id,
      studentName: s.nameBn,
      className: s.className,
      pendingAmount: due,
    });
  }

  return { recipients, skippedMissingPhoneCount, totalPendingAmount };
}

export function buildAudienceSmsRecipients(params: {
  schoolId: string;
  audience: BulkSmsAudienceFilter;
  classFilter?: string;
  students: StudentRecord[];
  teachers?: TeacherRecord[];
  absentStudentIds?: string[];
  fees?: FeeRecord[];
}): BulkSmsRecipient[] {
  const {
    schoolId,
    audience,
    classFilter,
    students,
    teachers = [],
    absentStudentIds = [],
    fees = [],
  } = params;

  if (audience === 'pending_fees') {
    return buildPendingFeeStudentsSmsRecipients({
      schoolId,
      students,
      fees,
      classFilter,
    }).recipients;
  }

  const seenPhones = new Set<string>();
  const list: BulkSmsRecipient[] = [];

  if (audience === 'all_teachers') {
    for (const t of teachers) {
      if (t.schoolId !== schoolId || t.status === 'deactivated' || t.status === 'archived') continue;
      const phone = normalizeBangladeshMobile(t.mobile);
      if (!phone || seenPhones.has(phone)) continue;
      seenPhones.add(phone);
      list.push({ name: t.nameBn, phone });
    }
    return list;
  }

  const absentSet = new Set(absentStudentIds);
  for (const s of students) {
    if (s.schoolId !== schoolId || s.status === 'deactivated') continue;
    if (audience === 'absent_guardians' && !absentSet.has(s.id)) continue;
    if (audience === 'class_guardians' && classFilter && classFilter !== 'all' && s.className !== classFilter) {
      continue;
    }
    const phone = normalizeBangladeshMobile(s.guardianMobile || s.emergencyContact);
    if (!phone || seenPhones.has(phone)) continue;
    seenPhones.add(phone);
    list.push({
      name: `${s.nameBn} (Guardian)`,
      phone,
      studentId: s.id,
      studentName: s.nameBn,
      className: s.className,
    });
  }

  return list;
}

export function buildBulkSmsTemplate(params: {
  audience: BulkSmsAudienceFilter;
  schoolName: string;
  lang: Language;
  dateIso?: string;
  className?: string;
}): string {
  const { audience, schoolName, lang, dateIso = new Date().toISOString().slice(0, 10), className } = params;
  const classSuffixBn = className && className !== 'all' ? ` (${className})` : '';
  const classSuffixEn = className && className !== 'all' ? ` (${className})` : '';

  if (audience === 'pending_fees') {
    return lang === 'bn'
      ? `[${schoolName}] ফি পরিশোধের তাগিদ${classSuffixBn}: আপনার সন্তানের বিদ্যালয়ের বকেয়া বেতন/ফি দ্রুত পরিশোধ করার জন্য অনুরোধ করা হচ্ছে।`
      : `[${schoolName}] Fee Reminder${classSuffixEn}: Please clear your child's pending school tuition/fees at your earliest convenience.`;
  }
  if (audience === 'absent_guardians') {
    return lang === 'bn'
      ? `[${schoolName}] জরুরি উপস্থিতি বার্তা: আপনার সন্তান আজ (${dateIso}) বিদ্যালয়ে অনুপস্থিত রয়েছে। অনুগ্রহ করে শ্রেণি শিক্ষকের সাথে যোগাযোগ করুন।`
      : `[${schoolName}] Absence Alert: Your child is marked absent today (${dateIso}). Please contact the class teacher.`;
  }
  if (audience === 'all_teachers') {
    return lang === 'bn'
      ? `[${schoolName}] জরুরি প্রশাসনিক বার্তা: সকল সম্মানিত শিক্ষককে নির্ধারিত সময়ে বিদ্যালয়ে উপস্থিত থাকার অনুরোধ করা যাচ্ছে।`
      : `[${schoolName}] Staff Notice: All teachers are requested to attend the scheduled briefing at school.`;
  }
  return lang === 'bn'
    ? `[${schoolName}] বিদ্যালয়ের বিজ্ঞপ্তি${classSuffixBn}: অনুগ্রহ করে পোর্টাল থেকে সর্বশেষ একাডেমিক ও প্রশাসনিক নির্দেশনা দেখুন।`
    : `[${schoolName}] School Notice${classSuffixEn}: Please review the latest academic & administrative updates on the portal.`;
}

export function buildAbsentStudentsSmsPayload(params: {
  absentStudents: StudentRecord[];
  schoolName: string;
  dateIso: string;
  lang: Language;
}): { recipients: BulkSmsRecipient[]; defaultMessage: string } {
  const { absentStudents, schoolName, dateIso, lang } = params;
  const seenPhones = new Set<string>();
  const recipients: BulkSmsRecipient[] = [];

  for (const stu of absentStudents) {
    const phone = normalizeBangladeshMobile(stu.guardianMobile || stu.emergencyContact);
    if (!phone || seenPhones.has(phone)) continue;
    seenPhones.add(phone);
    recipients.push({
      name: `${stu.nameBn} (${stu.className})`,
      phone,
      studentId: stu.id,
      studentName: stu.nameBn,
      className: stu.className,
    });
  }

  const defaultMessage = buildBulkSmsTemplate({
    audience: 'absent_guardians',
    schoolName,
    lang,
    dateIso,
  });

  return { recipients, defaultMessage };
}
