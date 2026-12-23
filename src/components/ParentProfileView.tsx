import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  GraduationCap,
  LayoutDashboard,
  Mail,
  MapPin,
  PauseCircle,
  Phone,
  Play,
  PowerOff,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AddressSelection,
  AssignmentItem,
  AuditLogEntry,
  BdLocationDatabase,
  BdPostcodeRecord,
  ClassworkItem,
  CurriculumUnit,
  DailyLessonHomeworkItem,
  ExamRecord,
  ExamRoutineRecord,
  FeeRecord,
  GradingRuleItem,
  HolidayPlanRecord,
  Language,
  LeaveRequestItem,
  MasterRoutineRecord,
  NoticeItem,
  NotificationItem,
  NotificationPreferences,
  OfficialDocumentRecord,
  OfficialDocumentTemplate,
  ParentAccountRecord,
  ProfileVerificationStatus,
  RoutineSlot,
  SchoolDailyOperationsState,
  SchoolRecord,
  StudentAttendanceHistoryEntry,
  StudentRecord,
  StudyMaterialItem,
  TeacherMessageItem,
  TeacherRecord,
} from '../types';
import { b } from '../i18n/translations';
import { INITIAL_BD_LOCATIONS } from '../config/bdLocations';
import { createEmptyAddressSelection, formatFullBdAddress } from '../utils/bdLocationEngine';
import { PARENT_NAV } from './Sidebar';
import { GuardianViews } from './GuardianViews';
import {
  computeParentSectorSummary,
  isParentActiveStatus,
  isParentInactiveStatus,
  isParentPendingStatus,
  isParentRejectedStatus,
  isParentSuspendedStatus,
  type ParentProfileEditPatch,
} from '../utils/parentLifecycle';
import { resolveGenderAwareAvatar } from '../utils/userAccountProfileEngine';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '../utils/notificationAndNoticeEngine';
import type { ConfirmDialogState } from './Modals';
import { CascadingLocationSelector } from './CascadingLocationSelector';

export type ParentProfileSubTab = 'overview' | 'children' | 'dashboard_visit' | 'activity';

interface ParentEditModalProps {
  parent: ParentAccountRecord | null;
  lang: Language;
  locationDb?: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  onClose: () => void;
  onSave: (parentId: string, patch: ParentProfileEditPatch) => void;
}

export const ParentEditModal: React.FC<ParentEditModalProps> = ({
  parent,
  lang,
  locationDb = INITIAL_BD_LOCATIONS,
  postcodes = [],
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(parent?.name ?? '');
  const [mobile, setMobile] = useState(parent?.mobile ?? '');
  const [email, setEmail] = useState(parent?.email ?? '');
  const [address, setAddress] = useState(parent?.address ?? '');
  const [showLocPicker, setShowLocPicker] = useState(false);
  const [addressSel, setAddressSel] = useState<AddressSelection>(() =>
    createEmptyAddressSelection()
  );
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other'>(
    parent?.gender === 'Female' || parent?.gender === 'Male' || parent?.gender === 'Other'
      ? parent.gender
      : 'Other'
  );
  const [photoUrl, setPhotoUrl] = useState(parent?.photoUrl ?? '');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!parent) return;
    setName(parent.name ?? '');
    setMobile(parent.mobile ?? '');
    setEmail(parent.email ?? '');
    setAddress(parent.address ?? '');
    setGender(
      parent.gender === 'Female' || parent.gender === 'Male' || parent.gender === 'Other'
        ? parent.gender
        : 'Other'
    );
    setPhotoUrl(parent.photoUrl ?? '');
    setFormError('');
  }, [parent]);

  if (!parent) return null;

  const previewAvatar = resolveGenderAwareAvatar({
    photoUrl,
    gender,
    role: 'guardian',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !mobile.trim()) {
      setFormError(
        b('অভিভাবকের নাম ও মোবাইল নম্বর আবশ্যক।', 'Parent name and mobile number are required.', lang)
      );
      return;
    }
    onSave(parent.id, {
      name: name.trim(),
      mobile: mobile.trim(),
      email: email.trim(),
      address: address.trim(),
      gender,
      photoUrl: photoUrl.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        data-testid="parent-edit-modal"
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Edit3 className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('অভিভাবকের তথ্য সম্পাদনা', 'Edit Parent Profile', lang)}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={b('বন্ধ করুন', 'Close', lang)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-xs">
          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
            <img
              src={previewAvatar}
              alt={name || parent.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-300 dark:border-slate-700"
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {name || parent.name}
              </div>
              <div className="text-[11px] font-mono text-slate-500">{parent.uniqueIdCode}</div>
            </div>
            {photoUrl && (
              <button
                type="button"
                onClick={() => setPhotoUrl('')}
                className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {b('ডিফল্ট ছবি', 'Default Avatar', lang)}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">{b('পূর্ণ নাম *', 'Full Name *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('লিঙ্গ', 'Gender', lang)}</label>
              <select
                data-testid="parent-edit-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value as 'Male' | 'Female' | 'Other')}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="Male">{b('পুরুষ (Male)', 'Male', lang)}</option>
                <option value="Female">{b('নারী (Female)', 'Female', lang)}</option>
                <option value="Other">{b('অন্যান্য (Other)', 'Other', lang)}</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('মোবাইল নম্বর *', 'Mobile Number *', lang)}</label>
              <input
                type="text"
                required
                data-testid="parent-edit-mobile"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1">{b('ইমেইল', 'Email', lang)}</label>
              <input
                type="email"
                data-testid="parent-edit-email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-semibold">{b('ঠিকানা', 'Address', lang)}</label>
              <button
                type="button"
                onClick={() => setShowLocPicker((v) => !v)}
                className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                {showLocPicker
                  ? b('ড্রপডাউন লুকান', 'Hide BD Location Selector', lang)
                  : b('BD বিভাগ-জেলা-উপজেলা থেকে বাছাই করুন', 'Select via BD Locations', lang)}
              </button>
            </div>
            {showLocPicker && (
              <CascadingLocationSelector
                value={addressSel}
                onChange={(next) => {
                  setAddressSel(next);
                  const formatted = formatFullBdAddress(next, lang);
                  if (formatted) setAddress(formatted);
                }}
                locationDb={locationDb}
                postcodes={postcodes}
                lang={lang}
                compact={true}
                allowManualFallback={true}
                allowAreaModeSwitch={true}
              />
            )}
            <input
              type="text"
              data-testid="parent-edit-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder={b('গ্রাম/মহল্লা, উপজেলা, জেলা', 'Village/Area, Upazila, District', lang)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">{b('ছবির URL (ঐচ্ছিক)', 'Profile Photo URL (Optional)', lang)}</label>
            <input
              type="url"
              data-testid="parent-edit-photo"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          {formError && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
            >
              {b('বাতিল', 'Cancel', lang)}
            </button>
            <button
              type="submit"
              data-testid="parent-edit-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {b('পরিবর্তন সংরক্ষণ করুন', 'Save Changes', lang)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ParentProfileViewProps {
  parent: ParentAccountRecord;
  actorRole: 'central_admin' | 'school_admin';
  scopedSchoolId?: string;
  initialSubTab?: ParentProfileSubTab;
  lang: Language;
  schools: SchoolRecord[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  routineSlots: RoutineSlot[];
  masterRoutines?: MasterRoutineRecord[];
  exams: ExamRecord[];
  assignments: AssignmentItem[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  notifications: NotificationItem[];
  notificationPreferences?: NotificationPreferences;
  attendanceHistory?: StudentAttendanceHistoryEntry[];
  leaveRequests: LeaveRequestItem[];
  messages: TeacherMessageItem[];
  auditLogs: AuditLogEntry[];
  dailyOps?: SchoolDailyOperationsState[];
  holidayPlans?: HolidayPlanRecord[];
  classworks?: ClassworkItem[];
  curriculumUnits?: CurriculumUnit[];
  studyMaterials?: StudyMaterialItem[];
  gradingRules?: GradingRuleItem[];
  dailyLessons?: DailyLessonHomeworkItem[];
  examRoutines?: ExamRoutineRecord[];
  officialDocuments?: OfficialDocumentRecord[];
  documentTemplates?: OfficialDocumentTemplate[];
  onBack: () => void;
  onOpenConfirm: (cfg: Omit<ConfirmDialogState, 'open'>) => void;
  onUpdateParentStatus: (
    parentId: string,
    status: ProfileVerificationStatus,
    reason: string
  ) => void;
  onEditParent?: (parentId: string, patch: ParentProfileEditPatch) => void;
  onInspectStudent?: (student: StudentRecord) => void;
}

export const ParentProfileView: React.FC<ParentProfileViewProps> = ({
  parent,
  actorRole,
  scopedSchoolId,
  initialSubTab = 'overview',
  lang,
  schools,
  students,
  teachers,
  routineSlots,
  masterRoutines = [],
  exams,
  assignments,
  fees,
  notices,
  notifications,
  notificationPreferences,
  attendanceHistory = [],
  leaveRequests,
  messages,
  auditLogs,
  dailyOps = [],
  holidayPlans = [],
  classworks = [],
  curriculumUnits = [],
  studyMaterials = [],
  gradingRules = [],
  dailyLessons = [],
  examRoutines = [],
  officialDocuments = [],
  documentTemplates = [],
  onBack,
  onOpenConfirm,
  onUpdateParentStatus,
  onEditParent,
  onInspectStudent,
}) => {
  const [subTab, setSubTab] = useState<ParentProfileSubTab>(initialSubTab);
  const [portalTab, setPortalTab] = useState<string>('dashboard');
  const [visitNotice, setVisitNotice] = useState<string | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const sector = useMemo(
    () =>
      computeParentSectorSummary(
        parent,
        students,
        schools,
        actorRole === 'school_admin' ? scopedSchoolId : undefined
      ),
    [parent, students, schools, actorRole, scopedSchoolId]
  );

  // Strict school isolation: School Admin only receives children belonging to their authorized school
  const portalChildren = useMemo(() => {
    const inSchool = sector.linkedChildren.filter((c) => c.isInActorSchool).map((c) => c.student);
    const others = sector.linkedChildren.filter((c) => !c.isInActorSchool).map((c) => c.student);
    return actorRole === 'school_admin' ? inSchool : [...inSchool, ...others];
  }, [sector.linkedChildren, actorRole]);

  const [selectedChildId, setSelectedChildId] = useState<string>(portalChildren[0]?.id ?? '');

  useEffect(() => {
    setSubTab(initialSubTab);
    setPortalTab('dashboard');
    setVisitNotice(null);
  }, [initialSubTab, parent.id]);

  useEffect(() => {
    if (!portalChildren.some((c) => c.id === selectedChildId)) {
      setSelectedChildId(portalChildren[0]?.id ?? '');
    }
  }, [portalChildren, selectedChildId]);

  const activeChild = portalChildren.find((c) => c.id === selectedChildId) ?? portalChildren[0];
  const activeChildSchool = activeChild
    ? schools.find((sc) => sc.id === activeChild.schoolId)
    : actorRole === 'school_admin'
      ? schools.find((sc) => sc.id === scopedSchoolId)
      : schools.find((sc) => sc.id === parent.schoolId) ?? schools[0];

  const primarySchool =
    schools.find((sc) => sc.id === (actorRole === 'school_admin' ? scopedSchoolId : parent.schoolId)) ??
    activeChildSchool;

  const resolvedAvatar = resolveGenderAwareAvatar({
    photoUrl: parent.photoUrl,
    gender: parent.gender,
    role: 'guardian',
  });

  const parentAuditLogs = useMemo(
    () =>
      auditLogs.filter(
        (l) =>
          l.targetName.includes(parent.uniqueIdCode) ||
          l.targetName.includes(parent.name) ||
          l.targetName.includes(parent.username) ||
          (l.oldValue && l.oldValue.includes(parent.id)) ||
          (l.newValue && l.newValue.includes(parent.id)) ||
          (l.requestId && l.requestId.includes(parent.id))
      ),
    [auditLogs, parent]
  );

  const isActive = isParentActiveStatus(parent.verificationStatus);
  const isInactive = isParentInactiveStatus(parent.verificationStatus);
  const isPending = isParentPendingStatus(parent.verificationStatus);
  const isSuspended = isParentSuspendedStatus(parent.verificationStatus);
  const isRejected = isParentRejectedStatus(parent.verificationStatus);

  const statusTone = (st: ProfileVerificationStatus) => {
    if (isParentActiveStatus(st)) {
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800';
    }
    if (isParentPendingStatus(st)) {
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800';
    }
    if (isParentSuspendedStatus(st)) {
      return 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-400 border-orange-200 dark:border-orange-800';
    }
    if (isParentInactiveStatus(st) || isParentRejectedStatus(st)) {
      return 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800';
    }
    return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  };

  const statusLabel = (st: ProfileVerificationStatus) => {
    if (isParentActiveStatus(st)) return b('সক্রিয় ও অনুমোদিত (Active)', 'Active & Approved', lang);
    if (st === 'reverification_required') return b('পুনরায় যাচাই প্রয়োজন', 'Re-verification Required', lang);
    if (isParentPendingStatus(st)) return b('অনুমোদনের অপেক্ষায় (Pending)', 'Pending Approval', lang);
    if (isParentSuspendedStatus(st)) return b('সাময়িক স্থগিত (Suspended)', 'Suspended', lang);
    if (isParentInactiveStatus(st)) return b('নিষ্ক্রিয় (Inactive)', 'Inactive / Deactivated', lang);
    if (isParentRejectedStatus(st)) return b('প্রত্যাখ্যাত (Rejected)', 'Rejected', lang);
    return st;
  };

  const tabs: { id: ParentProfileSubTab; labelBn: string; labelEn: string }[] = [
    { id: 'overview', labelBn: 'অভিভাবক তথ্য ও সেক্টর', labelEn: 'Profile & Sector Summary' },
    {
      id: 'children',
      labelBn: `সন্তান তালিকা (${sector.totalChildrenCount} জন)`,
      labelEn: `Linked Children (${sector.totalChildrenCount})`,
    },
    {
      id: 'dashboard_visit',
      labelBn: 'অভিভাবক ড্যাশবোর্ড (Visit Portal)',
      labelEn: 'Parent Dashboard (Visit Portal)',
    },
    { id: 'activity', labelBn: 'অডিট ও স্ট্যাটাস ইতিহাস', labelEn: 'Activity & Audit' },
  ];

  const visitPortalTabs = PARENT_NAV.filter((item) => item.id !== 'settings');

  const notifyReadOnly = (actionLabelBn: string, actionLabelEn: string) => {
    setVisitNotice(
      b(
        `Visit Mode পর্যবেক্ষণ: "${actionLabelBn}" মূল অভিভাবক সেশনে সক্রিয় থাকবে।`,
        `Visit Mode Preview: "${actionLabelEn}" is active in the Parent's own session.`,
        lang
      )
    );
  };

  return (
    <div className="space-y-5" data-testid="parent-profile-view">
      {/* Top Header & Lifecycle Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {parent.coverImageUrl && (
          <div className="relative h-28 sm:h-36 w-full bg-slate-900 overflow-hidden">
            <img
              src={parent.coverImageUrl}
              alt={b(`${parent.name} কভার ফটো`, `${parent.name} cover photo`, lang)}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent pointer-events-none" />
          </div>
        )}
        <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {b('অভিভাবক তালিকায় ফিরে যান', 'Back to Parent Directory', lang)}
            </button>

            <div className="flex items-start gap-3.5">
              <img
                src={resolvedAvatar}
                alt={parent.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg font-bold text-slate-900 dark:text-white">{parent.name}</h1>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusTone(
                      parent.verificationStatus
                    )}`}
                    data-testid="parent-profile-status-badge"
                  >
                    {statusLabel(parent.verificationStatus)}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold"
                    data-testid="parent-sector-child-count-badge"
                  >
                    <Users className="w-3 h-3" />
                    {actorRole === 'school_admin' && sector.outOfScopeChildrenCount > 0
                      ? b(
                          `সেক্টর সন্তান: মোট ${sector.totalChildrenCount} জন (এই বিদ্যালয়ে ${sector.inScopeChildrenCount} জন)`,
                          `Sector Children: ${sector.totalChildrenCount} total (${sector.inScopeChildrenCount} in school)`,
                          lang
                        )
                      : b(
                          `সেক্টর সন্তান: ${sector.totalChildrenCount} জন`,
                          `Parent Sector: ${sector.totalChildrenCount} ${
                            sector.totalChildrenCount === 1 ? 'Child' : 'Children'
                          }`,
                          lang
                        )}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400">
                    {parent.uniqueIdCode}
                  </span>
                  <span>@{parent.username}</span>
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    {parent.mobile}
                  </span>
                  {parent.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3 h-3" />
                      {parent.email}
                    </span>
                  )}
                  {parent.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {parent.address}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Direct Lifecycle Controls */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {onEditParent && (
              <button
                type="button"
                onClick={() => setEditModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                data-testid="parent-edit-profile-btn"
              >
                <Edit3 className="w-3.5 h-3.5" />
                {b('তথ্য সম্পাদনা', 'Edit Profile', lang)}
              </button>
            )}

            {subTab !== 'dashboard_visit' && (
              <button
                type="button"
                onClick={() => setSubTab('dashboard_visit')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                data-testid="visit-parent-portal-btn"
              >
                <Eye className="w-3.5 h-3.5" />
                {b('পোর্টাল ভিজিট করুন', 'Visit Parent Portal', lang)}
              </button>
            )}

            {(isPending || isRejected) && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('অভিভাবক অ্যাকাউন্ট অনুমোদন', 'Approve Parent Account', lang),
                    message: b(
                      `আপনি কি "${parent.name}" (${parent.uniqueIdCode}) অভিভাবক অ্যাকাউন্টটি অনুমোদন ও সক্রিয় করতে চান?`,
                      `Approve and activate Parent account "${parent.name}" (${parent.uniqueIdCode})?`,
                      lang
                    ),
                    confirmLabel: b('অনুমোদন করুন', 'Approve', lang),
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'verified', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                data-testid="parent-approve-btn"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {b('Approve (অনুমোদন)', 'Approve', lang)}
              </button>
            )}

            {isPending && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('অভিভাবক আবেদন প্রত্যাখ্যান (Reject)', 'Reject Parent Application', lang),
                    message: b(
                      `"${parent.name}"-এর আবেদন প্রত্যাখ্যান (Reject) করার কারণ লিখুন:`,
                      `Provide a reason to reject "${parent.name}":`,
                      lang
                    ),
                    confirmLabel: b('Reject করুন', 'Reject', lang),
                    danger: true,
                    requireReason: true,
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'rejected', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100 cursor-pointer"
                data-testid="parent-reject-btn"
              >
                <Ban className="w-3.5 h-3.5" />
                {b('Reject (প্রত্যাখ্যান)', 'Reject', lang)}
              </button>
            )}

            {isActive && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('অভিভাবক অ্যাকাউন্ট স্থগিত (Suspend)', 'Suspend Parent Account', lang),
                    message: b(
                      `"${parent.name}" অ্যাকাউন্ট সাময়িকভাবে স্থগিত করতে কারণ উল্লেখ করুন। স্থগিত থাকা অবস্থায় লগইন বন্ধ থাকবে।`,
                      `Provide a reason to suspend "${parent.name}". Login will be blocked while suspended.`,
                      lang
                    ),
                    confirmLabel: b('Suspend করুন', 'Suspend Account', lang),
                    danger: true,
                    requireReason: true,
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'suspended', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold hover:bg-amber-100 cursor-pointer"
                data-testid="parent-suspend-btn"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                {b('Suspend (স্থগিত)', 'Suspend', lang)}
              </button>
            )}

            {isSuspended && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('স্থগিতাদেশ প্রত্যাহার (Unsuspend)', 'Unsuspend Parent Account', lang),
                    message: b(
                      `"${parent.name}" অ্যাকাউন্টের স্থগিতাদেশ তুলে নিয়ে আবার সক্রিয় করবেন?`,
                      `Lift suspension and restore login access for "${parent.name}"?`,
                      lang
                    ),
                    confirmLabel: b('Unsuspend করুন', 'Unsuspend', lang),
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'verified', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                data-testid="parent-unsuspend-btn"
              >
                <Play className="w-3.5 h-3.5" />
                {b('Unsuspend (সচল করুন)', 'Unsuspend', lang)}
              </button>
            )}

            {!isInactive && !isRejected && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('অ্যাকাউন্ট নিষ্ক্রিয় করুন (Deactivate)', 'Deactivate Parent Account', lang),
                    message: b(
                      `"${parent.name}" অ্যাকাউন্টটি Deactivate করলে অভিভাবক লগইন করতে পারবেন না (তথ্য সংরক্ষিত থাকবে এবং পরে Reactivate করা যাবে)।`,
                      `Deactivating "${parent.name}" blocks login while preserving all linked student records for future reactivation.`,
                      lang
                    ),
                    confirmLabel: b('Deactivate করুন', 'Deactivate', lang),
                    danger: true,
                    requireReason: true,
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'deactivated', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold hover:bg-red-100 cursor-pointer"
                data-testid="parent-deactivate-btn"
              >
                <PowerOff className="w-3.5 h-3.5" />
                {b('Deactivate (নিষ্ক্রিয়)', 'Deactivate', lang)}
              </button>
            )}

            {isInactive && (
              <button
                type="button"
                onClick={() =>
                  onOpenConfirm({
                    title: b('অ্যাকাউন্ট পুনরায় সক্রিয় (Activate)', 'Activate / Reactivate Parent Account', lang),
                    message: b(
                      `"${parent.name}" অভিভাবক অ্যাকাউন্টটি পুনরায় সক্রিয় (Activate) করে লগইন অনুমতি দেবেন?`,
                      `Reactivate "${parent.name}" and restore Parent Portal access?`,
                      lang
                    ),
                    confirmLabel: b('Activate করুন', 'Activate', lang),
                    onConfirm: (reason) => onUpdateParentStatus(parent.id, 'verified', reason),
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                data-testid="parent-reactivate-btn"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {b('Activate (পুনঃসক্রিয়)', 'Activate / Reactivate', lang)}
              </button>
            )}
          </div>
        </div>

        {(isSuspended || isInactive || isRejected) &&
          (parent.suspensionReason ||
            parent.deactivationReason ||
            parent.rejectionReason ||
            parent.lastStatusReason) && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">
                  {isSuspended
                    ? b('স্থগিতের কারণ:', 'Suspension Reason:', lang)
                    : isRejected
                      ? b('প্রত্যাখ্যানের কারণ:', 'Rejection Reason:', lang)
                      : b('নিষ্ক্রিয় করার কারণ:', 'Deactivation Reason:', lang)}
                </span>{' '}
                {parent.suspensionReason ||
                  parent.deactivationReason ||
                  parent.rejectionReason ||
                  parent.lastStatusReason}
                {parent.lastStatusUpdatedBy && (
                  <span className="ml-2 text-red-600 dark:text-red-400">
                    ({parent.lastStatusUpdatedBy})
                  </span>
                )}
              </div>
            </div>
          )}

        {/* Sub-tab Strip */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                subTab === t.id
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              data-testid={`parent-subtab-${t.id}`}
            >
              {b(t.labelBn, t.labelEn, lang)}
            </button>
          ))}
        </div>
        </div>
      </div>

      {/* SUB-TAB 1: OVERVIEW */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-700" />
              {b('অভিভাবকের ব্যক্তিগত ও অ্যাকাউন্ট তথ্য', 'Parent Account & Identity Details', lang)}
            </h2>

            {/* Lifecycle Status Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] text-slate-500">{b('ভেরিফিকেশন স্ট্যাটাস', 'Verification Status', lang)}</div>
                <div className="mt-1 font-bold text-slate-900 dark:text-white">
                  {isActive
                    ? b('যাচাইকৃত (Verified)', 'Verified', lang)
                    : isRejected
                      ? b('প্রত্যাখ্যাত (Rejected)', 'Rejected', lang)
                      : b('অপেক্ষমাণ (Pending)', 'Pending Verification', lang)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] text-slate-500">{b('অ্যাকাউন্ট সক্রিয়তা', 'Activation Status', lang)}</div>
                <div className="mt-1 font-bold text-slate-900 dark:text-white">
                  {isActive
                    ? b('সক্রিয় (Active)', 'Active', lang)
                    : isInactive
                      ? b('নিষ্ক্রিয় (Inactive)', 'Inactive', lang)
                      : b('অনুমোদনের অপেক্ষায়', 'Awaiting Activation', lang)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div className="text-[11px] text-slate-500">{b('স্থগিত স্ট্যাটাস', 'Suspension Status', lang)}</div>
                <div className="mt-1 font-bold text-slate-900 dark:text-white">
                  {isSuspended ? b('স্থগিত (Suspended)', 'Suspended', lang) : b('স্বাভাবিক (Not Suspended)', 'Not Suspended', lang)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { label: b('পূর্ণ নাম', 'Full Name', lang), value: parent.name },
                { label: b('Parent ID / কোড', 'Parent ID / Code', lang), value: `${parent.uniqueIdCode} (${parent.id})`, mono: true },
                { label: b('ইউজারনেম', 'Username', lang), value: `@${parent.username}`, mono: true },
                { label: b('মোবাইল নম্বর', 'Mobile Number', lang), value: parent.mobile, mono: true },
                { label: b('ইমেইল / Gmail', 'Email / Gmail', lang), value: parent.email || '—' },
                { label: b('বর্তমান ঠিকানা', 'Address', lang), value: parent.address || '—' },
                {
                  label: b('সংশ্লিষ্ট বিদ্যালয়', 'Associated School', lang),
                  value: primarySchool
                    ? `${b(primarySchool.nameBn, primarySchool.nameEn, lang)} (${primarySchool.code})`
                    : parent.schoolId || '—',
                },
                {
                  label: b('লিঙ্গ / ভূমিকা', 'Gender / Role', lang),
                  value: `${parent.gender || 'Other'} · Parent / Guardian`,
                },
                {
                  label: b('নিবন্ধনের তারিখ', 'Account Created', lang),
                  value: new Date(parent.createdAt).toLocaleString(),
                },
                {
                  label: b('সর্বশেষ আপডেট', 'Last Updated', lang),
                  value: parent.updatedAt ? new Date(parent.updatedAt).toLocaleString() : '—',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
                  <div
                    className={`mt-0.5 font-semibold text-slate-900 dark:text-white break-all ${
                      item.mono ? 'font-mono' : ''
                    }`}
                  >
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              {b('অভিভাবক সেক্টর সারসংক্ষেপ', 'Parent Sector Summary', lang)}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800">
                <div className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  {b('মোট যুক্ত সন্তান', 'Total Children', lang)}
                </div>
                <div className="text-xl font-bold text-indigo-900 dark:text-white mt-0.5 tabular-nums">
                  {actorRole === 'school_admin' ? sector.inScopeChildrenCount : sector.totalChildrenCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {actorRole === 'school_admin'
                    ? b('এই বিদ্যালয়ে সন্তান', 'In Your School', lang)
                    : b('মোট বিদ্যালয়', 'Linked Schools', lang)}
                </div>
                <div className="text-xl font-bold text-emerald-900 dark:text-white mt-0.5 tabular-nums">
                  {actorRole === 'school_admin'
                    ? sector.inScopeChildrenCount
                    : sector.schoolIds.length}
                </div>
              </div>
            </div>

            {actorRole === 'school_admin' && sector.outOfScopeChildrenCount > 0 && (
              <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-300">
                {b(
                  `নিরাপত্তার জন্য অন্য বিদ্যালয়ের ${sector.outOfScopeChildrenCount} জন সন্তানের তথ্য গোপন রাখা হয়েছে।`,
                  `${sector.outOfScopeChildrenCount} child(ren) enrolled at other schools are privacy-masked outside your school.`,
                  lang
                )}
              </div>
            )}

            <div className="space-y-2 pt-1">
              <div className="font-semibold text-slate-700 dark:text-slate-300">
                {b('অন্তর্ভুক্ত সন্তানদের তালিকা:', 'Linked Students:', lang)}
              </div>
              {sector.linkedChildren.filter((e) => actorRole !== 'school_admin' || e.isInActorSchool).length === 0 ? (
                <p className="text-slate-500">
                  {b('এখনো কোনো শিক্ষার্থী যুক্ত হয়নি।', 'No linked children yet.', lang)}
                </p>
              ) : (
                <ul className="space-y-2">
                  {sector.linkedChildren
                    .filter((entry) => actorRole !== 'school_admin' || entry.isInActorSchool)
                    .map((entry) => (
                      <li
                        key={entry.student.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {b(entry.student.nameBn, entry.student.nameEn, lang)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {entry.student.className} ({entry.student.section}) · {b('রোল', 'Roll', lang)}: {entry.student.roll}
                          </div>
                        </div>
                        {onInspectStudent && (
                          <button
                            type="button"
                            onClick={() => onInspectStudent(entry.student)}
                            className="px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold hover:bg-blue-100 cursor-pointer shrink-0"
                          >
                            {b('আইডি দেখুন', 'Inspect ID', lang)}
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: CHILDREN SECTOR DETAILS */}
      {subTab === 'children' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-blue-700" />
                {b(
                  `অভিভাবক সেক্টরে যুক্ত সন্তান (${
                    actorRole === 'school_admin' ? sector.inScopeChildrenCount : sector.totalChildrenCount
                  } জন)`,
                  `Linked Children (${
                    actorRole === 'school_admin' ? sector.inScopeChildrenCount : sector.totalChildrenCount
                  })`,
                  lang
                )}
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                {b(
                  'একজন অভিভাবকের অধীনে যুক্ত শিক্ষার্থীদের শ্রেণি, শিক্ষাবর্ষ, বিদ্যালয় ও উপস্থিতি তথ্য।',
                  'Overview of students linked to this Parent account with quick ID & portal inspection.',
                  lang
                )}
              </p>
            </div>
          </div>

          {sector.linkedChildren.filter((c) => actorRole !== 'school_admin' || c.isInActorSchool).length === 0 ? (
            <div className="py-8 text-center text-slate-500">
              {b('এই অভিভাবকের সেক্টরে কোনো সন্তান লিংক করা নেই।', 'No linked children found in this scope.', lang)}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {sector.linkedChildren
                .filter((entry) => actorRole !== 'school_admin' || entry.isInActorSchool)
                .map(({ student, school }) => (
                  <div
                    key={student.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold text-sm text-slate-900 dark:text-white">
                          {b(student.nameBn, student.nameEn, lang)}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {school ? b(school.nameBn, school.nameEn, lang) : student.schoolId}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-3 pt-1">
                          <span>
                            {b('শ্রেণি:', 'Class:', lang)} <strong>{student.className}</strong> ({student.section})
                          </span>
                          <span>
                            {b('রোল:', 'Roll:', lang)} <strong>{student.roll}</strong>
                          </span>
                          <span>
                            {b('শিক্ষাবর্ষ:', 'Session:', lang)} <strong>{student.academicYear}</strong>
                          </span>
                          <span className="font-mono text-blue-700 dark:text-blue-400">
                            {student.permanentId}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 font-semibold">
                          {student.attendancePct}% {b('উপস্থিতি', 'Att.', lang)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                          {student.status}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedChildId(student.id);
                          setSubTab('dashboard_visit');
                          setPortalTab('dashboard');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                      >
                        {b('পোর্টালে এই সন্তান দেখুন', 'View in Parent Portal', lang)}
                      </button>
                      {onInspectStudent && (
                        <button
                          type="button"
                          onClick={() => onInspectStudent(student)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 cursor-pointer"
                        >
                          {b('শিক্ষার্থী প্রোফাইল খুলুন', 'Inspect Student ID', lang)}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: LIVE PARENT PORTAL VISIT (ALL GUARDIAN FEATURES) */}
      {subTab === 'dashboard_visit' && (
        <div className="space-y-4">
          <div className="bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-blue-900 dark:text-blue-200 font-semibold">
              <LayoutDashboard className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>
                {b(
                  `Admin Visit Mode: আপনি এখন "${parent.name}"-এর সম্পূর্ণ অভিভাবক ড্যাশবোর্ড পরিদর্শন করছেন — অভিভাবক যেভাবে সকল সুবিধা পান, ঠিক সেভাবেই সব ট্যাব দেখা যাচ্ছে।`,
                  `Admin Visit Mode: Viewing the complete live Parent Portal for "${parent.name}".`,
                  lang
                )}
              </span>
            </div>
            <span className="font-mono text-blue-700 dark:text-blue-300 font-semibold">
              {parent.uniqueIdCode} · {portalChildren.length} {b('সন্তান', 'Children', lang)}
            </span>
          </div>

          {visitNotice && (
            <div className="px-4 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
              <span>{visitNotice}</span>
              <button
                type="button"
                onClick={() => setVisitNotice(null)}
                className="font-bold underline cursor-pointer"
              >
                {b('বন্ধ', 'Dismiss', lang)}
              </button>
            </div>
          )}

          {/* Portal Sub-Navigation Bar matching PARENT_NAV */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
            {portalChildren.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-400">
                  {b('সন্তান নির্বাচন করুন:', 'Select Child:', lang)}
                </span>
                {portalChildren.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedChildId(c.id)}
                    className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                      activeChild?.id === c.id
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {b(c.nameBn, c.nameEn, lang)} ({c.className})
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5" data-testid="parent-visit-portal-tabs">
              {visitPortalTabs.map((item) => {
                const Icon = item.icon;
                const active = portalTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPortalTab(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {b(item.labelBn, item.labelEn, lang)}
                  </button>
                );
              })}
            </div>
          </div>

          <GuardianViews
            activeTab={portalTab}
            onSelectTab={setPortalTab}
            lang={lang}
            child={activeChild}
            allChildren={portalChildren}
            onSelectChild={setSelectedChildId}
            guardianName={parent.name}
            guardianUsername={parent.username}
            guardianUniqueId={parent.uniqueIdCode}
            assignments={assignments}
            onToggleAssignmentSubmit={() =>
              notifyReadOnly('অ্যাসাইনমেন্ট সাবমিট টগল', 'Toggle Assignment Submit')
            }
            routineSlots={routineSlots}
            masterRoutines={masterRoutines}
            exams={exams}
            fees={fees}
            notices={notices}
            notifications={notifications}
            notificationPreferences={notificationPreferences ?? DEFAULT_NOTIFICATION_PREFERENCES}
            attendanceHistory={attendanceHistory}
            leaveRequests={leaveRequests}
            onSubmitLeaveRequest={() =>
              notifyReadOnly('ছুটির আবেদন দাখিল', 'Submit Leave Request')
            }
            messages={messages}
            onSendMessage={() => notifyReadOnly('শিক্ষককে বার্তা পাঠানো', 'Send Teacher Message')}
            onLinkChildByCode={() => {
              notifyReadOnly('নতুন সন্তান লিংক', 'Link Another Child');
              return null;
            }}
            school={activeChildSchool}
            schoolDailyOps={dailyOps}
            holidayPlans={holidayPlans}
            classworks={classworks}
            curriculumUnits={curriculumUnits}
            studyMaterials={studyMaterials}
            gradingRules={gradingRules}
            dailyLessons={dailyLessons}
            examRoutines={examRoutines}
            officialDocuments={officialDocuments}
            documentTemplates={documentTemplates}
            teachers={teachers}
            guardianPhotoUrl={resolvedAvatar}
            onOpenPhotoEditor={() =>
              notifyReadOnly('প্রোফাইল ছবি পরিবর্তন', 'Update Profile Photo')
            }
          />
        </div>
      )}

      {/* SUB-TAB 4: ACTIVITY & AUDIT HISTORY */}
      {subTab === 'activity' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-blue-700" />
            {b('অভিভাবক অ্যাকাউন্টের অডিট ও অনুমোদন ইতিহাস', 'Parent Account Audit & Status History', lang)}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-slate-500">
                  <th className="py-2 px-3 font-semibold">{b('সম্পাদনকারী', 'Who', lang)}</th>
                  <th className="py-2 px-3 font-semibold">{b('সময়', 'When', lang)}</th>
                  <th className="py-2 px-3 font-semibold">{b('কার্যক্রম', 'What', lang)}</th>
                  <th className="py-2 px-3 font-semibold">{b('পূর্ব → নতুন', 'Old → New', lang)}</th>
                  <th className="py-2 px-3 font-semibold">{b('কারণ', 'Reason', lang)}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {parentAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      {b('এই অভিভাবক অ্যাকাউন্টের জন্য এখনো কোনো অডিট লগ পাওয়া যায়নি।', 'No audit logs found for this parent yet.', lang)}
                    </td>
                  </tr>
                ) : (
                  parentAuditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{log.who}</td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-500 whitespace-nowrap">{log.when}</td>
                      <td className="py-2.5 px-3">{log.what}</td>
                      <td className="py-2.5 px-3 font-mono">
                        {log.oldValue} →{' '}
                        <span className="text-blue-700 dark:text-blue-400 font-semibold">{log.newValue}</span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{log.reason ?? '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {onEditParent && (
        <ParentEditModal
          parent={editModalOpen ? parent : null}
          lang={lang}
          onClose={() => setEditModalOpen(false)}
          onSave={onEditParent}
        />
      )}
    </div>
  );
};
