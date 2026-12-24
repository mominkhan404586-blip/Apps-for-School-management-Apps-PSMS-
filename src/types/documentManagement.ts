import type { OfficialDocumentStatus, OfficialDocumentType, Role } from '../types';

/**
 * Exact template IDs corresponding to the 9 uploaded reference designs.
 * Layout Lock preserves structure, borders, proportions, and colors while
 * replacing all static sample text with dynamic school/student/result data.
 */
export type ReferenceTemplateId =
  | 'cert_v1_green_pill'
  | 'cert_v2_green_ribbon'
  | 'cert_v3_navy_chevron'
  | 'cert_v4_gray_diamond'
  | 'cert_v5_gold_diamond'
  | 'cert_preprimary_green'
  | 'marksheet_detailed_3term'
  | 'promo_testimonial_gold'
  | 'transfer_cert_gold';

export type ReferenceDocumentCategory =
  | 'certificate'
  | 'preprimary'
  | 'marksheet'
  | 'promotion'
  | 'transfer';

export type DocumentOrientation = 'portrait' | 'landscape';
export type DocumentLanguageMode = 'bn' | 'en' | 'bilingual';

export interface ReferenceTemplateMeta {
  id: ReferenceTemplateId;
  category: ReferenceDocumentCategory;
  defaultDocType: OfficialDocumentType;
  orientation: DocumentOrientation;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  borderStyle:
    | 'green_scallop'
    | 'green_chevron'
    | 'gray_diamond'
    | 'gold_diamond'
    | 'gold_double'
    | 'forest_green_solid'
    | 'marksheet_crisp';
  titleStyle: 'outlined_green_pill' | 'dark_green_ribbon' | 'navy_ribbon' | 'teal_pill' | 'gold_pill' | 'royal_blue_box' | 'preprimary_filigree' | 'black_pill';
  primaryColor: string;
  layoutLocked: true;
  serialPrefix: string;
}

export interface DocumentGradeLegendItem {
  rangeLabelBn: string;
  rangeLabelEn: string;
  gradeLabel: string;
  remarkBn: string;
  remarkEn: string;
  minPercent: number;
  maxPercent: number;
}

export interface SchoolDocumentSettings {
  schoolId: string;
  schoolNameBn?: string;
  schoolNameEn?: string;
  villageBn?: string;
  postOfficeBn?: string;
  upazilaBn?: string;
  districtBn?: string;
  fullAddressBn?: string;
  establishedYear?: string;
  emisCode?: string;
  ipemisCode?: string;
  eiinCode?: string;
  contactMobile?: string;
  headerLine1Bn?: string;
  headerLine2Bn?: string;
  headerLine3Bn?: string;
  headTeacherName?: string;
  headTeacherTitleBn?: string;
  classTeacherLabelBn?: string;
  guardianLabelBn?: string;
  logoUrl?: string;
  authorizedEmblemUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  officialSealUrl?: string;
  defaultCertificateTemplate: ReferenceTemplateId;
  defaultPromotionTitle: 'প্রশংসা পত্র' | 'শ্রেণি উত্তীর্ণের সনদ';
  languageMode: DocumentLanguageMode;
  fontFamily: 'noto_sans_bengali' | 'hind_siliguri';
  showWatermark: boolean;
  showQrCode: boolean;
  showGradeTable: boolean;
  showAuthorizedEmblemSlot: boolean;
  showOfficialSealSlot: boolean;
  showBirthDateInWords: boolean;
  showOptionalTcFields: boolean;
  showContactInFooter: boolean;
  layoutLocked: true;
  updatedAt: string;
  updatedBy: string;
}

export interface MarksheetTermCell {
  continuous: number | null;
  summative: number | null;
  total: number | null;
  absent?: boolean;
}

export interface MarksheetSubjectRow {
  subjectBn: string;
  subjectEn: string;
  fullMarks: number;
  term1: MarksheetTermCell;
  term2: MarksheetTermCell;
  term3: MarksheetTermCell;
}

export interface MarksheetPersonalQualityRow {
  key: 'activeness' | 'discipline' | 'conduct';
  labelBn: string;
  descriptionBn: string;
  term1: string;
  term2: string;
  term3: string;
}

export interface MarksheetTeacherComments {
  term1: string;
  term2: string;
  term3: string;
}

export interface MarksheetSnapshotData {
  studentName: string;
  className: string;
  roll: string;
  section: string;
  academicYear: string;
  examTitleBn: string;
  hasRealMarks: boolean;
  subjects: MarksheetSubjectRow[];
  termTotals: {
    term1Continuous: number;
    term1Summative: number;
    term1Total: number;
    term2Continuous: number;
    term2Summative: number;
    term2Total: number;
    term3Continuous: number;
    term3Summative: number;
    term3Total: number;
    grandMaxPossible: number;
    grandTotal: number;
    average: number;
    percentage: number;
    finalGrade: string;
    finalGradeRemarkBn: string;
    meritRankLabelBn: string;
  };
  gradeLegend: DocumentGradeLegendItem[];
  personalQualities: MarksheetPersonalQualityRow[];
  teacherComments: MarksheetTeacherComments;
}

export interface TransferOptionalFields {
  leavingReason?: string;
  admissionNo?: string;
  studentId?: string;
  admissionDate?: string;
  leavingDate?: string;
  duesCleared?: string;
  conductRemark?: string;
  nextSchoolName?: string;
}

export interface DocumentFieldOverrides {
  villageBn?: string;
  postOfficeBn?: string;
  upazilaBn?: string;
  districtBn?: string;
  fatherName?: string;
  motherName?: string;
  guardianName?: string;
  dob?: string;
  examNameBn?: string;
  gradeLabel?: string;
  gradeRemarkBn?: string;
  promotedToClass?: string;
  academicYear?: string;
  classTeacherName?: string;
  closingWishBn?: string;
  tcOptional?: TransferOptionalFields;
  customCertificateTitle?: string;
  personalQualities?: MarksheetPersonalQualityRow[];
  teacherComments?: MarksheetTeacherComments;
}

export interface ImmutableSchoolSnapshot {
  schoolId: string;
  schoolCode: string;
  schoolNameBn: string;
  schoolNameEn: string;
  villageBn: string;
  postOfficeBn: string;
  upazilaBn: string;
  districtBn: string;
  fullAddressBn: string;
  establishedYear: string;
  emisCode: string;
  ipemisCode: string;
  eiinCode: string;
  contactMobile: string;
  headerLine1Bn: string;
  headerLine2Bn: string;
  headerLine3Bn: string;
  headTeacherName: string;
  headTeacherTitleBn: string;
  classTeacherName: string;
  classTeacherLabelBn: string;
  guardianLabelBn: string;
  logoUrl?: string;
  authorizedEmblemUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  officialSealUrl?: string;
}

export interface ImmutableStudentSnapshot {
  studentId: string;
  permanentId: string;
  nameBn: string;
  nameEn: string;
  fatherName: string;
  motherName: string;
  guardianName: string;
  className: string;
  section: string;
  roll: string;
  academicYear: string;
  dobIso: string;
  dobBnDigits: string;
  dobBnWords: string;
  villageBn: string;
  postOfficeBn: string;
  upazilaBn: string;
  districtBn: string;
}

export interface ImmutableDocumentSnapshot {
  templateId: ReferenceTemplateId;
  category: ReferenceDocumentCategory;
  docTitleBn: string;
  docTitleEn: string;
  orientation: DocumentOrientation;
  serialNumber: string;
  qrVerifyCode: string;
  qrVerifyUrl: string;
  issueDateIso: string;
  issueDateBn: string;
  academicYear: string;
  languageMode: DocumentLanguageMode;
  fontFamily: 'noto_sans_bengali' | 'hind_siliguri';
  showWatermark: boolean;
  showQrCode: boolean;
  showGradeTable: boolean;
  showAuthorizedEmblemSlot: boolean;
  showOfficialSealSlot: boolean;
  showBirthDateInWords: boolean;
  showOptionalTcFields: boolean;
  showContactInFooter: boolean;
  school: ImmutableSchoolSnapshot;
  student: ImmutableStudentSnapshot;
  examNameBn: string;
  gradeLabel: string;
  gradeRemarkBn: string;
  promotedToClass: string;
  closingWishBn: string;
  gradeLegend: DocumentGradeLegendItem[];
  tcOptional?: TransferOptionalFields;
  marksheet?: MarksheetSnapshotData;
  version: number;
  issuedAtIso: string;
  issuedBy: string;
  issuedByRole: Role;
  status: OfficialDocumentStatus;
  cancelReason?: string;
}

export type DocumentApplicationStatus = 'pending' | 'approved' | 'rejected' | 'issued';

export interface DocumentApplicationRecord {
  id: string;
  schoolId: string;
  studentId: string;
  studentPermanentId: string;
  studentNameBn: string;
  studentClassName: string;
  parentUid: string;
  parentName: string;
  requestedCategory: ReferenceDocumentCategory;
  requestedTemplateId: ReferenceTemplateId;
  requestedTitleBn: string;
  reason: string;
  status: DocumentApplicationStatus;
  createdAt: string;
  updatedAt: string;
  reviewedBy?: string;
  reviewNote?: string;
  issuedDocumentId?: string;
  issuedSerialNumber?: string;
}

export interface PublicDocVerificationSummary {
  found: boolean;
  valid: boolean;
  status: 'Valid' | 'Cancelled' | 'Reissued' | 'Not Found';
  documentNumber?: string;
  docTitleBn?: string;
  docTitleEn?: string;
  schoolNameBn?: string;
  studentNameBn?: string;
  issueDate?: string;
  version?: number;
}
