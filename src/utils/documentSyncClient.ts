import { auth } from '../firebase';
import {
  allocateDocumentSerialTransaction,
  appendDocumentAuditLogToFirestore,
  fetchDocumentApplicationsFromFirestore,
  fetchDocumentSettingsFromFirestore,
  syncDocumentApplicationToFirestore,
  syncDocumentSettingsToFirestore,
  syncIssuedDocumentToFirestore,
} from '../firebaseCollections';
import type { OfficialDocumentRecord, Role } from '../types';
import type {
  DocumentApplicationRecord,
  SchoolDocumentSettings,
} from '../types/documentManagement';

function normalizeDocStatus(status: string | undefined): 'issued' | 'cancelled' | 'reissued' {
  const lower = String(status || '').toLowerCase();
  if (lower.includes('cancel') || lower.includes('reject') || lower.includes('revoke')) return 'cancelled';
  if (lower.includes('reissue')) return 'reissued';
  return 'issued';
}

function isDraftDoc(status: string | undefined): boolean {
  const lower = String(status || '').toLowerCase();
  return lower === 'draft' || lower === 'pending approval' || lower === 'pending review';
}

export async function syncPublicDocumentVerificationSummary(
  docRecord: OfficialDocumentRecord,
  fallbackSchoolNameBn = ''
): Promise<void> {
  // Never expose draft/unpublished documents to the public QR verification endpoint
  if (typeof fetch !== 'function' || isDraftDoc(docRecord.status)) return;
  try {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (!token) return;
    const snap = docRecord.lockedSystemSnapshot ?? {};
    const templateId = String(snap.template_id || snap.referenceTemplateId || docRecord.docType || 'certificate');
    const schoolNameBn = String(snap.school_name || docRecord.schoolNameBn || fallbackSchoolNameBn || '');
    await fetch('/api/public-documents/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        schoolId: docRecord.schoolId,
        serialNumber: docRecord.documentNumber,
        docTitleBn: docRecord.docTitleBn,
        docTitleEn: docRecord.docTitleEn,
        schoolNameBn,
        studentNameBn: docRecord.targetNameBn,
        issueDate: docRecord.issueDate,
        version: (docRecord.reissueCount ?? 0) + 1,
        category: templateId,
        status: normalizeDocStatus(docRecord.status),
      }),
    });
  } catch {
    // Non-fatal offline/network tolerance — Firestore remains source of truth
  }
}

export function createDocumentSystemHooks(params: {
  schoolId: string;
  schoolNameBn: string;
  actorName: string;
  role: Role;
}) {
  return {
    onAllocateSerial: (schoolId: string, year: string, docTypeCode: string) =>
      allocateDocumentSerialTransaction(schoolId, year, docTypeCode),
    onLoadDocSettings: (schoolId: string) =>
      fetchDocumentSettingsFromFirestore(schoolId) as Promise<Partial<SchoolDocumentSettings> | null>,
    onSaveDocSettings: (settings: SchoolDocumentSettings) => {
      void syncDocumentSettingsToFirestore(
        settings as unknown as Parameters<typeof syncDocumentSettingsToFirestore>[0]
      );
    },
    onLoadApplications: (schoolId: string) =>
      fetchDocumentApplicationsFromFirestore(schoolId, params.role) as unknown as Promise<
        DocumentApplicationRecord[]
      >,
    onSyncApplication: (app: DocumentApplicationRecord) => {
      void syncDocumentApplicationToFirestore({
        id: app.id,
        schoolId: app.schoolId,
        studentId: app.studentId,
        studentNameBn: app.studentNameBn,
        className: app.studentClassName,
        requestedByName: app.parentName,
        category: app.requestedCategory,
        templateId: app.requestedTemplateId,
        reason: app.reason,
        status: app.status,
        reviewNote: app.reviewNote,
        reviewedBy: app.reviewedBy,
        issuedDocumentId: app.issuedDocumentId,
      });
    },
    onAppendAuditLog: (entry: {
      documentId: string;
      serialNumber: string;
      action: string;
      note: string;
    }) => {
      void appendDocumentAuditLogToFirestore({
        schoolId: params.schoolId,
        documentId: entry.documentId,
        serialNumber: entry.serialNumber,
        action: entry.action,
        actorName: params.actorName,
        actorRole: params.role,
        note: entry.note,
      });
    },
    onSyncPublicVerifyDoc: (docRecord: OfficialDocumentRecord) => {
      if (isDraftDoc(docRecord.status)) return;
      void syncIssuedDocumentToFirestore(
        docRecord as unknown as Parameters<typeof syncIssuedDocumentToFirestore>[0]
      );
      void syncPublicDocumentVerificationSummary(docRecord, params.schoolNameBn);
    },
  };
}
