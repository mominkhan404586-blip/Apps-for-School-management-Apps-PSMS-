# Project CI/CD & Android APK Delivery Standard

Use this baseline across every Web Application and Android (Capacitor) Application:

## 1. Workflow Architecture (Zero Duplication)
- **`.github/workflows/*-ci-verify.yml`**: Single reusable verification gate (`workflow_call`, `pull_request`, `workflow_dispatch`).
  - Pinned runtimes (Node.js 22, npm cache).
  - Bounded retry (max 3 attempts with backoff) for transient network installs/data generation.
  - Security rules lint (`firestore.rules`), JSON config validation, core module presence check, TypeScript typecheck, and unit tests.
  - Uploads failure diagnostic logs (`if: failure()`, retention 14 days).
- **`.github/workflows/*-release-apk.yml`**: Dedicated Android APK workflow (`push`, `pull_request`, `workflow_dispatch`).
  - Calls `ci-verify` first (never skips tests to pass a build).
  - Pinned Java 21, Android SDK 36, Gradle 8.14.3 with Gradle build cache enabled.
  - Deletes previous APK outputs before building and checks file existence, size (`>= 1 MB`), and fresh timestamp (`mtime >= build_start`) to prevent stale APK releases.
  - Writes `apk-metadata.json` (`versionName`, `versionCode`, `buildNumber`, `buildDateUtc`, `commitSha`, `sha256`, `directDownloadUrl`).
  - Uploads both APK and metadata artifacts (30 days); publishes to GitHub Release only on `main` push / manual dispatch, then verifies published asset byte count matches fresh build.
- **`.github/workflows/*-web-deploy.yml`**: Dedicated live web deploy workflow (`push`, `pull_request`, `workflow_dispatch`).
  - Calls `ci-verify` first, builds web bundle, uploads `dist` artifact, and deploys only on `main` push / manual dispatch.
  - Preserves optional server/Cloud Run deployment without breaking static-only setups.

## 2. Preservation & Honesty Rules
- Keep a backup before major CI/CD, database, or build configuration changes.
- Never remove existing features, modules, schemas, or failing tests just to turn CI green.
- Never report a failed build as passed or serve an older APK as a newly built release.
- Always report exact Version, Build Number, Build Date, SHA-256, and verified direct download URL.
