import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_STUDENTS, INITIAL_TEACHERS } from './testFixtures';
import {
  buildAbsentStudentsSmsPayload,
  buildAudienceSmsRecipients,
  buildBulkSmsTemplate,
  buildPendingFeeStudentsSmsRecipients,
  maskPhoneNumber,
  normalizeBangladeshMobile,
  sanitizeSmsBody,
  validateCustomSmsGatewayUrl,
} from './bulkSmsEngine';
import type { FeeRecord, StudentRecord } from '../types';

test('normalizeBangladeshMobile and maskPhoneNumber handle BD mobile formats safely', () => {
  assert.equal(normalizeBangladeshMobile('01712345678'), '+8801712345678');
  assert.equal(normalizeBangladeshMobile('8801812345678'), '+8801812345678');
  assert.equal(normalizeBangladeshMobile('+880 1912-345678'), '+8801912345678');
  assert.equal(normalizeBangladeshMobile('invalid-phone'), null);
  assert.equal(normalizeBangladeshMobile('01234567890'), null);

  assert.equal(maskPhoneNumber('+8801712345678'), '+88017****5678');
});

test('sanitizeSmsBody validates length and calculates GSM/Unicode segments', () => {
  const empty = sanitizeSmsBody('   ');
  assert.equal(empty.ok, false);

  const english = sanitizeSmsBody('School closed tomorrow due to heavy rain.');
  assert.equal(english.ok, true);
  assert.equal(english.hasUnicode, false);
  assert.equal(english.segmentCount, 1);

  const bangla = sanitizeSmsBody('আগামীকাল জরুরি কারণে বিদ্যালয় বন্ধ থাকবে।');
  assert.equal(bangla.ok, true);
  assert.equal(bangla.hasUnicode, true);
  assert.equal(bangla.segmentCount, 1);

  const tooLong = sanitizeSmsBody('a'.repeat(500));
  assert.equal(tooLong.ok, false);
});

test('buildAudienceSmsRecipients deduplicates numbers and scopes by school and role', () => {
  const guardianRecipients = buildAudienceSmsRecipients({
    schoolId: 'GPS-1042',
    audience: 'all_guardians',
    students: INITIAL_STUDENTS,
    teachers: INITIAL_TEACHERS,
  });
  assert.ok(guardianRecipients.length > 0);
  const phones = guardianRecipients.map((r) => r.phone);
  assert.equal(new Set(phones).size, phones.length);

  const teacherRecipients = buildAudienceSmsRecipients({
    schoolId: 'GPS-1042',
    audience: 'all_teachers',
    students: INITIAL_STUDENTS,
    teachers: INITIAL_TEACHERS,
  });
  assert.ok(teacherRecipients.length > 0);

  const absent = INITIAL_STUDENTS.filter((s) => s.schoolId === 'GPS-1042').slice(0, 2);
  const payload = buildAbsentStudentsSmsPayload({
    absentStudents: absent,
    schoolName: 'Govt Primary School',
    dateIso: '2026-11-19',
    lang: 'en',
  });
  assert.ok(payload.recipients.length >= 1);
  assert.ok(payload.defaultMessage.includes('2026-11-19'));
});

test('buildPendingFeeStudentsSmsRecipients filters defaulters by school/class, tracks missing phones, and deduplicates', () => {
  const stuA: StudentRecord = {
    ...INITIAL_STUDENTS[0],
    id: 'stu-fee-a',
    schoolId: 'SCH-FEE-1',
    className: 'Class 5',
    status: 'active',
    guardianMobile: '01711000111',
  };
  const stuB: StudentRecord = {
    ...INITIAL_STUDENTS[0],
    id: 'stu-fee-b',
    schoolId: 'SCH-FEE-1',
    className: 'Class 4',
    status: 'active',
    guardianMobile: 'invalid-num',
    emergencyContact: '',
  };
  const stuPaid: StudentRecord = {
    ...INITIAL_STUDENTS[0],
    id: 'stu-fee-paid',
    schoolId: 'SCH-FEE-1',
    className: 'Class 5',
    status: 'active',
    guardianMobile: '01811000222',
  };

  const fees: FeeRecord[] = [
    {
      id: 'fee-1',
      receiptNo: 'R-1',
      studentId: 'stu-fee-a',
      studentName: stuA.nameBn,
      className: 'Class 5',
      schoolId: 'SCH-FEE-1',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'Nov 2026',
      totalAmount: 1200,
      paidAmount: 400,
      method: 'Cash',
      transactionRef: 'T-1',
      paidDate: '2026-11-01',
    },
    {
      id: 'fee-2',
      receiptNo: 'R-2',
      studentId: 'stu-fee-b',
      studentName: stuB.nameBn,
      className: 'Class 4',
      schoolId: 'SCH-FEE-1',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'Nov 2026',
      totalAmount: 500,
      paidAmount: 0,
      method: 'Cash',
      transactionRef: 'T-2',
      paidDate: '2026-11-01',
    },
    {
      id: 'fee-3',
      receiptNo: 'R-3',
      studentId: 'stu-fee-paid',
      studentName: stuPaid.nameBn,
      className: 'Class 5',
      schoolId: 'SCH-FEE-1',
      categoryBn: 'বেতন',
      categoryEn: 'Tuition',
      month: 'Nov 2026',
      totalAmount: 800,
      paidAmount: 800,
      method: 'bKash',
      transactionRef: 'T-3',
      paidDate: '2026-11-01',
    },
  ];

  const allRes = buildPendingFeeStudentsSmsRecipients({
    schoolId: 'SCH-FEE-1',
    students: [stuA, stuB, stuPaid],
    fees,
  });
  assert.equal(allRes.recipients.length, 1);
  assert.equal(allRes.recipients[0].pendingAmount, 800);
  assert.equal(allRes.skippedMissingPhoneCount, 1);
  assert.equal(allRes.totalPendingAmount, 1300);

  const class5Only = buildAudienceSmsRecipients({
    schoolId: 'SCH-FEE-1',
    audience: 'pending_fees',
    classFilter: 'Class 5',
    students: [stuA, stuB, stuPaid],
    fees,
  });
  assert.equal(class5Only.length, 1);
  assert.equal(class5Only[0].studentId, 'stu-fee-a');

  const tpl = buildBulkSmsTemplate({
    audience: 'pending_fees',
    schoolName: 'Model Primary School',
    lang: 'en',
    className: 'Class 5',
  });
  assert.ok(tpl.includes('Model Primary School'));
  assert.ok(tpl.includes('Class 5'));
});

test('validateCustomSmsGatewayUrl enforces HTTPS and blocks local/private SSRF targets', () => {
  assert.equal(validateCustomSmsGatewayUrl('https://bulksmsbd.net/api/smsapi'), true);
  assert.equal(validateCustomSmsGatewayUrl('http://bulksmsbd.net/api/smsapi'), false);
  assert.equal(validateCustomSmsGatewayUrl('https://localhost:8080/sms'), false);
  assert.equal(validateCustomSmsGatewayUrl('https://127.0.0.1/sms'), false);
  assert.equal(validateCustomSmsGatewayUrl('https://169.254.169.254/latest'), false);
  assert.equal(validateCustomSmsGatewayUrl('https://192.168.1.50/sms'), false);
});
