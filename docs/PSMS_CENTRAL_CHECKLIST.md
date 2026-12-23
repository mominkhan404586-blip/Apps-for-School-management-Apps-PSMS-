# PSMS Bangladesh — Central Development Checklist & Progress Tracker

> **Last Verified:** 2026-12-22
> **Architecture:** React 19 + Vite + TypeScript + Tailwind CSS + Express (`server.ts`) + Firebase Auth / Firestore (`ai-studio-schoolmanagement-5d63cd27-f6ca-432e-badb-c7d2f2e7d66d`) / RTDB / Storage Rules + Capacitor Android (`bd.gov.dpe.psms`)
> **Strict Policy:** Spark Free ($0) default · Strict 3-Role Model (`Admin` [Central Super Admin + School Admin], `Teacher`, `Parent/Guardian`) — **No Student Login / Dashboard** · Zero demo/fake data in production.

---

## Status Legend
- `Completed` — Implemented in real code & verified.
- `Partial` — Implemented, some sub-feature still pending.
- `Requires External Permission` — Strictly requires paid billing, API key, merchant account, or physical hardware.
- `Not Applicable` — Excluded by business rules.

---

## Phase 1 — Critical Repair & Bug Fixes
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P1-01 | Bug Fix | Remove legacy `student` role branches & dead legacy component | `src/App.tsx`, `functions/src/index.ts`, `vite.config.ts`, deleted `src/components/TeacherAndStudentViews.tsx` | Completed | Verified via `grep` + `tsc --noEmit` (0 errors) |
| P1-02 | Bug Fix | Remove remaining `student` portal/account wording in active UI | `src/components/SchoolAdminViews.tsx`, `src/components/SettingsCenterView.tsx` | Completed | Verified via `replace_file_content` + build |
| P1-03 | Bug Fix | Generate missing Bangladesh location JSON dataset (fixed 4 `ENOENT` test failures) | `public/data/bd-locations/`, `scripts/bd-location-pipeline.ts` | Completed | 8 divisions, 64 districts, 497 upazilas, 5,615 villages, 1,349 postcodes; `bdLocationEngine.test.ts` passes |
| P1-04 | Bug Fix | Replace hardcoded `'2026-11-19'` date defaults with live current ISO date | `src/utils/performanceAnalytics.ts`, `src/components/AutoIdAttendanceScanner.tsx`, `src/utils/attendanceExportAndStickers.ts` | Completed | Verified via code edit + full unit tests |
| P1-05 | Bug Fix | Fix AI teaching assistant auth header so Portal API Bearer-token teachers work alongside Firebase Auth | `src/components/SmartTeachingAssistantPanel.tsx` | Completed | Switched to `authorizedApiFetch()` |
| P1-06 | Cleanup | Scan codebase for `TODO:`, `FIXME:`, `"coming soon"`, `"শীঘ্রই আসছে"` | Entire `src/`, `server.ts`, `functions/` | Completed | `ZERO_FOUND` |

## Phase 2 — Incomplete & Partial Modules
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P2-01 | Finance | Monthly Expenses (Create, Inline Edit, Delete), Fee Waivers, Income vs Expense Balance, A4 print & UTF-8 BOM CSV | `src/utils/schoolOperationsPackEngine.ts`, `src/components/SchoolExpensesAndWaiversPanel.tsx`, `src/components/SchoolAdminViews.tsx` | Completed | Unit tested (`schoolOperationsPackEngine.test.ts`) + mounted in `finance` tab |
| P2-02 | Attendance | Teacher Monthly Attendance Register (`P`/`L`/`LV`/`A` toggle, A4 landscape print & CSV) | `src/components/TeacherMonthlyAttendancePanel.tsx`, `src/components/SchoolAdminViews.tsx` | Completed | Mounted in `teachers` tab + synced to ledger |
| P2-03 | Exams | Exam Seat Plan & cut-out desk labels A4 print modal | `src/components/ExamSeatPlanPrintModal.tsx`, `src/components/SchoolAdminViews.tsx` | Completed | Mounted in `exams` & `results` tabs next to Admit Cards |
| P2-04 | Exams | Exam Admit Cards print modal | `src/components/ExamAdmitCardPrintModal.tsx`, `src/components/SchoolAdminViews.tsx`, `src/components/TeacherAcademicWorkspace.tsx` | Completed | Mounted in School Admin & Teacher portals |
| P2-05 | Students | Student Roster Export & Due Fees Defaulter Sheet | `src/components/StudentRosterExportPanel.tsx`, `src/components/DueFeesDefaulterSheetPanel.tsx` | Completed | Mounted in `students` & `finance` tabs |
| P2-06 | Communication | Bulk SMS sandbox log persistence (`localStorage` + server merge), Fee Reminder & Exam Notice templates, UTF-8 BOM CSV export | `src/components/BulkSmsDispatchPanel.tsx` | Completed | Verified in build & `tsc --noEmit` |
| P2-07 | Policy | Student Login / Student Dashboard | N/A | Not Applicable | Explicitly excluded by strict 3-Role Policy |

## Phase 3 — Security, Database & Recovery
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P3-01 | Rules | Firestore Security Rules static lint validation | `firestore.rules`, `eslint.config.mjs` | Completed | `npx eslint firestore.rules` exited 0 (0 errors, 0 warnings) |
| P3-02 | Rules | RTDB & Storage Security Rules audit (default-deny, strict `schoolId` isolation, MIME/size limits) | `database.rules.json`, `storage.rules`, `security_spec.md` | Completed | Verified default-deny + `$other: false` + verified email guards |
| P3-03 | Backup | AES-256-GCM passphrase-encrypted offline JSON backup & verify | `src/utils/schoolBackupAndExport.ts`, `src/components/SchoolOfflineBackupCard.tsx` | Completed | Round-trip + wrong-passphrase test passed |
| P3-04 | Backup | Include local Expenses, Fee Waivers, & Teacher Attendance Overrides in backup envelope + verified one-click restore | `src/utils/schoolBackupAndExport.ts`, `src/components/SchoolOfflineBackupCard.tsx` | Completed | 9/9 tests in `schoolBackupAndExport.test.ts` passed |
| P3-05 | Persistence | Authenticated, school-isolated backend ledger API (`GET/PUT /api/operations/ledger`) syncing Expenses, Waivers & Teacher Attendance | `server.ts`, `src/components/SchoolExpensesAndWaiversPanel.tsx`, `src/components/TeacherMonthlyAttendancePanel.tsx` | Completed | Enforces caller auth + `schoolId` isolation + offline `localStorage` fallback |
| P3-06 | Auth | Firebase Blaze SMS 2FA enrollment / Cloud Functions v2 scheduled triggers | `functions/src/index.ts`, `src/components/AccountSecurityHub.tsx` | Requires External Permission | Needs Firebase Blaze billing enabled on `school-management-apk` |

## Phase 4 — Core Portal Functionality
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P4-01 | Academic | Unlimited dynamic classes/subjects, academic years, class/exam routines, promotion & release | `SchoolClassSubjectWorkspace.tsx`, `RoutineManagementSystem.tsx`, `ExamRoutineSystem.tsx`, `ClassPromotionReleasePanel.tsx` | Completed | Existing unit tests pass |
| P4-02 | Guardian | Child switcher, attendance history, report card print, fee receipt print, CSV summary, teacher messaging | `src/components/GuardianViews.tsx`, `src/components/FeeReceiptPrintModal.tsx` | Completed | Verified mounted & role-isolated |
| P4-03 | Documents | Official documents & certificates with built-in search filter | `src/components/OfficialDocumentSystem.tsx` | Completed | Existing search filter verified |

## Phase 5 — UI/UX & Performance Optimization
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P5-01 | Performance | `React.lazy()` + `<Suspense>` code splitting for all 4 portals & `SettingsCenterView` | `src/App.tsx` | Completed | Build succeeded cleanly |
| P5-02 | Navigation | Role-isolated `GlobalQuickSearchModal` (`Ctrl+K` / `Cmd+K`) + visible header button for mobile/touch | `src/components/GlobalQuickSearchModal.tsx`, `src/components/TopHeader.tsx`, `src/App.tsx` | Completed | Strict `guardianChildren` / `teacherScopedStudents` / `schoolAdminStudents` isolation |
| P5-03 | Print | Isolated `@media print` A4 portrait/landscape portals (Expenses, Seat Plan, Teacher Attendance) | `src/index.css` | Completed | Verified via CSS rules |
| P5-04 | Responsive | Desktop (`1280×720`) & Mobile (`390×844`) zero overflow & zero console errors check | Headless Chromium (`playwright-cli`) | Completed | Re-verified in Phase 8 |

## Phase 6 — AI, Automation & Smart Analytics
| Task ID | Category | Description | Related Files | Status | Testing / Evidence |
|---|---|---|---|---|---|
| P6-01 | AI | Server-side Gemini AI Teaching Assistant (`gemini-helium`, Interactions API, `store: false`) with free offline bilingual template fallback | `server.ts`, `src/components/SmartTeachingAssistantPanel.tsx` | Completed | `/api/ai/status` HTTP 200; auth-gated for staff roles |
| P6-02 | Analytics | Student Weakness & Early Warning Analytics mounted in both School Admin & Teacher portals (real exam & attendance data) | `src/utils/performanceAnalytics.ts`, `src/components/SchoolPerformanceDashboard.tsx`, `src/components/TeacherAcademicWorkspace.tsx` | Completed | Fixed hardcoded anchor date; strictly scoped to school/teacher |

## Phase 7 — Enterprise & Paid / Hardware Integrations
| Task ID | Category | Description | Dependency | Status | Reason / Next Step |
|---|---|---|---|---|---|
| P7-01 | SMS | Live `bd_sms_gateway` / Twilio SMS dispatch | Paid SMS provider API key | Requires External Permission | Env vars (`BD_SMS_*` / `TWILIO_*`) required; sandbox & CSV export work free |
| P7-02 | Payments | Online bKash / Nagad / SSLCommerz checkout | Merchant accounts & live credentials | Requires External Permission | Manual fee collection, receipts, waivers & defaulter sheet work free |
| P7-03 | Hardware | Physical Biometric / RFID fingerprint attendance terminal | Physical hardware & SDK | Requires External Permission | Camera QR/ID scanner & Quick Roll Call work free |
| P7-04 | Cloud Billing | Blaze-plan Identity Platform SMS MFA & Cloud Functions v2 deploy | Firebase Blaze plan upgrade | Requires External Permission | Free email/password/Google auth & Firestore rules remain active |
| P7-05 | Hosting | Persistent Cloud Run backend for `server.ts` (`data/psms-shared-db.json`) | Cloud hosting deployment | Requires External Permission | GitHub Pages static build uses Firebase + offline `localStorage` + encrypted JSON backup |

## Phase 8 — Final Verification Snapshot
- **Unit Tests:** `npx --yes tsx --test src/utils/*.test.ts` — **291 passed, 0 failed**.
- **Build & Typecheck:** `compile_applet` (`vite build`) succeeded; `lint_applet` (`tsc --noEmit`) exited 0 (0 errors).
- **Security Rules Lint:** `npx eslint firestore.rules` exited 0 (0 errors, 0 warnings).
- **API Auth Gates:** `/api/ai/status` → `HTTP 200`; unauthenticated `GET/PUT /api/operations/ledger` and `POST /api/ai/teaching-assistant` → `HTTP 401`.
- **Browser Check:** Headless Chromium (`1280×720` desktop & `390×844` mobile) — `rootLen: 484 / 450`, `overflowX: false`, **0 Errors, 0 Warnings**.
- **Honest Scope Note:** Overall Spark-Free codebase tasks are complete and verified. Paid/external/hardware items (`P3-06`, `P7-01`–`P7-05`) remain honestly marked `Requires External Permission`. Android APK binary compilation (`./gradlew assembleDebug` / `assembleRelease`) requires a local Android SDK/Gradle environment outside this web sandbox; Capacitor config (`capacitor.config.ts`) stays intact.

## Phase 9 — Final Independent Audit & Autonomous Repair (2026-12-22)
| Task ID | Category | Finding & Repair | Related Files | Status | Evidence |
|---|---|---|---|---|---|
| P9-01 | Security | CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) unneutralized in expense, fee waiver & teacher attendance exports → prefixed with `'` before quoting | `src/utils/schoolOperationsPackEngine.ts`, `src/utils/schoolOperationsPackEngine.test.ts` | Completed | Regression test passed (291/291) |
| P9-02 | Security | `POST /api/ai/teaching-assistant` lacked rate limiting → added `aiAssistantRateLimiter` (20 req / 10 min) | `server.ts` | Completed | Unauth 401 + rate limit guard active |
| P9-03 | Security | `PUT /api/operations/ledger` lacked rate limiting, field validation & prototype-key guard → added `mutationRateLimiter`, strict whitelist sanitization, numeric/ISO date bounds, and `__proto__`/`constructor`/`prototype` blocklist | `server.ts` | Completed | Build + typecheck + unauth 401 |
| P9-04 | Race Condition | Initial `GET /api/operations/ledger` could overwrite local edits made before fetch resolved → added dirty mutation refs (`dirtyExpensesRef`, `dirtyWaiversRef`, `dirtyOverridesRef`) | `src/components/SchoolExpensesAndWaiversPanel.tsx`, `src/components/TeacherMonthlyAttendancePanel.tsx` | Completed | Build + typecheck passed |
| P9-05 | Bug Fix | Expense voucher counter used `expenses.length + 1`, risking duplicate vouchers after delete → switched to max existing `V-NNN` + 1 | `src/components/SchoolExpensesAndWaiversPanel.tsx` | Completed | Build + typecheck passed |
| P9-06 | Security | Backup restore wrote `expenses` / `feeWaivers` / `teacherAttendanceOverrides` without per-item `schoolId` filtering & prototype-key guard → added defense-in-depth filtering | `src/components/SchoolOfflineBackupCard.tsx` | Completed | Build + typecheck passed |
| P9-07 | Bug Fix | Hardcoded dates (`'2026-11-17'` export start, `'2026-10-01'`/`'2026-12-20'` term defaults) → switched to dynamic relative/academic-year dates | `src/components/AutoIdAttendanceScanner.tsx`, `src/components/AcademicManagementHub.tsx` | Completed | Build + typecheck passed |
| P9-08 | UX / A11y | `GlobalQuickSearchModal` lacked keyboard navigation (`ArrowDown`/`ArrowUp`/`Enter`) and ARIA roles/labels → implemented full keyboard nav + `role="listbox"`/`option` + `aria-label` | `src/components/GlobalQuickSearchModal.tsx` | Completed | Build + typecheck passed |
| P9-09 | Verification | Multi-device real-user E2E, live SMS/bKash/hardware integrations, local Android Gradle APK binary build | External environments | Unverified / Requires External Permission | Outside web sandbox / requires credentials or billing |
| P9-10 | PWA / Updates | In-App Update Detection & One-Click In-Place Update System (build-time `version.json`, `/api/app/version` no-store, prompt-based SW update preserving user data, top-of-Settings update card, Top Header notification bar update row, update badges on Settings/Sidebar/Mobile Nav) | `public/version.json`, `vite.config.ts`, `server.ts`, `src/main.tsx`, `src/utils/appUpdateEngine.ts`, `src/utils/appUpdateEngine.test.ts`, `src/hooks/useAppUpdate.ts`, `src/components/AppUpdateSettingsBanner.tsx`, `src/components/SettingsCenterView.tsx`, `src/components/TopHeader.tsx`, `src/components/Sidebar.tsx`, `src/components/BottomNavBar.tsx`, `src/App.tsx` | Completed | Verified via unit tests, build, lint & live API/browser checks |

