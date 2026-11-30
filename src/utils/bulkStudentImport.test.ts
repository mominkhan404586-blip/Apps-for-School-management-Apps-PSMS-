import assert from 'node:assert/strict';
import test from 'node:test';
import { SchoolRecord, StudentRecord } from '../types';
import { buildBulkStudentCsvTemplate, parseAndValidateBulkStudents } from './bulkStudentImport';

const testSchool: SchoolRecord = {
  id: 'SCH-TEST-1',
  code: 'TST01',
  eiin: '100001',
  nameBn: 'টেস্ট বিদ্যালয়',
  nameEn: 'Test School',
  schoolType: 'PRIMARY',
  mobile: '01700000001',
  email: 'test@school.edu.bd',
  cluster: 'Sadar',
  division: 'Dhaka',
  district: 'Dhaka',
  upazila: 'Dhanmondi',
  union: 'Ward 15',
  village: 'Dhanmondi',
  fullAddress: 'Dhaka',
  addressSource: 'MANUAL',
  headTeacher: 'Head Teacher',
  adminUsername: 'school_test',
  studentCount: 1,
  teacherCount: 1,
  classRange: '1-5',
  approvedClasses: ['Class 4', 'Class 5'],
  academicYear: '2026',
  status: 'active',
  registrationMethod: 'ONLINE',
  documents: [],
  verifiedDate: '2026-01-01',
  attendanceRate: 95,
};

const existingStudent: StudentRecord = {
  id: 'stu-exist-1',
  permanentId: 'STU-2026-100100',
  activationCode: 'ACT-0100',
  guardianLinkCode: 'GLC-SCHTEST1-0100',
  schoolId: 'SCH-TEST-1',
  schoolNameBn: 'টেস্ট বিদ্যালয়',
  nameBn: 'আলিফ',
  nameEn: 'Alif',
  dob: '2015-01-01',
  birthRegNo: '',
  gender: 'Male',
  fatherName: 'Father',
  motherName: 'Mother',
  guardianMobile: '01711112222',
  bloodGroup: 'B+',
  className: 'Class 5',
  section: 'A',
  roll: 1,
  status: 'active',
  attendancePct: 95,
  heightCm: 130,
  weightKg: 30,
  stipendStatus: 'not_applied',
  admissionHistory: [],
};

test('parseAndValidateBulkStudents parses valid CSV rows and catches missing fields + duplicate rolls', () => {
  const csv = [
    '\uFEFFnameBn,nameEn,className,section,roll,gender,guardianMobile',
    'তানজিনা আক্তার,Tanjina Akter,Class 5,A,2,Female,01812345678',
    'ডুপ্লিকেট রোল,Duplicate Roll,Class 5,A,1,Male,01712345679',
    ',,Class 5,A,-3,Unknown,badphone',
    'রাকিব হাসান,Rakib Hasan,Class 5,A,3,ছাত্র,০১৭৯৮৭৬৫৪৩২',
  ].join('\n');

  const result = parseAndValidateBulkStudents({
    rawText: csv,
    school: testSchool,
    existingStudents: [existingStudent],
  });

  assert.equal(result.format, 'csv');
  assert.equal(result.rows.length, 4);
  assert.equal(result.validStudents.length, 2);
  assert.equal(result.errorCount, 2);

  // Row 2 valid
  assert.equal(result.rows[0].valid, true);
  assert.equal(result.rows[0].student?.roll, 2);
  assert.equal(result.rows[0].student?.gender, 'Female');
  assert.equal(result.rows[0].student?.status, 'active');

  // Row 3 fails duplicate existing roll
  assert.equal(result.rows[1].valid, false);
  assert.ok(result.rows[1].errorsEn.some((e) => e.includes('already exists')));

  // Row 4 fails name, roll, gender, mobile
  assert.equal(result.rows[2].valid, false);
  assert.equal(result.rows[2].errorsEn.length, 4);

  // Row 5 normalizes Bangla gender & digits
  assert.equal(result.rows[3].valid, true);
  assert.equal(result.rows[3].student?.gender, 'Male');
  assert.equal(result.rows[3].student?.guardianMobile, '01798765432');

  // Generated permanent IDs are unique
  assert.notEqual(result.validStudents[0].permanentId, result.validStudents[1].permanentId);
});

test('parseAndValidateBulkStudents supports JSON input and duplicate roll within batch', () => {
  const json = JSON.stringify([
    {
      nameBn: 'নুসরাত জাহান',
      className: 'Class 4',
      section: 'B',
      roll: 5,
      gender: 'Female',
      guardianMobile: '01911223344',
    },
    {
      nameBn: 'মাহমুদ হাসান',
      className: 'Class 4',
      section: 'B',
      roll: 5,
      gender: 'Male',
      guardianMobile: '01911223345',
    },
  ]);

  const result = parseAndValidateBulkStudents({
    rawText: json,
    school: testSchool,
    existingStudents: [existingStudent],
  });

  assert.equal(result.format, 'json');
  assert.equal(result.validStudents.length, 1);
  assert.equal(result.errorCount, 1);
  assert.ok(result.rows[1].errorsEn.some((e) => e.includes('Duplicate roll 5')));
});

test('buildBulkStudentCsvTemplate outputs BOM + clean header without fake student records', () => {
  const tpl = buildBulkStudentCsvTemplate('Class 5');
  assert.ok(tpl.startsWith('\uFEFFnameBn,nameEn,className,section,roll,gender,guardianMobile'));
});
