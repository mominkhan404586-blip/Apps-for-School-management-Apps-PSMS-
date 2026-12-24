import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBDGradeAndGPA,
  computeStudentMeritList,
  calculateBMI,
  canAccessSchoolData,
  canAccessStudentData,
  generateStudentCodes,
} from './rbacAndGrading';

test('calculateBDGradeAndGPA computes standard NCTB grades accurately', () => {
  const aPlus = calculateBDGradeAndGPA(86, 100, 33);
  assert.equal(aPlus.letterGrade, 'A+');
  assert.equal(aPlus.gpa, 5.0);
  assert.equal(aPlus.passed, true);

  const aMinus = calculateBDGradeAndGPA(64, 100, 33);
  assert.equal(aMinus.letterGrade, 'A-');
  assert.equal(aMinus.gpa, 3.5);

  const failed = calculateBDGradeAndGPA(29, 100, 33);
  assert.equal(failed.letterGrade, 'F');
  assert.equal(failed.gpa, 0.0);
  assert.equal(failed.passed, false);
});

test('computeStudentMeritList ranks students by pass status, GPA, and total marks', () => {
  const merit = computeStudentMeritList([
    {
      studentId: 's1',
      studentName: 'রাহিম',
      roll: 12,
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      written: 68,
      oral: 10,
      continuous: 9,
      fullMarks: 100,
      passMarks: 33,
    },
    {
      studentId: 's2',
      studentName: 'তাসনিম',
      roll: 3,
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      written: 74,
      oral: 10,
      continuous: 10,
      fullMarks: 100,
      passMarks: 33,
    },
    {
      studentId: 's3',
      studentName: 'রাকিব',
      roll: 5,
      subjectBn: 'বাংলা',
      subjectEn: 'Bangla',
      written: 15,
      oral: 5,
      continuous: 5,
      fullMarks: 100,
      passMarks: 33,
    },
  ]);

  assert.equal(merit[0].studentId, 's2');
  assert.equal(merit[0].rank, 1);
  assert.equal(merit[1].studentId, 's1');
  assert.equal(merit[1].rank, 2);
  assert.equal(merit[2].studentId, 's3');
  assert.equal(merit[2].passed, false);
  assert.equal(merit[2].rank, 3);
});

test('RBAC blocks School Admin from accessing other schools and Guardian from other children', () => {
  assert.equal(canAccessSchoolData('central_admin', null, 'GPS-1042'), true);
  assert.equal(canAccessSchoolData('central_admin', null, 'DHS-2019'), true);

  assert.equal(canAccessSchoolData('school_admin', 'GPS-1042', 'GPS-1042'), true);
  assert.equal(canAccessSchoolData('school_admin', 'GPS-1042', 'DHS-2019'), false);
  assert.equal(canAccessSchoolData('guardian', null, 'GPS-1042'), false);

  assert.equal(
    canAccessStudentData('guardian', null, ['stu-rahim', 'stu-karim'], 'stu-rahim', 'GPS-1042'),
    true
  );
  assert.equal(
    canAccessStudentData('guardian', null, ['stu-rahim', 'stu-karim'], 'stu-other', 'GPS-1042'),
    false
  );
  assert.equal(
    canAccessStudentData('school_admin', 'GPS-1042', [], 'stu-other', 'DHS-2019'),
    false
  );
});

test('calculateBMI and generateStudentCodes produce valid outputs', () => {
  const healthy = calculateBMI(135, 31);
  assert.equal(healthy.categoryEn, 'Healthy');
  assert.ok(healthy.bmi > 16 && healthy.bmi < 18);

  const codes = generateStudentCodes(42, 'GPS-1042', 2026);
  assert.equal(codes.permanentId, 'STD-2026-GPS1042-0042');
  assert.ok(codes.guardianLinkCode.startsWith('GLC-GPS1042-0042'));
});

test('Exact pass mark and unrounded decimal boundaries prevent false pass/fail or premature A+ bump', () => {
  // 20/60 with passMarks=20 must pass cleanly (not fail from 33.33 < 33.3333 float rounding)
  const exactPass = calculateBDGradeAndGPA(20, 60, 20);
  assert.equal(exactPass.passed, true);
  assert.equal(exactPass.letterGrade, 'D');
  assert.equal(exactPass.gpa, 1.0);

  // 79.96% must remain A (70-79), NOT round prematurely up to 80% A+
  const nearTop = calculateBDGradeAndGPA(79.96, 100, 33);
  assert.equal(nearTop.letterGrade, 'A');
  assert.equal(nearTop.gpa, 4.0);

  // 79.5% matches A band rather than falling through 79..80 gap
  const decimalMid = calculateBDGradeAndGPA(79.5, 100, 33);
  assert.equal(decimalMid.letterGrade, 'A');
  assert.equal(decimalMid.gpa, 4.0);
});

test('computeStudentMeritList respects custom gradingRules and prevents overall float promotion to A+', () => {
  const strictRules = [
    { id: 'r1', letterGrade: 'A+', minPercent: 90, maxPercent: 100, gradePoint: 5.0, remarkBn: 'A+', remarkEn: 'Outstanding' },
    { id: 'r2', letterGrade: 'A', minPercent: 75, maxPercent: 89, gradePoint: 4.0, remarkBn: 'A', remarkEn: 'Excellent' },
    { id: 'r3', letterGrade: 'F', minPercent: 0, maxPercent: 74, gradePoint: 0.0, remarkBn: 'F', remarkEn: 'Fail' },
  ];
  const merit = computeStudentMeritList(
    [
      {
        studentId: 's1',
        studentName: 'Test Student',
        roll: 1,
        subjectBn: 'গণিত',
        subjectEn: 'Mathematics',
        written: 85,
        mcq: 0,
        oral: 0,
        continuous: 0,
        fullMarks: 100,
        passMarks: 33,
      },
    ],
    strictRules
  );
  assert.equal(merit[0].gpa, 4.0);
  assert.equal(merit[0].letterGrade, 'A');
});

test('computeStudentMeritList uses Competition Ranking (1, 2, 2, 4) and handles absent/exempted/not_applicable', () => {
  const merit = computeStudentMeritList([
    { studentId: 'a', studentName: 'A', roll: 1, subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 90, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'b', studentName: 'B', roll: 5, subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 80, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'c', studentName: 'C', roll: 2, subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 80, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'd', studentName: 'D', roll: 3, subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 70, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33 },
    { studentId: 'b', studentName: 'B', roll: 5, subjectBn: 'ধর্ম', subjectEn: 'Religion', written: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, markStatus: 'exempted' },
    { studentId: 'c', studentName: 'C', roll: 2, subjectBn: 'ধর্ম', subjectEn: 'Religion', written: 0, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, markStatus: 'not_applicable' },
    { studentId: 'e', studentName: 'E', roll: 4, subjectBn: 'বাংলা', subjectEn: 'Bangla', written: 95, oral: 0, continuous: 0, fullMarks: 100, passMarks: 33, absent: true },
  ]);

  const byId = Object.fromEntries(merit.map((m) => [m.studentId, m]));
  assert.equal(byId.a.rank, 1);
  assert.equal(byId.b.rank, 2);
  assert.equal(byId.c.rank, 2);
  assert.equal(byId.b.totalFull, 100);
  assert.equal(byId.c.totalFull, 100);
  assert.equal(byId.d.rank, 4);
  assert.equal(byId.e.passed, false);
  assert.equal(byId.e.gpa, 0);
  assert.equal(byId.e.totalObtained, 0);
  assert.equal(byId.e.rank, 5);
});

