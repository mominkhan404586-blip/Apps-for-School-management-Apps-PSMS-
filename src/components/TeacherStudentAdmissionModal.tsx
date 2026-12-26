import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  QrCode,
  UserPlus,
  X,
} from 'lucide-react';
import { UniversalFileUrlManager } from './UniversalFileUrlManager';
import type {
  AddressSelection,
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  SchoolRecord,
  SchoolSetupConfig,
  StudentEnrollmentRecord,
  StudentRecord,
} from '../types';
import { b } from '../i18n/translations';
import { INITIAL_BD_LOCATIONS } from '../config/bdLocations';
import {
  admitStudent6Part,
  checkDuplicateStudent,
  resolveSchoolActiveAdmissionStructure,
} from '../utils/adminAndTeacherIdentityEngine';
import { validateAddressHierarchy } from '../utils/schoolConfigAndAddress';
import {
  createEmptyAddressSelection,
  formatFullBdAddress,
} from '../utils/bdLocationEngine';
import { CascadingLocationSelector } from './CascadingLocationSelector';

interface TeacherStudentAdmissionModalProps {
  open: boolean;
  lang: Language;
  school: SchoolRecord;
  schools?: SchoolRecord[];
  schoolSetup?: SchoolSetupConfig;
  schoolSetupConfigs?: Record<string, SchoolSetupConfig>;
  locationDb?: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  allowSchoolSelection?: boolean;
  students: StudentRecord[];
  admittedByTeacherId?: string;
  admittedByTeacherName: string;
  autoActivate?: boolean;
  initialClassName?: string;
  initialSection?: string;
  initialAcademicYear?: string;
  initialAdmissionType?: 'new' | 'transfer_in';
  onClose: () => void;
  onStudentAdmitted: (
    student: StudentRecord,
    enrollment?: StudentEnrollmentRecord
  ) => Promise<{ ok: boolean; error?: string } | void> | { ok: boolean; error?: string } | void;
}

export const TeacherStudentAdmissionModal: React.FC<TeacherStudentAdmissionModalProps> = ({
  open,
  lang,
  school,
  schools,
  schoolSetup,
  schoolSetupConfigs,
  locationDb = INITIAL_BD_LOCATIONS,
  postcodes = [],
  allowSchoolSelection = false,
  students,
  admittedByTeacherId,
  admittedByTeacherName,
  autoActivate = false,
  initialClassName,
  initialSection,
  initialAcademicYear,
  initialAdmissionType = 'new',
  onClose,
  onStudentAdmitted,
}) => {
  const [selectedSchoolId, setSelectedSchoolId] = useState(school.id);
  const activeSchool = useMemo(() => {
    if (allowSchoolSelection && schools && schools.length > 0) {
      return schools.find((s) => s.id === selectedSchoolId) ?? schools[0];
    }
    return school;
  }, [allowSchoolSelection, schools, selectedSchoolId, school]);

  const activeSchoolSetup = useMemo(() => {
    const fromMap = schoolSetupConfigs?.[activeSchool.id];
    if (fromMap && fromMap.schoolId === activeSchool.id) return fromMap;
    if (schoolSetup && schoolSetup.schoolId === activeSchool.id) return schoolSetup;
    return undefined;
  }, [schoolSetupConfigs, schoolSetup, activeSchool.id]);

  const admissionStructure = useMemo(
    () => resolveSchoolActiveAdmissionStructure(activeSchool, activeSchoolSetup),
    [activeSchool, activeSchoolSetup]
  );
  const activeClasses = admissionStructure.classes;
  const sectionsByClass = admissionStructure.sectionsByClass;

  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [dob, setDob] = useState('2016-05-14');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [bloodGroup, setBloodGroup] = useState('B+');
  const [birthRegNo, setBirthRegNo] = useState('');

  const [academicYear, setAcademicYear] = useState(initialAcademicYear || activeSchool.academicYear || '2026');
  const [className, setClassName] = useState(initialClassName || activeClasses[0] || '');
  const [section, setSection] = useState(initialSection || 'ক (A)');
  const [roll, setRoll] = useState(1);
  const [admissionDate, setAdmissionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [admissionType, setAdmissionType] = useState<'new' | 'transfer_in'>(initialAdmissionType);

  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('Father');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  const [addressSel, setAddressSel] = useState<AddressSelection>(() =>
    createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' })
  );

  const [prevNotApplicable, setPrevNotApplicable] = useState(true);
  const [prevSchoolName, setPrevSchoolName] = useState('');
  const [prevLastClass, setPrevLastClass] = useState('');
  const [prevTcNumber, setPrevTcNumber] = useState('');

  const [docBirthCert, setDocBirthCert] = useState(true);
  const [docPhoto, setDocPhoto] = useState(true);
  const [docGuardianNid, setDocGuardianNid] = useState(true);
  const [docExternalUrl, setDocExternalUrl] = useState('');
  const [photoExternalUrl, setPhotoExternalUrl] = useState('');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    student: StudentRecord;
    initialPassword: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedSchoolId(school.id);
    setAdmissionType(initialAdmissionType);
    if (initialAdmissionType === 'transfer_in') setPrevNotApplicable(false);
    setError('');
  }, [open, school.id, initialAdmissionType]);

  useEffect(() => {
    if (!open) return;
    setAcademicYear(initialAcademicYear || activeSchool.academicYear || '2026');
  }, [open, activeSchool.id, activeSchool.academicYear, initialAcademicYear]);

  useEffect(() => {
    if (!open) return;
    if (initialClassName && activeClasses.includes(initialClassName)) {
      setClassName(initialClassName);
    }
  }, [open, initialClassName, activeClasses]);

  useEffect(() => {
    if (activeClasses.length === 0) {
      if (className !== '') setClassName('');
      return;
    }
    if (!activeClasses.includes(className)) {
      setClassName(activeClasses[0]);
    }
  }, [activeClasses, className]);

  const activeSectionOptions = useMemo(() => {
    if (!className) return [];
    const configured = sectionsByClass[className] ?? [];
    return configured.length > 0 ? configured : ['ক (A)'];
  }, [className, sectionsByClass]);

  useEffect(() => {
    if (!open) return;
    if (initialSection && activeSectionOptions.includes(initialSection)) {
      setSection(initialSection);
    }
  }, [open, initialSection, activeSectionOptions]);

  useEffect(() => {
    if (activeSectionOptions.length === 0) return;
    if (!activeSectionOptions.includes(section)) {
      setSection(activeSectionOptions[0]);
    }
  }, [activeSectionOptions, section]);

  const liveDupCheck = useMemo(
    () =>
      checkDuplicateStudent(students, {
        schoolId: activeSchool.id,
        className,
        section,
        roll,
        birthRegNo,
      }),
    [students, activeSchool.id, className, section, roll, birthRegNo]
  );

  if (!open) return null;

  const hasConfiguredClasses = activeClasses.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!hasConfiguredClasses) {
      setError(
        b(
          `${activeSchool.nameBn}-এ কোনো সক্রিয় শ্রেণি কনফিগার করা নেই। আগে Institution Setup থেকে শ্রেণি যুক্ত করুন।`,
          `No active classes configured for ${activeSchool.nameEn}. Please configure classes in Institution Setup first.`,
          lang
        )
      );
      return;
    }

    const addrCheck = validateAddressHierarchy(addressSel, locationDb);
    if (!addrCheck.valid) {
      setError(
        b(
          addrCheck.errorBn ?? 'সঠিক ঠিকানা নির্বাচন করুন।',
          addrCheck.errorEn ?? 'Please select a valid address.',
          lang
        )
      );
      return;
    }
    const formattedAddress =
      (addressSel.fullAddress || '').trim() || formatFullBdAddress(addressSel, lang);
    const addressObj: AddressSelection = {
      ...addressSel,
      fullAddress: formattedAddress,
    };

    const docs: string[] = [];
    if (docBirthCert) docs.push('Birth_Registration_Certificate.pdf');
    if (docPhoto) docs.push('Student_Passport_Photo.jpg');
    if (docGuardianNid) docs.push('Guardian_NID.pdf');
    if (photoExternalUrl) docs.push(`Photo_URL: ${photoExternalUrl}`);
    if (docExternalUrl) docs.push(`Document_URL: ${docExternalUrl}`);

    const res = admitStudent6Part(
      students,
      activeSchool,
      {
        nameBn,
        nameEn,
        dob,
        gender,
        bloodGroup,
        birthRegNo,
        academicYear,
        schoolId: activeSchool.id,
        schoolNameBn: activeSchool.nameBn,
        className,
        section,
        roll,
        admissionDate,
        fatherName,
        motherName,
        guardianRelation,
        guardianMobile,
        emergencyContact: emergencyContact || guardianMobile,
        presentAddress: addressObj,
        permanentAddress: addressObj,
        previousSchoolInfo: {
          notApplicable: prevNotApplicable,
          schoolName: prevNotApplicable ? undefined : prevSchoolName,
          lastClass: prevNotApplicable ? undefined : prevLastClass,
          tcNumber: prevNotApplicable ? undefined : prevTcNumber,
        },
        documents: docs.length > 0 ? docs : ['Admission_Form.pdf'],
        admittedByTeacherId,
        admittedByTeacherName,
        autoActivate,
        admissionType,
      },
      activeSchoolSetup
    );

    if (!res.ok || !res.student || !res.credentials) {
      setError(b(res.errorBn ?? 'ভর্তি সম্পন্ন হয়নি।', res.errorEn ?? 'Admission blocked.', lang));
      return;
    }

    setSubmitting(true);
    try {
      const persisted = await Promise.resolve(onStudentAdmitted(res.student, res.enrollment));
      if (persisted && persisted.ok === false) {
        setError(
          persisted.error ??
            b('ভর্তির তথ্য সার্ভারে সংরক্ষণ করা যায়নি।', 'Failed to persist student admission.', lang)
        );
        return;
      }
      setCreatedResult({ student: res.student, initialPassword: res.credentials.initialPassword });
    } catch {
      setError(
        b('ভর্তির তথ্য সংরক্ষণে ত্রুটি হয়েছে। আবার চেষ্টা করুন।', 'Error saving student admission. Please try again.', lang)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <UserPlus className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {b('নতুন শিক্ষার্থী ভর্তি ফরম (৬-অংশ)', 'New Student Admission Form (6-Part)', lang)}
              </h2>
              <p className="text-xs text-slate-500">
                {activeSchool.nameBn} ({activeSchool.code}) · {b('স্বয়ংক্রিয় ID + ডিজিটাল QR কার্ড', 'Auto ID & QR Card Generation', lang)}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdResult ? (
          <div className="p-6 space-y-4 text-xs overflow-y-auto">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 flex items-center gap-2 font-bold text-sm">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              {b('শিক্ষার্থী ভর্তি সফল ও স্বয়ংক্রিয় ID + QR কার্ড তৈরি হয়েছে!', 'Student Admitted! Auto ID & Digital QR Card Generated.', lang)}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="font-bold text-sm text-slate-900 dark:text-white">{createdResult.student.nameBn}</div>
                <div><strong>Unique Student ID:</strong> <span className="font-mono font-bold text-blue-700">{createdResult.student.permanentId}</span></div>
                <div><strong>Guardian Link Code (GLC):</strong> <span className="font-mono">{createdResult.student.guardianLinkCode}</span></div>
                <div><strong>Class / Section / Roll:</strong> {createdResult.student.className} · {createdResult.student.section} · #{createdResult.student.roll}</div>
                <div><strong>Approval Status:</strong> <span className="font-bold">{createdResult.student.status}</span></div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 pt-1">
                  {b(
                    'শিক্ষার্থীর আলাদা কোনো লগইন নেই — অভিভাবক (Parent) অ্যাকাউন্ট থেকে স্কুল কোড ও এই Student ID দিয়ে যুক্ত হওয়া যাবে।',
                    'Students do not log in separately — Parents link this Student ID + School Code from their Parent Portal.',
                    lang
                  )}
                </p>
              </div>

              <div className="p-4 rounded-xl border-2 border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/20 flex flex-col items-center justify-center text-center space-y-2">
                <QrCode className="w-14 h-14 text-blue-800 dark:text-blue-300" />
                <div className="font-bold text-slate-900 dark:text-white">DIGITAL SMART ID CARD</div>
                <div className="font-mono text-[11px]">{createdResult.student.digitalIdSerial}</div>
                <div className="font-mono text-[10px] text-slate-500">{createdResult.student.qrPayload}</div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  setNameBn('');
                  setNameEn('');
                  setBirthRegNo('');
                  setRoll((r) => r + 1);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {b('আরেকজন শিক্ষার্থী ভর্তি করুন', 'Admit Another Student', lang)}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
              >
                {b('সম্পন্ন', 'Done', lang)}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 text-xs">
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              {!hasConfiguredClasses && (
                <div
                  data-testid="admission-no-classes-warning"
                  className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    {b(
                      `${activeSchool.nameBn}-এ কোনো সক্রিয় শ্রেণি কনফিগার করা নেই। ভর্তির আগে Institution Setup > Class Configuration থেকে শ্রেণি নির্বাচন করুন।`,
                      `No active classes configured for ${activeSchool.nameEn}. Configure classes in Institution Setup > Class Configuration before admitting students.`,
                      lang
                    )}
                  </span>
                </div>
              )}

              {liveDupCheck.isDuplicate && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{b(liveDupCheck.warningBn ?? '', liveDupCheck.warningEn ?? '', lang)}</span>
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-semibold">
                  {error}
                </div>
              )}

              {allowSchoolSelection && schools && schools.length > 0 && (
                <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1.5">
                  <label className="block font-bold text-emerald-900 dark:text-emerald-200">
                    {b('ভর্তির বিদ্যালয় নির্বাচন করুন *', 'Select Target School *', lang)}
                  </label>
                  <select
                    data-testid="public-student-reg-school-select"
                    value={activeSchool.id}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedSchoolId(nextId);
                      setError('');
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                  >
                    {schools.map((sc) => (
                      <option key={sc.id} value={sc.id}>
                        {sc.code} — {b(sc.nameBn, sc.nameEn, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Part 1: Basic Info */}
              <div className="space-y-2.5">
                <div className="font-bold text-sm text-blue-800 dark:text-blue-400">১. মৌলিক তথ্য (Basic Info)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input type="text" required value={nameBn} onChange={(e) => setNameBn(e.target.value)} placeholder="শিক্ষার্থীর নাম (বাংলা) *" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Student Name (English)" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                  <select value={gender} onChange={(e) => setGender(e.target.value as 'Male' | 'Female')} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="Male">ছাত্র (Male)</option>
                    <option value="Female">ছাত্রী (Female)</option>
                  </select>
                  <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>Blood: {bg}</option>
                    ))}
                  </select>
                  <input type="text" value={birthRegNo} onChange={(e) => setBirthRegNo(e.target.value)} placeholder="জন্ম নিবন্ধন নম্বর (Birth Reg No)" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
              </div>

              {/* Part 2: Academic Info */}
              <div className="space-y-2.5">
                <div className="font-bold text-sm text-blue-800 dark:text-blue-400">
                  {b('২. একাডেমিক তথ্য (অনুমোদিত শ্রেণি ও শাখা)', '2. Academic Info (Configured Classes & Sections)', lang)}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <input type="text" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} placeholder="Session" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <select
                    data-testid="admission-class-select"
                    value={className}
                    disabled={!hasConfiguredClasses}
                    onChange={(e) => setClassName(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                  >
                    {!hasConfiguredClasses ? (
                      <option value="">{b('শ্রেণি কনফিগার নেই', 'No classes configured', lang)}</option>
                    ) : (
                      activeClasses.map((cls) => (
                        <option key={cls} value={cls}>{cls}</option>
                      ))
                    )}
                  </select>
                  <select
                    data-testid="admission-section-select"
                    value={section}
                    disabled={!hasConfiguredClasses}
                    onChange={(e) => setSection(e.target.value)}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-60"
                  >
                    {activeSectionOptions.length === 0 ? (
                      <option value="">{b('শাখা নেই', 'No sections', lang)}</option>
                    ) : (
                      activeSectionOptions.map((sec) => (
                        <option key={sec} value={sec}>{sec}</option>
                      ))
                    )}
                  </select>
                  <input type="number" min={1} value={roll} onChange={(e) => setRoll(Number(e.target.value))} placeholder="Roll" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="date" value={admissionDate} onChange={(e) => setAdmissionDate(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                  <select
                    data-testid="admission-type-select"
                    value={admissionType}
                    onChange={(e) => {
                      const val = e.target.value as 'new' | 'transfer_in';
                      setAdmissionType(val);
                      if (val === 'transfer_in') setPrevNotApplicable(false);
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="new">{b('নতুন ভর্তি', 'New Admission', lang)}</option>
                    <option value="transfer_in">{b('বদলি আগত', 'Transfer-In', lang)}</option>
                  </select>
                </div>
              </div>

              {/* Part 3: Guardian Info */}
              <div className="space-y-2.5">
                <div className="font-bold text-sm text-blue-800 dark:text-blue-400">৩. অভিভাবকের তথ্য (Guardian Info)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input type="text" required value={fatherName} onChange={(e) => setFatherName(e.target.value)} placeholder="পিতার নাম *" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <input type="text" value={motherName} onChange={(e) => setMotherName(e.target.value)} placeholder="মাতার নাম" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  <select value={guardianRelation} onChange={(e) => setGuardianRelation(e.target.value)} className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Legal Guardian">Legal Guardian</option>
                  </select>
                  <input type="tel" required value={guardianMobile} onChange={(e) => setGuardianMobile(e.target.value)} placeholder="অভিভাবকের মোবাইল নম্বর *" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                  <input type="tel" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} placeholder="জরুরি যোগাযোগ নম্বর" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
              </div>

              {/* Part 4: Address */}
              <div className="space-y-2.5">
                <CascadingLocationSelector
                  value={addressSel}
                  onChange={(next) => {
                    setAddressSel(next);
                    setError('');
                  }}
                  locationDb={locationDb}
                  postcodes={postcodes}
                  lang={lang}
                  compact={true}
                  allowManualFallback={true}
                  allowAreaModeSwitch={true}
                  labelPrefix={b('৪. ', '4. ', lang)}
                />
                <input
                  type="text"
                  value={addressSel.fullAddress}
                  onChange={(e) => setAddressSel((prev) => ({ ...prev, fullAddress: e.target.value }))}
                  placeholder={b('বাড়ি/রোড নং বা অতিরিক্ত ঠিকানা (ঐচ্ছিক)', 'House / Road / Street detail (optional)', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {/* Part 5: Previous School */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-sm text-blue-800 dark:text-blue-400">৫. পূর্ববর্তী বিদ্যালয়ের তথ্য (Previous School)</div>
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input type="checkbox" checked={prevNotApplicable} onChange={(e) => setPrevNotApplicable(e.target.checked)} />
                    প্রযোজ্য নয় (Not Applicable)
                  </label>
                </div>
                {!prevNotApplicable && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input type="text" value={prevSchoolName} onChange={(e) => setPrevSchoolName(e.target.value)} placeholder="Previous School Name" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <input type="text" value={prevLastClass} onChange={(e) => setPrevLastClass(e.target.value)} placeholder="Last Class" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    <input type="text" value={prevTcNumber} onChange={(e) => setPrevTcNumber(e.target.value)} placeholder="TC Number" className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                )}
              </div>

              {/* Part 6: Documents */}
              <div className="space-y-3">
                <div className="font-bold text-sm text-blue-800 dark:text-blue-400">
                  ৬. ভর্তির নথিপত্র ও ছবি (External URL প্রস্তাবিত · ফ্রি প্ল্যান)
                </div>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docBirthCert} onChange={(e) => setDocBirthCert(e.target.checked)} />
                    জন্ম নিবন্ধন সনদ (Birth Certificate)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docPhoto} onChange={(e) => setDocPhoto(e.target.checked)} />
                    পাসপোর্ট ছবি (Photo)
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docGuardianNid} onChange={(e) => setDocGuardianNid(e.target.checked)} />
                    অভিভাবকের NID (Guardian NID)
                  </label>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  <UniversalFileUrlManager
                    lang={lang}
                    category="profile_photos"
                    scopeId={activeSchool.id}
                    schoolId={activeSchool.id}
                    titleBn="শিক্ষার্থীর ছবির HTTPS URL (ঐচ্ছিক)"
                    titleEn="Student Photo HTTPS URL (Optional)"
                    requireImage
                    allowOptionalStorageUpload={false}
                    compact
                    currentUrl={photoExternalUrl}
                    testIdPrefix="admission-student-photo-url"
                    onAttached={(res) => {
                      if (res.ok && res.url) setPhotoExternalUrl(res.url);
                    }}
                    onRemove={() => setPhotoExternalUrl('')}
                  />
                  <UniversalFileUrlManager
                    lang={lang}
                    category="documents"
                    scopeId={activeSchool.id}
                    schoolId={activeSchool.id}
                    titleBn="জন্ম সনদ / NID PDF URL (ঐচ্ছিক)"
                    titleEn="Birth Cert / NID PDF URL (Optional)"
                    allowOptionalStorageUpload={false}
                    compact
                    currentUrl={docExternalUrl}
                    testIdPrefix="admission-doc-url"
                    onAttached={(res) => {
                      if (res.ok && res.url) setDocExternalUrl(res.url);
                    }}
                    onRemove={() => setDocExternalUrl('')}
                  />
                </div>
              </div>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer">
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                data-testid="admission-submit-btn"
                type="submit"
                disabled={!hasConfiguredClasses || submitting}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold cursor-pointer"
              >
                {submitting
                  ? b('সংরক্ষণ হচ্ছে...', 'Saving...', lang)
                  : b('ভর্তি সম্পন্ন ও Auto ID তৈরি করুন', 'Complete Admission & Generate Auto ID', lang)}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
