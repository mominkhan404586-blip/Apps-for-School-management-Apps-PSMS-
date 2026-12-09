import React, { useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  CheckCircle2,
  Edit3,
  Info,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AddressSelection,
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  NoticeItem,
  SchoolRecord,
  TeacherApprovalCategory,
  TeacherRecord,
} from '../types';
import { ALL_CLASSES } from '../config/systemDefaults';
import { INITIAL_BD_LOCATIONS } from '../config/bdLocations';
import { b } from '../i18n/translations';
import {
  createEmptyAddressSelection,
  formatFullBdAddress,
} from '../utils/bdLocationEngine';
import {
  getTeacherCategoryMeta,
  TEACHER_APPROVAL_CATEGORIES,
  type TeacherEditPatch,
  type TeacherWorkflowActionPayload,
} from '../utils/teacherLifecycle';
import { CascadingLocationSelector } from './CascadingLocationSelector';

// 1. Edit Teacher Information Modal
export const TeacherEditModal: React.FC<{
  teacher: TeacherRecord | null;
  lang: Language;
  onClose: () => void;
  onSave: (teacherId: string, patch: TeacherEditPatch) => void;
}> = ({ teacher, lang, onClose, onSave }) => {
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [designation, setDesignation] = useState('');
  const [qualification, setQualification] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [branchName, setBranchName] = useState('');
  const [specialDuty, setSpecialDuty] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [performanceScore, setPerformanceScore] = useState(90);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!teacher) return;
    setNameBn(teacher.nameBn);
    setNameEn(teacher.nameEn);
    setDesignation(teacher.designation);
    setQualification(teacher.qualification);
    setJoiningDate(teacher.joiningDate);
    setMobile(teacher.mobile);
    setEmail(teacher.email ?? '');
    setBranchName(teacher.branchName ?? '');
    setSpecialDuty(teacher.specialDuty ?? '');
    setSubjectsText(teacher.subjects.join(', '));
    setSelectedClasses(teacher.assignedClasses);
    setPerformanceScore(teacher.performanceScore);
    setReason('');
    setError('');
  }, [teacher]);

  if (!teacher) return null;

  const toggleClass = (cls: string) => {
    setSelectedClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameBn.trim() || !designation.trim() || !mobile.trim()) {
      setError(
        b(
          'শিক্ষকের নাম, পদবি এবং মোবাইল নম্বর আবশ্যক।',
          'Teacher name, designation, and mobile number are required.',
          lang
        )
      );
      return;
    }
    const subjects = subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    onSave(teacher.id, {
      nameBn,
      nameEn,
      designation,
      qualification,
      joiningDate,
      mobile,
      email,
      branchName,
      specialDuty,
      subjects: subjects.length > 0 ? subjects : teacher.subjects,
      assignedClasses: selectedClasses.length > 0 ? selectedClasses : teacher.assignedClasses,
      performanceScore,
      reason,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {b('শিক্ষকের তথ্য সম্পাদনা (Edit Teacher Information)', 'Edit Teacher Information', lang)}
              </h3>
              <p className="text-xs text-slate-500">
                {teacher.nameBn} ({teacher.teacherCode}) · {teacher.schoolNameBn}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{b('নাম (বাংলা) *', 'Name (Bangla) *', lang)}</label>
                <input
                  type="text"
                  value={nameBn}
                  onChange={(e) => setNameBn(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('নাম (ইংরেজি)', 'Name (English)', lang)}</label>
                <input
                  type="text"
                  value={nameEn}
                  onChange={(e) => setNameEn(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('পদবি *', 'Designation *', lang)}</label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('শিক্ষাগত যোগ্যতা', 'Qualification', lang)}</label>
                <input
                  type="text"
                  value={qualification}
                  onChange={(e) => setQualification(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('মোবাইল নম্বর *', 'Mobile Number *', lang)}</label>
                <input
                  type="text"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('ইমেইল', 'Email', lang)}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('যোগদানের তারিখ', 'Joining Date', lang)}</label>
                <input
                  type="text"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('কর্মস্থল / শাখা', 'Workplace / Branch', lang)}</label>
                <input
                  type="text"
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">{b('নির্ধারিত বিষয়সমূহ (কমা দিয়ে)', 'Subjects (comma-separated)', lang)}</label>
                <input
                  type="text"
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">{b('বিশেষ / অতিরিক্ত দায়িত্ব', 'Special Duty', lang)}</label>
                <input
                  type="text"
                  value={specialDuty}
                  onChange={(e) => setSpecialDuty(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1.5">{b('শ্রেণি বরাদ্দ (Assigned Classes)', 'Assigned Classes', lang)}</label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_CLASSES.map((cls) => {
                  const checked = selectedClasses.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => toggleClass(cls)}
                      className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                        checked
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {cls}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">{b('পারফরম্যান্স স্কোর (০-১০০)', 'Performance Score', lang)}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={performanceScore}
                  onChange={(e) => setPerformanceScore(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">{b('সংশোধনের কারণ / অডিট নোট', 'Edit Reason / Audit Note', lang)}</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={b('যেমন: বার্ষিক রুটিন ও বিষয় হালনাগাদ', 'e.g. Updated subject allocation & profile details', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              {b('বাতিল', 'Cancel', lang)}
            </button>
            <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer">
              {b('তথ্য সংরক্ষণ করুন', 'Save Teacher Info', lang)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// 2. Unified 18-Category Teacher Approval & Change Workflow Modal
export const TeacherWorkflowActionModal: React.FC<{
  teacher: TeacherRecord | null;
  initialCategory?: TeacherApprovalCategory;
  schools: SchoolRecord[];
  lang: Language;
  onClose: () => void;
  onSubmit: (teacherId: string, payload: TeacherWorkflowActionPayload) => void;
}> = ({ teacher, initialCategory = 'promotion_approval', schools, lang, onClose, onSubmit }) => {
  const [category, setCategory] = useState<TeacherApprovalCategory>(initialCategory);
  const [targetSchoolId, setTargetSchoolId] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [selectedClasses, setSelectedClasses] = useState<string[]>([]);
  const [newJoiningDate, setNewJoiningDate] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [newDuty, setNewDuty] = useState('');
  const [leaveRange, setLeaveRange] = useState('2026-11-20 → 2026-12-05 (১৫ দিন)');
  const [retirementDate, setRetirementDate] = useState('2026-12-31');
  const [newMobile, setNewMobile] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newQualification, setNewQualification] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!teacher) return;
    setCategory(initialCategory);
    setTargetSchoolId(schools.find((s) => s.id !== teacher.schoolId)?.id ?? teacher.schoolId);
    setNewDesignation(teacher.designation);
    setSubjectsText(teacher.subjects.join(', '));
    setSelectedClasses(teacher.assignedClasses);
    setNewJoiningDate(teacher.joiningDate);
    setNewBranch(teacher.branchName ?? 'মূল ক্যাম্পাস');
    setNewDuty(teacher.specialDuty ?? '');
    setNewMobile(teacher.mobile);
    setNewEmail(teacher.email ?? '');
    setNewQualification(teacher.qualification);
    setReason('');
    setError('');
  }, [teacher, initialCategory, schools]);

  if (!teacher) return null;

  const meta = getTeacherCategoryMeta(category);
  const needsSchoolPicker =
    category === 'school_change' || category === 'transfer_approval' || category === 'other_school_joining';
  const needsDesignation = category === 'designation_change' || category === 'promotion_approval';
  const needsSubjects = category === 'subject_change' || category === 'class_subject_allocation';
  const needsClasses = category === 'class_subject_allocation';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError(b('অনুমোদন / পরিবর্তনের কারণ ও অডিট নোট লিখুন।', 'Please provide an approval reason / audit note.', lang));
      return;
    }
    const targetSchool = schools.find((s) => s.id === targetSchoolId);
    onSubmit(teacher.id, {
      category,
      targetSchoolId: needsSchoolPicker ? targetSchoolId : undefined,
      targetSchoolNameBn: needsSchoolPicker ? targetSchool?.nameBn : undefined,
      newDesignation: needsDesignation ? newDesignation : undefined,
      newSubjects: needsSubjects
        ? subjectsText.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
      newAssignedClasses: needsClasses ? selectedClasses : undefined,
      newJoiningDate: category === 'joining_date_correction' ? newJoiningDate : undefined,
      newBranch: category === 'workplace_branch_change' ? newBranch : undefined,
      newDuty: category === 'duty_change' ? newDuty : undefined,
      leaveRange: category === 'leave_absence_approval' ? leaveRange : undefined,
      retirementDate: category === 'retirement_approval' ? retirementDate : undefined,
      newMobile: category === 'important_info_change' ? newMobile : undefined,
      newEmail: category === 'important_info_change' ? newEmail : undefined,
      newQualification: category === 'important_info_change' ? newQualification : undefined,
      reason: reason.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {b('শিক্ষক অনুমোদন ও পরিবর্তন কার্যক্রম (১৮টি ধাপ)', 'Teacher Approval & Governance Workflow', lang)}
              </h3>
              <p className="text-xs text-slate-500">
                {teacher.nameBn} ({teacher.teacherCode}) · {teacher.schoolNameBn}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 text-xs">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 font-medium">
                {error}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">{b('কার্যক্রমের ধরন নির্বাচন করুন (১৮টি ক্যাটাগরি)', 'Select Approval / Change Category', lang)}</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TeacherApprovalCategory)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                {TEACHER_APPROVAL_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {b(c.labelBn, c.labelEn, lang)}
                  </option>
                ))}
              </select>
            </div>

            {/* How It Works Instruction Box */}
            <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-700 dark:text-blue-400" />
              <div>
                <div className="font-bold">{b('কিভাবে কাজ করবে (Workflow Instruction):', 'How This Step Works:', lang)}</div>
                <p className="mt-0.5">{b(meta.howItWorksBn, meta.howItWorksEn, lang)}</p>
              </div>
            </div>

            {needsSchoolPicker && (
              <div>
                <label className="block font-semibold mb-1">{b('গন্তব্য / নতুন বিদ্যালয় নির্বাচন করুন', 'Target / Destination School', lang)}</label>
                <select
                  value={targetSchoolId}
                  onChange={(e) => setTargetSchoolId(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameBn} ({s.code} · {s.district})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {needsDesignation && (
              <div>
                <label className="block font-semibold mb-1">{b('নতুন পদবি / পদোন্নতি পদ', 'New Designation', lang)}</label>
                <input
                  type="text"
                  value={newDesignation}
                  onChange={(e) => setNewDesignation(e.target.value)}
                  placeholder={b('যেমন: সিনিয়র শিক্ষক (গণিত) বা সহকারী প্রধান শিক্ষক', 'e.g. Senior Teacher (Math)', lang)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {needsSubjects && (
              <div>
                <label className="block font-semibold mb-1">{b('নতুন বিষয়সমূহ (কমা দিয়ে)', 'Subjects (comma-separated)', lang)}</label>
                <input
                  type="text"
                  value={subjectsText}
                  onChange={(e) => setSubjectsText(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {needsClasses && (
              <div>
                <label className="block font-semibold mb-1.5">{b('শ্রেণি বরাদ্দ', 'Assigned Classes', lang)}</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_CLASSES.map((cls) => {
                    const active = selectedClasses.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() =>
                          setSelectedClasses((prev) =>
                            prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
                          )
                        }
                        className={`px-2.5 py-1 rounded-md border font-semibold cursor-pointer ${
                          active
                            ? 'bg-blue-700 text-white border-blue-700'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {category === 'joining_date_correction' && (
              <div>
                <label className="block font-semibold mb-1">{b('সংশোধিত যোগদানের তারিখ', 'Corrected Joining Date', lang)}</label>
                <input
                  type="date"
                  value={newJoiningDate}
                  onChange={(e) => setNewJoiningDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            )}

            {category === 'workplace_branch_change' && (
              <div>
                <label className="block font-semibold mb-1">{b('নতুন কর্মস্থল / শাখা', 'New Branch / Shift', lang)}</label>
                <input
                  type="text"
                  value={newBranch}
                  onChange={(e) => setNewBranch(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {category === 'duty_change' && (
              <div>
                <label className="block font-semibold mb-1">{b('নতুন দায়িত্ব / অতিরিক্ত দায়িত্ব', 'New Duty / Responsibility', lang)}</label>
                <input
                  type="text"
                  value={newDuty}
                  onChange={(e) => setNewDuty(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {category === 'leave_absence_approval' && (
              <div>
                <label className="block font-semibold mb-1">{b('ছুটি / অনুপস্থিতির সময়কাল', 'Leave / Absence Period', lang)}</label>
                <input
                  type="text"
                  value={leaveRange}
                  onChange={(e) => setLeaveRange(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {category === 'retirement_approval' && (
              <div>
                <label className="block font-semibold mb-1">{b('অবসরের কার্যকর তারিখ', 'Effective Retirement Date', lang)}</label>
                <input
                  type="date"
                  value={retirementDate}
                  onChange={(e) => setRetirementDate(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            )}

            {category === 'important_info_change' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">{b('নতুন মোবাইল', 'Mobile', lang)}</label>
                  <input
                    type="text"
                    value={newMobile}
                    onChange={(e) => setNewMobile(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('নতুন ইমেইল', 'Email', lang)}</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('সংশোধিত যোগ্যতা', 'Qualification', lang)}</label>
                  <input
                    type="text"
                    value={newQualification}
                    onChange={(e) => setNewQualification(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">{b('অনুমোদন / পরিবর্তনের কারণ ও নির্দেশনা *', 'Reason & Official Order Reference *', lang)}</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={b('যেমন: অফিস আদেশ নং, যাচাইকৃত কারণ বা মন্তব্য লিখুন...', 'Enter official order ref, verified reason, or note...', lang)}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              {b('বাতিল', 'Cancel', lang)}
            </button>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {b('অনুমোদন ও সংরক্ষণ করুন', 'Approve & Apply Action', lang)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// 3. Send Teacher Notice Modal
export const TeacherNoticeModal: React.FC<{
  teacher: TeacherRecord | null;
  lang: Language;
  onClose: () => void;
  onSend: (teacher: TeacherRecord, notice: NoticeItem) => void;
}> = ({ teacher, lang, onClose, onSend }) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  if (!teacher) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    onSend(teacher, {
      id: `not-tch-${Date.now()}`,
      titleBn: title.trim(),
      titleEn: title.trim(),
      bodyBn: body.trim(),
      bodyEn: body.trim(),
      category: 'central',
      audience: 'teachers',
      date: 'এইমাত্র',
      schoolId: teacher.schoolId,
      author: 'কেন্দ্রীয় প্রশাসন (Central Admin)',
    });
    setTitle('');
    setBody('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" className="w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {b('শিক্ষককে নোটিশ ও সতর্কবার্তা পাঠান', 'Send Notice to Teacher', lang)}
              </h3>
              <p className="text-xs text-slate-500">{teacher.nameBn} ({teacher.teacherCode}) · {teacher.schoolNameBn}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">{b('নোটিশের শিরোনাম *', 'Notice Subject *', lang)}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={b('যেমন: প্রশিক্ষণ কর্মশালায় উপস্থিতি বা সনদ যাচাই', 'e.g. Training workshop attendance or verification', lang)}
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">{b('বিস্তারিত বার্তা *', 'Notice Message *', lang)}</label>
              <textarea
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder={b('শিক্ষক ও সংশ্লিষ্ট স্কুল অ্যাডমিনের জন্য বার্তা লিখুন...', 'Message will notify Teacher and School Admin...', lang)}
                className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>
          <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
              {b('বাতিল', 'Cancel', lang)}
            </button>
            <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer">
              <Send className="w-3.5 h-3.5" />
              {b('নোটিশ পাঠান', 'Send Notice', lang)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// 4. New Teacher Registration Modal (Part A Personal Info & Documents Only -> Global Teacher ID)
import { registerTeacherPartA } from '../utils/adminAndTeacherIdentityEngine';
import { resendVerificationWithCredentials } from '../firebase';
import type { PortalRegistrationOutcome } from './SchoolRegistrationModal';

export const NewTeacherRegistrationModal: React.FC<{
  open: boolean;
  schools?: SchoolRecord[];
  existingTeachers?: TeacherRecord[];
  locationDb?: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  lang: Language;
  onClose: () => void;
  onRegister: (
    teacher: TeacherRecord,
    password?: string
  ) => Promise<PortalRegistrationOutcome | void> | PortalRegistrationOutcome | void;
}> = ({ open, existingTeachers = [], locationDb = INITIAL_BD_LOCATIONS, postcodes = [], lang, onClose, onRegister }) => {
  const [nameBn, setNameBn] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [dob, setDob] = useState('1994-03-15');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [nationality, setNationality] = useState('Bangladeshi');
  const [nidNumber, setNidNumber] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [presentAddress, setPresentAddress] = useState('');
  const [permanentAddress, setPermanentAddress] = useState('');
  const [samePermanentAsPresent, setSamePermanentAsPresent] = useState(true);
  const [addressSel, setAddressSel] = useState<AddressSelection>(() =>
    createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' })
  );
  const [docNid, setDocNid] = useState(true);
  const [docCert, setDocCert] = useState(true);
  const [docPhoto, setDocPhoto] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdTeacher, setCreatedTeacher] = useState<TeacherRecord | null>(null);
  const [savedPasswordForResend, setSavedPasswordForResend] = useState('');
  const [verificationSent, setVerificationSent] = useState(true);
  const [verificationWarning, setVerificationWarning] = useState<string | undefined>(undefined);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendNotice, setResendNotice] = useState<string | null>(null);

  if (!open) return null;

  const resetAndClose = () => {
    setCreatedTeacher(null);
    setSavedPasswordForResend('');
    setVerificationSent(true);
    setVerificationWarning(undefined);
    setResendBusy(false);
    setResendNotice(null);
    setNameBn('');
    setNameEn('');
    setNidNumber('');
    setMobile('');
    setEmail('');
    setPassword('');
    setPresentAddress('');
    setPermanentAddress('');
    setSamePermanentAsPresent(true);
    setAddressSel(createEmptyAddressSelection({ addressSource: 'AUTOMATIC', areaMode: 'rural' }));
    setError('');
    setSubmitting(false);
    onClose();
  };

  const handleResendVerification = async () => {
    if (!createdTeacher?.email || !savedPasswordForResend) return;
    setResendBusy(true);
    setResendNotice(null);
    try {
      const res = await resendVerificationWithCredentials(
        createdTeacher.email,
        savedPasswordForResend
      );
      if (res.alreadyVerified) {
        setVerificationSent(true);
        setVerificationWarning(undefined);
        setResendNotice(
          b(
            'এই ইমেইলটি ইতোমধ্যেই ভেরিফাইড! অ্যাডমিন অনুমোদনের পর লগইন করতে পারবেন।',
            'This Gmail is already verified! You can sign in once Admin approves your account.',
            lang
          )
        );
      } else if (res.sent) {
        setVerificationSent(true);
        setVerificationWarning(undefined);
        setResendNotice(
          b(
            `${createdTeacher.email} ঠিকানায় পুনরায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইনবক্স ও স্প্যাম দেখুন।`,
            `Verification email resent to ${createdTeacher.email}. Check Inbox & Spam.`,
            lang
          )
        );
      } else {
        setResendNotice(
          res.errorMessage ||
            b(
              'ভেরিফিকেশন ইমেইল পাঠানো যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
              'Failed to send verification email. Please try again shortly.',
              lang
            )
        );
      }
    } finally {
      setResendBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(
        b(
          'অ্যাকাউন্ট ভেরিফিকেশন ও লগইনের জন্য সঠিক ইমেইল ঠিকানা দেওয়া আবশ্যক।',
          'A valid email address is required for Firebase Auth verification.',
          lang
        )
      );
      return;
    }
    if (!password.trim() || password.trim().length < 6) {
      setError(
        b(
          'লগইনের জন্য কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।',
          'Please set a password of at least 6 characters.',
          lang
        )
      );
      return;
    }
    const docs: string[] = [];
    if (docNid) docs.push('জাতীয়_পরিচয়পত্র_(NID).pdf');
    if (docCert) docs.push('শিক্ষাগত_সনদপত্র.pdf');
    if (docPhoto) docs.push('শিক্ষকের_ছবি.jpg');

    const result = registerTeacherPartA(existingTeachers, {
      nameBn,
      nameEn,
      dob,
      gender,
      nationality,
      nidNumber,
      mobile,
      email: cleanEmail,
      presentAddress,
      permanentAddress,
      documents: docs,
    });

    if (!result.ok || !result.teacher) {
      setError(b(result.errorBn ?? 'তথ্য সঠিক নয়', result.errorEn ?? 'Invalid input', lang));
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await onRegister(result.teacher, password.trim());
      if (outcome && outcome.ok === false) {
        setError(
          outcome.error ||
            b(
              'শিক্ষক নিবন্ধন ডাটাবেজে সংরক্ষণ করা যায়নি।',
              'Failed to save teacher registration to database.',
              lang
            )
        );
        return;
      }
      setSavedPasswordForResend(password.trim());
      setVerificationSent(outcome ? outcome.verificationEmailSent !== false : true);
      setVerificationWarning(outcome?.verificationErrorMessage);
      setResendNotice(null);
      setCreatedTeacher(result.teacher);
      setError('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {b('গ্লোবাল শিক্ষক নিবন্ধন (অংশ-ক: ব্যক্তিগত তথ্য ও ডকুমেন্ট)', 'Global Teacher Registration (Part A: Personal Info & Docs)', lang)}
              </h3>
              <p className="text-[11px] text-slate-500">
                {b(
                  'প্রাথমিক নিবন্ধনে কোনো বিদ্যালয় নির্বাচন নেই — আজীবন কার্যকর TCH-2026-XXXXXX আইডি পাবেন।',
                  'No school selection during Part A — generates your permanent Global Teacher ID (TCH-2026-XXXXXX).',
                  lang
                )}
              </p>
            </div>
          </div>
          <button type="button" onClick={resetAndClose} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdTeacher ? (
          <div className="p-6 space-y-4 text-xs" data-testid="teacher-reg-receipt">
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                verificationSent
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                  : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800'
              }`}
            >
              <div className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                ✅ {b('অংশ-ক নিবন্ধন সম্পন্ন ও গ্লোবাল টিচার আইডি তৈরি হয়েছে!', 'Part A Registration Complete — Global Teacher ID Generated!', lang)}
              </div>
              <div className="text-base font-mono font-bold text-slate-900 dark:text-white">
                Global Teacher ID: {createdTeacher.teacherCode} · {createdTeacher.email}
              </div>
              {verificationSent ? (
                <p className="text-slate-600 dark:text-slate-300">
                  {b(
                    `${createdTeacher.email} ঠিকানায় ভেরিফিকেশন ইমেইল পাঠানো হয়েছে। ইমেইল যাচাই এবং অ্যাডমিনের অনুমোদনের পর আপনার গ্লোবাল টিচার আইডি বা ইমেইল দিয়ে লগইন করতে পারবেন।`,
                    `A verification email has been sent to ${createdTeacher.email}. Once your email is verified and Central Admin approves your application, you can sign in to complete Part B and apply to join schools.`,
                    lang
                  )}
                </p>
              ) : (
                <p className="text-amber-800 dark:text-amber-200">
                  {verificationWarning ||
                    b(
                      'শিক্ষক অ্যাকাউন্ট তৈরি হয়েছে কিন্তু ভেরিফিকেশন ইমেইল তাৎক্ষণিক পাঠানো যায়নি। নিচের বাটন থেকে পুনরায় পাঠান।',
                      'Teacher account saved, but the verification email could not be dispatched immediately. Use the Resend button below.',
                      lang
                    )}
                </p>
              )}
              {resendNotice && (
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 bg-white/70 dark:bg-slate-900/60 p-2 rounded-lg">
                  {resendNotice}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {createdTeacher.email && savedPasswordForResend && (
                <button
                  type="button"
                  disabled={resendBusy}
                  data-testid="teacher-reg-resend-btn"
                  onClick={() => void handleResendVerification()}
                  className="px-3.5 py-2 rounded-lg border border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer disabled:opacity-60"
                >
                  {resendBusy
                    ? b('পাঠানো হচ্ছে...', 'Sending...', lang)
                    : b('পুনরায় ভেরিফিকেশন ইমেইল পাঠান', 'Resend Verification Email', lang)}
                </button>
              )}
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-2 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
              >
                {b('ঠিক আছে', 'Done', lang)}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3 text-xs">
              {error && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">{b('পূর্ণ নাম (বাংলা) *', 'Full Name (Bangla) *', lang)}</label>
                  <input
                    type="text"
                    required
                    value={nameBn}
                    onChange={(e) => setNameBn(e.target.value)}
                    placeholder={b('শিক্ষকের পূর্ণ নাম (বাংলায়)', 'Teacher full name in Bangla', lang)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('পূর্ণ নাম (ইংরেজি)', 'Full Name (English)', lang)}</label>
                  <input
                    type="text"
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('জন্ম তারিখ *', 'Date of Birth *', lang)}</label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('লিঙ্গ (Gender)', 'Gender', lang)}</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Male">{b('পুরুষ (Male)', 'Male', lang)}</option>
                    <option value="Female">{b('নারী (Female)', 'Female', lang)}</option>
                    <option value="Other">{b('অন্যান্য (Other)', 'Other', lang)}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('জাতীয়তা (Nationality)', 'Nationality', lang)}</label>
                  <input
                    type="text"
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('জাতীয় পরিচয়পত্র (NID) নম্বর *', 'NID Number *', lang)}</label>
                  <input
                    type="text"
                    required
                    value={nidNumber}
                    onChange={(e) => setNidNumber(e.target.value)}
                    placeholder="1994XXXXXXXXX"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('মোবাইল নম্বর *', 'Mobile Number *', lang)}</label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('ইমেইল (ভেরিফিকেশনের জন্য আবশ্যক) *', 'Email *', lang)}</label>
                  <input
                    type="email"
                    required
                    data-testid="teacher-reg-email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teacher@example.com"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">{b('পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *', 'Password (min 6 chars) *', lang)}</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    data-testid="teacher-reg-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2 space-y-2.5 pt-1">
                  <CascadingLocationSelector
                    value={addressSel}
                    onChange={(next) => {
                      setAddressSel(next);
                      const formatted = formatFullBdAddress(next, lang);
                      if (formatted) {
                        setPresentAddress(formatted);
                        if (samePermanentAsPresent) setPermanentAddress(formatted);
                      }
                    }}
                    locationDb={locationDb}
                    postcodes={postcodes}
                    lang={lang}
                    compact={true}
                    allowManualFallback={true}
                    allowAreaModeSwitch={true}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">{b('বর্তমান ঠিকানা', 'Present Address', lang)}</label>
                      <input
                        type="text"
                        value={presentAddress}
                        onChange={(e) => {
                          setPresentAddress(e.target.value);
                          if (samePermanentAsPresent) setPermanentAddress(e.target.value);
                        }}
                        placeholder={b('গ্রাম/মহল্লা, ইউনিয়ন/ওয়ার্ড, উপজেলা, জেলা', 'Village/Area, Union/Ward, Upazila, District', lang)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-semibold">{b('স্থায়ী ঠিকানা', 'Permanent Address', lang)}</label>
                        <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer text-slate-500">
                          <input
                            type="checkbox"
                            checked={samePermanentAsPresent}
                            onChange={(e) => {
                              setSamePermanentAsPresent(e.target.checked);
                              if (e.target.checked) setPermanentAddress(presentAddress);
                            }}
                          />
                          {b('একই', 'Same', lang)}
                        </label>
                      </div>
                      <input
                        type="text"
                        value={permanentAddress}
                        onChange={(e) => {
                          setSamePermanentAsPresent(false);
                          setPermanentAddress(e.target.value);
                        }}
                        placeholder={b('স্থায়ী ঠিকানা লিখুন', 'Permanent address', lang)}
                        className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="font-semibold mb-1.5">
                  {b('সংযুক্ত ডকুমেন্টসমূহ (Part A Documents)', 'Supporting Documents (Part A)', lang)}
                </div>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docNid} onChange={(e) => setDocNid(e.target.checked)} />
                    <span>{b('জাতীয় পরিচয়পত্র (NID)', 'National ID (NID)', lang)}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docCert} onChange={(e) => setDocCert(e.target.checked)} />
                    <span>{b('শিক্ষাগত সনদপত্র', 'Academic Certificate', lang)}</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={docPhoto} onChange={(e) => setDocPhoto(e.target.checked)} />
                    <span>{b('পাসপোর্ট সাইজ ছবি', 'Passport Photo', lang)}</span>
                  </label>
                </div>
              </div>
            </div>
            <div className="shrink-0 flex justify-end gap-2 px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <button
                type="button"
                disabled={submitting}
                onClick={resetAndClose}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="teacher-reg-submit-btn"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? b('সংরক্ষণ হচ্ছে...', 'Saving...', lang)
                  : b('নিবন্ধন জমা ও ID তৈরি করুন', 'Submit Part A & Generate Teacher ID', lang)}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
