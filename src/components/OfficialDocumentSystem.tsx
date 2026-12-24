import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardList,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ExamRecord,
  GradingRuleItem,
  Language,
  OfficialDocumentRecord,
  OfficialDocumentStatus,
  OfficialDocumentTemplate,
  Role,
  SchoolRecord,
  StudentRecord,
  TeacherRecord,
} from '../types';
import type {
  DocumentApplicationRecord,
  DocumentFieldOverrides,
  ImmutableDocumentSnapshot,
  MarksheetPersonalQualityRow,
  MarksheetTeacherComments,
  ReferenceDocumentCategory,
  ReferenceTemplateId,
  SchoolDocumentSettings,
  TransferOptionalFields,
} from '../types/documentManagement';
import { b } from '../i18n/translations';
import { auth } from '../firebase';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { ReferenceDocumentRenderer } from './ReferenceDocumentRenderer';
import { DocumentTemplateEditorPanel } from './DocumentTemplateEditorModal';
import {
  CERTIFICATE_VARIATION_TEMPLATES,
  buildBulkDocumentBatch,
  buildImmutableDocumentSnapshot,
  buildPublicDocVerificationSummary,
  createDefaultSchoolDocumentSettings,
  createOfficialRecordFromSnapshot,
  extractReferenceSnapshot,
  formatDocumentSerialNumber,
  getDefaultPersonalQualities,
  getNextSequenceForSchoolDocs,
  getReferenceTemplateMeta,
  toBnDigits,
} from '../utils/documentManagementEngine';
import { printOrExportReferenceDocumentsPdf } from '../utils/documentPdfEngine';
import {
  reissueOfficialDocument,
  transitionOfficialDocumentStatus,
} from '../utils/officialDocumentEngine';

type DashboardSection =
  | 'certificates'
  | 'marksheets'
  | 'promotion_transfer'
  | 'history'
  | 'template_editor'
  | 'applications'
  | 'verify';

interface OfficialDocumentSystemProps {
  lang: Language;
  role: Role;
  school: SchoolRecord;
  actorName: string;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  exams: ExamRecord[];
  gradingRules?: GradingRuleItem[];
  documents: OfficialDocumentRecord[];
  templates: OfficialDocumentTemplate[];
  onUpdateDocuments: (next: OfficialDocumentRecord[], toast?: string) => void;
  docSettings?: SchoolDocumentSettings;
  onSaveDocSettings?: (next: SchoolDocumentSettings) => void;
  onLoadDocSettings?: (schoolId: string) => Promise<Partial<SchoolDocumentSettings> | null>;
  onUploadDocAsset?: (file: File, field: string) => Promise<string | null>;
  applications?: DocumentApplicationRecord[];
  onUpdateApplications?: (next: DocumentApplicationRecord[], toast?: string) => void;
  onLoadApplications?: (schoolId: string) => Promise<DocumentApplicationRecord[]>;
  onSyncApplication?: (app: DocumentApplicationRecord) => void;
  canGenerate?: boolean;
  /** Optional hook to allocate an atomic Firestore serial number via transaction */
  onAllocateSerial?: (
    schoolId: string,
    year: string,
    docTypeCode: string
  ) => Promise<number | null>;
  /** Optional hook to append immutable document audit logs to Firestore */
  onAppendAuditLog?: (entry: {
    documentId: string;
    serialNumber: string;
    action: string;
    note: string;
  }) => void;
  /** Optional hook to sync issued document metadata to public QR verify endpoint */
  onSyncPublicVerifyDoc?: (doc: OfficialDocumentRecord) => void;
}

const DEFAULT_SETTINGS_CACHE_PREFIX = 'psms_school_doc_settings_v1_';
const DEFAULT_APPS_CACHE_PREFIX = 'psms_doc_applications_v1_';

function loadLocalSettings(school: SchoolRecord, actorName: string): SchoolDocumentSettings {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${DEFAULT_SETTINGS_CACHE_PREFIX}${school.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as SchoolDocumentSettings;
        if (parsed && parsed.schoolId === school.id) {
          return {
            ...createDefaultSchoolDocumentSettings(school, actorName),
            ...parsed,
            layoutLocked: true,
          };
        }
      }
    } catch {
      // ignore
    }
  }
  return createDefaultSchoolDocumentSettings(school, actorName);
}

function loadLocalApplications(schoolId: string): DocumentApplicationRecord[] {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${DEFAULT_APPS_CACHE_PREFIX}${schoolId}`);
      if (raw) return JSON.parse(raw) as DocumentApplicationRecord[];
    } catch {
      // ignore
    }
  }
  return [];
}

export const OfficialDocumentSystem: React.FC<OfficialDocumentSystemProps> = ({
  lang,
  role,
  school,
  actorName,
  students,
  exams,
  gradingRules = [],
  documents,
  onUpdateDocuments,
  docSettings,
  onSaveDocSettings,
  onLoadDocSettings,
  onUploadDocAsset,
  applications,
  onUpdateApplications,
  onLoadApplications,
  onSyncApplication,
  canGenerate = true,
  onAllocateSerial,
  onAppendAuditLog,
  onSyncPublicVerifyDoc,
}) => {
  const isGuardian = role === 'guardian';
  const isAdmin = role === 'school_admin' || role === 'central_admin';
  const canIssue = isAdmin && canGenerate;

  const [section, setSection] = useState<DashboardSection>(
    isGuardian ? 'history' : 'certificates'
  );

  // Settings state (controlled if parent provides, else localStorage-backed)
  const [localSettings, setLocalSettings] = useState<SchoolDocumentSettings>(() =>
    loadLocalSettings(school, actorName)
  );
  const activeSettings: SchoolDocumentSettings = useMemo(() => {
    const base = docSettings ?? localSettings;
    return {
      ...base,
      logoUrl: base.logoUrl || school.logoUrl || '',
    };
  }, [docSettings, localSettings, school.logoUrl]);

  const handleSaveSettings = (next: SchoolDocumentSettings) => {
    setLocalSettings(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`${DEFAULT_SETTINGS_CACHE_PREFIX}${school.id}`, JSON.stringify(next));
      } catch {
        // ignore quota
      }
    }
    onSaveDocSettings?.(next);
  };

  // Applications state
  const [localApps, setLocalApps] = useState<DocumentApplicationRecord[]>(() =>
    loadLocalApplications(school.id)
  );
  const activeApps = applications ?? localApps;
  const saveApps = (next: DocumentApplicationRecord[], toast?: string) => {
    setLocalApps(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(`${DEFAULT_APPS_CACHE_PREFIX}${school.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    onUpdateApplications?.(next, toast);
  };

  // Strictly scoped students for this school
  const schoolStudents = useMemo(
    () => students.filter((s) => s.schoolId === school.id),
    [students, school.id]
  );

  const uniqueClasses = useMemo(
    () => Array.from(new Set(schoolStudents.map((s) => s.className).filter(Boolean))),
    [schoolStudents]
  );

  // Generator controls
  const [selectedClassFilter, setSelectedClassFilter] = useState<string>('ALL');
  const filteredStudents = useMemo(
    () =>
      selectedClassFilter === 'ALL'
        ? schoolStudents
        : schoolStudents.filter((s) => s.className === selectedClassFilter),
    [schoolStudents, selectedClassFilter]
  );

  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    schoolStudents[0]?.id ?? ''
  );
  const activeStudent =
    filteredStudents.find((s) => s.id === selectedStudentId) ??
    filteredStudents[0] ??
    schoolStudents[0];

  const [bulkMode, setBulkMode] = useState(false);
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [issueDateIso, setIssueDateIso] = useState(new Date().toISOString().slice(0, 10));
  const [issuingBusy, setIssuingBusy] = useState(false);

  // Active template selection per section
  const [certTemplateId, setCertTemplateId] = useState<ReferenceTemplateId>(
    activeSettings.defaultCertificateTemplate || 'cert_v1_green_pill'
  );
  const [promoTransferMode, setPromoTransferMode] = useState<'promotion' | 'transfer'>('promotion');

  // Reset school-scoped state & load Firestore settings/applications whenever active school changes
  useEffect(() => {
    const freshSettings = loadLocalSettings(school, actorName);
    setLocalSettings(freshSettings);
    setCertTemplateId(freshSettings.defaultCertificateTemplate || 'cert_v1_green_pill');
    setLocalApps(loadLocalApplications(school.id));
    setSelectedStudentId(students.find((s) => s.schoolId === school.id)?.id ?? '');
    setSelectedBulkIds([]);
    setSelectedClassFilter('ALL');
    setCancelTargetDoc(null);
    setAuditDocId(null);

    let cancelled = false;
    if (onLoadDocSettings) {
      void onLoadDocSettings(school.id).then((remote) => {
        if (cancelled || !remote) return;
        setLocalSettings((prev) => {
          const merged: SchoolDocumentSettings = {
            ...createDefaultSchoolDocumentSettings(school, actorName),
            ...prev,
            ...remote,
            schoolId: school.id,
            layoutLocked: true,
          };
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(
                `${DEFAULT_SETTINGS_CACHE_PREFIX}${school.id}`,
                JSON.stringify(merged)
              );
            } catch {
              // ignore
            }
          }
          return merged;
        });
        if (remote.defaultCertificateTemplate) {
          setCertTemplateId(remote.defaultCertificateTemplate as ReferenceTemplateId);
        }
      });
    }
    if (onLoadApplications) {
      void onLoadApplications(school.id).then((remoteApps) => {
        if (cancelled || !Array.isArray(remoteApps) || remoteApps.length === 0) return;
        setLocalApps((prev) => {
          const byId = new Map<string, DocumentApplicationRecord>();
          prev.forEach((a) => byId.set(a.id, a));
          remoteApps.forEach((a) => byId.set(a.id, a));
          const merged = Array.from(byId.values()).sort((a, b) =>
            String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
          );
          if (typeof window !== 'undefined') {
            try {
              window.localStorage.setItem(
                `${DEFAULT_APPS_CACHE_PREFIX}${school.id}`,
                JSON.stringify(merged)
              );
            } catch {
              // ignore
            }
          }
          return merged;
        });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [school.id]);

  // Editable optional overrides
  const [examNameOverride, setExamNameOverride] = useState('');
  const [promotedToClass, setPromotedToClass] = useState('');
  const [classTeacherName, setClassTeacherName] = useState('');
  const [tcOptional, setTcOptional] = useState<TransferOptionalFields>({
    leavingReason: 'অভিভাবকের আবেদন অনুযায়ী',
    admissionNo: '',
    studentId: '',
    admissionDate: '',
    leavingDate: new Date().toISOString().slice(0, 10),
    duesCleared: 'পরিশোধিত',
    conductRemark: 'উত্তম',
    nextSchoolName: '',
  });
  const [personalQualities, setPersonalQualities] = useState<MarksheetPersonalQualityRow[]>(() =>
    getDefaultPersonalQualities()
  );
  const [teacherComments, setTeacherComments] = useState<MarksheetTeacherComments>({
    term1: '',
    term2: '',
    term3: '',
  });

  // Preview, Search, Cancel Modal, Audit Drawer
  const [previewDoc, setPreviewDoc] = useState<OfficialDocumentRecord | null>(null);
  const [previewSnapshot, setPreviewSnapshot] = useState<ImmutableDocumentSnapshot | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Issued' | 'Cancelled'>('ALL');
  const [cancelTargetDoc, setCancelTargetDoc] = useState<OfficialDocumentRecord | null>(null);
  const [cancelReasonText, setCancelReasonText] = useState('');
  const [auditDocId, setAuditDocId] = useState<string | null>(null);
  const [toastBanner, setToastBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [verifyQuery, setVerifyQuery] = useState('');
  const [remoteVerifyResult, setRemoteVerifyResult] = useState<{
    found: boolean;
    valid: boolean;
    status: 'Valid' | 'Cancelled' | 'Reissued' | 'Not Found';
    documentNumber: string;
    docTitleBn?: string;
    schoolNameBn?: string;
    studentNameBn?: string;
    issueDate?: string;
  } | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);

  // Parent Application form state
  const [appTemplateId, setAppTemplateId] = useState<ReferenceTemplateId>('cert_v1_green_pill');
  const [appReason, setAppReason] = useState('');

  const showNotice = (text: string, type: 'ok' | 'err' = 'ok') => {
    setToastBanner({ type, text });
    setTimeout(() => setToastBanner(null), 4000);
  };

  // Current template ID driven by active section
  const activeTemplateId: ReferenceTemplateId =
    section === 'marksheets'
      ? 'marksheet_detailed_3term'
      : section === 'promotion_transfer'
        ? promoTransferMode === 'transfer'
          ? 'transfer_cert_gold'
          : 'promo_testimonial_gold'
        : certTemplateId;

  const activeOverrides: DocumentFieldOverrides = useMemo(
    () => ({
      examNameBn: examNameOverride.trim() || undefined,
      promotedToClass: promotedToClass.trim() || undefined,
      classTeacherName: classTeacherName.trim() || undefined,
      tcOptional: promoTransferMode === 'transfer' ? tcOptional : undefined,
      personalQualities,
      teacherComments,
    }),
    [examNameOverride, promotedToClass, classTeacherName, promoTransferMode, tcOptional, personalQualities, teacherComments]
  );

  // Live Preview Snapshot for Generator screens
  const livePreviewSnapshot = useMemo<ImmutableDocumentSnapshot | null>(() => {
    if (!activeStudent) return null;
    const meta = getReferenceTemplateMeta(activeTemplateId);
    const previewYear = activeStudent.academicYear || school.academicYear || String(new Date().getFullYear());
    const previewSerial = formatDocumentSerialNumber(
      school.code || 'SCH',
      previewYear,
      meta.serialPrefix,
      getNextSequenceForSchoolDocs(documents, school.id, meta.serialPrefix, previewYear)
    );
    return buildImmutableDocumentSnapshot({
      templateId: activeTemplateId,
      school,
      student: activeStudent,
      settings: activeSettings,
      serialNumber: previewSerial,
      issueDateIso,
      actorName,
      actorRole: role,
      exams,
      schoolStudents,
      gradingRules,
      overrides: activeOverrides,
      status: 'Draft',
      baseVerifyUrl: typeof window !== 'undefined' ? window.location.origin : '',
    });
  }, [activeStudent, activeTemplateId, school, activeSettings, issueDateIso, actorName, role, exams, schoolStudents, gradingRules, activeOverrides, documents]);

  // Scoped Document History
  const visibleDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((d) => {
      if (role !== 'central_admin' && d.schoolId !== school.id) return false;
      if (isGuardian) {
        const isLinkedChild = schoolStudents.some(
          (s) => s.id === d.targetEntityId || s.permanentId === d.targetPermanentId
        );
        if (!isLinkedChild) return false;
        if (d.status !== 'Issued' && d.status !== 'Approved' && d.status !== 'Cancelled') {
          return false;
        }
      }
      if (statusFilter === 'Issued' && d.status !== 'Issued' && d.status !== 'Approved') return false;
      if (statusFilter === 'Cancelled' && d.status !== 'Cancelled' && d.status !== 'Rejected' && d.status !== 'Reissued') return false;
      if (!q) return true;
      return `${d.documentNumber} ${d.targetNameBn} ${d.targetPermanentId} ${d.docTitleBn} ${d.docTitleEn}`
        .toLowerCase()
        .includes(q);
    });
  }, [documents, role, school.id, isGuardian, schoolStudents, statusFilter, searchQuery]);

  const appendDocAudit = (
    doc: OfficialDocumentRecord,
    action: string,
    note: string
  ): OfficialDocumentRecord => {
    onAppendAuditLog?.({
      documentId: doc.id,
      serialNumber: doc.documentNumber,
      action,
      note,
    });
    return {
      ...doc,
      auditHistory: [
        {
          id: `da-${Date.now()}-${Math.floor(Math.random() * 999)}`,
          timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          actorName,
          action,
          status: doc.status,
          note,
        },
        ...(doc.auditHistory ?? []),
      ],
    };
  };

  // Single Issue
  const handleIssueSingle = async (saveStatus: OfficialDocumentStatus = 'Issued') => {
    if (!canIssue || !activeStudent) {
      showNotice(b('ডকুমেন্ট ইস্যু করার অনুমতি নেই বা শিক্ষার্থী নির্বাচন করা হয়নি।', 'Cannot issue document.', lang), 'err');
      return;
    }
    setIssuingBusy(true);
    try {
      const meta = getReferenceTemplateMeta(activeTemplateId);
      const academicYear = activeStudent.academicYear || school.academicYear || String(new Date().getFullYear());
      let seq: number | null = null;
      if (onAllocateSerial) {
        seq = await onAllocateSerial(school.id, academicYear, meta.serialPrefix).catch(() => null);
      }
      if (!seq) {
        seq = getNextSequenceForSchoolDocs(documents, school.id, meta.serialPrefix, academicYear);
      }
      const serial = formatDocumentSerialNumber(school.code || 'SCH', academicYear, meta.serialPrefix, seq);
      const snap = buildImmutableDocumentSnapshot({
        templateId: activeTemplateId,
        school,
        student: activeStudent,
        settings: activeSettings,
        serialNumber: serial,
        issueDateIso,
        actorName,
        actorRole: role,
        exams,
        schoolStudents,
        gradingRules,
        overrides: activeOverrides,
        status: saveStatus,
        baseVerifyUrl: typeof window !== 'undefined' ? window.location.origin : '',
      });
      const record = createOfficialRecordFromSnapshot(snap, actorName);
      onUpdateDocuments(
        [record, ...documents],
        b(`${record.docTitleBn} সফলভাবে তৈরি হয়েছে (${serial})`, `${record.docTitleEn} issued (${serial})`, lang)
      );
      if (saveStatus === 'Issued') {
        onSyncPublicVerifyDoc?.(record);
      }
      onAppendAuditLog?.({
        documentId: record.id,
        serialNumber: serial,
        action: saveStatus,
        note: `${record.docTitleBn} ইস্যু করা হয়েছে (${activeStudent.nameBn})।`,
      });
      setPreviewDoc(record);
      setPreviewSnapshot(snap);
      showNotice(b(`সফলভাবে ইস্যু হয়েছে: ${serial}`, `Issued successfully: ${serial}`, lang));
    } finally {
      setIssuingBusy(false);
    }
  };

  // Bulk Class Issue
  const handleIssueBulk = async () => {
    if (!canIssue) return;
    const targets = filteredStudents.filter((s) =>
      selectedBulkIds.length > 0 ? selectedBulkIds.includes(s.id) : true
    );
    if (targets.length === 0) {
      showNotice(b('কোনো শিক্ষার্থী নির্বাচিত নেই।', 'No students selected.', lang), 'err');
      return;
    }
    setIssuingBusy(true);
    try {
      const batch = buildBulkDocumentBatch({
        templateId: activeTemplateId,
        school,
        students: targets,
        schoolStudents,
        existingDocs: documents,
        settings: activeSettings,
        issueDateIso,
        actorName,
        actorRole: role,
        exams,
        gradingRules,
        overrides: activeOverrides,
        status: 'Issued',
        baseVerifyUrl: typeof window !== 'undefined' ? window.location.origin : '',
      });
      onUpdateDocuments(
        [...batch, ...documents],
        b(`${toBnDigits(batch.length)}টি ডকুমেন্ট আলাদা সিরিয়াল নম্বরে তৈরি হয়েছে।`, `${batch.length} documents issued with unique serials.`, lang)
      );
      batch.forEach((rec) => {
        onSyncPublicVerifyDoc?.(rec);
        onAppendAuditLog?.({
          documentId: rec.id,
          serialNumber: rec.documentNumber,
          action: 'Bulk Issued',
          note: `${rec.docTitleBn} বাল্ক ইস্যু করা হয়েছে (${rec.targetNameBn})।`,
        });
      });
      const snaps = batch
        .map((r) => extractReferenceSnapshot(r))
        .filter((s): s is ImmutableDocumentSnapshot => Boolean(s));
      if (snaps.length > 0) {
        await printOrExportReferenceDocumentsPdf(snaps, `${school.code}-Bulk-Documents`);
      }
      showNotice(b(`${toBnDigits(batch.length)}টি ডকুমেন্ট ইস্যু ও PDF প্রস্তুত হয়েছে।`, `${batch.length} bulk documents issued.`, lang));
      setSection('history');
    } finally {
      setIssuingBusy(false);
    }
  };

  // Print / Save PDF single snapshot
  const handlePrintSnapshot = async (
    snap: ImmutableDocumentSnapshot,
    sourceDoc?: OfficialDocumentRecord
  ) => {
    const res = await printOrExportReferenceDocumentsPdf([snap], `${snap.serialNumber}-${snap.student.nameBn}`);
    if (!res.ok) {
      showNotice(res.error || 'Print failed', 'err');
      return;
    }
    if (sourceDoc) {
      const updated = appendDocAudit(sourceDoc, 'Printed / PDF', `A4 PDF/প্রিন্ট সম্পন্ন (${snap.orientation})।`);
      onUpdateDocuments(documents.map((d) => (d.id === sourceDoc.id ? updated : d)));
    }
  };

  // Cancel Document (NO DELETE!)
  const handleConfirmCancel = () => {
    if (!cancelTargetDoc || !canIssue) return;
    if (!cancelReasonText.trim()) {
      showNotice(b('বাতিলের কারণ লেখা বাধ্যতামূলক।', 'Cancellation reason is required.', lang), 'err');
      return;
    }
    const cancelled = transitionOfficialDocumentStatus(
      cancelTargetDoc,
      'Cancelled',
      actorName,
      cancelReasonText.trim()
    );
    onUpdateDocuments(
      documents.map((d) => (d.id === cancelTargetDoc.id ? cancelled : d)),
      b(`${cancelTargetDoc.documentNumber} বাতিল করা হয়েছে।`, `${cancelTargetDoc.documentNumber} cancelled.`, lang)
    );
    onSyncPublicVerifyDoc?.(cancelled);
    onAppendAuditLog?.({
      documentId: cancelled.id,
      serialNumber: cancelled.documentNumber,
      action: 'Cancelled',
      note: cancelReasonText.trim(),
    });
    setCancelTargetDoc(null);
    setCancelReasonText('');
  };

  // Reissue Revised Version (-R01)
  const handleReissueDoc = (doc: OfficialDocumentRecord) => {
    if (!canIssue) return;
    const { cancelledOriginal, reissuedDoc } = reissueOfficialDocument(
      doc,
      documents,
      actorName,
      'সংশোধিত সংস্করণ পুনরায় ইস্যু'
    );
    // Keep inner snapshot synced to new serial number & date
    const oldSnap = extractReferenceSnapshot(doc);
    if (oldSnap) {
      const updatedSnap: ImmutableDocumentSnapshot = {
        ...oldSnap,
        serialNumber: reissuedDoc.documentNumber,
        qrVerifyCode: reissuedDoc.qrVerifyCode,
        qrVerifyUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/?verifyDoc=${encodeURIComponent(reissuedDoc.documentNumber)}`,
        issueDateIso: reissuedDoc.issueDate,
        version: (oldSnap.version ?? 1) + 1,
        status: 'Issued',
        cancelReason: undefined,
      };
      reissuedDoc.lockedSystemSnapshot = {
        ...reissuedDoc.lockedSystemSnapshot,
        __ref_snapshot_json: JSON.stringify(updatedSnap),
      };
    }
    const next = [
      reissuedDoc,
      ...documents.map((d) => (d.id === doc.id ? cancelledOriginal : d)),
    ];
    onUpdateDocuments(next, b(`নতুন সংস্করণ ইস্যু হয়েছে: ${reissuedDoc.documentNumber}`, `Reissued as ${reissuedDoc.documentNumber}`, lang));
    onSyncPublicVerifyDoc?.(cancelledOriginal);
    onSyncPublicVerifyDoc?.(reissuedDoc);
    onAppendAuditLog?.({
      documentId: reissuedDoc.id,
      serialNumber: reissuedDoc.documentNumber,
      action: 'Reissued',
      note: `${doc.documentNumber} থেকে সংশোধিত সংস্করণ পুনঃইস্যু করা হয়েছে।`,
    });
  };

  // Finalize & Issue an existing Draft document
  const handleIssueDraftDoc = (doc: OfficialDocumentRecord) => {
    if (!canIssue || doc.status !== 'Draft') return;
    const issued = transitionOfficialDocumentStatus(
      doc,
      'Issued',
      actorName,
      'খসড়া অনুমোদন করে চূড়ান্তভাবে ইস্যু করা হয়েছে।'
    );
    const oldSnap = extractReferenceSnapshot(doc);
    if (oldSnap) {
      const updatedSnap: ImmutableDocumentSnapshot = {
        ...oldSnap,
        status: 'Issued',
      };
      issued.lockedSystemSnapshot = {
        ...issued.lockedSystemSnapshot,
        __ref_snapshot_json: JSON.stringify(updatedSnap),
      };
    }
    onUpdateDocuments(
      documents.map((d) => (d.id === doc.id ? issued : d)),
      b(`${issued.documentNumber} অনুমোদন ও ইস্যু সম্পন্ন হয়েছে।`, `${issued.documentNumber} approved and issued.`, lang)
    );
    onSyncPublicVerifyDoc?.(issued);
    onAppendAuditLog?.({
      documentId: issued.id,
      serialNumber: issued.documentNumber,
      action: 'Issued',
      note: 'খসড়া ডকুমেন্ট অনুমোদন ও ইস্যু করা হয়েছে।',
    });
  };

  // Parent submit application
  const handleSubmitParentApp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStudent) return;
    if (!appReason.trim()) {
      showNotice(b('আবেদনের কারণ লিখুন।', 'Please provide a reason.', lang), 'err');
      return;
    }
    const meta = getReferenceTemplateMeta(appTemplateId);
    const now = new Date().toISOString();
    const newApp: DocumentApplicationRecord = {
      id: `docapp-${Date.now()}`,
      schoolId: school.id,
      studentId: activeStudent.id,
      studentPermanentId: activeStudent.permanentId,
      studentNameBn: activeStudent.nameBn,
      studentClassName: activeStudent.className,
      parentUid: auth.currentUser?.uid || actorName,
      parentName: actorName,
      requestedCategory: meta.category as ReferenceDocumentCategory,
      requestedTemplateId: meta.id,
      requestedTitleBn: meta.nameBn,
      reason: appReason.trim(),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    saveApps([newApp, ...activeApps], b('ডকুমেন্ট আবেদন জমা হয়েছে।', 'Document application submitted.', lang));
    onSyncApplication?.(newApp);
    setAppReason('');
    showNotice(b('আপনার আবেদন বিদ্যালয়ে সফলভাবে জমা হয়েছে।', 'Application submitted to school.', lang));
  };

  const handleReviewApp = (appId: string, nextStatus: 'approved' | 'rejected') => {
    let reviewedApp: DocumentApplicationRecord | null = null;
    const next = activeApps.map((a) => {
      if (a.id !== appId) return a;
      reviewedApp = { ...a, status: nextStatus, reviewedBy: actorName, updatedAt: new Date().toISOString() };
      return reviewedApp;
    });
    saveApps(next, `Application ${nextStatus}`);
    if (reviewedApp) {
      onSyncApplication?.(reviewedApp);
    }
  };

  const verifyResult = useMemo(() => {
    const clean = verifyQuery.trim().toLowerCase();
    if (!clean) return null;
    const match = documents.find(
      (d) =>
        d.documentNumber.toLowerCase() === clean ||
        d.qrVerifyCode.toLowerCase() === clean
    );
    return buildPublicDocVerificationSummary(match);
  }, [documents, verifyQuery]);

  // Fallback live server lookup when document isn't in local in-memory list
  useEffect(() => {
    const clean = verifyQuery.trim();
    if (!clean || (verifyResult && verifyResult.found)) {
      setRemoteVerifyResult(null);
      setVerifyLoading(false);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setVerifyLoading(true);
      fetch(`/api/public-documents/verify?serial=${encodeURIComponent(clean)}`)
        .then(async (res) => {
          const data = await res.json().catch(() => null);
          if (!active) return;
          if (res.ok && data && data.found) {
            setRemoteVerifyResult({
              found: true,
              valid: Boolean(data.valid),
              status: data.status === 'Cancelled' ? 'Cancelled' : data.status === 'Reissued' ? 'Reissued' : 'Valid',
              documentNumber: String(data.documentNumber || clean),
              docTitleBn: String(data.docTitleBn || ''),
              schoolNameBn: String(data.schoolNameBn || ''),
              studentNameBn: String(data.studentNameBn || ''),
              issueDate: String(data.issueDate || ''),
            });
          } else {
            setRemoteVerifyResult({
              found: false,
              valid: false,
              status: 'Not Found',
              documentNumber: clean,
            });
          }
        })
        .catch(() => {
          if (active) setRemoteVerifyResult(null);
        })
        .finally(() => {
          if (active) setVerifyLoading(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [verifyQuery, verifyResult]);

  const navItems: { id: DashboardSection; bn: string; en: string; icon: React.ComponentType<{ className?: string }> }[] = isGuardian
    ? [
        { id: 'history', bn: `সন্তানের ডকুমেন্ট (${visibleDocs.length})`, en: `Child Documents (${visibleDocs.length})`, icon: History },
        { id: 'applications', bn: 'সনদ / টিসি আবেদন', en: 'Apply for Certificate / TC', icon: Send },
        { id: 'verify', bn: 'QR যাচাই', en: 'QR Verify', icon: QrCode },
      ]
    : [
        { id: 'certificates', bn: 'সার্টিফিকেট ম্যানেজমেন্ট', en: 'Certificate Management', icon: Award },
        { id: 'marksheets', bn: 'মার্কশিট ম্যানেজমেন্ট', en: 'Marksheet Management', icon: FileSpreadsheet },
        { id: 'promotion_transfer', bn: 'প্রমোশন ও ট্রান্সফার', en: 'Promotion & Transfer', icon: Layers },
        { id: 'history', bn: `ডকুমেন্ট ইতিহাস (${visibleDocs.length})`, en: `Document History (${visibleDocs.length})`, icon: History },
        ...(isAdmin
          ? [{ id: 'template_editor' as const, bn: 'টেমপ্লেট এডিটর', en: 'Template Editor', icon: Settings2 }]
          : []),
        { id: 'applications', bn: `আবেদন (${activeApps.filter((a) => a.schoolId === school.id && a.status === 'pending').length})`, en: 'Applications', icon: ClipboardList },
        { id: 'verify', bn: 'QR যাচাই', en: 'QR Verify', icon: QrCode },
      ];

  const isGeneratorSection =
    section === 'certificates' || section === 'marksheets' || section === 'promotion_transfer';

  return (
    <div className="space-y-4 text-xs">
      {/* Main Header & Navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <SchoolLogoBadge
              school={school}
              expectedSchoolId={school.id}
              sizeClass="w-12 h-12"
              iconClass="w-6 h-6"
            />
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
                {b(
                  'স্কুল ডকুমেন্ট ও সার্টিফিকেট ম্যানেজমেন্ট সিস্টেম',
                  'School Document & Certificate Management System',
                  lang
                )}
              </h1>
              <p className="text-slate-500 mt-0.5">
                {school.nameBn} ({school.code}) ·{' '}
                {b(
                  '৯টি রেফারেন্স টেমপ্লেট · অটো সিরিয়াল · বাল্ক PDF · QR যাচাই',
                  '9 Reference Templates · Unique Serials · Bulk A4 PDF · QR Verify',
                  lang
                )}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold self-start">
            <Lock className="w-3.5 h-3.5 text-amber-600" />
            {b('লেআউট লক সুরক্ষিত', 'Reference Layout Locked', lang)}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
          {navItems.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{b(tab.bn, tab.en, lang)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inline Feedback Toast */}
      {toastBanner && (
        <div
          className={`p-3 rounded-xl border font-semibold flex items-center justify-between gap-2 no-print ${
            toastBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300'
              : 'bg-red-50 border-red-300 text-red-800 dark:bg-red-950/30 dark:text-red-300'
          }`}
        >
          <span>{toastBanner.text}</span>
          <button type="button" onClick={() => setToastBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECTIONS 1, 2, 3: CERTIFICATE / MARKSHEET / PROMOTION & TRANSFER */}
      {isGeneratorSection && !isGuardian && (
        <div className="space-y-4 no-print">
          {/* Controls Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            {/* Template Picker for Certificate Section (5 Variations + Pre-Primary) */}
            {section === 'certificates' && (
              <div className="space-y-2">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  {b('টেমপ্লেট ডিজাইন নির্বাচন করুন (৫টি প্রত্যয়নপত্র ও প্রাক-প্রাথমিক)', 'Select Certificate Template (5 Variations + Pre-Primary)', lang)}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {[
                    ...CERTIFICATE_VARIATION_TEMPLATES,
                    getReferenceTemplateMeta('cert_preprimary_green'),
                  ].map((tpl) => {
                    const selected = certTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => setCertTemplateId(tpl.id)}
                        className={`text-left p-2.5 rounded-xl border-2 transition cursor-pointer ${
                          selected
                            ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: tpl.primaryColor }}
                          />
                          <span className="font-bold text-slate-900 dark:text-white leading-tight">
                            {b(tpl.nameBn, tpl.nameEn, lang)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Toggle for Promotion vs Transfer */}
            {section === 'promotion_transfer' && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPromoTransferMode('promotion')}
                  className={`px-4 py-2 rounded-lg font-bold border cursor-pointer ${
                    promoTransferMode === 'promotion'
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {b('প্রশংসা পত্র / শ্রেণি উত্তীর্ণের সনদ', 'Testimonial / Promotion Certificate', lang)}
                </button>
                <button
                  type="button"
                  onClick={() => setPromoTransferMode('transfer')}
                  className={`px-4 py-2 rounded-lg font-bold border cursor-pointer ${
                    promoTransferMode === 'transfer'
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {b('ছাড়পত্র / Transfer Certificate (TC)', 'Transfer Certificate (TC)', lang)}
                </button>
              </div>
            )}

            {/* Filters: Class, Student / Bulk Mode, Issue Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="font-semibold">{b('শ্রেণি নির্বাচন', 'Filter by Class', lang)}</span>
                <select
                  value={selectedClassFilter}
                  onChange={(e) => {
                    setSelectedClassFilter(e.target.value);
                    setSelectedBulkIds([]);
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="ALL">{b('সকল শ্রেণি', 'All Classes', lang)}</option>
                  {uniqueClasses.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">{b('শিক্ষার্থী নির্বাচন', 'Select Student', lang)}</span>
                <select
                  value={activeStudent?.id ?? ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  disabled={bulkMode}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-50"
                >
                  {filteredStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nameBn} — {s.className} (রোল {toBnDigits(s.roll)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">{b('প্রদানের তারিখ', 'Issue Date', lang)}</span>
                <input
                  type="date"
                  value={issueDateIso}
                  onChange={(e) => setIssueDateIso(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => setBulkMode((v) => !v)}
                  className={`w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-lg font-bold border cursor-pointer ${
                    bulkMode
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  {bulkMode
                    ? b('বাল্ক মোড চালু', 'Bulk Mode Active', lang)
                    : b('একসাথে পুরো শ্রেণি (Bulk)', 'Bulk Class Generate', lang)}
                </button>
              </div>
            </div>

            {/* Bulk Checklist */}
            {bulkMode && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    {b(
                      `শিক্ষার্থী তালিকা (${toBnDigits(filteredStudents.length)} জন · নির্বাচিত: ${toBnDigits(selectedBulkIds.length || filteredStudents.length)})`,
                      `Students (${filteredStudents.length} · Selected: ${selectedBulkIds.length || filteredStudents.length})`,
                      lang
                    )}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedBulkIds(filteredStudents.map((s) => s.id))}
                      className="text-blue-700 font-semibold cursor-pointer"
                    >
                      {b('সব নির্বাচন', 'Select All', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedBulkIds([])}
                      className="text-slate-500 font-semibold cursor-pointer"
                    >
                      {b('রিসেট', 'Reset', lang)}
                    </button>
                  </div>
                </div>
                <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                  {filteredStudents.map((s) => {
                    const checked = selectedBulkIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setSelectedBulkIds((prev) =>
                              e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                            );
                          }}
                          className="accent-blue-700"
                        />
                        <span className="truncate font-medium">
                          {s.nameBn} ({s.className}, রোল {toBnDigits(s.roll)})
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Extra Dynamic Fields per Section */}
            {section !== 'marksheets' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold">{b('পরীক্ষার নাম (ঐচ্ছিক)', 'Exam Name (Optional)', lang)}</span>
                  <input
                    type="text"
                    value={examNameOverride}
                    onChange={(e) => setExamNameOverride(e.target.value)}
                    placeholder="যেমন: তৃতীয় প্রান্তিক মূল্যায়ন"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('উত্তীর্ণ শ্রেণি (ঐচ্ছিক)', 'Promoted To Class (Optional)', lang)}</span>
                  <input
                    type="text"
                    value={promotedToClass}
                    onChange={(e) => setPromotedToClass(e.target.value)}
                    placeholder="যেমন: ষষ্ঠ"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('শ্রেণি শিক্ষকের নাম (ঐচ্ছিক)', 'Class Teacher Name (Optional)', lang)}</span>
                  <input
                    type="text"
                    value={classTeacherName}
                    onChange={(e) => setClassTeacherName(e.target.value)}
                    placeholder="স্বাক্ষরের নিচে দেখাবে"
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>
            )}

            {/* Optional TC Fields */}
            {section === 'promotion_transfer' && promoTransferMode === 'transfer' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="font-semibold">{b('ছাড়পত্র প্রদানের কারণ', 'Reason for Leaving', lang)}</span>
                  <input
                    type="text"
                    value={tcOptional.leavingReason ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, leavingReason: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('ভর্তি নম্বর', 'Admission No.', lang)}</span>
                  <input
                    type="text"
                    value={tcOptional.admissionNo ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, admissionNo: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('বকেয়া নিষ্পত্তি', 'Dues Clearance', lang)}</span>
                  <input
                    type="text"
                    value={tcOptional.duesCleared ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, duesCleared: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('ভর্তির তারিখ', 'Admission Date', lang)}</span>
                  <input
                    type="date"
                    value={tcOptional.admissionDate ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, admissionDate: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('ছাড়পত্রের তারিখ', 'Leaving Date', lang)}</span>
                  <input
                    type="date"
                    value={tcOptional.leavingDate ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, leavingDate: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('আচরণ ও অগ্রগতি', 'Conduct / Progress', lang)}</span>
                  <input
                    type="text"
                    value={tcOptional.conductRemark ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, conductRemark: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('পরবর্তী বিদ্যালয় (ঐচ্ছিক)', 'Next School Name', lang)}</span>
                  <input
                    type="text"
                    value={tcOptional.nextSchoolName ?? ''}
                    onChange={(e) => setTcOptional((p) => ({ ...p, nextSchoolName: e.target.value }))}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>
            )}

            {/* Editable Qualities & Teacher Remarks for Marksheet */}
            {section === 'marksheets' && (
              <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="font-bold text-slate-800 dark:text-slate-200">
                  {b('ব্যক্তিগত ও সামাজিক গুণাবলি (ঐচ্ছিক সম্পাদনা)', 'Personal & Social Qualities (Optional)', lang)}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {personalQualities.map((q, idx) => (
                    <div key={q.key} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold">{q.labelBn}</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(['term1', 'term2', 'term3'] as const).map((tk, ti) => (
                          <input
                            key={tk}
                            type="text"
                            placeholder={`${toBnDigits(ti + 1)}ম`}
                            value={q[tk]}
                            onChange={(e) => {
                              setPersonalQualities((prev) =>
                                prev.map((row, ri) => (ri === idx ? { ...row, [tk]: e.target.value } : row))
                              );
                            }}
                            className="h-8 px-1.5 text-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                  {(['term1', 'term2', 'term3'] as const).map((tk, ti) => (
                    <label key={tk} className="block space-y-1">
                      <span className="font-semibold">
                        {toBnDigits(ti + 1)}ম প্রান্তিকের শ্রেণি শিক্ষকের মতামত
                      </span>
                      <input
                        type="text"
                        value={teacherComments[tk]}
                        onChange={(e) => setTeacherComments((p) => ({ ...p, [tk]: e.target.value }))}
                        placeholder="মতামত লিখুন..."
                        className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {livePreviewSnapshot && !bulkMode && (
                <button
                  type="button"
                  onClick={() => void handlePrintSnapshot(livePreviewSnapshot)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Printer className="w-4 h-4" />
                  {b('প্রিন্ট প্রিভিউ / A4 PDF', 'Print Preview / A4 PDF', lang)}
                </button>
              )}

              {canIssue ? (
                bulkMode ? (
                  <button
                    type="button"
                    disabled={issuingBusy}
                    onClick={() => void handleIssueBulk()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Users className="w-4 h-4" />
                    {issuingBusy
                      ? b('তৈরি হচ্ছে...', 'Generating...', lang)
                      : b('বাল্ক ইস্যু ও PDF তৈরি করুন', 'Issue Bulk & Export PDF', lang)}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={issuingBusy || !activeStudent}
                      onClick={() => void handleIssueSingle('Draft')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <FileText className="w-4 h-4" />
                      {b('খসড়া সংরক্ষণ', 'Save Draft', lang)}
                    </button>
                    <button
                      type="button"
                      disabled={issuingBusy || !activeStudent}
                      onClick={() => void handleIssueSingle('Issued')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer disabled:opacity-50"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      {issuingBusy
                        ? b('ইস্যু হচ্ছে...', 'Issuing...', lang)
                        : b('অনুমোদন ও ইস্যু করুন', 'Approve & Issue', lang)}
                    </button>
                  </>
                )
              ) : (
                <div className="text-amber-700 dark:text-amber-400 font-semibold flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {b('শুধুমাত্র অ্যাডমিন অফিশিয়াল ডকুমেন্ট ইস্যু করতে পারবেন।', 'Only Admins can issue official documents.', lang)}
                </div>
              )}
            </div>
          </div>

          {/* Live Faithfully Rendered Document Preview */}
          {livePreviewSnapshot ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {b('লাইভ রেফারেন্স প্রিভিউ', 'Live Reference Preview', lang)} ·{' '}
                  {livePreviewSnapshot.orientation === 'portrait' ? 'A4 Portrait' : 'A4 Landscape'}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  {livePreviewSnapshot.serialNumber}
                </span>
              </div>
              <ReferenceDocumentRenderer snapshot={livePreviewSnapshot} mode="preview" />
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center text-slate-500">
              {b('এই বিদ্যালয়ে এখনো কোনো শিক্ষার্থী পাওয়া যায়নি।', 'No students found for this school.', lang)}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: DOCUMENT HISTORY (IMMUTABLE, NO DELETE) */}
      {section === 'history' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden no-print">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                {isGuardian
                  ? b('সন্তানের জারিকৃত ডকুমেন্টসমূহ', 'Issued Documents for Your Child', lang)
                  : b('জারিকৃত ডকুমেন্ট ইতিহাস ও অডিট লগ', 'Document History & Immutable Audit Log', lang)}
              </h2>
              {!isGuardian && (
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {b(
                    'জারিকৃত ডকুমেন্ট সরাসরি মুছে ফেলা যায় না। প্রয়োজনে কারণসহ বাতিল করে নতুন সংস্করণ ইস্যু করুন।',
                    'Issued documents cannot be deleted. Cancel with a reason and reissue a revised version.',
                    lang
                  )}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={b('সিরিয়াল / নাম / আইডি...', 'Search serial / name...', lang)}
                  className="h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none"
                />
              </div>
              {!isGuardian && (
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'Issued' | 'Cancelled')}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="ALL">{b('সকল অবস্থা', 'All Status', lang)}</option>
                  <option value="Issued">{b('বৈধ / ইস্যুকৃত', 'Issued / Valid', lang)}</option>
                  <option value="Cancelled">{b('বাতিলকৃত / পুনঃইস্যু', 'Cancelled / Reissued', lang)}</option>
                </select>
              )}
            </div>
          </div>

          {visibleDocs.length === 0 ? (
            <div className="p-10 text-center text-slate-500">
              {b('কোনো ডকুমেন্ট পাওয়া যায়নি।', 'No documents found.', lang)}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {visibleDocs.map((doc) => {
                const snap = extractReferenceSnapshot(doc);
                return (
                  <div key={doc.id} className="p-4 space-y-2 hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-blue-700 dark:text-blue-400">
                            {doc.documentNumber}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              doc.status === 'Issued' || doc.status === 'Approved'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : doc.status === 'Cancelled' || doc.status === 'Rejected'
                                  ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                            }`}
                          >
                            {doc.status === 'Issued' || doc.status === 'Approved'
                              ? b('বৈধ', 'Issued', lang)
                              : doc.status === 'Cancelled' || doc.status === 'Rejected'
                                ? b('বাতিলকৃত', 'Cancelled', lang)
                                : doc.status === 'Reissued'
                                  ? b('পুনঃইস্যু (পুরাতন)', 'Reissued', lang)
                                  : b('খসড়া', 'Draft', lang)}
                          </span>
                          {snap && (
                            <span className="text-[10.5px] text-slate-500">
                              v{toBnDigits(snap.version)}
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {b(doc.docTitleBn, doc.docTitleEn, lang)} — {doc.targetNameBn} ({doc.targetPermanentId})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {doc.targetMetaSummary} · {b('তারিখ:', 'Date:', lang)} {doc.issueDate}
                          {doc.cancelReason && (
                            <span className="text-red-600 font-semibold ml-2">
                              · {b('বাতিলের কারণ:', 'Reason:', lang)} {doc.cancelReason}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewDoc(doc);
                            setPreviewSnapshot(snap);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          {b('দেখুন / প্রিন্ট', 'View / Print', lang)}
                        </button>
                        {snap && (
                          <button
                            type="button"
                            onClick={() => void handlePrintSnapshot(snap, doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        )}
                        {canIssue && doc.status === 'Draft' && (
                          <button
                            type="button"
                            onClick={() => handleIssueDraftDoc(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            {b('ইস্যু করুন', 'Approve & Issue', lang)}
                          </button>
                        )}
                        {canIssue && doc.status !== 'Cancelled' && doc.status !== 'Reissued' && doc.status !== 'Draft' && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReissueDoc(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 text-blue-700 dark:text-blue-400 font-semibold cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              {b('পুনঃইস্যু', 'Reissue', lang)}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCancelTargetDoc(doc);
                                setCancelReasonText('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              {b('বাতিল', 'Cancel', lang)}
                            </button>
                          </>
                        )}
                        {!isGuardian && (
                          <button
                            type="button"
                            onClick={() => setAuditDocId((prev) => (prev === doc.id ? null : doc.id))}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            {b('অডিট', 'Audit', lang)}
                          </button>
                        )}
                      </div>
                    </div>

                    {auditDocId === doc.id && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        {(doc.auditHistory ?? []).map((h) => (
                          <div key={h.id} className="flex flex-wrap justify-between gap-2">
                            <span>
                              <strong>{h.action}</strong> · {h.note} ({h.actorName})
                            </span>
                            <span className="font-mono text-slate-500">{h.timestamp}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TEMPLATE EDITOR TAB (ADMIN ONLY) */}
      {section === 'template_editor' && isAdmin && (
        <DocumentTemplateEditorPanel
          lang={lang}
          school={school}
          settings={activeSettings}
          actorName={actorName}
          onSaveSettings={handleSaveSettings}
          onUploadAsset={onUploadDocAsset}
        />
      )}

      {/* PARENT APPLICATIONS / ADMIN REVIEW QUEUE */}
      {section === 'applications' && (
        <div className="space-y-4 no-print">
          {isGuardian && activeStudent && (
            <form
              onSubmit={handleSubmitParentApp}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h2 className="font-bold text-sm text-slate-900 dark:text-white">
                {b('সন্তানের সনদপত্র / ছাড়পত্রের জন্য আবেদন করুন', 'Apply for Certificate / Transfer Certificate', lang)}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold">{b('শিক্ষার্থী', 'Child', lang)}</span>
                  <select
                    value={activeStudent.id}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {schoolStudents.map((s) => (
                      <option key={s.id} value={s.id}>{s.nameBn} ({s.className})</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold">{b('ডকুমেন্টের ধরন', 'Document Type', lang)}</span>
                  <select
                    value={appTemplateId}
                    onChange={(e) => setAppTemplateId(e.target.value as ReferenceTemplateId)}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="cert_v1_green_pill">প্রত্যয়নপত্র</option>
                    <option value="cert_preprimary_green">প্রাক-প্রাথমিক সমাপ্তি প্রত্যয়নপত্র</option>
                    <option value="promo_testimonial_gold">প্রশংসা পত্র / শ্রেণি উত্তীর্ণের সনদ</option>
                    <option value="transfer_cert_gold">ছাড়পত্র (Transfer Certificate)</option>
                  </select>
                </label>
              </div>
              <label className="block space-y-1">
                <span className="font-semibold">{b('আবেদনের কারণ', 'Reason for Request', lang)}</span>
                <textarea
                  rows={2}
                  value={appReason}
                  onChange={(e) => setAppReason(e.target.value)}
                  placeholder="যেমন: অন্য বিদ্যালয়ে ভর্তির জন্য ছাড়পত্র প্রয়োজন"
                  className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {b('আবেদন জমা দিন', 'Submit Application', lang)}
              </button>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
              {b('ডকুমেন্ট আবেদন তালিকা', 'Document Applications', lang)}
            </div>
            {activeApps.filter((a) => a.schoolId === school.id && (!isGuardian || schoolStudents.some((s) => s.id === a.studentId))).length === 0 ? (
              <div className="p-8 text-center text-slate-500">
                {b('কোনো আবেদন পাওয়া যায়নি।', 'No applications yet.', lang)}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeApps
                  .filter((a) => a.schoolId === school.id && (!isGuardian || schoolStudents.some((s) => s.id === a.studentId)))
                  .map((app) => (
                    <div key={app.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {app.requestedTitleBn} — {app.studentNameBn} ({app.studentClassName})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {app.reason} · অবস্থা: <strong>{app.status}</strong>
                        </div>
                      </div>
                      {!isGuardian && app.status === 'pending' && (
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReviewApp(app.id, 'approved')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {b('অনুমোদন', 'Approve', lang)}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewApp(app.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {b('প্রত্যাখ্যান', 'Reject', lang)}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* QR VERIFICATION TAB */}
      {section === 'verify' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 no-print">
          <h2 className="font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            {b('QR ও ডকুমেন্ট সিরিয়াল যাচাই', 'QR & Serial Number Verification', lang)}
          </h2>
          <input
            type="text"
            value={verifyQuery}
            onChange={(e) => setVerifyQuery(e.target.value)}
            placeholder={b('সিরিয়াল নম্বর লিখুন...', 'Enter document serial number...', lang)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono outline-none focus:border-blue-600"
          />
          {verifyLoading && (
            <div className="text-xs text-slate-500">
              {b('সার্ভারে যাচাই করা হচ্ছে...', 'Checking server records...', lang)}
            </div>
          )}
          {(() => {
            const shown = (verifyResult && verifyResult.found) ? verifyResult : remoteVerifyResult ?? verifyResult;
            if (!shown || verifyLoading) return null;
            return (
              <div
                className={`p-4 rounded-xl border ${
                  shown.found && shown.valid
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                    : shown.found
                      ? 'bg-red-50 border-red-300 text-red-900 dark:bg-red-950/30 dark:text-red-200'
                      : 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                }`}
              >
                <div className="font-bold text-sm">{shown.status}</div>
                {shown.found && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 mt-2 text-xs">
                    <div><strong>নম্বর:</strong> <span className="font-mono">{shown.documentNumber}</span></div>
                    <div><strong>ধরন:</strong> {shown.docTitleBn}</div>
                    <div><strong>বিদ্যালয়:</strong> {shown.schoolNameBn}</div>
                    <div><strong>শিক্ষার্থী:</strong> {shown.studentNameBn}</div>
                    <div><strong>তারিখ:</strong> {shown.issueDate}</div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* CANCEL REASON MODAL */}
      {cancelTargetDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
            <h3 className="font-bold text-sm text-red-700 flex items-center gap-2">
              <XCircle className="w-4 h-4" />
              {b('ডকুমেন্ট বাতিল করুন (মুছে ফেলা হবে না)', 'Cancel Document (No Direct Delete)', lang)}
            </h3>
            <p className="text-slate-600 dark:text-slate-300">
              {cancelTargetDoc.documentNumber} — {cancelTargetDoc.targetNameBn}
            </p>
            <textarea
              rows={3}
              value={cancelReasonText}
              onChange={(e) => setCancelReasonText(e.target.value)}
              placeholder={b('বাতিলের সুনির্দিষ্ট কারণ লিখুন...', 'Enter cancellation reason...', lang)}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTargetDoc(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
              >
                {b('বন্ধ করুন', 'Close', lang)}
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                {b('বাতিল নিশ্চিত করুন', 'Confirm Cancel', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW & PRINT MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 no-print">
          <div className="w-full max-w-6xl max-h-[94vh] bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm font-mono">{previewDoc.documentNumber}</span>
              <div className="flex items-center gap-2">
                {previewSnapshot ? (
                  <button
                    type="button"
                    onClick={() => void handlePrintSnapshot(previewSnapshot, previewDoc)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {b('প্রিন্ট / A4 PDF ডাউনলোড', 'Print / A4 PDF', lang)}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {b('প্রিন্ট', 'Print', lang)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPreviewDoc(null);
                    setPreviewSnapshot(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  {b('বন্ধ করুন', 'Close', lang)}
                </button>
              </div>
            </div>

            <div className="overflow-auto p-3 sm:p-5 flex-1">
              {previewSnapshot ? (
                <ReferenceDocumentRenderer snapshot={previewSnapshot} mode="preview" />
              ) : (
                <div className="p-8 bg-white text-slate-900 border-4 border-double border-blue-900 max-w-2xl mx-auto space-y-4">
                  <div className="text-center font-bold text-lg text-blue-900">{previewDoc.schoolNameBn}</div>
                  <div className="text-center font-bold">{previewDoc.docTitleBn}</div>
                  <p className="text-sm leading-relaxed">{previewDoc.renderedBody}</p>
                  <div className="text-xs font-mono text-slate-500 flex justify-between pt-4 border-t">
                    <span>Doc: {previewDoc.documentNumber}</span>
                    <span>Date: {previewDoc.issueDate}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
