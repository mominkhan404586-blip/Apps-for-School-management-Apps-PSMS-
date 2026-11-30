import { SchoolRecord, StudentRecord } from '../types';
import { generateAutoStudentCredentials } from './adminAndTeacherIdentityEngine';

export interface ParsedBulkStudentRow {
  rowNumber: number;
  raw: Record<string, string>;
  valid: boolean;
  errorsBn: string[];
  errorsEn: string[];
  student?: StudentRecord;
}

export interface BulkStudentImportParseResult {
  format: 'csv' | 'json' | 'empty';
  rows: ParsedBulkStudentRow[];
  validStudents: StudentRecord[];
  errorCount: number;
  headerErrorBn?: string;
  headerErrorEn?: string;
}

const HEADER_ALIASES: Record<string, string> = {
  namebn: 'nameBn',
  'name_bn': 'nameBn',
  'student_name_bn': 'nameBn',
  'studentnamebn': 'nameBn',
  'নাম': 'nameBn',
  'শিক্ষার্থীর নাম': 'nameBn',
  name: 'nameBn',
  'student_name': 'nameBn',
  studentname: 'nameBn',
  nameen: 'nameEn',
  'name_en': 'nameEn',
  'student_name_en': 'nameEn',
  'english_name': 'nameEn',
  'ইংরেজি নাম': 'nameEn',
  classname: 'className',
  'class_name': 'className',
  class: 'className',
  'শ্রেণি': 'className',
  'শ্রেণী': 'className',
  section: 'section',
  'শাখা': 'section',
  roll: 'roll',
  'roll_no': 'roll',
  rollno: 'roll',
  'রোল': 'roll',
  gender: 'gender',
  'লিঙ্গ': 'gender',
  guardianmobile: 'guardianMobile',
  'guardian_mobile': 'guardianMobile',
  mobile: 'guardianMobile',
  phone: 'guardianMobile',
  'অভিভাবকের মোবাইল': 'guardianMobile',
  'মোবাইল': 'guardianMobile',
  fathername: 'fatherName',
  'father_name': 'fatherName',
  'পিতার নাম': 'fatherName',
  mothername: 'motherName',
  'mother_name': 'motherName',
  'মাতার নাম': 'motherName',
  dob: 'dob',
  'date_of_birth': 'dob',
  'জন্ম তারিখ': 'dob',
  birthregno: 'birthRegNo',
  'birth_reg_no': 'birthRegNo',
  'জন্ম নিবন্ধন': 'birthRegNo',
  bloodgroup: 'bloodGroup',
  'blood_group': 'bloodGroup',
  'রক্তের গ্রুপ': 'bloodGroup',
  address: 'address',
  'ঠিকানা': 'address',
};

function normalizeHeaderKey(rawKey: string): string {
  const cleaned = rawKey.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/\s+/g, '_');
  if (HEADER_ALIASES[cleaned]) return HEADER_ALIASES[cleaned];
  const noUnderscore = cleaned.replace(/_/g, '');
  if (HEADER_ALIASES[noUnderscore]) return HEADER_ALIASES[noUnderscore];
  return rawKey.trim();
}

function normalizeGender(val: string): 'Male' | 'Female' | null {
  const lower = val.trim().toLowerCase();
  if (!lower) return null;
  if (['male', 'm', 'boy', 'ছাত্র', 'ছেলে', 'পুরুষ'].includes(lower)) return 'Male';
  if (['female', 'f', 'girl', 'ছাত্রী', 'মেয়ে', 'মেয়ে', 'নারী'].includes(lower)) return 'Female';
  return null;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function convertBanglaDigits(raw: string): string {
  const bnToEnDigits: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
  };
  return raw
    .split('')
    .map((c) => bnToEnDigits[c] ?? c)
    .join('');
}

function normalizeMobileDigits(raw: string): string {
  return convertBanglaDigits(raw).replace(/[\s\-()]/g, '');
}

function normalizeRollNumber(raw: string): number {
  const trimmed = convertBanglaDigits(raw).trim();
  if (!/^\d+$/.test(trimmed)) return NaN;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed <= 0) return NaN;
  return parsed;
}

export function buildBulkStudentCsvTemplate(defaultClassName = 'Class 5'): string {
  const headers = [
    'nameBn',
    'nameEn',
    'className',
    'section',
    'roll',
    'gender',
    'guardianMobile',
    'fatherName',
    'motherName',
    'bloodGroup',
    'address',
  ];
  return `\uFEFF${headers.join(',')}\n# Replace this comment with rows for ${defaultClassName} (Female/Male, 01XXXXXXXXX)`;
}

export function parseAndValidateBulkStudents(input: {
  rawText: string;
  school: SchoolRecord;
  existingStudents: StudentRecord[];
}): BulkStudentImportParseResult {
  const cleanedText = input.rawText.replace(/^\uFEFF/, '').trim();
  if (!cleanedText) {
    return { format: 'empty', rows: [], validStudents: [], errorCount: 0 };
  }

  let rawObjects: Array<{ rowNumber: number; record: Record<string, string> }> = [];
  let format: 'csv' | 'json' = 'csv';

  if (cleanedText.startsWith('[') || cleanedText.startsWith('{')) {
    format = 'json';
    try {
      const parsedJson = JSON.parse(cleanedText) as unknown;
      const arr = Array.isArray(parsedJson) ? parsedJson : [parsedJson];
      rawObjects = arr.map((item, idx) => {
        const rec: Record<string, string> = {};
        if (item && typeof item === 'object') {
          Object.entries(item as Record<string, unknown>).forEach(([k, v]) => {
            rec[normalizeHeaderKey(k)] = v === undefined || v === null ? '' : String(v).trim();
          });
        }
        return { rowNumber: idx + 1, record: rec };
      });
    } catch {
      return {
        format: 'json',
        rows: [],
        validStudents: [],
        errorCount: 1,
        headerErrorBn: 'JSON ফরম্যাট সঠিক নয়। অনুগ্রহ করে বৈধ JSON অ্যারে বা CSV ব্যবহার করুন।',
        headerErrorEn: 'Invalid JSON syntax. Please provide a valid JSON array or CSV.',
      };
    }
  } else {
    const lines = cleanedText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    if (lines.length < 2) {
      return {
        format: 'csv',
        rows: [],
        validStudents: [],
        errorCount: 1,
        headerErrorBn: 'কমপক্ষে ১টি হেডার লাইন ও ১টি শিক্ষার্থীর তথ্য সারি প্রয়োজন।',
        headerErrorEn: 'At least 1 header line and 1 student data row are required.',
      };
    }

    const headerLine = lines[0];
    const delimiter = headerLine.includes('\t') && !headerLine.includes(',') ? '\t' : ',';
    const headers = parseDelimitedLine(headerLine, delimiter).map(normalizeHeaderKey);

    rawObjects = lines.slice(1).map((line, idx) => {
      const values = parseDelimitedLine(line, delimiter);
      const rec: Record<string, string> = {};
      headers.forEach((h, colIdx) => {
        if (h) {
          rec[h] = (values[colIdx] ?? '').trim();
        }
      });
      return { rowNumber: idx + 2, record: rec };
    });
  }

  const existingSchoolRolls = new Set<string>(
    input.existingStudents
      .filter((s) => s.schoolId === input.school.id)
      .map((s) => `${s.className.trim().toLowerCase()}::${s.section.trim().toLowerCase()}::${s.roll}`)
  );
  const batchRolls = new Set<string>();
  const accumulatedStudents: StudentRecord[] = [...input.existingStudents];
  const rows: ParsedBulkStudentRow[] = [];
  const validStudents: StudentRecord[] = [];
  const todayIso = new Date().toISOString().slice(0, 10);

  for (const item of rawObjects) {
    const rec = item.record;
    const errorsBn: string[] = [];
    const errorsEn: string[] = [];

    const nameBn = (rec.nameBn || rec.nameEn || '').trim();
    const nameEn = (rec.nameEn || rec.nameBn || '').trim();
    const className = (rec.className || '').trim();
    const section = (rec.section || '').trim();
    const roll = normalizeRollNumber(rec.roll || '');
    const gender = normalizeGender(rec.gender || '');
    const guardianMobile = normalizeMobileDigits(rec.guardianMobile || '');

    if (!nameBn && !nameEn) {
      errorsBn.push('শিক্ষার্থীর নাম (nameBn/nameEn) আবশ্যক');
      errorsEn.push('Student name is required');
    }
    if (!className) {
      errorsBn.push('শ্রেণি (className) আবশ্যক');
      errorsEn.push('Class name is required');
    }
    if (!section) {
      errorsBn.push('শাখা (section) আবশ্যক');
      errorsEn.push('Section is required');
    }
    if (Number.isNaN(roll) || roll <= 0) {
      errorsBn.push('বৈধ ধনাত্মক রোল নম্বর (roll > 0) আবশ্যক');
      errorsEn.push('Positive numeric roll number is required');
    }
    if (!gender) {
      errorsBn.push('লিঙ্গ (Male/Female অথবা ছাত্র/ছাত্রী) আবশ্যক');
      errorsEn.push('Gender (Male/Female) is required');
    }
    if (!/^(?:\+?88)?01[3-9]\d{8}$|^\d{10,15}$/.test(guardianMobile)) {
      errorsBn.push('বৈধ অভিভাবকের মোবাইল নম্বর (১০-১৫ সংখ্যা, যেমন ০১...) আবশ্যক');
      errorsEn.push('Valid guardian mobile number (10-15 digits) is required');
    }

    if (className && section && !Number.isNaN(roll) && roll > 0) {
      const rollKey = `${className.toLowerCase()}::${section.toLowerCase()}::${roll}`;
      if (existingSchoolRolls.has(rollKey)) {
        errorsBn.push(`${className} (${section})-এ রোল ${roll} ইতিমধ্যেই বিদ্যমান`);
        errorsEn.push(`Roll ${roll} already exists in ${className} (${section})`);
      } else if (batchRolls.has(rollKey)) {
        errorsBn.push(`ইম্পোর্ট ফাইলের ভেতরে ${className} (${section})-এ রোল ${roll} ডুপ্লিকেট হয়েছে`);
        errorsEn.push(`Duplicate roll ${roll} in ${className} (${section}) within import batch`);
      } else {
        batchRolls.add(rollKey);
      }
    }

    if (errorsBn.length > 0 || !gender) {
      rows.push({
        rowNumber: item.rowNumber,
        raw: rec,
        valid: false,
        errorsBn,
        errorsEn,
      });
      continue;
    }

    const credentials = generateAutoStudentCredentials(input.school.id, guardianMobile, accumulatedStudents);
    const student: StudentRecord = {
      id: `stu-bulk-${Date.now().toString().slice(-5)}-${item.rowNumber}-${Math.floor(Math.random() * 90 + 10)}`,
      permanentId: credentials.permanentId,
      activationCode: credentials.activationCode,
      activated: true,
      guardianLinkCode: credentials.guardianLinkCode,
      schoolId: input.school.id,
      schoolNameBn: input.school.nameBn,
      nameBn,
      nameEn,
      dob: rec.dob || '',
      birthRegNo: rec.birthRegNo || '',
      gender,
      fatherName: (rec.fatherName || '').trim(),
      motherName: (rec.motherName || '').trim(),
      guardianMobile,
      emergencyContact: guardianMobile,
      address: (rec.address || '').trim(),
      bloodGroup: (rec.bloodGroup || '').trim() || 'Not Set',
      className,
      section,
      roll,
      academicYear: input.school.academicYear || '2026',
      admissionDate: todayIso,
      status: 'active',
      verificationStatus: 'verified',
      approvalStatus: 'approved',
      attendancePct: 100,
      heightCm: 0,
      weightKg: 0,
      stipendStatus: 'not_applied',
      digitalIdSerial: credentials.digitalIdSerial,
      lastIdIssuedAt: todayIso,
      qrPayload: credentials.qrPayload,
      username: credentials.username,
      admissionHistory: [`${input.school.nameBn} — Bulk Import (${todayIso})`],
      approvalHistory: [
        {
          id: `SAPH-BULK-${Date.now().toString().slice(-4)}-${item.rowNumber}`,
          date: todayIso,
          actor: `${input.school.headTeacher || 'School Admin'} (Bulk Import)`,
          category: 'new_registration',
          actionTitleBn: 'বাল্ক তালিকা থেকে শিক্ষার্থী ভর্তি',
          actionTitleEn: 'Bulk Imported Student Admission',
          fromValue: 'Import List',
          toValue: 'active',
          decision: 'approved',
          note: `Class ${className} (${section}), Roll ${roll}`,
        },
      ],
    };

    accumulatedStudents.push(student);
    validStudents.push(student);
    rows.push({
      rowNumber: item.rowNumber,
      raw: rec,
      valid: true,
      errorsBn: [],
      errorsEn: [],
      student,
    });
  }

  return {
    format,
    rows,
    validStudents,
    errorCount: rows.filter((r) => !r.valid).length,
  };
}
