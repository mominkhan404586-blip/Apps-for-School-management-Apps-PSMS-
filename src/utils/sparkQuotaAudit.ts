export const SPARK_FREE_DAILY_READ_LIMIT = 50_000;
export const SPARK_FREE_DAILY_WRITE_LIMIT = 20_000;

export interface ListenerBudgetSpec {
  collection: string;
  maxLimit: number;
  guardianSkipped: boolean;
  typicalGuardianDocs: number;
  typicalStaffDocs: number;
}

/**
 * Mirrors the exact scoped limits enforced in src/firebaseCollections.ts
 * so unit tests guarantee we stay safely inside Firebase Spark Free tier quotas.
 */
export const FIRESTORE_SPARK_LISTENER_BUDGETS: readonly ListenerBudgetSpec[] = [
  { collection: 'schools', maxLimit: 100, guardianSkipped: false, typicalGuardianDocs: 1, typicalStaffDocs: 1 },
  { collection: 'notices', maxLimit: 60, guardianSkipped: false, typicalGuardianDocs: 10, typicalStaffDocs: 20 },
  { collection: 'teachers', maxLimit: 150, guardianSkipped: false, typicalGuardianDocs: 15, typicalStaffDocs: 20 },
  { collection: 'students', maxLimit: 250, guardianSkipped: false, typicalGuardianDocs: 2, typicalStaffDocs: 120 },
  { collection: 'parents', maxLimit: 120, guardianSkipped: false, typicalGuardianDocs: 1, typicalStaffDocs: 80 },
  { collection: 'classes', maxLimit: 150, guardianSkipped: false, typicalGuardianDocs: 10, typicalStaffDocs: 12 },
  { collection: 'subjects', maxLimit: 200, guardianSkipped: false, typicalGuardianDocs: 12, typicalStaffDocs: 25 },
  { collection: 'academic_years', maxLimit: 100, guardianSkipped: false, typicalGuardianDocs: 2, typicalStaffDocs: 3 },
  { collection: 'teacher_assignments', maxLimit: 200, guardianSkipped: true, typicalGuardianDocs: 0, typicalStaffDocs: 25 },
  { collection: 'routines', maxLimit: 200, guardianSkipped: false, typicalGuardianDocs: 30, typicalStaffDocs: 60 },
  { collection: 'lessons', maxLimit: 200, guardianSkipped: false, typicalGuardianDocs: 25, typicalStaffDocs: 40 },
  { collection: 'exam_routines', maxLimit: 100, guardianSkipped: false, typicalGuardianDocs: 10, typicalStaffDocs: 20 },
  { collection: 'attendance', maxLimit: 250, guardianSkipped: false, typicalGuardianDocs: 30, typicalStaffDocs: 120 },
  { collection: 'exams', maxLimit: 100, guardianSkipped: false, typicalGuardianDocs: 4, typicalStaffDocs: 6 },
  { collection: 'results', maxLimit: 300, guardianSkipped: false, typicalGuardianDocs: 15, typicalStaffDocs: 120 },
  { collection: 'result_submissions', maxLimit: 200, guardianSkipped: true, typicalGuardianDocs: 0, typicalStaffDocs: 20 },
  { collection: 'fees', maxLimit: 200, guardianSkipped: false, typicalGuardianDocs: 10, typicalStaffDocs: 80 },
  { collection: 'school_configs', maxLimit: 200, guardianSkipped: false, typicalGuardianDocs: 8, typicalStaffDocs: 20 },
  { collection: 'student_leave_requests', maxLimit: 80, guardianSkipped: false, typicalGuardianDocs: 4, typicalStaffDocs: 15 },
  { collection: 'guardian_messages', maxLimit: 100, guardianSkipped: false, typicalGuardianDocs: 10, typicalStaffDocs: 30 },
];

export interface SparkQuotaEstimate {
  role: 'guardian' | 'staff';
  worstCaseReadsPerOpen: number;
  typicalReadsPerOpen: number;
  maxDailyOpensWithinFreeTier: number;
  typicalDailyOpensWithinFreeTier: number;
  activeListenerCount: number;
}

export function estimateSparkReadsForRole(role: 'guardian' | 'staff'): SparkQuotaEstimate {
  const active = FIRESTORE_SPARK_LISTENER_BUDGETS.filter((spec) =>
    role === 'guardian' ? !spec.guardianSkipped : true
  );
  const worstCaseReadsPerOpen = active.reduce((sum, spec) => sum + spec.maxLimit, 0);
  const typicalReadsPerOpen = active.reduce(
    (sum, spec) => sum + (role === 'guardian' ? spec.typicalGuardianDocs : spec.typicalStaffDocs),
    0
  );
  return {
    role,
    worstCaseReadsPerOpen,
    typicalReadsPerOpen,
    maxDailyOpensWithinFreeTier: Math.floor(SPARK_FREE_DAILY_READ_LIMIT / Math.max(1, worstCaseReadsPerOpen)),
    typicalDailyOpensWithinFreeTier: Math.floor(SPARK_FREE_DAILY_READ_LIMIT / Math.max(1, typicalReadsPerOpen)),
    activeListenerCount: active.length,
  };
}
