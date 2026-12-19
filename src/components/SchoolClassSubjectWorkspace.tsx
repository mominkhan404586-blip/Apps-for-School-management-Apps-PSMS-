import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Layers,
  Lock,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ClassSectionDivisionConfig,
  ClassStreamGroup,
  ClassSubjectDraftItem,
  ExamRecord,
  ExamRoutineRecord,
  Language,
  MasterRoutineRecord,
  MasterSubjectFrameworkItem,
  Role,
  RoutineSlot,
  SchoolSetupConfig,
  SchoolSetupType,
  SchoolSubjectRecord,
  SubjectYearLockConfig,
  TeacherSubjectAssignment,
  TeacherSubjectPermissionConfig,
} from '../types';
import { b } from '../i18n/translations';
import {
  addCustomClassToSetup,
  addInstitutionSubject,
  archiveOrRestoreClassInSetup,
  bulkApplySubjectsToClasses,
  CLASS_STREAM_GROUPS,
  copySubjectsFromPreviousYear,
  createEmptySchoolSetupConfig,
  deleteClassFromSetup,
  getPresetClassesForInstitutionType,
  getStrictClassOptionsForWorkspace,
  importSubjectsFromMasterFramework,
  isUpperSecondaryClass,
  isYearOrClassLocked,
  nextUniqueStructureId,
  normalizeAcademicYear,
  previewMasterFrameworkImport,
  removeOrArchiveSchoolSubject,
  renameClassInSetup,
  reorderClassInSetup,
  restoreSchoolSubject,
  saveClassGroupsAndSubjectsStep,
  saveClassSectionsStep,
  saveClassSubjectsStep,
  saveSelectedClassesStep,
  SCHOOL_SETUP_TYPE_OPTIONS,
  switchInstitutionTypeAndPruneClasses,
  updateSchoolSubject,
} from '../utils/centralSubjectAndStructureEngine';

export interface SchoolClassSubjectWorkspaceProps {
  lang: Language;
  role: Role;
  schoolId: string;
  actorName: string;
  initialMode?: 'setup' | 'subjects';
  defaultSchoolType?: string;
  schoolSetup?: SchoolSetupConfig;
  masterFramework: MasterSubjectFrameworkItem[];
  schoolSubjects: SchoolSubjectRecord[];
  lockConfigs: SubjectYearLockConfig[];
  teacherPermission?: TeacherSubjectPermissionConfig;
  masterRoutines: MasterRoutineRecord[];
  routineSlots: RoutineSlot[];
  examRoutines: ExamRoutineRecord[];
  teacherAssignments: TeacherSubjectAssignment[];
  exams: ExamRecord[];
  onSaveSchoolSetup: (next: SchoolSetupConfig) => void;
  onChangeSchoolSubjects: (next: SchoolSubjectRecord[]) => void;
  onChangeLockConfigs: (next: SubjectYearLockConfig[]) => void;
  onChangeTeacherPermission: (next: TeacherSubjectPermissionConfig) => void;
}

export const SchoolClassSubjectWorkspace: React.FC<SchoolClassSubjectWorkspaceProps> = ({
  lang,
  role,
  schoolId,
  actorName,
  initialMode = 'setup',
  defaultSchoolType,
  schoolSetup,
  masterFramework,
  schoolSubjects,
  lockConfigs,
  teacherPermission,
  masterRoutines,
  routineSlots,
  examRoutines,
  teacherAssignments,
  exams,
  onSaveSchoolSetup,
  onChangeSchoolSubjects,
  onChangeLockConfigs,
  onChangeTeacherPermission,
}) => {
  const resolveMappedSchoolType = (raw?: string | null): SchoolSetupType | null => {
    const clean = String(raw || '').trim().toUpperCase();
    if (!clean) return null;
    if (clean === 'KG' || clean === 'KINDERGARTEN') return 'KINDERGARTEN';
    if (clean === 'MADRASHA' || clean === 'MADRASA') return 'MADRASA';
    if (
      clean === 'PRIMARY' ||
      clean === 'SECONDARY' ||
      clean === 'PRIMARY_SECONDARY' ||
      clean === 'HIGHER_SECONDARY'
    ) {
      return clean as SchoolSetupType;
    }
    return null;
  };

  const [workspaceTab, setWorkspaceTab] = useState<'setup' | 'subjects'>(initialMode);
  const setup = schoolSetup ?? createEmptySchoolSetupConfig(schoolId);
  const initialResolvedType = setup.schoolType ?? resolveMappedSchoolType(defaultSchoolType);

  const [pendingType, setPendingType] = useState<SchoolSetupType | null>(initialResolvedType);
  const [selectedClassSet, setSelectedClassSet] = useState<string[]>(setup.selectedClasses);
  const [customClassInput, setCustomClassInput] = useState('');
  const [setupAcademicYear, setSetupAcademicYear] = useState(setup.academicYear || '2026');
  const [renamingClass, setRenamingClass] = useState<string | null>(null);
  const [renameClassDraft, setRenameClassDraft] = useState('');
  const [activeClassTab, setActiveClassTab] = useState<string>(
    setup.selectedClasses[0] || ''
  );
  const [classNotice, setClassNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setWorkspaceTab(initialMode);
  }, [initialMode]);

  // Reset all school-scoped draft state cleanly whenever active school or hydrated setup changes
  useEffect(() => {
    const hydratedType = schoolSetup?.schoolType ?? resolveMappedSchoolType(defaultSchoolType);
    const hydratedYear = schoolSetup?.academicYear || '2026';
    const hydratedClasses = Array.isArray(schoolSetup?.selectedClasses)
      ? schoolSetup.selectedClasses
      : [];
    setPendingType(hydratedType);
    setSetupAcademicYear(hydratedYear);
    setSelectedClassSet(hydratedClasses);
    setActiveClassTab((prev) =>
      hydratedClasses.includes(prev) ? prev : hydratedClasses[0] || ''
    );
    setCustomClassInput('');
    setRenamingClass(null);
    setRenameClassDraft('');
    setClassNotice(null);
    setRegistryBanner(null);
    setEditingSubjectId(null);
    setBulkTargetClasses([]);
  }, [schoolId, schoolSetup, defaultSchoolType]);

  const activeClassConfig = setup.classConfigs[activeClassTab];
  const [subDraftNameBn, setSubDraftNameBn] = useState('');
  const [subDraftNameEn, setSubDraftNameEn] = useState('');
  const [subDraftCode, setSubDraftCode] = useState('');
  const [activeStreamGroup, setActiveStreamGroup] = useState<ClassStreamGroup>('science');
  const [sectionDrafts, setSectionDrafts] = useState<ClassSectionDivisionConfig[]>(
    activeClassConfig?.sections ?? [
      { id: `sec-${activeClassTab}-a`, divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: [] },
      { id: `sec-${activeClassTab}-b`, divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: [] },
    ]
  );

  useEffect(() => {
    const existing = activeClassTab ? setup.classConfigs[activeClassTab] : undefined;
    if (existing?.sections?.length) {
      setSectionDrafts(existing.sections);
    } else if (activeClassTab) {
      setSectionDrafts([
        { id: `sec-${activeClassTab}-a`, divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: [] },
        { id: `sec-${activeClassTab}-b`, divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: [] },
      ]);
    } else {
      setSectionDrafts([]);
    }
  }, [activeClassTab, setup.classConfigs]);

  // Centralized Subject Registry state
  const [academicYear, setAcademicYear] = useState('২০২৬');
  const [copySourceYear, setCopySourceYear] = useState('২০২৫');
  const [registryClassFilter, setRegistryClassFilter] = useState<string>(
    setup.selectedClasses[0] || ''
  );
  const [registryGroupFilter, setRegistryGroupFilter] = useState<ClassStreamGroup | ''>('');
  const [showArchivedSubjects, setShowArchivedSubjects] = useState(true);
  const [showImportPreview, setShowImportPreview] = useState(false);

  const [newSubCode, setNewSubCode] = useState('');
  const [newSubBn, setNewSubBn] = useState('');
  const [newSubEn, setNewSubEn] = useState('');
  const [newSubPeriods, setNewSubPeriods] = useState(5);
  const [newSubFullMarks, setNewSubFullMarks] = useState(100);
  const [newSubPassMarks, setNewSubPassMarks] = useState(33);
  const [newSubType, setNewSubType] = useState<SchoolSubjectRecord['type']>('Compulsory');
  const [newSubCategory, setNewSubCategory] = useState('');
  const [bulkTargetClasses, setBulkTargetClasses] = useState<string[]>([]);
  const [registryBanner, setRegistryBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Inline Subject Edit state
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editSubCode, setEditSubCode] = useState('');
  const [editSubBn, setEditSubBn] = useState('');
  const [editSubEn, setEditSubEn] = useState('');
  const [editSubClass, setEditSubClass] = useState('');
  const [editSubPeriods, setEditSubPeriods] = useState(4);
  const [editSubFullMarks, setEditSubFullMarks] = useState(100);
  const [editSubPassMarks, setEditSubPassMarks] = useState(33);
  const [editSubType, setEditSubType] = useState<SchoolSubjectRecord['type']>('Compulsory');
  const [editSubCategory, setEditSubCategory] = useState('');

  const isSchoolAdmin = role === 'school_admin' || role === 'central_admin';
  const teacherCanEdit =
    isSchoolAdmin ||
    (role === 'teacher' && Boolean(teacherPermission?.allowAdd || teacherPermission?.allowEdit));

  const effectiveInstitutionType = setup.schoolTypeLocked
    ? setup.schoolType
    : pendingType ?? setup.schoolType;

  const presetClassesForType = useMemo(
    () => getPresetClassesForInstitutionType(effectiveInstitutionType),
    [effectiveInstitutionType]
  );

  const visibleStep2ClassChoices = useMemo(
    () => getStrictClassOptionsForWorkspace(effectiveInstitutionType, selectedClassSet),
    [effectiveInstitutionType, selectedClassSet]
  );

  const allAvailableClassOptions = useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    const pushUnique = (name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    };
    setup.selectedClasses.forEach(pushUnique);
    selectedClassSet.forEach(pushUnique);
    presetClassesForType.forEach(pushUnique);
    schoolSubjects
      .filter((s) => s.schoolId === schoolId)
      .forEach((s) => pushUnique(s.className));
    return merged;
  }, [setup.selectedClasses, selectedClassSet, presetClassesForType, schoolSubjects, schoolId]);

  useEffect(() => {
    if (allAvailableClassOptions.length === 0) {
      if (registryClassFilter !== '') {
        setRegistryClassFilter('');
      }
      return;
    }
    if (!allAvailableClassOptions.includes(registryClassFilter)) {
      setRegistryClassFilter(setup.selectedClasses[0] || allAvailableClassOptions[0]);
    }
  }, [allAvailableClassOptions, registryClassFilter, setup.selectedClasses]);

  const targetImportClasses = useMemo(
    () =>
      setup.selectedClasses.length > 0
        ? setup.selectedClasses
        : presetClassesForType,
    [setup.selectedClasses, presetClassesForType]
  );

  const importPreview = useMemo(
    () =>
      previewMasterFrameworkImport({
        frameworkItems: masterFramework,
        existingSchoolSubjects: schoolSubjects,
        schoolId,
        academicYear,
        targetClasses: targetImportClasses,
      }),
    [masterFramework, schoolSubjects, schoolId, academicYear, targetImportClasses]
  );

  const normSelectedYear = normalizeAcademicYear(academicYear);

  const filteredSchoolSubjects = useMemo(
    () =>
      schoolSubjects.filter(
        (s) =>
          s.schoolId === schoolId &&
          normalizeAcademicYear(s.academicYear) === normSelectedYear &&
          (!registryClassFilter || s.className === registryClassFilter) &&
          (!registryGroupFilter || s.groupName === registryGroupFilter) &&
          (showArchivedSubjects || s.status === 'active')
      ),
    [schoolSubjects, schoolId, normSelectedYear, registryClassFilter, registryGroupFilter, showArchivedSubjects]
  );

  const yearLocked = isYearOrClassLocked(lockConfigs, schoolId, academicYear);
  const classLocked = isYearOrClassLocked(lockConfigs, schoolId, academicYear, registryClassFilter);

  if (!schoolId) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-500">
        {b(
          'শ্রেণি ও বিষয় সেটআপ করার জন্য অনুগ্রহ করে একটি বিদ্যালয় নিবন্ধন বা নির্বাচন করুন।',
          'Please register or select a school to configure classes and subjects.',
          lang
        )}
      </div>
    );
  }

  const switchActiveClass = (cls: string) => {
    setActiveClassTab(cls);
    const existing = setup.classConfigs[cls];
    setSectionDrafts(
      existing?.sections?.length
        ? existing.sections
        : [
            { id: `sec-${cls}-a`, divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: [] },
            { id: `sec-${cls}-b`, divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: [] },
          ]
    );
  };

  const toggleClassInSetup = (cls: string) => {
    setSelectedClassSet((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleSelectPendingInstitutionType = (nextType: SchoolSetupType) => {
    setPendingType(nextType);
    const validForNext = new Set(
      getPresetClassesForInstitutionType(nextType).map((c) => c.trim().toLowerCase())
    );
    if (setup.schoolType === nextType) {
      setSelectedClassSet(setup.selectedClasses);
      setClassNotice(null);
      return;
    }
    const filtered = selectedClassSet.filter((cls) =>
      validForNext.has(cls.trim().toLowerCase())
    );
    const removedCount = selectedClassSet.length - filtered.length;
    setSelectedClassSet(filtered);
    if (removedCount > 0) {
      setClassNotice({
        ok: true,
        text: b(
          `ধরন পরিবর্তন হওয়ায় অসামঞ্জস্যপূর্ণ ${removedCount}টি পুরোনো শ্রেণি তালিকা থেকে সরানো হয়েছে। সংরক্ষণ করতে Save বাটনে ক্লিক করুন।`,
          `Institution type changed: ${removedCount} incompatible class(es) pruned from draft. Click Save to persist.`,
          lang
        ),
      });
    } else {
      setClassNotice(null);
    }
  };

  const handleSaveInstitutionType = (lockType = false) => {
    if (!effectiveInstitutionType) {
      setClassNotice({
        ok: false,
        text: b(
          'অনুগ্রহ করে প্রথমে প্রতিষ্ঠানের ধরন নির্বাচন করুন।',
          'Please select an institution type before saving.',
          lang
        ),
      });
      return;
    }
    const { config: next, removedClasses } = switchInstitutionTypeAndPruneClasses(
      { ...setup, academicYear: setupAcademicYear },
      effectiveInstitutionType,
      { lockType, academicYear: setupAcademicYear }
    );
    setSelectedClassSet(next.selectedClasses);
    if (next.selectedClasses.length > 0) {
      switchActiveClass(next.selectedClasses[0]);
    } else {
      setActiveClassTab('');
    }
    onSaveSchoolSetup(next);
    setClassNotice({
      ok: true,
      text:
        removedClasses.length > 0
          ? b(
              `প্রতিষ্ঠানের ধরন সংরক্ষিত হয়েছে ও ${removedClasses.length}টি অসামঞ্জস্যপূর্ণ শ্রেণি সরানো হয়েছে।`,
              `Institution type saved and ${removedClasses.length} incompatible class(es) pruned.`,
              lang
            )
          : b(
              'প্রতিষ্ঠানের ধরন ও শিক্ষাবর্ষ ডাটাবেজে সংরক্ষিত হয়েছে। এখন প্রয়োজনমতো শ্রেণি যোগ বা সম্পাদনা করুন।',
              'Institution type and academic year saved to database. Add or edit unlimited classes below.',
              lang
            ),
    });
  };

  const handleApplyPresetForType = () => {
    if (!effectiveInstitutionType) {
      setClassNotice({
        ok: false,
        text: b(
          'অনুগ্রহ করে প্রথমে ধাপ ১ থেকে প্রতিষ্ঠানের ধরন নির্বাচন করুন।',
          'Please select an institution type in Step 1 first.',
          lang
        ),
      });
      return;
    }
    const presets = getPresetClassesForInstitutionType(effectiveInstitutionType);
    if (presets.length === 0) {
      setClassNotice({
        ok: false,
        text: b(
          'এই ধরনের জন্য কোনো ডিফল্ট প্রিসেট নেই; নিচ থেকে কাস্টম শ্রেণি যোগ করুন।',
          'No preset classes mapped for this institution type; add custom classes below.',
          lang
        ),
      });
      return;
    }
    const { config: switched } = switchInstitutionTypeAndPruneClasses(
      { ...setup, academicYear: setupAcademicYear },
      effectiveInstitutionType,
      { academicYear: setupAcademicYear }
    );
    const merged = Array.from(new Set([...switched.selectedClasses, ...presets]));
    setSelectedClassSet(merged);
    const res = saveSelectedClassesStep(
      switched,
      merged,
      { academicYear: setupAcademicYear }
    );
    if (res.ok && res.config) {
      onSaveSchoolSetup(res.config);
      if (res.config.selectedClasses.length > 0) {
        switchActiveClass(res.config.selectedClasses[0]);
      }
      setClassNotice({
        ok: true,
        text: b(
          `${merged.length}টি শ্রেণি (প্রিসেটসহ) সংরক্ষিত হয়েছে।`,
          `Saved ${merged.length} classes including institution preset.`,
          lang
        ),
      });
    }
  };

  const handleSaveClassSelection = () => {
    if (!effectiveInstitutionType) {
      setClassNotice({
        ok: false,
        text: b(
          'শ্রেণি সংরক্ষণের আগে অনুগ্রহ করে ধাপ ১ থেকে প্রতিষ্ঠানের ধরন নির্বাচন করুন।',
          'Please select an institution type in Step 1 before saving classes.',
          lang
        ),
      });
      return;
    }
    const { config: baseCfg } = switchInstitutionTypeAndPruneClasses(
      { ...setup, academicYear: setupAcademicYear },
      effectiveInstitutionType,
      { academicYear: setupAcademicYear }
    );
    const res = saveSelectedClassesStep(
      baseCfg,
      selectedClassSet,
      { academicYear: setupAcademicYear }
    );
    if (!res.ok || !res.config) {
      setClassNotice({
        ok: false,
        text: (lang === 'bn' ? res.errorBn : res.errorEn) || 'Error',
      });
      return;
    }
    onSaveSchoolSetup(res.config);
    setSelectedClassSet(res.config.selectedClasses);
    if (res.config.selectedClasses.length > 0 && !res.config.selectedClasses.includes(activeClassTab)) {
      switchActiveClass(res.config.selectedClasses[0]);
    }
    setClassNotice({
      ok: true,
      text: b(
        `${res.config.selectedClasses.length}টি শ্রেণি স্থায়ীভাবে সংরক্ষিত হয়েছে।`,
        `${res.config.selectedClasses.length} classes saved permanently.`,
        lang
      ),
    });
  };

  const handleAddCustomClass = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!effectiveInstitutionType) {
      setClassNotice({
        ok: false,
        text: b(
          'কাস্টম শ্রেণি যোগ করার আগে ধাপ ১ থেকে প্রতিষ্ঠানের ধরন নির্বাচন করুন।',
          'Please select an institution type in Step 1 before adding classes.',
          lang
        ),
      });
      return;
    }
    const { config: baseCfg } = switchInstitutionTypeAndPruneClasses(
      { ...setup, academicYear: setupAcademicYear },
      effectiveInstitutionType,
      { academicYear: setupAcademicYear }
    );
    const res = addCustomClassToSetup(
      baseCfg,
      customClassInput,
      { academicYear: setupAcademicYear }
    );
    if (!res.ok || !res.config) {
      setClassNotice({
        ok: false,
        text: (lang === 'bn' ? res.errorBn : res.errorEn) || 'Error',
      });
      return;
    }
    onSaveSchoolSetup(res.config);
    setSelectedClassSet(res.config.selectedClasses);
    switchActiveClass(customClassInput.trim());
    setCustomClassInput('');
    setClassNotice({
      ok: true,
      text: b(
        `নতুন শ্রেণি "${res.config.selectedClasses[res.config.selectedClasses.length - 1]}" ডাটাবেজে সংরক্ষিত হয়েছে।`,
        `Custom class "${res.config.selectedClasses[res.config.selectedClasses.length - 1]}" saved to database.`,
        lang
      ),
    });
  };

  const handleCommitRenameClass = (oldName: string) => {
    const res = renameClassInSetup(setup, oldName, renameClassDraft);
    if (!res.ok || !res.config) {
      setClassNotice({ ok: false, text: (lang === 'bn' ? res.errorBn : res.errorEn) || 'Error' });
      return;
    }
    onSaveSchoolSetup(res.config);
    setSelectedClassSet(res.config.selectedClasses);
    if (activeClassTab === oldName) {
      setActiveClassTab(renameClassDraft.trim());
    }
    setRenamingClass(null);
    setRenameClassDraft('');
    setClassNotice({
      ok: true,
      text: b('শ্রেণির নাম সফলভাবে পরিবর্তন ও সংরক্ষিত হয়েছে।', 'Class renamed and saved.', lang),
    });
  };

  const handleReorderClass = (cls: string, dir: 'up' | 'down') => {
    const next = reorderClassInSetup(setup, cls, dir);
    onSaveSchoolSetup(next);
    setSelectedClassSet(next.selectedClasses);
  };

  const handleArchiveOrRestoreClass = (cls: string, archive: boolean) => {
    const next = archiveOrRestoreClassInSetup(setup, cls, archive);
    onSaveSchoolSetup(next);
    setSelectedClassSet(next.selectedClasses);
    if (archive && activeClassTab === cls && next.selectedClasses.length > 0) {
      switchActiveClass(next.selectedClasses[0]);
    } else if (!archive) {
      switchActiveClass(cls);
    }
    setClassNotice({
      ok: true,
      text: archive
        ? b(`"${cls}" আর্কাইভ করা হয়েছে।`, `Archived "${cls}".`, lang)
        : b(`"${cls}" পুনরুদ্ধার করা হয়েছে।`, `Restored "${cls}".`, lang),
    });
  };

  const handleDeleteClass = (cls: string) => {
    const next = deleteClassFromSetup(setup, cls);
    onSaveSchoolSetup(next);
    setSelectedClassSet(next.selectedClasses);
    if (activeClassTab === cls) {
      setActiveClassTab(next.selectedClasses[0] || '');
    }
    setClassNotice({
      ok: true,
      text: b(`"${cls}" স্থায়ীভাবে মুছে ফেলা হয়েছে।`, `Deleted "${cls}" permanently.`, lang),
    });
  };

  const handleAddSubjectToClassTab = () => {
    if (!subDraftNameBn.trim() || !activeClassTab) return;
    const draft: ClassSubjectDraftItem = {
      code: subDraftCode.trim() || `SUB-${Math.floor(100 + Math.random() * 900)}`,
      nameBn: subDraftNameBn.trim(),
      nameEn: subDraftNameEn.trim() || subDraftNameBn.trim(),
      fullMarks: 100,
      passMarks: 33,
    };

    if (isUpperSecondaryClass(activeClassTab)) {
      const currGroups = activeClassConfig?.selectedGroups?.length
        ? activeClassConfig.selectedGroups
        : [activeStreamGroup];
      const groupsWithActive = currGroups.includes(activeStreamGroup)
        ? currGroups
        : [...currGroups, activeStreamGroup];
      const nextGroupSubs = {
        ...(activeClassConfig?.groupSubjects ?? {}),
        [activeStreamGroup]: [
          ...(activeClassConfig?.groupSubjects?.[activeStreamGroup] ?? []),
          draft,
        ],
      };
      onSaveSchoolSetup(
        saveClassGroupsAndSubjectsStep(setup, activeClassTab, groupsWithActive, nextGroupSubs)
      );
    } else {
      const nextSubs = [...(activeClassConfig?.subjects ?? []), draft];
      onSaveSchoolSetup(saveClassSubjectsStep(setup, activeClassTab, nextSubs));
    }
    setSubDraftNameBn('');
    setSubDraftNameEn('');
    setSubDraftCode('');
    setClassNotice({
      ok: true,
      text: b(`${activeClassTab}-এ বিষয় সংরক্ষিত হয়েছে।`, `Subject saved in ${activeClassTab}.`, lang),
    });
  };

  const handleToggleYearLock = () => {
    const norm = normalizeAcademicYear(academicYear);
    const existing = lockConfigs.find(
      (l) => l.schoolId === schoolId && normalizeAcademicYear(l.academicYear) === norm
    );
    if (existing) {
      onChangeLockConfigs(
        lockConfigs.map((l) =>
          l.schoolId === schoolId && normalizeAcademicYear(l.academicYear) === norm
            ? { ...l, yearLocked: !l.yearLocked }
            : l
        )
      );
    } else {
      onChangeLockConfigs([
        ...lockConfigs,
        {
          id: `${schoolId}__${academicYear}`,
          schoolId,
          academicYear,
          yearLocked: true,
          lockedClasses: [],
        },
      ]);
    }
  };

  const beginEditSubject = (sub: SchoolSubjectRecord) => {
    setEditingSubjectId(sub.id);
    setEditSubCode(sub.code);
    setEditSubBn(sub.nameBn);
    setEditSubEn(sub.nameEn);
    setEditSubClass(sub.className);
    setEditSubPeriods(sub.weeklyPeriods);
    setEditSubFullMarks(sub.fullMarks);
    setEditSubPassMarks(sub.passMarks);
    setEditSubType(sub.type);
    setEditSubCategory(sub.category ?? '');
  };

  const handleSaveSubjectEdit = () => {
    if (!editingSubjectId) return;
    const res = updateSchoolSubject({
      subjectId: editingSubjectId,
      patch: {
        code: editSubCode,
        nameBn: editSubBn,
        nameEn: editSubEn,
        className: editSubClass,
        weeklyPeriods: editSubPeriods,
        fullMarks: editSubFullMarks,
        passMarks: editSubPassMarks,
        type: editSubType,
        category: editSubCategory || undefined,
      },
      existingSchoolSubjects: schoolSubjects,
      lockConfigs,
    });
    if (!res.ok) {
      setRegistryBanner({
        ok: false,
        text: (lang === 'bn' ? res.errorBn : res.errorEn) || 'Error updating subject',
      });
      return;
    }
    onChangeSchoolSubjects(res.nextSubjects);
    setEditingSubjectId(null);
    setRegistryBanner({
      ok: true,
      text: b('বিষয়ের তথ্য সফলভাবে হালনাগাদ ও সংরক্ষিত হয়েছে।', 'Subject updated and saved to database.', lang),
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            {workspaceTab === 'setup'
              ? b('প্রতিষ্ঠানের ধরন ও আনলিমিটেড শ্রেণি সেটআপ', 'Institution Type & Unlimited Dynamic Class Setup', lang)
              : b('আনলিমিটেড শ্রেণীভিত্তিক বিষয় ব্যবস্থাপনা', 'Unlimited Class-Wise Subject Registry', lang)}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {b(
              'যেকোনো সংখ্যক শ্রেণি, কাস্টম শ্রেণি, শাখা/গ্রুপ এবং আনলিমিটেড বিষয় Firebase ডাটাবেজে সংরক্ষণ করুন।',
              'Configure any institution type, unlimited custom classes, sections, and subjects synced to Firebase.',
              lang
            )}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            data-testid="tab-school-setup-wizard"
            onClick={() => setWorkspaceTab('setup')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceTab === 'setup'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {b('প্রতিষ্ঠান ও শ্রেণি সেটআপ', 'Institution & Classes', lang)}
          </button>
          <button
            type="button"
            data-testid="tab-subject-registry"
            onClick={() => setWorkspaceTab('subjects')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              workspaceTab === 'subjects'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {b('শ্রেণীভিত্তিক বিষয় ব্যবস্থাপনা', 'Subject Registry', lang)}
          </button>
        </div>
      </div>

      {workspaceTab === 'setup' ? (
        <div className="space-y-4 text-xs">
          {/* Step 1: Institution Type & Academic Year Management */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('ধাপ ১: প্রতিষ্ঠানের ধরন ও শিক্ষাবর্ষ কনফিগারেশন', 'Step 1: Institution Type & Academic Year', lang)}
              </h3>
              <div className="flex items-center gap-2">
                {setup.schoolType && (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {SCHOOL_SETUP_TYPE_OPTIONS.find((o) => o.id === setup.schoolType)?.[
                      lang === 'bn' ? 'labelBn' : 'labelEn'
                    ] ?? setup.schoolType}
                  </span>
                )}
                {setup.schoolTypeLocked && isSchoolAdmin && (
                  <button
                    type="button"
                    onClick={() => onSaveSchoolSetup({ ...setup, schoolTypeLocked: false, updatedAt: new Date().toISOString() })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-300 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer"
                  >
                    <Unlock className="w-3 h-3" />
                    {b('ধরন পরিবর্তন আনলক', 'Unlock Type', lang)}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {SCHOOL_SETUP_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`institution-type-btn-${opt.id}`}
                  disabled={setup.schoolTypeLocked}
                  onClick={() => handleSelectPendingInstitutionType(opt.id)}
                  className={`px-3.5 py-2 rounded-xl border font-semibold cursor-pointer disabled:opacity-65 ${
                    (setup.schoolTypeLocked ? setup.schoolType : pendingType) === opt.id
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {lang === 'bn' ? opt.labelBn : opt.labelEn}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="font-semibold text-slate-600 dark:text-slate-300">
                {b('বর্তমান শিক্ষাবর্ষ:', 'Academic Year:', lang)}
              </label>
              <input
                type="text"
                value={setupAcademicYear}
                onChange={(e) => setSetupAcademicYear(e.target.value)}
                className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
              {isSchoolAdmin && (
                <>
                  <button
                    type="button"
                    data-testid="save-school-type-permanent-btn"
                    onClick={() => handleSaveInstitutionType(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {b('প্রতিষ্ঠানের ধরন সংরক্ষণ করুন', 'Save Institution Type', lang)}
                  </button>
                  <button
                    type="button"
                    data-testid="apply-institution-preset-classes-btn"
                    onClick={handleApplyPresetForType}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    {b('এই ধরনের ডিফল্ট শ্রেণি যুক্ত করুন', 'Load Preset Classes for Type', lang)}
                  </button>
                </>
              )}
            </div>
          </section>

          {/* Step 2: Unlimited Dynamic Class Management */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {b(
                    'ধাপ ২: আনলিমিটেড ডাইনামিক শ্রেণি ব্যবস্থাপনা (১টি থেকে ৫০+ শ্রেণি)',
                    'Step 2: Unlimited Dynamic Class Management (Presets + Custom Classes)',
                    lang
                  )}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {b(
                    'কিন্ডারগার্টেন, প্রাথমিক, মাধ্যমিক, উচ্চ মাধ্যমিক বা কাস্টম যেকোনো নামের শ্রেণি তৈরি, রিনেম, ক্রম নির্ধারণ ও আর্কাইভ করুন।',
                    'Add any preset or custom class name, rename inline, reorder sequence, archive, or delete with permanent persistence.',
                    lang
                  )}
                </p>
              </div>
              <span className="font-mono tabular-nums px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 font-semibold">
                {b('সক্রিয় শ্রেণি', 'Active Classes', lang)}: {setup.selectedClasses.length} ({b('নির্বাচিত', 'Checked', lang)}: {selectedClassSet.length})
              </span>
            </div>

            {/* Strict Institution-Type Preset Checkboxes + Selected Custom Classes */}
            {visibleStep2ClassChoices.length === 0 ? (
              <div
                data-testid="empty-institution-type-classes-notice"
                className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-amber-300"
              >
                {!effectiveInstitutionType
                  ? b(
                      'শ্রেণি তালিকা দেখার জন্য প্রথমে ধাপ ১ থেকে প্রতিষ্ঠানের ধরন নির্বাচন করুন।',
                      'Please select an Institution Type in Step 1 first to view mapped classes.',
                      lang
                    )
                  : b(
                      'এই প্রতিষ্ঠানের ধরনের জন্য কোনো ডিফল্ট শ্রেণি পাওয়া যায়নি। নিচ থেকে কাস্টম শ্রেণি যোগ করুন।',
                      'No preset classes found for this institution type. Use the custom class input below.',
                      lang
                    )}
              </div>
            ) : (
              <div
                data-testid="institution-type-preset-class-grid"
                className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2"
              >
                {visibleStep2ClassChoices.map((cls) => {
                  const checked = selectedClassSet.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      data-testid={`class-preset-toggle-${cls}`}
                      onClick={() => toggleClassInSetup(cls)}
                      className={`px-3 py-2 rounded-xl border font-semibold text-left cursor-pointer truncate ${
                        checked
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                      title={cls}
                    >
                      {checked ? '✓ ' : ''}{cls}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Custom Unlimited Class Input + Save Selected */}
            {isSchoolAdmin && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <form onSubmit={handleAddCustomClass} className="flex flex-wrap items-center gap-2 flex-1 min-w-64">
                  <input
                    type="text"
                    data-testid="custom-class-name-input"
                    value={customClassInput}
                    onChange={(e) => setCustomClassInput(e.target.value)}
                    placeholder={b('নতুন/কাস্টম শ্রেণির নাম (যেমন: Class 11, HSC Science, Alim)', 'Custom class name (e.g. Class 11, Play, Honours 1st)', lang)}
                    className="flex-1 min-w-48 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    data-testid="add-custom-class-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {b('নতুন শ্রেণি যোগ করুন', 'Add Custom Class', lang)}
                  </button>
                </form>

                <button
                  type="button"
                  data-testid="save-selected-classes-btn"
                  onClick={handleSaveClassSelection}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {b('নির্বাচিত সকল শ্রেণি সংরক্ষণ করুন', 'Save All Selected Classes', lang)}
                </button>
              </div>
            )}

            {/* Dynamic Configured Classes Ordering, Rename, Archive & Delete List */}
            {setup.selectedClasses.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  {b('সংরক্ষিত শ্রেণি তালিকা ও ক্রম (Sequence & Edit)', 'Saved Classes Directory (Reorder, Rename, Archive, Delete)', lang)}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                  {setup.selectedClasses.map((cls, idx) => {
                    const isEditingName = renamingClass === cls;
                    const cfg = setup.classConfigs[cls];
                    return (
                      <div key={cls} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900">
                        <div className="flex items-center gap-2 min-w-44">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            #{cfg?.orderIndex ?? idx + 1}
                          </span>
                          {isEditingName ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renameClassDraft}
                                onChange={(e) => setRenameClassDraft(e.target.value)}
                                className="px-2 py-1 rounded border border-blue-500 bg-white dark:bg-slate-800 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleCommitRenameClass(cls)}
                                className="px-2 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                              >
                                {b('সেভ', 'Save', lang)}
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingClass(null)}
                                className="p-1 text-slate-500 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="font-bold text-slate-900 dark:text-white">{cls}</span>
                          )}
                          <span className="text-[11px] text-slate-500">
                            ({cfg?.sections?.length ?? 0} {b('শাখা', 'sec', lang)})
                          </span>
                        </div>
                        {isSchoolAdmin && !isEditingName && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleReorderClass(cls, 'up')}
                              title={b('উপরে নিন', 'Move Up', lang)}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === setup.selectedClasses.length - 1}
                              onClick={() => handleReorderClass(cls, 'down')}
                              title={b('নিচে নিন', 'Move Down', lang)}
                              className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingClass(cls);
                                setRenameClassDraft(cls);
                              }}
                              title={b('নাম পরিবর্তন', 'Rename', lang)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              {b('নাম পরিবর্তন', 'Rename', lang)}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchiveOrRestoreClass(cls, true)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-200 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer"
                            >
                              <Archive className="w-3 h-3" />
                              {b('আর্কাইভ', 'Archive', lang)}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClass(cls)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Archived Classes Restore Bin */}
            {(setup.archivedClasses ?? []).length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-2">
                <div className="font-semibold text-amber-900 dark:text-amber-300">
                  {b('আর্কাইভকৃত শ্রেণিসমূহ (পুনরুদ্ধারযোগ্য)', 'Archived Classes (Restorable)', lang)}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(setup.archivedClasses ?? []).map((cls) => (
                    <div key={cls} className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-700">
                      <span>{cls}</span>
                      {isSchoolAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleArchiveOrRestoreClass(cls, false)}
                            className="text-emerald-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            {b('পুনরুদ্ধার', 'Restore', lang)}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClass(cls)}
                            className="text-rose-600 font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {classNotice && (
            <div
              className={`p-3 rounded-xl border ${
                classNotice.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-300'
              }`}
            >
              {classNotice.text}
            </div>
          )}

          {/* Step 3: Dynamic Class Menu Board */}
          {setup.selectedClasses.length > 0 && activeClassTab && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
                {setup.selectedClasses.map((cls) => (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => switchActiveClass(cls)}
                    className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                      activeClassTab === cls
                        ? 'bg-slate-900 dark:bg-emerald-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {cls}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left: Class Subjects or Groups + Subjects */}
                <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    {isUpperSecondaryClass(activeClassTab)
                      ? b(`${activeClassTab}: বিভাগ/গ্রুপ ও বিষয়সমূহ (বিজ্ঞান / মানবিক / ব্যবসায় / ভোকেশনাল)`, `${activeClassTab}: Stream Groups & Subjects`, lang)
                      : b(`${activeClassTab}: শ্রেণির বিষয়সমূহ (ধাপে ধাপে সেভ)`, `${activeClassTab}: Class Subjects (Incremental Save)`, lang)}
                  </h4>

                  {isUpperSecondaryClass(activeClassTab) && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {CLASS_STREAM_GROUPS.map((g) => {
                          const enabled = activeClassConfig?.selectedGroups?.includes(g.id);
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => setActiveStreamGroup(g.id)}
                              className={`px-2.5 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                                activeStreamGroup === g.id
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300'
                                  : enabled
                                    ? 'border-emerald-300 text-emerald-700'
                                    : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              {lang === 'bn' ? g.labelBn : g.labelEn}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={subDraftCode}
                      onChange={(e) => setSubDraftCode(e.target.value)}
                      placeholder="Code"
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    />
                    <input
                      type="text"
                      value={subDraftNameBn}
                      onChange={(e) => setSubDraftNameBn(e.target.value)}
                      placeholder={b('বিষয়ের নাম (বাংলা)', 'Subject Name (Bn)', lang)}
                      className="flex-1 min-w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <input
                      type="text"
                      value={subDraftNameEn}
                      onChange={(e) => setSubDraftNameEn(e.target.value)}
                      placeholder="Subject (En)"
                      className="flex-1 min-w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={handleAddSubjectToClassTab}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 inline mr-1" />
                      {b('যুক্ত ও সেভ', 'Add & Save', lang)}
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                    {(isUpperSecondaryClass(activeClassTab)
                      ? activeClassConfig?.groupSubjects?.[activeStreamGroup] ?? []
                      : activeClassConfig?.subjects ?? []
                    ).map((s, idx) => (
                      <div key={`${s.code}-${idx}`} className="py-2 flex items-center justify-between">
                        <span>
                          <span className="font-mono text-slate-500 mr-2">{s.code}</span>
                          <span className="font-semibold text-slate-900 dark:text-white">{s.nameBn}</span>
                        </span>
                        <span className="text-[11px] text-slate-500">{s.fullMarks ?? 100}m</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Unlimited Sections (বিভাগ ক, খ, গ...) */}
                <div className="space-y-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-slate-900 dark:text-white">
                      {b(`${activeClassTab}: শাখা / বিভাগসমূহ`, `${activeClassTab}: Sections / Divisions`, lang)}
                    </h4>
                    <button
                      type="button"
                      onClick={() =>
                        setSectionDrafts((prev) => [
                          ...prev,
                          {
                            id: nextUniqueStructureId(`sec-${activeClassTab}`),
                            divisionNameBn: `শাখা ${prev.length + 1}`,
                            divisionNameEn: `Section ${String.fromCharCode(65 + prev.length)}`,
                            includedGroups: [],
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      {b('শাখা যোগ করুন', 'Add Section', lang)}
                    </button>
                  </div>
                  <div className="space-y-3 max-h-60 overflow-y-auto">
                    {sectionDrafts.map((sec, idx) => (
                      <div key={sec.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={sec.divisionNameBn}
                            onChange={(e) =>
                              setSectionDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, divisionNameBn: e.target.value } : item
                                )
                              )
                            }
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          <input
                            type="text"
                            value={sec.divisionNameEn}
                            onChange={(e) =>
                              setSectionDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, divisionNameEn: e.target.value } : item
                                )
                              )
                            }
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                          {sectionDrafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setSectionDrafts((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        {isUpperSecondaryClass(activeClassTab) && (
                          <div className="flex flex-wrap gap-1.5">
                            {CLASS_STREAM_GROUPS.map((g) => {
                              const included = sec.includedGroups.includes(g.id);
                              return (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() =>
                                    setSectionDrafts((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? {
                                              ...item,
                                              includedGroups: included
                                                ? item.includedGroups.filter((x) => x !== g.id)
                                                : [...item.includedGroups, g.id],
                                            }
                                          : item
                                      )
                                    )
                                  }
                                  className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                                    included
                                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-semibold'
                                      : 'border-slate-300 text-slate-600'
                                  }`}
                                >
                                  {lang === 'bn' ? g.labelBn : g.labelEn}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveSchoolSetup(saveClassSectionsStep(setup, activeClassTab, sectionDrafts));
                      setClassNotice({
                        ok: true,
                        text: b(
                          `${activeClassTab}-এর ${sectionDrafts.length}টি বিভাগ/শাখা সংরক্ষিত হয়েছে।`,
                          `Saved ${sectionDrafts.length} section(s) for ${activeClassTab}.`,
                          lang
                        ),
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-700 text-white font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {b('বিভাগসমূহ সংরক্ষণ করুন', 'Save Sections', lang)}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      ) : (
        /* Centralized Year-Scoped Unlimited Subject Registry */
        <div className="space-y-4 text-xs">
          {/* Academic Year, Lock, Copy & Gov Framework Import */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-semibold text-slate-700 dark:text-slate-200">
                  {b('শিক্ষাবর্ষ:', 'Academic Year:', lang)}
                </label>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  <option value="২০২৫">২০২৫</option>
                  <option value="২০২৬">২০২৬</option>
                  <option value="২০২৭">২০২৭</option>
                  <option value="২০২৮">২০২৮</option>
                </select>

                <label className="font-semibold text-slate-700 dark:text-slate-200 ml-2">
                  {b('শ্রেণি:', 'Class:', lang)}
                </label>
                <select
                  data-testid="registry-class-filter-select"
                  value={registryClassFilter}
                  onChange={(e) => setRegistryClassFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  {allAvailableClassOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>

                {isUpperSecondaryClass(registryClassFilter) && (
                  <select
                    value={registryGroupFilter}
                    onChange={(e) => setRegistryGroupFilter(e.target.value as ClassStreamGroup | '')}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="">{b('সকল গ্রুপ', 'All Groups', lang)}</option>
                    {CLASS_STREAM_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {lang === 'bn' ? g.labelBn : g.labelEn}
                      </option>
                    ))}
                  </select>
                )}

                <label className="inline-flex items-center gap-1.5 ml-2 cursor-pointer text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={showArchivedSubjects}
                    onChange={(e) => setShowArchivedSubjects(e.target.checked)}
                  />
                  {b('আর্কাইভ দেখুন', 'Show Archived', lang)}
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isSchoolAdmin && (
                  <>
                    <button
                      type="button"
                      data-testid="toggle-import-preview-btn"
                      onClick={() => setShowImportPreview((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {b('সরকারি ফ্রেমওয়ার্ক ইম্পোর্ট', 'Import Gov Framework', lang)} ({importPreview.toCreateCount})
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleYearLock}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                        yearLocked
                          ? 'border-amber-500 bg-amber-50 text-amber-800'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {yearLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {yearLocked ? b('শিক্ষাবর্ষ আনলক', 'Unlock Year', lang) : b('শিক্ষাবর্ষ লক', 'Lock Year', lang)}
                    </button>
                  </>
                )}
              </div>
            </div>

            {isSchoolAdmin && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(teacherPermission?.allowAdd || teacherPermission?.allowEdit)}
                    onChange={(e) =>
                      onChangeTeacherPermission({
                        schoolId,
                        allowView: true,
                        allowAdd: e.target.checked,
                        allowEdit: e.target.checked,
                        allowArchiveOrDelete: false,
                        allowLock: false,
                      })
                    }
                  />
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>
                    {b(
                      'শিক্ষকদের বিষয় যোগ/সম্পাদনার অনুমতি দিন',
                      'Allow Teachers to Manage Subjects',
                      lang
                    )}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <select
                    value={copySourceYear}
                    onChange={(e) => setCopySourceYear(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="২০২৫">২০২৫</option>
                    <option value="২০২৬">২০২৬</option>
                    <option value="২০২৭">২০২৭</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const res = copySubjectsFromPreviousYear({
                        existingSchoolSubjects: schoolSubjects,
                        schoolId,
                        fromYear: copySourceYear,
                        toYear: academicYear,
                        actorName,
                      });
                      onChangeSchoolSubjects(res.nextSubjects);
                      setRegistryBanner({
                        ok: true,
                        text: b(
                          `${copySourceYear} থেকে ${res.copiedCount}টি বিষয় ${academicYear}-এ কপি হয়েছে।`,
                          `Copied ${res.copiedCount} subjects from ${copySourceYear} to ${academicYear}.`,
                          lang
                        ),
                      });
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {b('পূর্ববর্তী বছর থেকে কপি', 'Copy Prev Year', lang)}
                  </button>
                </div>
              </div>
            )}

            {showImportPreview && (
              <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-blue-900 dark:text-blue-200">
                    {b(
                      `প্রিভিউ: ${importPreview.toCreateCount}টি নতুন সরকারি বিষয় যোগ হবে (${importPreview.skippedDuplicatesCount}টি ডুপ্লিকেট বাদ দেওয়া হয়েছে)`,
                      `Preview: ${importPreview.toCreateCount} subjects will be imported (${importPreview.skippedDuplicatesCount} duplicates skipped)`,
                      lang
                    )}
                  </div>
                  <button
                    type="button"
                    data-testid="confirm-import-gov-subjects-btn"
                    onClick={() => {
                      const res = importSubjectsFromMasterFramework({
                        frameworkItems: masterFramework,
                        existingSchoolSubjects: schoolSubjects,
                        schoolId,
                        academicYear,
                        targetClasses: targetImportClasses,
                        actorName,
                        lockConfigs,
                        institutionType: effectiveInstitutionType ?? undefined,
                      });
                      onChangeSchoolSubjects(res.nextSubjects);
                      setShowImportPreview(false);
                      setRegistryBanner({
                        ok: true,
                        text: b(
                          `${res.addedCount}টি সরকারি বিষয় ${academicYear} শিক্ষাবর্ষে ইম্পোর্ট হয়েছে।`,
                          `Imported ${res.addedCount} government subjects for ${academicYear}.`,
                          lang
                        ),
                      });
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                  >
                    {b('নিশ্চিত ইম্পোর্ট করুন', 'Confirm Import', lang)}
                  </button>
                </div>
              </div>
            )}
          </section>

          {registryBanner && (
            <div
              className={`p-3 rounded-xl border flex items-center gap-2 ${
                registryBanner.ok
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{registryBanner.text}</span>
            </div>
          )}

          {/* Add Unlimited Institution Subject + Bulk Apply */}
          {teacherCanEdit && (
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {b(
                  `নতুন বিষয় যোগ (${registryClassFilter} — আনলিমিটেড বিষয় সাপোর্ট)`,
                  `Add Unlimited Subject (${registryClassFilter})`,
                  lang
                )}
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const res = addInstitutionSubject({
                    existingSchoolSubjects: schoolSubjects,
                    schoolId,
                    academicYear,
                    className: registryClassFilter,
                    groupName: registryGroupFilter || undefined,
                    institutionType: effectiveInstitutionType ?? undefined,
                    category: newSubCategory || undefined,
                    code: newSubCode,
                    nameBn: newSubBn,
                    nameEn: newSubEn || newSubBn,
                    weeklyPeriods: newSubPeriods,
                    fullMarks: newSubFullMarks,
                    passMarks: newSubPassMarks,
                    type: newSubType,
                    actorName,
                    lockConfigs,
                  });
                  if (!res.ok) {
                    setRegistryBanner({
                      ok: false,
                      text: (lang === 'bn' ? res.errorBn : res.errorEn) || 'Error',
                    });
                    return;
                  }
                  onChangeSchoolSubjects(res.nextSubjects);
                  setNewSubCode('');
                  setNewSubBn('');
                  setNewSubEn('');
                  setNewSubCategory('');
                  setRegistryBanner({
                    ok: true,
                    text: b(
                      `${registryClassFilter}-এ নতুন বিষয় যুক্ত ও ডাটাবেজে সংরক্ষিত হয়েছে।`,
                      `Subject added to ${registryClassFilter} and saved to database.`,
                      lang
                    ),
                  });
                }}
                className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-9 gap-2.5 items-end"
              >
                <input
                  type="text"
                  required
                  data-testid="new-subject-code-input"
                  value={newSubCode}
                  onChange={(e) => setNewSubCode(e.target.value)}
                  placeholder="Code (SCH-401)"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  required
                  data-testid="new-subject-bn-input"
                  value={newSubBn}
                  onChange={(e) => setNewSubBn(e.target.value)}
                  placeholder={b('নাম (বাংলা)', 'Name (Bn)', lang)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  data-testid="new-subject-en-input"
                  value={newSubEn}
                  onChange={(e) => setNewSubEn(e.target.value)}
                  placeholder="Name (English)"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={newSubCategory}
                  onChange={(e) => setNewSubCategory(e.target.value)}
                  placeholder={b('ক্যাটাগরি (যেমন: Core/Lab)', 'Category (Core/Lab)', lang)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={newSubPeriods}
                  onChange={(e) => setNewSubPeriods(Number(e.target.value))}
                  aria-label={b('সাপ্তাহিক পিরিয়ড', 'Weekly Periods', lang)}
                  placeholder="Periods"
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={newSubFullMarks}
                  onChange={(e) => setNewSubFullMarks(Number(e.target.value))}
                  aria-label={b('পূর্ণমান', 'Full Marks', lang)}
                  placeholder={b('পূর্ণমান', 'Full Marks', lang)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={newSubPassMarks}
                  onChange={(e) => setNewSubPassMarks(Number(e.target.value))}
                  aria-label={b('পাশ নম্বর', 'Pass Marks', lang)}
                  placeholder={b('পাশ নম্বর', 'Pass Marks', lang)}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <select
                  value={newSubType}
                  onChange={(e) => setNewSubType(e.target.value as SchoolSubjectRecord['type'])}
                  className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="Compulsory">Compulsory</option>
                  <option value="Elective">Elective</option>
                  <option value="Optional">Optional</option>
                  <option value="Co-Curricular">Co-Curricular</option>
                </select>
                <button
                  type="submit"
                  data-testid="add-subject-submit-btn"
                  disabled={classLocked}
                  className="px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
                >
                  {b('যোগ করুন', 'Add Subject', lang)}
                </button>
              </form>

              {filteredSchoolSubjects.length > 0 && (
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-600">
                    {b('অন্য শ্রেণিতে Bulk Apply:', 'Bulk Apply to Classes:', lang)}
                  </span>
                  {allAvailableClassOptions.filter((c) => c !== registryClassFilter).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() =>
                        setBulkTargetClasses((prev) =>
                          prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]
                        )
                      }
                      className={`px-2 py-1 rounded border text-[11px] cursor-pointer ${
                        bulkTargetClasses.includes(c)
                          ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                          : 'border-slate-300 text-slate-600'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={bulkTargetClasses.length === 0}
                    onClick={() => {
                      const res = bulkApplySubjectsToClasses({
                        sourceSubjects: filteredSchoolSubjects.filter((s) => s.status === 'active'),
                        existingSchoolSubjects: schoolSubjects,
                        schoolId,
                        academicYear,
                        targetClasses: bulkTargetClasses,
                        actorName,
                        lockConfigs,
                      });
                      onChangeSchoolSubjects(res.nextSubjects);
                      setBulkTargetClasses([]);
                      setRegistryBanner({
                        ok: true,
                        text: b(
                          `${res.appliedCount}টি বিষয় নির্বাচিত শ্রেণিসমূহে যুক্ত হয়েছে।`,
                          `Bulk applied ${res.appliedCount} subjects across selected classes.`,
                          lang
                        ),
                      });
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer"
                  >
                    {b('Bulk Apply করুন', 'Bulk Apply', lang)}
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Subject List Table with Inline Edit, Archive/Restore, & Delete */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                {registryClassFilter} ({academicYear}) — {filteredSchoolSubjects.length}{' '}
                {b('টি বিষয়', 'Subjects', lang)}
              </span>
              {classLocked && (
                <span className="text-amber-700 font-semibold flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" /> Locked
                </span>
              )}
            </div>
            {filteredSchoolSubjects.length === 0 ? (
              <div className="p-6 text-center text-slate-500">
                {b(
                  'এই শ্রেণি ও শিক্ষাবর্ষে এখনো কোনো বিষয় নেই। সরকারি ফ্রেমওয়ার্ক ইম্পোর্ট করুন অথবা নতুন বিষয় যোগ করুন।',
                  'No subjects configured for this class & year yet. Import from Government Framework or add an Institution Subject.',
                  lang
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="px-4 py-2.5">Code</th>
                      <th className="px-4 py-2.5">{b('বিষয় ও ধরন', 'Subject & Type', lang)}</th>
                      <th className="px-4 py-2.5">{b('উৎস', 'Origin', lang)}</th>
                      <th className="px-4 py-2.5">{b('পিরিয়ড / পূর্ণমান / পাশ', 'Periods / Marks / Pass', lang)}</th>
                      <th className="px-4 py-2.5">{b('অবস্থা', 'Status', lang)}</th>
                      {teacherCanEdit && <th className="px-4 py-2.5 text-right">{b('অ্যাকশন', 'Actions', lang)}</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredSchoolSubjects.map((sub) => {
                      const isEditing = editingSubjectId === sub.id;
                      return isEditing ? (
                        <tr key={sub.id} className="bg-blue-50/40 dark:bg-blue-950/20">
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={editSubCode}
                              onChange={(e) => setEditSubCode(e.target.value)}
                              className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                            />
                          </td>
                          <td className="px-3 py-2 space-y-1">
                            <div className="flex flex-wrap gap-1.5">
                              <input
                                type="text"
                                value={editSubBn}
                                onChange={(e) => setEditSubBn(e.target.value)}
                                placeholder="Bangla"
                                className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                              <input
                                type="text"
                                value={editSubEn}
                                onChange={(e) => setEditSubEn(e.target.value)}
                                placeholder="English"
                                className="w-36 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                              <select
                                value={editSubClass}
                                onChange={(e) => setEditSubClass(e.target.value)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                              >
                                {allAvailableClassOptions.map((c) => (
                                  <option key={c} value={c}>{c}</option>
                                ))}
                              </select>
                              <select
                                value={editSubType}
                                onChange={(e) => setEditSubType(e.target.value as SchoolSubjectRecord['type'])}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                              >
                                <option value="Compulsory">Compulsory</option>
                                <option value="Elective">Elective</option>
                                <option value="Optional">Optional</option>
                                <option value="Co-Curricular">Co-Curricular</option>
                              </select>
                              <input
                                type="text"
                                value={editSubCategory}
                                onChange={(e) => setEditSubCategory(e.target.value)}
                                placeholder="Category"
                                className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2">{sub.origin}</td>
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={1}
                                value={editSubPeriods}
                                onChange={(e) => setEditSubPeriods(Number(e.target.value))}
                                className="w-14 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                              />
                              <input
                                type="number"
                                min={1}
                                value={editSubFullMarks}
                                onChange={(e) => setEditSubFullMarks(Number(e.target.value))}
                                className="w-16 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                              />
                              <input
                                type="number"
                                min={0}
                                value={editSubPassMarks}
                                onChange={(e) => setEditSubPassMarks(Number(e.target.value))}
                                className="w-14 px-1.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2">{sub.status}</td>
                          <td className="px-3 py-2 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={handleSaveSubjectEdit}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                            >
                              {b('সংরক্ষণ', 'Save', lang)}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingSubjectId(null)}
                              className="px-2 py-1 rounded border border-slate-300 cursor-pointer"
                            >
                              {b('বাতিল', 'Cancel', lang)}
                            </button>
                          </td>
                        </tr>
                      ) : (
                        <tr key={sub.id} className={sub.status === 'archived' ? 'opacity-65' : ''}>
                          <td className="px-4 py-2.5 font-mono text-slate-600 dark:text-slate-300">{sub.code}</td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {sub.nameBn} ({sub.nameEn})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {sub.type}
                              {sub.category ? ` · ${sub.category}` : ''}
                              {sub.groupName ? ` · ${sub.groupName}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            {sub.origin === 'government'
                              ? b('সরকারি (NCTB)', 'Government', lang)
                              : b('প্রতিষ্ঠান (Custom)', 'Institution', lang)}
                          </td>
                          <td className="px-4 py-2.5 font-mono tabular-nums">
                            {sub.weeklyPeriods}p / {sub.fullMarks}m / {sub.passMarks}
                          </td>
                          <td className="px-4 py-2.5">{sub.status}</td>
                          {teacherCanEdit && (
                            <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => beginEditSubject(sub)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                {b('সম্পাদনা', 'Edit', lang)}
                              </button>
                              {sub.status === 'archived' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onChangeSchoolSubjects(restoreSchoolSubject(sub.id, schoolSubjects));
                                    setRegistryBanner({
                                      ok: true,
                                      text: b('বিষয় পুনরুদ্ধার করা হয়েছে।', 'Subject restored.', lang),
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 text-emerald-700 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  {b('পুনরুদ্ধার', 'Restore', lang)}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = removeOrArchiveSchoolSubject({
                                      subjectId: sub.id,
                                      existingSchoolSubjects: schoolSubjects,
                                      lockConfigs,
                                      masterRoutines,
                                      routineSlots,
                                      examRoutines,
                                      teacherAssignments,
                                      exams,
                                      preferArchiveIfUsed: true,
                                    });
                                    onChangeSchoolSubjects(res.nextSubjects);
                                    setRegistryBanner({
                                      ok: res.action === 'deleted' || res.action === 'archived',
                                      text:
                                        res.action === 'deleted'
                                          ? b('বিষয়টি মুছে ফেলা হয়েছে।', 'Subject deleted.', lang)
                                          : res.action === 'archived'
                                            ? b(
                                                `বিষয়টি ${res.usedIn?.join(', ')}-এ ব্যবহৃত থাকায় Delete-এর পরিবর্তে Archive করা হয়েছে।`,
                                                `Subject archived safely because it is referenced in ${res.usedIn?.join(', ')}.`,
                                                lang
                                              )
                                            : b('লক করা বিষয় পরিবর্তন করা যায়নি।', 'Locked subject cannot be removed.', lang),
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  {b('মুছুন / আর্কাইভ', 'Delete / Archive', lang)}
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
