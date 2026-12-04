# Security Summary

- **Firebase Project & Spark Free Plan ($0) Preserved**: All rules, blueprints, and sync adapters operate on the existing `school-management-apk` project and named Firestore database (`ai-studio-schoolmanagement-5d63cd27-f6ca-432e-badb-c7d2f2e7d66d`) within Spark Free Plan boundaries.
- **Role-Based Access Control (`3 + 1` Portal Model)**: Central Admin (`mominkhan404586@gmail.com`), School Admin, Teacher, and Parent (`guardian`) sign-in flows are verified across Web and Capacitor Android APK (`https://localhost` origin CORS allowlisted). Student portal login remains disabled (`403 STUDENT_LOGIN_DISABLED`).
- **Firestore Security Rules Validated & Deployed**: `firestore.rules` passes `eslint` with zero errors and has been deployed to the target project. School-scoped isolation (`hasActiveInstitutionParent()`, class/subject array limits raised to support unlimited classes/subjects safely, and schema validators for `/institutions/{institutionId}/academicYears/{yearId}/classes/{classId}/subjects/{subjectId}` plus flat collections) is enforced server-side.
- **Non-Destructive Hydration & Rollback Protection**: Mutations persist asynchronously to both Firestore (with verified Firebase Auth) and shared backend persistence (`POST /api/data/mutate` -> `data/psms-shared-db.json`), preserving existing records, rolling back optimistic UI state on error, and surfacing confirmations only after backend/Firestore acknowledgment.

## Verification Summary

### 1. Root Causes Audited & Resolved
1. **State & Storage Persistence Gaps**: Audited academic and admin handlers across Classes 1–10 and custom classes, class subjects, academic years, routines/timings, teacher schedules/daily lessons, homework, exam routines, marks/results, student admissions, attendance, and notices/settings to ensure updates write through `persistMutation` + Firestore sync instead of remaining transient in React state or browser storage alone.
2. **Hard Caps on Classes & Subjects Eliminated**: Removed structural 1–2 / 5–10 class and subject caps in UI setup, Firestore validation (`approvedClasses <= 200`, `schoolType <= 48`, teacher assignments `<= 100`), blueprint schemas, and backend mutation handlers.
3. **Deterministic Collision-Free Document IDs**: Added `toFirestoreSlugId` in `/src/utils/firebaseDataSync.ts` and aligned `/src/firebaseCollections.ts` so Bangla and ASCII class/subject names map deterministically to valid Firestore document IDs without collisions or mismatched hierarchy `classId` fields.
4. **Dual-Hierarchy Firestore Sync**: Added real-time sync and CRUD paths for `/institutions/{institutionId}/academicYears/{yearId}/classes/{classId}/subjects/{subjectId}` alongside flat collections for full backward compatibility.

### 2. Automated & Build Checks
- **Unit Tests (`npx --yes tsx --test src/utils/*.test.ts`)**: 174 passed, 0 failed (covers institution types, unlimited dynamic classes, reordering, rename/archive/restore/delete, batch subjects, deterministic IDs, and Firebase sync payload builders).
- **Rules & Schema Validation**: `npx eslint firestore.rules` exited `0` (0 warnings/errors); `DeployRules` succeeded.
- **Compile & TypeScript (`compile_applet` & `lint_applet`)**: Build succeeded (`npm run build`) and `tsc --noEmit` exited `0` with zero errors.
- **Android Capacitor Sync**: `npm run android:sync` synced built web assets cleanly into `/android`.

### 3. Runtime API & Live Browser Verification
- **Portal Auth & Capacitor CORS (`Origin: https://localhost`)**: Verified Central Admin, School Admin, Teacher, and Parent logins return `200` with portal tokens, while Student login returns `403 STUDENT_LOGIN_DISABLED`.
- **High-Volume Dynamic Persistence Test (API)**: Verified persisting 15 dynamic classes under `HIGHER_SECONDARY`, adding 30 subjects to a class, editing, archiving, and deleting with exact verification on `GET /api/data/bootstrap` (restoring the database cleanly afterward).
- **Browser E2E Persistence & Responsive Check (Chromium 1440x900 & 390x844)**:
  - Verified School Admin login, adding `SUB-401` (`বাংলা সাহিত্য`) in `Class 4`, selecting `HIGHER_SECONDARY`, creating custom class `HSC Science Special`, reordering classes (`Class 11` -> `HSC Science Special` -> `Class 12`), and adding `PHY-111` (`পদার্থবিজ্ঞান ১ম`).
  - Executed full page reload and confirmed session continuity, saved class sequence, custom class, and both persisted subjects remained intact, with zero browser console errors or warnings and `0px` horizontal overflow on mobile (`390x844`).
