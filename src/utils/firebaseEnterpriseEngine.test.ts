import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CURRENT_SCHEMA_VERSION,
  buildVerifiedBackupEnvelope,
  checkAppSchemaCompatibility,
  chunkOperationsForBatch,
  clearResolvedDiagnostics,
  computeUploadBackoffMs,
  evaluateVersionedTransaction,
  formatBytesCompact,
  getFirebaseHealthSnapshot,
  recordDiagnosticEvent,
  recordFirestoreLatency,
  resolveStrictUploadTruth,
  runSafeMigration,
  shouldRetryUpload,
  verifyBackupEnvelope,
  type StorageLike,
} from './firebaseEnterpriseEngine';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

describe('firebaseEnterpriseEngine', () => {
  it('chunks bulk Firestore writes safely below the 500-write batch limit', () => {
    const items = Array.from({ length: 1005 }, (_, i) => `op-${i}`);
    const chunks = chunkOperationsForBatch(items, 450);
    assert.equal(chunks.length, 3);
    assert.equal(chunks[0].length, 450);
    assert.equal(chunks[1].length, 450);
    assert.equal(chunks[2].length, 105);

    const capped = chunkOperationsForBatch(items, 900);
    assert.equal(capped[0].length, 500);
    assert.deepEqual(chunkOperationsForBatch([]), []);
  });

  it('prevents duplicate financial commits via idempotent operationId and detects version conflicts', () => {
    const createRes = evaluateVersionedTransaction({
      entityType: 'fee',
      entityId: 'FEE-101',
      actorUid: 'uid-admin',
      operationId: 'OP-1',
      existingData: null,
      incomingData: { paidAmount: 500, totalAmount: 1000 },
      nowIso: '2026-12-19T10:00:00.000Z',
    });
    assert.equal(createRes.status, 'COMMIT');
    if (createRes.status !== 'COMMIT') return;
    assert.equal(createRes.nextVersion, 1);
    assert.deepEqual(createRes.nextProcessedOperationIds, ['OP-1']);
    assert.equal(createRes.auditEntry.previousVersion, 0);
    assert.equal(createRes.auditEntry.nextVersion, 1);

    // Duplicate retry with same operationId must skip safely
    const replayRes = evaluateVersionedTransaction({
      entityType: 'fee',
      entityId: 'FEE-101',
      actorUid: 'uid-admin',
      operationId: 'OP-1',
      existingData: {
        paidAmount: 500,
        totalAmount: 1000,
        version: 1,
        processedOperationIds: ['OP-1'],
      },
      incomingData: { paidAmount: 500, totalAmount: 1000 },
    });
    assert.equal(replayRes.status, 'IDEMPOTENT_SKIP');

    // Concurrent stale write must return CONFLICT
    const conflictRes = evaluateVersionedTransaction({
      entityType: 'fee',
      entityId: 'FEE-101',
      actorUid: 'uid-other',
      operationId: 'OP-2',
      expectedVersion: 1,
      existingData: {
        paidAmount: 800,
        totalAmount: 1000,
        version: 2,
        processedOperationIds: ['OP-1', 'OP-1B'],
      },
      incomingData: { paidAmount: 900, totalAmount: 1000 },
    });
    assert.equal(conflictRes.status, 'CONFLICT');
    if (conflictRes.status === 'CONFLICT') {
      assert.equal(conflictRes.expectedVersion, 1);
      assert.equal(conflictRes.serverVersion, 2);
    }
  });

  it('never reports local-only fallback uploads as cloud-saved and retries only transient errors', () => {
    assert.equal(shouldRetryUpload(0, 2, 'unavailable: backend unreachable'), true);
    assert.equal(shouldRetryUpload(0, 2, 'permission-denied: Missing or insufficient permissions'), false);
    assert.equal(shouldRetryUpload(2, 2, 'network error'), false);
    assert.equal(computeUploadBackoffMs(0), 450);
    assert.equal(computeUploadBackoffMs(1), 900);
    assert.equal(computeUploadBackoffMs(10), 4000);

    const localOnly = resolveStrictUploadTruth({
      storedIn: 'local_spark_cache',
      cloudCommitted: false,
      errorMessage: 'offline',
    });
    assert.equal(localOnly.cloudCommitted, false);
    assert.equal(localOnly.statusLevel, 'local_only_warning');

    const cloudOk = resolveStrictUploadTruth({
      storedIn: 'firestore_and_local',
      cloudCommitted: true,
    });
    assert.equal(cloudOk.cloudCommitted, true);
    assert.equal(cloudOk.statusLevel, 'cloud_saved');
  });

  it('builds and verifies tamper-evident disaster recovery backups and blocks cross-school restore', () => {
    const env = buildVerifiedBackupEnvelope({
      payload: {
        students: [{ id: 'S1', name: 'Amina' }],
        fees: [{ id: 'F1', totalAmount: 500, paidAmount: 500 }],
      },
      createdBy: 'admin@psms.edu.bd',
      schoolScope: 'SCH-001',
      mediaManifestCount: 3,
      nowIso: '2026-12-19T12:00:00.000Z',
    });
    assert.equal(env.format, 'PSMS_ENTERPRISE_BACKUP');
    assert.equal(env.counts.students, 1);
    assert.equal(env.mediaManifestCount, 3);

    const valid = verifyBackupEnvelope(env, { expectedSchoolScope: 'SCH-001' });
    assert.equal(valid.valid, true);

    const crossSchool = verifyBackupEnvelope(env, { expectedSchoolScope: 'SCH-999' });
    assert.equal(crossSchool.valid, false);
    assert.equal(crossSchool.scopeMatched, false);

    const tampered = {
      ...env,
      payload: { ...env.payload, fees: [{ id: 'F1', totalAmount: 500, paidAmount: 0 }] },
    };
    const tamperedCheck = verifyBackupEnvelope(tampered);
    assert.equal(tamperedCheck.valid, false);
    assert.equal(tamperedCheck.checksumMatched, false);
  });

  it('enforces pre-migration backup gate and performs non-destructive v1->v2 migration', () => {
    const v1State = {
      schemaVersion: 1,
      students: [{ id: 'S1', customField: 'keep-me' }],
      fees: [{ id: 'F1', paidAmount: 200 }],
      results: [{ id: 'R1', totalMarks: 88 }],
    };

    const blocked = runSafeMigration({
      state: v1State,
      preMigrationBackupVerified: false,
    });
    assert.equal(blocked.ok, false);
    assert.match(blocked.error ?? '', /backup/i);

    const ok = runSafeMigration({
      state: v1State,
      preMigrationBackupVerified: true,
    });
    assert.equal(ok.ok, true);
    assert.equal(ok.toVersion, CURRENT_SCHEMA_VERSION);
    assert.deepEqual(ok.migratedState?.students, v1State.students);
    const fees = ok.migratedState?.fees as Array<Record<string, unknown>>;
    assert.equal(fees[0].version, 1);
    assert.deepEqual(fees[0].processedOperationIds, []);

    const futureCompat = checkAppSchemaCompatibility({ dataSchemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    assert.equal(futureCompat.compatible, false);
    assert.equal(futureCompat.status, 'app_upgrade_required');
  });

  it('tracks live diagnostics, latency averages, and clears resolved logs cleanly', () => {
    const store = makeMemoryStorage();
    recordFirestoreLatency(120, 'read', store);
    recordFirestoreLatency(280, 'write', store);
    recordDiagnosticEvent(
      { category: 'upload', severity: 'error', code: 'UPLOAD_FAILED', message: 'Network drop' },
      store
    );
    recordDiagnosticEvent(
      { category: 'auth', severity: 'error', code: 'AUTH_ERR', message: 'Invalid credential' },
      store
    );
    recordDiagnosticEvent(
      { category: 'cloud_function', severity: 'error', code: 'FN_ERR', message: 'Blaze required' },
      store
    );

    const snap = getFirebaseHealthSnapshot(store);
    assert.equal(snap.avgFirestoreLatencyMs, 200);
    assert.equal(snap.failedUploadCount, 1);
    assert.equal(snap.authErrorCount, 1);
    assert.equal(snap.cloudFunctionErrorCount, 1);
    assert.equal(snap.events.length, 3);
    assert.equal(formatBytesCompact(2048), '2.0 KB');

    const cleared = clearResolvedDiagnostics(store);
    assert.equal(cleared.events.length, 0);
    assert.equal(cleared.failedUploadCount, 0);
  });
});
