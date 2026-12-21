/**
 * Pure Academic Scope Filtering Engine for Student & Guardian Views.
 * Prevents cross-school and cross-section leakage of classwork, homework,
 * routine slots, and teacher assignments. Zero React/Firebase dependencies.
 */

export interface StudentScopeTarget {
  id: string;
  schoolId?: string;
  className?: string;
  section?: string;
}

export interface TeacherScopeLookup {
  id: string;
  schoolId?: string;
}

export interface ScopedClassworkLike {
  schoolId?: string;
  className?: string;
  section?: string;
  teacherId?: string;
  studentStatuses?: Array<{ studentId: string }>;
}

export interface ScopedRoutineSlotLike {
  schoolId?: string;
  className?: string;
  section?: string;
  teacherId?: string;
}

export interface ScopedTeacherAssignmentLike {
  schoolId?: string;
  className?: string;
  section?: string;
  teacherId?: string;
}

export interface ScopedStudentAssignmentLike {
  studentId: string;
  className?: string;
  schoolId?: string;
}

const SECTION_ALIAS_MAP: Record<string, string> = {
  'ক': 'a',
  a: 'a',
  'খ': 'b',
  b: 'b',
  'গ': 'c',
  c: 'c',
  'ঘ': 'd',
  d: 'd',
  'ঙ': 'e',
  e: 'e',
  'চ': 'f',
  f: 'f',
  '১': '1',
  '1': '1',
  '২': '2',
  '2': '2',
  '৩': '3',
  '3': '3',
  '৪': '4',
  '4': '4',
};

const ALL_SECTION_TOKENS = new Set(['all', 'any', '*', 'সকল', 'সব', 'all sections']);

export function normalizeScopeToken(raw?: string | null): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeSectionToken(raw?: string | null): string {
  const base = normalizeScopeToken(raw);
  if (!base) return '';
  if (ALL_SECTION_TOKENS.has(base)) return 'all';

  // Direct alias check (e.g. "ক", "A", "খ", "B")
  if (SECTION_ALIAS_MAP[base]) return SECTION_ALIAS_MAP[base];

  // Check bilingual format like "ক (a)" or "section a" or "শাখা খ"
  const parenMatch = base.match(/\(([^)]+)\)/);
  if (parenMatch) {
    const inside = parenMatch[1].trim();
    if (SECTION_ALIAS_MAP[inside]) return SECTION_ALIAS_MAP[inside];
  }

  const stripped = base
    .replace(/^(section|sec\.?|শাখা|সেকশন)\s*/i, '')
    .replace(/\([^)]*\)/g, '')
    .trim();
  if (SECTION_ALIAS_MAP[stripped]) return SECTION_ALIAS_MAP[stripped];

  return stripped || base;
}

export function buildTeacherSchoolMap(teachers: readonly TeacherScopeLookup[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of teachers) {
    const tid = (t.id ?? '').trim();
    const sid = normalizeScopeToken(t.schoolId);
    if (tid && sid) {
      map.set(tid, sid);
    }
  }
  return map;
}

export function matchesStudentAcademicScope(params: {
  child: StudentScopeTarget;
  itemSchoolId?: string;
  itemClassName?: string;
  itemSection?: string;
  itemTeacherId?: string;
  teacherSchoolMap?: Map<string, string>;
  itemStudentIds?: readonly string[];
  requireSchoolMatch?: boolean;
}): boolean {
  const childSchool = normalizeScopeToken(params.child.schoolId);
  const childClass = normalizeScopeToken(params.child.className);
  const childSection = normalizeSectionToken(params.child.section);

  const directSchool = normalizeScopeToken(params.itemSchoolId);
  const inferredSchool =
    directSchool ||
    (params.itemTeacherId && params.teacherSchoolMap
      ? normalizeScopeToken(params.teacherSchoolMap.get(params.itemTeacherId))
      : '');

  const explicitlyListsChild = Boolean(
    params.itemStudentIds && params.itemStudentIds.includes(params.child.id)
  );

  // 1. Strict school isolation
  if (childSchool && inferredSchool) {
    if (childSchool !== inferredSchool) return false;
  } else if (childSchool && !inferredSchool && params.requireSchoolMatch !== false) {
    // Legacy item without schoolId or resolvable teacherId is only visible if it explicitly lists this child
    if (!explicitlyListsChild) return false;
  }

  // 2. Strict class match
  const itemClass = normalizeScopeToken(params.itemClassName);
  if (!itemClass || !childClass || itemClass !== childClass) {
    return false;
  }

  // 3. Strict section match (when item defines a specific section)
  const itemSection = normalizeSectionToken(params.itemSection);
  if (itemSection && itemSection !== 'all' && childSection && childSection !== 'all') {
    if (itemSection !== childSection) return false;
  }

  return true;
}

export function filterClassworksForStudent<T extends ScopedClassworkLike>(
  classworks: readonly T[],
  child: StudentScopeTarget | null | undefined,
  teachers: readonly TeacherScopeLookup[] = []
): T[] {
  if (!child) return [];
  const teacherSchoolMap = buildTeacherSchoolMap(teachers);
  return classworks.filter((cw) =>
    matchesStudentAcademicScope({
      child,
      itemSchoolId: cw.schoolId,
      itemClassName: cw.className,
      itemSection: cw.section,
      itemTeacherId: cw.teacherId,
      teacherSchoolMap,
      itemStudentIds: cw.studentStatuses?.map((st) => st.studentId),
      requireSchoolMatch: true,
    })
  );
}

export function filterRoutineSlotsForStudent<T extends ScopedRoutineSlotLike>(
  routineSlots: readonly T[],
  child: StudentScopeTarget | null | undefined,
  teachers: readonly TeacherScopeLookup[] = []
): T[] {
  if (!child) return [];
  const teacherSchoolMap = buildTeacherSchoolMap(teachers);
  return routineSlots.filter((slot) =>
    matchesStudentAcademicScope({
      child,
      itemSchoolId: slot.schoolId,
      itemClassName: slot.className,
      itemSection: slot.section,
      itemTeacherId: slot.teacherId,
      teacherSchoolMap,
      requireSchoolMatch: true,
    })
  );
}

export function filterTeacherAssignmentsForStudent<T extends ScopedTeacherAssignmentLike>(
  assignments: readonly T[],
  child: StudentScopeTarget | null | undefined,
  teachers: readonly TeacherScopeLookup[] = []
): T[] {
  if (!child) return [];
  const teacherSchoolMap = buildTeacherSchoolMap(teachers);
  return assignments.filter((ta) =>
    matchesStudentAcademicScope({
      child,
      itemSchoolId: ta.schoolId,
      itemClassName: ta.className,
      itemSection: ta.section,
      itemTeacherId: ta.teacherId,
      teacherSchoolMap,
      requireSchoolMatch: true,
    })
  );
}

export function filterAssignmentsForStudent<T extends ScopedStudentAssignmentLike>(
  assignments: readonly T[],
  child: StudentScopeTarget | null | undefined
): T[] {
  if (!child) return [];
  const childSchool = normalizeScopeToken(child.schoolId);
  return assignments.filter((a) => {
    if (a.studentId !== child.id) return false;
    const itemSchool = normalizeScopeToken(a.schoolId);
    if (childSchool && itemSchool && childSchool !== itemSchool) return false;
    return true;
  });
}
