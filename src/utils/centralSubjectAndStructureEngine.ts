import type {
  ClassSectionDivisionConfig,
  ClassStreamGroup,
  ClassStructureConfig,
  ClassSubjectDraftItem,
  ExamRecord,
  ExamRoutineRecord,
  MasterRoutineRecord,
  MasterSubjectFrameworkItem,
  RoutineSlot,
  SchoolRecord,
  SchoolSetupConfig,
  SchoolSetupType,
  SchoolSubjectRecord,
  SchoolTypeCode,
  SubjectYearLockConfig,
  TeacherSubjectAssignment,
} from '../types';

export const SETUP_CLASS_RANGE_1_TO_10 = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
] as const;

export const EXTENDED_DEFAULT_CLASS_LEVELS = [
  'Pre-Primary',
  'Playgroup',
  'Nursery',
  'KG',
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
] as const;

export const KNOWN_SCHOOL_SETUP_TYPES: readonly SchoolSetupType[] = [
  'PRIMARY',
  'SECONDARY',
  'PRIMARY_SECONDARY',
  'HIGHER_SECONDARY',
  'KINDERGARTEN',
  'MADRASA',
] as const;

export function isKnownInstitutionType(value: unknown): value is SchoolSetupType {
  return (
    typeof value === 'string' &&
    KNOWN_SCHOOL_SETUP_TYPES.includes(value as SchoolSetupType)
  );
}

let uniqueStructureCounter = 0;

export function nextUniqueStructureId(prefix = 'id'): string {
  uniqueStructureCounter += 1;
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${ts}-${uniqueStructureCounter}-${rand}`;
}

export const CLASS_STREAM_GROUPS: {
  id: ClassStreamGroup;
  labelBn: string;
  labelEn: string;
}[] = [
  { id: 'science', labelBn: 'বিজ্ঞান', labelEn: 'Science' },
  { id: 'humanities', labelBn: 'মানবিক', labelEn: 'Humanities' },
  { id: 'business', labelBn: 'ব্যবসায় শিক্ষা', labelEn: 'Business Studies' },
  { id: 'vocational', labelBn: 'ভোকেশনাল', labelEn: 'Vocational' },
];

export const SCHOOL_SETUP_TYPE_OPTIONS: {
  id: SchoolSetupType;
  labelBn: string;
  labelEn: string;
}[] = [
  { id: 'PRIMARY', labelBn: 'প্রাথমিক', labelEn: 'Primary School' },
  { id: 'SECONDARY', labelBn: 'মাধ্যমিক', labelEn: 'Secondary School' },
  { id: 'PRIMARY_SECONDARY', labelBn: 'প্রাথমিক ও মাধ্যমিক', labelEn: 'Primary & Secondary' },
  { id: 'HIGHER_SECONDARY', labelBn: 'উচ্চ মাধ্যমিক কলেজ', labelEn: 'Higher Secondary College' },
  { id: 'KINDERGARTEN', labelBn: 'কিন্ডার গার্ডেন', labelEn: 'Kindergarten' },
  { id: 'MADRASA', labelBn: 'মাদ্রাসা', labelEn: 'Madrasa' },
];

export function getPresetClassesForInstitutionType(
  schoolType: SchoolSetupType | string | null | undefined
): string[] {
  switch (schoolType) {
    case 'PRIMARY':
      return ['Pre-Primary', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];
    case 'SECONDARY':
      return ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];
    case 'PRIMARY_SECONDARY':
      return [...SETUP_CLASS_RANGE_1_TO_10];
    case 'HIGHER_SECONDARY':
      return ['Class 11', 'Class 12'];
    case 'KINDERGARTEN':
      return ['Playgroup', 'Nursery', 'KG', 'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];
    case 'MADRASA':
      return [
        'ইবতেদায়ী ১ম',
        'ইবতেদায়ী ২য়',
        'ইবতেদায়ী ৩য়',
        'ইবতেদায়ী ৪র্থ',
        'ইবতেদায়ী ৫ম',
        'দাখিল ৬ষ্ঠ',
        'দাখিল ৭ম',
        'দাখিল ৮ম',
        'দাখিল ৯ম',
        'দাখিল ১০ম',
        'আলিম ১১শ',
        'আলিম ১২শ',
      ];
    default:
      return [];
  }
}

export const INITIAL_GOVERNMENT_SUBJECT_FRAMEWORK: MasterSubjectFrameworkItem[] = [
  {
    id: 'gov-sub-bangla',
    code: 'NCTB-101',
    nameBn: 'বাংলা',
    nameEn: 'Bangla',
    applicableClasses: [
      'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
      'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
      'Class 11', 'Class 12',
    ],
    weeklyPeriods: 6,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-english',
    code: 'NCTB-102',
    nameBn: 'ইংরেজি',
    nameEn: 'English',
    applicableClasses: [
      'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
      'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
      'Class 11', 'Class 12',
    ],
    weeklyPeriods: 6,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-math',
    code: 'NCTB-103',
    nameBn: 'গণিত',
    nameEn: 'Mathematics',
    applicableClasses: [
      'Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5',
      'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10',
    ],
    weeklyPeriods: 6,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-science',
    code: 'NCTB-104',
    nameBn: 'বিজ্ঞান',
    nameEn: 'Science',
    applicableClasses: ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8'],
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-bgs',
    code: 'NCTB-105',
    nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়',
    nameEn: 'Bangladesh & Global Studies',
    applicableClasses: ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-religion',
    code: 'NCTB-106',
    nameBn: 'ধর্ম ও নৈতিক শিক্ষা',
    nameEn: 'Religion & Moral Education',
    applicableClasses: ['Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'],
    weeklyPeriods: 3,
    fullMarks: 100,
    passMarks: 33,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-ict',
    code: 'NCTB-107',
    nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি (ICT)',
    nameEn: 'ICT',
    applicableClasses: ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'],
    weeklyPeriods: 3,
    fullMarks: 50,
    passMarks: 17,
    type: 'Compulsory',
    origin: 'government',
  },
  {
    id: 'gov-sub-physics',
    code: 'NCTB-136',
    nameBn: 'পদার্থবিজ্ঞান',
    nameEn: 'Physics',
    applicableClasses: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    groupName: 'science',
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
  {
    id: 'gov-sub-chemistry',
    code: 'NCTB-137',
    nameBn: 'রসায়ন',
    nameEn: 'Chemistry',
    applicableClasses: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    groupName: 'science',
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
  {
    id: 'gov-sub-biology',
    code: 'NCTB-138',
    nameBn: 'জীববিজ্ঞান',
    nameEn: 'Biology',
    applicableClasses: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    groupName: 'science',
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
  {
    id: 'gov-sub-history',
    code: 'NCTB-153',
    nameBn: 'বাংলাদেশের ইতিহাস ও বিশ্বসভ্যতা',
    nameEn: 'History & World Civilization',
    applicableClasses: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    groupName: 'humanities',
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
  {
    id: 'gov-sub-accounting',
    code: 'NCTB-146',
    nameBn: 'হিসাববিজ্ঞান',
    nameEn: 'Accounting',
    applicableClasses: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
    groupName: 'business',
    weeklyPeriods: 4,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
  {
    id: 'gov-sub-voc-trade',
    code: 'NCTB-191',
    nameBn: 'ভোকেশনাল ট্রেড-১',
    nameEn: 'Vocational Trade I',
    applicableClasses: ['Class 9', 'Class 10'],
    groupName: 'vocational',
    weeklyPeriods: 5,
    fullMarks: 100,
    passMarks: 33,
    type: 'Elective',
    origin: 'government',
  },
];

export function createEmptySchoolSetupConfig(schoolId: string): SchoolSetupConfig {
  return {
    schoolId,
    schoolType: null,
    schoolTypeLocked: false,
    selectedClasses: [],
    archivedClasses: [],
    classConfigs: {},
    updatedAt: new Date().toISOString(),
  };
}

export function saveSchoolTypePermanently(
  config: SchoolSetupConfig,
  schoolType: SchoolSetupType,
  lockType = false
): SchoolSetupConfig {
  return {
    ...config,
    schoolType,
    schoolTypeLocked: lockType,
    updatedAt: new Date().toISOString(),
  };
}

export function switchInstitutionTypeAndPruneClasses(
  config: SchoolSetupConfig,
  nextType: SchoolSetupType | null,
  options?: { lockType?: boolean; academicYear?: string; autoLoadPresets?: boolean }
): { config: SchoolSetupConfig; removedClasses: string[] } {
  const validNext = nextType && isKnownInstitutionType(nextType) ? nextType : null;
  const presets = validNext ? getPresetClassesForInstitutionType(validNext) : [];
  const validPresetSet = new Set(presets.map((c) => c.trim().toLowerCase()));
  const academicYear = options?.academicYear ?? config.academicYear;

  const isSameType = config.schoolType === validNext && validNext !== null;
  const removedClasses: string[] = [];
  let keptClasses: string[] = [];
  let nextArchived: string[] = [];

  if (!validNext) {
    removedClasses.push(...config.selectedClasses);
    keptClasses = [];
    nextArchived = [];
  } else if (isSameType) {
    keptClasses = [...config.selectedClasses];
    nextArchived = [...(config.archivedClasses ?? [])];
  } else {
    for (const cls of config.selectedClasses) {
      if (validPresetSet.has(cls.trim().toLowerCase())) {
        keptClasses.push(cls);
      } else {
        removedClasses.push(cls);
      }
    }
    nextArchived = (config.archivedClasses ?? []).filter((c) =>
      validPresetSet.has(c.trim().toLowerCase())
    );
  }

  if (options?.autoLoadPresets && validNext && keptClasses.length === 0) {
    keptClasses = [...presets];
  }

  const nextClassConfigs: Record<string, ClassStructureConfig> = {};
  keptClasses.forEach((cls, idx) => {
    const existing = config.classConfigs[cls];
    nextClassConfigs[cls] = buildDefaultClassConfig(
      cls,
      idx + 1,
      academicYear,
      existing ? { ...existing, orderIndex: idx + 1 } : undefined
    );
  });
  nextArchived.forEach((cls, idx) => {
    const existing = config.classConfigs[cls];
    if (existing) {
      nextClassConfigs[cls] = {
        ...existing,
        orderIndex: keptClasses.length + idx + 1,
        status: 'archived',
      };
    }
  });

  return {
    removedClasses,
    config: {
      ...config,
      ...(academicYear ? { academicYear } : {}),
      schoolType: validNext,
      schoolTypeLocked: options?.lockType ?? config.schoolTypeLocked,
      selectedClasses: keptClasses,
      archivedClasses: nextArchived,
      classConfigs: nextClassConfigs,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function getStrictClassOptionsForWorkspace(
  schoolType: SchoolSetupType | string | null | undefined,
  selectedClasses: string[]
): string[] {
  const presets = getPresetClassesForInstitutionType(schoolType);
  const merged: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (name: string) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  };
  presets.forEach(pushUnique);
  selectedClasses.forEach(pushUnique);
  return merged;
}

export function syncSchoolRecordFromSetup(
  school: SchoolRecord,
  setup: SchoolSetupConfig
): SchoolRecord {
  if (!school || !setup || school.id !== setup.schoolId) {
    return school;
  }
  const orderedClasses = [...(setup.selectedClasses ?? [])];
  const nextSchoolType: SchoolTypeCode = (setup.schoolType ?? school.schoolType) as SchoolTypeCode;
  const nextClassRange =
    orderedClasses.length === 0
      ? ''
      : orderedClasses.length === 1
        ? orderedClasses[0]
        : `${orderedClasses[0]} – ${orderedClasses[orderedClasses.length - 1]}`;

  return {
    ...school,
    schoolType: nextSchoolType,
    approvedClasses: orderedClasses,
    classRange: nextClassRange,
    academicYear: setup.academicYear || school.academicYear,
  };
}

function buildDefaultClassConfig(
  className: string,
  orderIndex: number,
  academicYear?: string,
  existing?: ClassStructureConfig
): ClassStructureConfig {
  if (existing) {
    return {
      ...existing,
      className,
      orderIndex,
      academicYear: academicYear ?? existing.academicYear,
      status: existing.status ?? 'active',
    };
  }
  return {
    className,
    orderIndex,
    academicYear,
    status: 'active',
    subjects: [],
    selectedGroups: [],
    groupSubjects: {},
    sections: [
      { id: nextUniqueStructureId(`sec-${className}-a`), divisionNameBn: 'বিভাগ ক', divisionNameEn: 'Section A', includedGroups: [] },
      { id: nextUniqueStructureId(`sec-${className}-b`), divisionNameBn: 'বিভাগ খ', divisionNameEn: 'Section B', includedGroups: [] },
    ],
  };
}

/**
 * Dynamic Unlimited Class Selection — supports 1, 2, 15, or 50+ classes
 * across preset levels and custom admin-defined classes with sequence preservation.
 */
export function saveSelectedClassesStep(
  config: SchoolSetupConfig,
  classes: string[],
  options?: { academicYear?: string }
): { ok: boolean; config?: SchoolSetupConfig; errorBn?: string; errorEn?: string } {
  const cleaned = classes
    .map((c) => String(c || '').trim())
    .filter((c) => c.length > 0 && c.length <= 64);

  const unique: string[] = [];
  const seenLower = new Set<string>();
  for (const cls of cleaned) {
    const key = cls.toLowerCase();
    if (!seenLower.has(key)) {
      seenLower.add(key);
      unique.push(cls);
    }
  }

  if (unique.length === 0) {
    return {
      ok: false,
      errorBn: 'কমপক্ষে ১টি শ্রেণি নির্বাচন করুন বা নতুন শ্রেণি যোগ করুন।',
      errorEn: 'Select or add at least 1 class.',
    };
  }

  const nextArchived = (config.archivedClasses ?? []).filter(
    (c) => !unique.some((u) => u.toLowerCase() === c.toLowerCase())
  );

  const nextClassConfigs: Record<string, ClassStructureConfig> = {};
  unique.forEach((cls, idx) => {
    nextClassConfigs[cls] = buildDefaultClassConfig(
      cls,
      idx + 1,
      options?.academicYear ?? config.academicYear,
      config.classConfigs[cls]
    );
  });
  nextArchived.forEach((cls, idx) => {
    const existing = config.classConfigs[cls];
    if (existing) {
      nextClassConfigs[cls] = {
        ...existing,
        orderIndex: unique.length + idx + 1,
        status: 'archived',
      };
    }
  });

  return {
    ok: true,
    config: {
      ...config,
      ...(options?.academicYear ? { academicYear: options.academicYear } : {}),
      selectedClasses: unique,
      archivedClasses: nextArchived,
      classConfigs: nextClassConfigs,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function addCustomClassToSetup(
  config: SchoolSetupConfig,
  rawClassName: string,
  options?: {
    academicYear?: string;
    sections?: ClassSectionDivisionConfig[];
    groups?: ClassStreamGroup[];
  }
): { ok: boolean; config?: SchoolSetupConfig; errorBn?: string; errorEn?: string } {
  const cleanName = rawClassName.trim();
  if (!cleanName || cleanName.length > 64) {
    return {
      ok: false,
      errorBn: 'সঠিক শ্রেণির নাম লিখুন (১–৬৪ অক্ষর)।',
      errorEn: 'Please provide a valid class name (1–64 characters).',
    };
  }

  const exists = config.selectedClasses.some(
    (c) => c.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (exists) {
    return {
      ok: false,
      errorBn: `"${cleanName}" শ্রেণিটি ইতোমধ্যে যুক্ত আছে।`,
      errorEn: `Class "${cleanName}" already exists.`,
    };
  }

  const nextClasses = [...config.selectedClasses, cleanName];
  const baseCfg = buildDefaultClassConfig(
    cleanName,
    nextClasses.length,
    options?.academicYear ?? config.academicYear,
    config.classConfigs[cleanName]
  );
  if (options?.sections && options.sections.length > 0) {
    baseCfg.sections = [...options.sections];
  }
  if (options?.groups && options.groups.length > 0) {
    baseCfg.selectedGroups = [...options.groups];
  }

  return {
    ok: true,
    config: {
      ...config,
      selectedClasses: nextClasses,
      archivedClasses: (config.archivedClasses ?? []).filter(
        (c) => c.toLowerCase() !== cleanName.toLowerCase()
      ),
      classConfigs: {
        ...config.classConfigs,
        [cleanName]: { ...baseCfg, status: 'active' },
      },
      updatedAt: new Date().toISOString(),
    },
  };
}

export function renameClassInSetup(
  config: SchoolSetupConfig,
  oldName: string,
  rawNewName: string
): { ok: boolean; config?: SchoolSetupConfig; errorBn?: string; errorEn?: string } {
  const cleanNew = rawNewName.trim();
  if (!cleanNew || cleanNew.length > 64) {
    return {
      ok: false,
      errorBn: 'শ্রেণির নতুন নাম লিখুন।',
      errorEn: 'Please enter a valid class name.',
    };
  }
  if (oldName === cleanNew) {
    return { ok: true, config };
  }
  const collision = config.selectedClasses.some(
    (c) => c !== oldName && c.trim().toLowerCase() === cleanNew.toLowerCase()
  );
  if (collision) {
    return {
      ok: false,
      errorBn: `"${cleanNew}" নামে ইতোমধ্যে আরেকটি শ্রেণি আছে।`,
      errorEn: `Class "${cleanNew}" already exists.`,
    };
  }

  const nextSelected = config.selectedClasses.map((c) => (c === oldName ? cleanNew : c));
  const nextConfigs = { ...config.classConfigs };
  const oldCfg = nextConfigs[oldName] ?? buildDefaultClassConfig(cleanNew, nextSelected.indexOf(cleanNew) + 1);
  delete nextConfigs[oldName];
  nextConfigs[cleanNew] = {
    ...oldCfg,
    className: cleanNew,
  };

  return {
    ok: true,
    config: {
      ...config,
      selectedClasses: nextSelected,
      classConfigs: nextConfigs,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function reorderClassInSetup(
  config: SchoolSetupConfig,
  className: string,
  direction: 'up' | 'down'
): SchoolSetupConfig {
  const list = [...config.selectedClasses];
  const idx = list.indexOf(className);
  if (idx === -1) return config;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= list.length) return config;

  const [moved] = list.splice(idx, 1);
  list.splice(targetIdx, 0, moved);

  const nextConfigs: Record<string, ClassStructureConfig> = { ...config.classConfigs };
  list.forEach((cls, i) => {
    nextConfigs[cls] = buildDefaultClassConfig(cls, i + 1, config.academicYear, nextConfigs[cls]);
    nextConfigs[cls].orderIndex = i + 1;
  });

  return {
    ...config,
    selectedClasses: list,
    classConfigs: nextConfigs,
    updatedAt: new Date().toISOString(),
  };
}

export function archiveOrRestoreClassInSetup(
  config: SchoolSetupConfig,
  className: string,
  archive: boolean
): SchoolSetupConfig {
  const archivedSet = new Set(config.archivedClasses ?? []);
  let nextSelected = [...config.selectedClasses];
  const nextConfigs = { ...config.classConfigs };

  if (archive) {
    archivedSet.add(className);
    nextSelected = nextSelected.filter((c) => c !== className);
    if (nextConfigs[className]) {
      nextConfigs[className] = { ...nextConfigs[className], status: 'archived' };
    }
  } else {
    archivedSet.delete(className);
    if (!nextSelected.includes(className)) {
      nextSelected.push(className);
    }
    nextConfigs[className] = buildDefaultClassConfig(
      className,
      nextSelected.indexOf(className) + 1,
      config.academicYear,
      nextConfigs[className]
    );
    nextConfigs[className].status = 'active';
  }

  return {
    ...config,
    selectedClasses: nextSelected,
    archivedClasses: Array.from(archivedSet),
    classConfigs: nextConfigs,
    updatedAt: new Date().toISOString(),
  };
}

export function deleteClassFromSetup(
  config: SchoolSetupConfig,
  className: string
): SchoolSetupConfig {
  const nextSelected = config.selectedClasses.filter((c) => c !== className);
  const nextArchived = (config.archivedClasses ?? []).filter((c) => c !== className);
  const nextConfigs = { ...config.classConfigs };
  delete nextConfigs[className];
  return {
    ...config,
    selectedClasses: nextSelected,
    archivedClasses: nextArchived,
    classConfigs: nextConfigs,
    updatedAt: new Date().toISOString(),
  };
}

export function isUpperSecondaryClass(className: string): boolean {
  const lower = className.toLowerCase();
  return (
    className === 'Class 9' ||
    className === 'Class 10' ||
    className === 'Class 11' ||
    className === 'Class 12' ||
    lower.includes('দাখিল ৯') ||
    lower.includes('দাখিল ১০') ||
    lower.includes('আলিম') ||
    lower.includes('hsc') ||
    lower.includes('eleven') ||
    lower.includes('twelve')
  );
}

export function saveClassSubjectsStep(
  config: SchoolSetupConfig,
  className: string,
  subjects: ClassSubjectDraftItem[]
): SchoolSetupConfig {
  const existing = config.classConfigs[className] ?? buildDefaultClassConfig(className, 1, config.academicYear);
  return {
    ...config,
    classConfigs: {
      ...config.classConfigs,
      [className]: {
        ...existing,
        subjects: [...subjects],
        subjectsSavedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function saveClassGroupsAndSubjectsStep(
  config: SchoolSetupConfig,
  className: string,
  selectedGroups: ClassStreamGroup[],
  groupSubjects: Partial<Record<ClassStreamGroup, ClassSubjectDraftItem[]>>
): SchoolSetupConfig {
  const existing = config.classConfigs[className] ?? buildDefaultClassConfig(className, 1, config.academicYear);
  return {
    ...config,
    classConfigs: {
      ...config.classConfigs,
      [className]: {
        ...existing,
        selectedGroups: [...selectedGroups],
        groupSubjects: { ...groupSubjects },
        groupsSavedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function saveClassSectionsStep(
  config: SchoolSetupConfig,
  className: string,
  sections: ClassSectionDivisionConfig[]
): SchoolSetupConfig {
  const existing = config.classConfigs[className] ?? buildDefaultClassConfig(className, 1, config.academicYear);
  return {
    ...config,
    classConfigs: {
      ...config.classConfigs,
      [className]: {
        ...existing,
        sections: [...sections],
        sectionsSavedAt: new Date().toISOString(),
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

const BN_DIGIT_MAP: Record<string, string> = {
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

export function normalizeAcademicYear(year?: string): string {
  if (!year) return '';
  const ascii = year.replace(/[০-৯]/g, (d) => BN_DIGIT_MAP[d] ?? d).trim();
  const yearMatch = ascii.match(/\d{4}/);
  return yearMatch ? yearMatch[0] : ascii.toLowerCase();
}

export function isYearOrClassLocked(
  lockConfigs: SubjectYearLockConfig[],
  schoolId: string,
  academicYear: string,
  className?: string
): boolean {
  const normYear = normalizeAcademicYear(academicYear);
  const rec = lockConfigs.find(
    (l) => l.schoolId === schoolId && normalizeAcademicYear(l.academicYear) === normYear
  );
  if (!rec) return false;
  if (rec.yearLocked) return true;
  return Boolean(className && rec.lockedClasses.includes(className));
}

export function previewMasterFrameworkImport(params: {
  frameworkItems: MasterSubjectFrameworkItem[];
  existingSchoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  academicYear: string;
  targetClasses: string[];
}): { toCreateCount: number; skippedDuplicatesCount: number; previewItems: { className: string; item: MasterSubjectFrameworkItem }[] } {
  const previewItems: { className: string; item: MasterSubjectFrameworkItem }[] = [];
  let skippedDuplicatesCount = 0;

  const normYear = normalizeAcademicYear(params.academicYear);
  for (const cls of params.targetClasses) {
    for (const fw of params.frameworkItems) {
      if (!fw.applicableClasses.includes(cls)) continue;
      const dup = params.existingSchoolSubjects.some(
        (s) =>
          s.schoolId === params.schoolId &&
          normalizeAcademicYear(s.academicYear) === normYear &&
          s.className === cls &&
          (s.groupName ?? '') === (fw.groupName ?? '') &&
          (s.code.toLowerCase() === fw.code.toLowerCase() ||
            s.nameEn.toLowerCase() === fw.nameEn.toLowerCase())
      );
      if (dup) {
        skippedDuplicatesCount += 1;
      } else {
        previewItems.push({ className: cls, item: fw });
      }
    }
  }

  return {
    toCreateCount: previewItems.length,
    skippedDuplicatesCount,
    previewItems,
  };
}

export function importSubjectsFromMasterFramework(params: {
  frameworkItems: MasterSubjectFrameworkItem[];
  existingSchoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  academicYear: string;
  targetClasses: string[];
  actorName: string;
  lockConfigs: SubjectYearLockConfig[];
  institutionType?: SchoolSetupType;
}): {
  addedCount: number;
  skippedLockedCount: number;
  nextSubjects: SchoolSubjectRecord[];
} {
  const nowIso = new Date().toISOString();
  const next = [...params.existingSchoolSubjects];
  let addedCount = 0;
  let skippedLockedCount = 0;
  const normYear = normalizeAcademicYear(params.academicYear);

  for (const cls of params.targetClasses) {
    if (isYearOrClassLocked(params.lockConfigs, params.schoolId, params.academicYear, cls)) {
      skippedLockedCount += 1;
      continue;
    }
    for (const fw of params.frameworkItems) {
      if (!fw.applicableClasses.includes(cls)) continue;
      const dup = next.some(
        (s) =>
          s.schoolId === params.schoolId &&
          normalizeAcademicYear(s.academicYear) === normYear &&
          s.className === cls &&
          (s.groupName ?? '') === (fw.groupName ?? '') &&
          (s.code.toLowerCase() === fw.code.toLowerCase() ||
            s.nameEn.toLowerCase() === fw.nameEn.toLowerCase())
      );
      if (dup) continue;
      next.push({
        id: nextUniqueStructureId('ssub'),
        schoolId: params.schoolId,
        academicYear: params.academicYear,
        className: cls,
        groupName: fw.groupName,
        ...(params.institutionType ? { institutionType: params.institutionType } : {}),
        code: fw.code,
        nameBn: fw.nameBn,
        nameEn: fw.nameEn,
        weeklyPeriods: fw.weeklyPeriods,
        fullMarks: fw.fullMarks,
        passMarks: fw.passMarks,
        type: fw.type,
        origin: 'government',
        sourceFrameworkId: fw.id,
        status: 'active',
        createdBy: params.actorName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      addedCount += 1;
    }
  }

  return { addedCount, skippedLockedCount, nextSubjects: next };
}

export function addInstitutionSubject(params: {
  existingSchoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  academicYear: string;
  className: string;
  groupName?: ClassStreamGroup;
  institutionType?: SchoolSetupType;
  category?: string;
  notes?: string;
  code: string;
  nameBn: string;
  nameEn: string;
  weeklyPeriods: number;
  fullMarks: number;
  passMarks: number;
  type: SchoolSubjectRecord['type'];
  actorName: string;
  lockConfigs: SubjectYearLockConfig[];
}): { ok: boolean; nextSubjects: SchoolSubjectRecord[]; createdSubject?: SchoolSubjectRecord; errorBn?: string; errorEn?: string } {
  if (!params.className.trim()) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'শ্রেণি নির্বাচন করা আবশ্যক।',
      errorEn: 'Class name is required.',
    };
  }
  if (!params.code.trim() || !params.nameBn.trim()) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'বিষয় কোড ও নাম লিখুন।',
      errorEn: 'Subject code and name are required.',
    };
  }

  if (
    isYearOrClassLocked(
      params.lockConfigs,
      params.schoolId,
      params.academicYear,
      params.className
    )
  ) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: `${params.className} (${params.academicYear}) বর্তমানে লক করা আছে।`,
      errorEn: `${params.className} (${params.academicYear}) is locked.`,
    };
  }

  const normYear = normalizeAcademicYear(params.academicYear);
  const safeFullMarks = Math.max(1, Math.round(params.fullMarks || 100));
  const safePassMarks = Math.max(0, Math.min(Math.round(params.passMarks ?? Math.round(safeFullMarks * 0.33)), safeFullMarks));

  const dup = params.existingSchoolSubjects.some(
    (s) =>
      s.schoolId === params.schoolId &&
      normalizeAcademicYear(s.academicYear) === normYear &&
      s.className === params.className &&
      (s.groupName ?? '') === (params.groupName ?? '') &&
      (s.code.trim().toLowerCase() === params.code.trim().toLowerCase() ||
        s.nameEn.trim().toLowerCase() === params.nameEn.trim().toLowerCase() ||
        s.nameBn.trim() === params.nameBn.trim())
  );

  if (dup) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'এই শ্রেণিতে একই কোড বা নামের বিষয় ইতোমধ্যে যুক্ত আছে।',
      errorEn: 'A subject with this code or name already exists in this class.',
    };
  }

  const nowIso = new Date().toISOString();
  const record: SchoolSubjectRecord = {
    id: nextUniqueStructureId('ssub'),
    schoolId: params.schoolId,
    academicYear: params.academicYear,
    className: params.className.trim(),
    ...(params.groupName ? { groupName: params.groupName } : {}),
    ...(params.institutionType ? { institutionType: params.institutionType } : {}),
    ...(params.category?.trim() ? { category: params.category.trim() } : {}),
    ...(params.notes?.trim() ? { notes: params.notes.trim() } : {}),
    code: params.code.trim(),
    nameBn: params.nameBn.trim(),
    nameEn: (params.nameEn || params.nameBn).trim(),
    weeklyPeriods: Math.max(1, Math.round(params.weeklyPeriods || 1)),
    fullMarks: safeFullMarks,
    passMarks: safePassMarks,
    type: params.type,
    origin: 'institution',
    status: 'active',
    createdBy: params.actorName,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    createdSubject: record,
    nextSubjects: [record, ...params.existingSchoolSubjects],
  };
}

export function updateSchoolSubject(params: {
  subjectId: string;
  patch: Partial<
    Pick<
      SchoolSubjectRecord,
      | 'code'
      | 'nameBn'
      | 'nameEn'
      | 'className'
      | 'groupName'
      | 'institutionType'
      | 'academicYear'
      | 'category'
      | 'notes'
      | 'weeklyPeriods'
      | 'fullMarks'
      | 'passMarks'
      | 'type'
      | 'status'
    >
  >;
  existingSchoolSubjects: SchoolSubjectRecord[];
  lockConfigs: SubjectYearLockConfig[];
}): { ok: boolean; nextSubjects: SchoolSubjectRecord[]; updatedSubject?: SchoolSubjectRecord; errorBn?: string; errorEn?: string } {
  const target = params.existingSchoolSubjects.find((s) => s.id === params.subjectId);
  if (!target) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'বিষয়টি পাওয়া যায়নি।',
      errorEn: 'Subject not found.',
    };
  }

  if (
    target.isLocked ||
    isYearOrClassLocked(params.lockConfigs, target.schoolId, target.academicYear, target.className)
  ) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'লক করা শ্রেণি বা শিক্ষাবর্ষের বিষয় পরিবর্তন করা যাবে না।',
      errorEn: 'Cannot modify a subject inside a locked class or academic year.',
    };
  }

  const nextCode = (params.patch.code ?? target.code).trim();
  const nextBn = (params.patch.nameBn ?? target.nameBn).trim();
  const nextEn = (params.patch.nameEn ?? target.nameEn).trim() || nextBn;
  const nextClass = (params.patch.className ?? target.className).trim();
  const nextYear = (params.patch.academicYear ?? target.academicYear).trim();
  const nextGroup = params.patch.groupName !== undefined ? params.patch.groupName : target.groupName;

  if (!nextCode || !nextBn || !nextClass) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'কোড, নাম এবং শ্রেণি ফাঁকা রাখা যাবে না।',
      errorEn: 'Code, subject name, and class cannot be empty.',
    };
  }

  const normYear = normalizeAcademicYear(nextYear);
  const dup = params.existingSchoolSubjects.some(
    (s) =>
      s.id !== target.id &&
      s.schoolId === target.schoolId &&
      normalizeAcademicYear(s.academicYear) === normYear &&
      s.className === nextClass &&
      (s.groupName ?? '') === (nextGroup ?? '') &&
      (s.code.trim().toLowerCase() === nextCode.toLowerCase() ||
        s.nameEn.trim().toLowerCase() === nextEn.toLowerCase() ||
        s.nameBn.trim() === nextBn)
  );
  if (dup) {
    return {
      ok: false,
      nextSubjects: params.existingSchoolSubjects,
      errorBn: 'এই শ্রেণিতে একই কোড বা নামের আরেকটি বিষয় আছে।',
      errorEn: 'Another subject with the same code or name exists in this class.',
    };
  }

  const safeFullMarks = Math.max(1, Math.round(params.patch.fullMarks ?? target.fullMarks ?? 100));
  const rawPass = params.patch.passMarks ?? target.passMarks ?? Math.round(safeFullMarks * 0.33);
  const safePassMarks = Math.max(0, Math.min(Math.round(rawPass), safeFullMarks));

  const updated: SchoolSubjectRecord = {
    ...target,
    ...params.patch,
    code: nextCode,
    nameBn: nextBn,
    nameEn: nextEn,
    className: nextClass,
    academicYear: nextYear,
    groupName: nextGroup,
    weeklyPeriods: Math.max(1, Math.round(params.patch.weeklyPeriods ?? target.weeklyPeriods ?? 1)),
    fullMarks: safeFullMarks,
    passMarks: safePassMarks,
    updatedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    updatedSubject: updated,
    nextSubjects: params.existingSchoolSubjects.map((s) => (s.id === target.id ? updated : s)),
  };
}

export function restoreSchoolSubject(
  subjectId: string,
  existingSchoolSubjects: SchoolSubjectRecord[]
): SchoolSubjectRecord[] {
  const nowIso = new Date().toISOString();
  return existingSchoolSubjects.map((s) =>
    s.id === subjectId ? { ...s, status: 'active', updatedAt: nowIso } : s
  );
}

export function bulkApplySubjectsToClasses(params: {
  sourceSubjects: SchoolSubjectRecord[];
  existingSchoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  academicYear: string;
  targetClasses: string[];
  actorName: string;
  lockConfigs: SubjectYearLockConfig[];
}): { appliedCount: number; nextSubjects: SchoolSubjectRecord[] } {
  const next = [...params.existingSchoolSubjects];
  let appliedCount = 0;
  const nowIso = new Date().toISOString();
  const normYear = normalizeAcademicYear(params.academicYear);

  for (const cls of params.targetClasses) {
    if (isYearOrClassLocked(params.lockConfigs, params.schoolId, params.academicYear, cls)) {
      continue;
    }
    for (const src of params.sourceSubjects) {
      const dup = next.some(
        (s) =>
          s.schoolId === params.schoolId &&
          normalizeAcademicYear(s.academicYear) === normYear &&
          s.className === cls &&
          (s.groupName ?? '') === (src.groupName ?? '') &&
          s.code.toLowerCase() === src.code.toLowerCase()
      );
      if (dup) continue;
      next.push({
        ...src,
        id: nextUniqueStructureId('ssub'),
        className: cls,
        academicYear: params.academicYear,
        createdBy: params.actorName,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      appliedCount += 1;
    }
  }

  return { appliedCount, nextSubjects: next };
}

export function copySubjectsFromPreviousYear(params: {
  existingSchoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  fromYear: string;
  toYear: string;
  actorName: string;
}): { copiedCount: number; nextSubjects: SchoolSubjectRecord[] } {
  const normFrom = normalizeAcademicYear(params.fromYear);
  const normTo = normalizeAcademicYear(params.toYear);
  const sourceList = params.existingSchoolSubjects.filter(
    (s) => s.schoolId === params.schoolId && normalizeAcademicYear(s.academicYear) === normFrom && s.status === 'active'
  );
  const next = [...params.existingSchoolSubjects];
  let copiedCount = 0;
  const nowIso = new Date().toISOString();

  for (const src of sourceList) {
    const dup = next.some(
      (s) =>
        s.schoolId === params.schoolId &&
        normalizeAcademicYear(s.academicYear) === normTo &&
        s.className === src.className &&
        (s.groupName ?? '') === (src.groupName ?? '') &&
        s.code.toLowerCase() === src.code.toLowerCase()
    );
    if (dup) continue;
    next.push({
      ...src,
      id: nextUniqueStructureId('ssub'),
      academicYear: params.toYear,
      createdBy: params.actorName,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    copiedCount += 1;
  }

  return { copiedCount, nextSubjects: next };
}

export function checkSubjectUsageReferences(params: {
  subject: SchoolSubjectRecord;
  masterRoutines?: MasterRoutineRecord[];
  routineSlots?: RoutineSlot[];
  examRoutines?: ExamRoutineRecord[];
  teacherAssignments?: TeacherSubjectAssignment[];
  exams?: ExamRecord[];
}): { inUse: boolean; usedIn: string[] } {
  const usedIn: string[] = [];
  const matchName = (bn?: string, en?: string) =>
    (bn && bn.trim() === params.subject.nameBn) ||
    (en && en.trim().toLowerCase() === params.subject.nameEn.toLowerCase());

  if (
    (params.routineSlots ?? []).some(
      (r) =>
        r.schoolId === params.subject.schoolId &&
        r.className === params.subject.className &&
        matchName(r.subjectBn, r.subjectEn)
    ) ||
    (params.masterRoutines ?? []).some(
      (mr) =>
        mr.schoolId === params.subject.schoolId &&
        mr.className === params.subject.className &&
        mr.schedules.some((sc) => matchName(sc.subjectBn, sc.subjectEn))
    )
  ) {
    usedIn.push('Class Routine');
  }

  if (
    (params.examRoutines ?? []).some(
      (er) =>
        er.schoolId === params.subject.schoolId &&
        er.className === params.subject.className &&
        er.slots.some((sl) => matchName(sl.subjectBn, sl.subjectEn))
    )
  ) {
    usedIn.push('Exam Routine');
  }

  if (
    (params.teacherAssignments ?? []).some(
      (ta) =>
        ta.className === params.subject.className &&
        (ta.subjectCode === params.subject.code || matchName(ta.subjectBn, ta.subjectEn))
    )
  ) {
    usedIn.push('Teacher Assignment');
  }

  if (
    (params.exams ?? []).some(
      (ex) =>
        ex.schoolId === params.subject.schoolId &&
        ex.className === params.subject.className &&
        (matchName(ex.subjectBn, ex.subjectEn) ||
          ex.entries.some((e) => matchName(e.subjectBn, e.subjectEn)))
    )
  ) {
    usedIn.push('Examination & Marks');
  }

  return { inUse: usedIn.length > 0, usedIn };
}

export function removeOrArchiveSchoolSubject(params: {
  subjectId: string;
  existingSchoolSubjects: SchoolSubjectRecord[];
  lockConfigs: SubjectYearLockConfig[];
  masterRoutines?: MasterRoutineRecord[];
  routineSlots?: RoutineSlot[];
  examRoutines?: ExamRoutineRecord[];
  teacherAssignments?: TeacherSubjectAssignment[];
  exams?: ExamRecord[];
  preferArchiveIfUsed?: boolean;
}): {
  action: 'deleted' | 'archived' | 'blocked_locked' | 'blocked_in_use' | 'not_found';
  usedIn?: string[];
  nextSubjects: SchoolSubjectRecord[];
} {
  const target = params.existingSchoolSubjects.find((s) => s.id === params.subjectId);
  if (!target) {
    return { action: 'not_found', nextSubjects: params.existingSchoolSubjects };
  }

  if (
    target.isLocked ||
    isYearOrClassLocked(params.lockConfigs, target.schoolId, target.academicYear, target.className)
  ) {
    return { action: 'blocked_locked', nextSubjects: params.existingSchoolSubjects };
  }

  const usage = checkSubjectUsageReferences({
    subject: target,
    masterRoutines: params.masterRoutines,
    routineSlots: params.routineSlots,
    examRoutines: params.examRoutines,
    teacherAssignments: params.teacherAssignments,
    exams: params.exams,
  });

  if (usage.inUse) {
    if (params.preferArchiveIfUsed) {
      return {
        action: 'archived',
        usedIn: usage.usedIn,
        nextSubjects: params.existingSchoolSubjects.map((s) =>
          s.id === params.subjectId ? { ...s, status: 'archived', updatedAt: new Date().toISOString() } : s
        ),
      };
    }
    return {
      action: 'blocked_in_use',
      usedIn: usage.usedIn,
      nextSubjects: params.existingSchoolSubjects,
    };
  }

  return {
    action: 'deleted',
    nextSubjects: params.existingSchoolSubjects.filter((s) => s.id !== params.subjectId),
  };
}

export function getActiveSubjectsForDropdown(params: {
  schoolSubjects: SchoolSubjectRecord[];
  schoolId: string;
  academicYear?: string;
  className: string;
  groupName?: ClassStreamGroup;
}): SchoolSubjectRecord[] {
  const normYear = normalizeAcademicYear(params.academicYear);
  return params.schoolSubjects.filter(
    (s) =>
      s.schoolId === params.schoolId &&
      s.className === params.className &&
      s.status === 'active' &&
      (!normYear || normalizeAcademicYear(s.academicYear) === normYear) &&
      (!params.groupName || !s.groupName || s.groupName === params.groupName)
  );
}
