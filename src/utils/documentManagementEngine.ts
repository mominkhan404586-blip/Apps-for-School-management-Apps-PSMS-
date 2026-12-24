import type {
  ExamMarkEntry,
  ExamRecord,
  GradingRuleItem,
  OfficialDocumentRecord,
  Role,
  SchoolRecord,
  StudentRecord,
} from '../types';
import type {
  DocumentFieldOverrides,
  DocumentGradeLegendItem,
  ImmutableDocumentSnapshot,
  MarksheetPersonalQualityRow,
  MarksheetSnapshotData,
  MarksheetSubjectRow,
  MarksheetTeacherComments,
  PublicDocVerificationSummary,
  ReferenceDocumentCategory,
  ReferenceTemplateId,
  ReferenceTemplateMeta,
  SchoolDocumentSettings,
} from '../types/documentManagement';
import {
  DEFAULT_NCTB_GRADING_RULES,
  calculateCustomGradeAndGPA,
  computeEntryTotalMarks,
} from './academicEngine';

export const REFERENCE_DOCUMENT_TEMPLATES: ReferenceTemplateMeta[] = [
  {
    id: 'cert_v1_green_pill',
    category: 'certificate',
    defaultDocType: 'prottoyon_patro',
    orientation: 'landscape',
    nameBn: 'প্রত্যয়নপত্র — সবুজ স্ক্যালপ (পিল শিরোনাম)',
    nameEn: 'Certificate V1 — Green Scallop (Outlined Pill)',
    descriptionBn: 'সবুজ পাতার স্ক্যালপ বর্ডার, ঢেউখেলানো হালকা সবুজ পটভূমি ও আউটলাইনড পিল শিরোনাম।',
    descriptionEn: 'Forest-green scallop leaf border, wavy mint backdrop, double-outlined pill title.',
    borderStyle: 'green_scallop',
    titleStyle: 'outlined_green_pill',
    primaryColor: '#1e5631',
    layoutLocked: true,
    serialPrefix: 'CERT',
  },
  {
    id: 'cert_v2_green_ribbon',
    category: 'certificate',
    defaultDocType: 'prottoyon_patro',
    orientation: 'landscape',
    nameBn: 'প্রত্যয়নপত্র — সবুজ স্ক্যালপ (রিবন ব্যানার)',
    nameEn: 'Certificate V2 — Green Scallop (Dark Green Ribbon)',
    descriptionBn: 'সবুজ পাতার স্ক্যালপ বর্ডার ও সোনালি আউটলাইনসহ গাঢ় সবুজ রিবন ব্যানার শিরোনাম।',
    descriptionEn: 'Green scallop leaf border with solid dark-green gold-trimmed ribbon banner.',
    borderStyle: 'green_scallop',
    titleStyle: 'dark_green_ribbon',
    primaryColor: '#14532d',
    layoutLocked: true,
    serialPrefix: 'CERT',
  },
  {
    id: 'cert_v3_navy_chevron',
    category: 'certificate',
    defaultDocType: 'prottoyon_patro',
    orientation: 'landscape',
    nameBn: 'প্রত্যয়নপত্র — শেভরন রোজেট (নেভি ব্যানার)',
    nameEn: 'Certificate V3 — Chevron Rosette (Navy Ribbon)',
    descriptionBn: 'অলিভ-সবুজ শেভরন চেইন বর্ডার, চারকোণে গোলাকার রোজেট ও গাঢ় নেভি ব্যানার।',
    descriptionEn: 'Olive-green chevron chain border with corner rosettes and dark navy ribbon banner.',
    borderStyle: 'green_chevron',
    titleStyle: 'navy_ribbon',
    primaryColor: '#1e3a5f',
    layoutLocked: true,
    serialPrefix: 'CERT',
  },
  {
    id: 'cert_v4_gray_diamond',
    category: 'certificate',
    defaultDocType: 'prottoyon_patro',
    orientation: 'landscape',
    nameBn: 'প্রত্যয়নপত্র — চারকোল ডায়মন্ড (টিল পিল ও ওয়াটারমার্ক)',
    nameEn: 'Certificate V4 — Charcoal Diamond (Teal Pill)',
    descriptionBn: 'চারকোল ডায়মন্ড চেইন বর্ডার, গভীর টিল পিল ও বিদ্যালয়ের নামযুক্ত পুনরাবৃত্ত জলছাপ।',
    descriptionEn: 'Charcoal diamond-chain border, deep teal pill title, tiled school-name watermark.',
    borderStyle: 'gray_diamond',
    titleStyle: 'teal_pill',
    primaryColor: '#064e3b',
    layoutLocked: true,
    serialPrefix: 'CERT',
  },
  {
    id: 'cert_v5_gold_diamond',
    category: 'certificate',
    defaultDocType: 'prottoyon_patro',
    orientation: 'landscape',
    nameBn: 'প্রত্যয়নপত্র — অ্যান্টিক গোল্ড ডায়মন্ড (ক্রিম পিল ও জলছাপ)',
    nameEn: 'Certificate V5 — Antique Gold Diamond (Cream Pill)',
    descriptionBn: 'সোনালি-ব্রোঞ্জ ডায়মন্ড চেইন বর্ডার, ক্রিম পটভূমি, সোনালি পিল ও পুনরাবৃত্ত জলছাপ।',
    descriptionEn: 'Warm antique-gold diamond-chain border, cream pill title, subtle gold watermark.',
    borderStyle: 'gold_diamond',
    titleStyle: 'gold_pill',
    primaryColor: '#8b6914',
    layoutLocked: true,
    serialPrefix: 'CERT',
  },
  {
    id: 'cert_preprimary_green',
    category: 'preprimary',
    defaultDocType: 'study_completion_certificate',
    orientation: 'landscape',
    nameBn: 'প্রাক-প্রাথমিক (৫+ বয়সি) সমাপ্তি প্রত্যয়নপত্র',
    nameEn: 'Pre-Primary (5+) Completion Certificate',
    descriptionBn: 'গাঢ় সবুজ মোটা ফ্রেম, হালকা ক্রিম-সবুজ সানবার্স্ট পটভূমি ও সবুজ পিল শিরোনাম।',
    descriptionEn: 'Solid forest-green frame, cream sunburst background, green pill & filigree title.',
    borderStyle: 'forest_green_solid',
    titleStyle: 'preprimary_filigree',
    primaryColor: '#0d6e1e',
    layoutLocked: true,
    serialPrefix: 'PRE',
  },
  {
    id: 'marksheet_detailed_3term',
    category: 'marksheet',
    defaultDocType: 'marksheet',
    orientation: 'portrait',
    nameBn: 'বিস্তারিত মার্কশিট (৩ প্রান্তিক ও গুণাবলি)',
    nameEn: 'Detailed 3-Term Academic Marksheet',
    descriptionBn: 'A4 পোর্ট্রেট — কালো পিল শিরোনাম, গ্রেডিং লিজেন্ড, ৩ প্রান্তিক ফলাফল ছক, গুণাবলি ও শিক্ষকের মতামত।',
    descriptionEn: 'Portrait A4 marksheet with 3-term table, grading legend, qualities & teacher comments.',
    borderStyle: 'marksheet_crisp',
    titleStyle: 'black_pill',
    primaryColor: '#0f172a',
    layoutLocked: true,
    serialPrefix: 'MARK',
  },
  {
    id: 'promo_testimonial_gold',
    category: 'promotion',
    defaultDocType: 'testimonial',
    orientation: 'landscape',
    nameBn: 'প্রশংসা পত্র / শ্রেণি উত্তীর্ণের সনদ (গোল্ড ফ্রেম)',
    nameEn: 'Testimonial / Promotion Certificate (Gold Frame)',
    descriptionBn: 'সোনালি-অলিভ ডাবল বর্ডার, মিনি গ্রেড ছক ও রয়্যাল ব্লু শিরোনাম বক্স।',
    descriptionEn: 'Gold/olive double frame, mini grade table, royal-blue badge title.',
    borderStyle: 'gold_double',
    titleStyle: 'royal_blue_box',
    primaryColor: '#1e40af',
    layoutLocked: true,
    serialPrefix: 'PROM',
  },
  {
    id: 'transfer_cert_gold',
    category: 'transfer',
    defaultDocType: 'transfer_certificate',
    orientation: 'landscape',
    nameBn: 'ছাড়পত্র / Transfer Certificate (গোল্ড ফ্রেম)',
    nameEn: 'Transfer Certificate / TC (Gold Frame)',
    descriptionBn: 'সোনালি-অলিভ ডাবল বর্ডার, রয়্যাল ব্লু ছাড়পত্র ব্যাজ ও ঐচ্ছিক টিসি তথ্য।',
    descriptionEn: 'Gold/olive double frame, royal-blue badge & optional clearance/TC details.',
    borderStyle: 'gold_double',
    titleStyle: 'royal_blue_box',
    primaryColor: '#1e40af',
    layoutLocked: true,
    serialPrefix: 'TC',
  },
];

export const CERTIFICATE_VARIATION_TEMPLATES = REFERENCE_DOCUMENT_TEMPLATES.filter(
  (t) => t.category === 'certificate'
);

export function getReferenceTemplateMeta(templateId: ReferenceTemplateId): ReferenceTemplateMeta {
  return (
    REFERENCE_DOCUMENT_TEMPLATES.find((t) => t.id === templateId) ??
    REFERENCE_DOCUMENT_TEMPLATES[0]
  );
}

export function getTemplatesForCategory(
  category: ReferenceDocumentCategory
): ReferenceTemplateMeta[] {
  return REFERENCE_DOCUMENT_TEMPLATES.filter((t) => t.category === category);
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnDigits(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function toEnDigits(value: string): string {
  return value.replace(/[০-৯]/g, (ch) => {
    const idx = BN_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

const BN_DAY_ORDINALS: Record<number, string> = {
  1: 'পহেলা',
  2: 'দোসরা',
  3: 'তেসরা',
  4: 'চৌঠা',
  5: 'পাঁচই',
  6: 'ছয়ই',
  7: 'সাতই',
  8: 'আটই',
  9: 'নয়ই',
  10: 'দশই',
  11: 'এগারোই',
  12: 'বারোই',
  13: 'তেরোই',
  14: 'চৌদ্দই',
  15: 'পনেরোই',
  16: 'ষোলোই',
  17: 'সতেরোই',
  18: 'আঠারোই',
  19: 'উনিশে',
  20: 'বিশে',
  21: 'একুশে',
  22: 'বাইশে',
  23: 'তেইশে',
  24: 'চব্বিশে',
  25: 'পঁচিশে',
  26: 'ছাব্বিশে',
  27: 'সাতাশে',
  28: 'আটাশে',
  29: 'উনত্রিশে',
  30: 'ত্রিশে',
  31: 'একত্রিশে',
};

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const BN_NUMBERS_0_99: string[] = [
  'শূন্য', 'এক', 'দুই', 'তিন', 'চার', 'পাঁচ', 'ছয়', 'সাত', 'আট', 'নয়',
  'দশ', 'এগারো', 'বারো', 'তেরো', 'চৌদ্দ', 'পনেরো', 'ষোলো', 'সতেরো', 'আঠারো', 'উনিশ',
  'বিশ', 'একুশ', 'বাইশ', 'তেইশ', 'চব্বিশ', 'পঁচিশ', 'ছাব্বিশ', 'সাতাশ', 'আটাশ', 'উনত্রিশ',
  'ত্রিশ', 'একত্রিশ', 'বত্রিশ', 'তেত্রিশ', 'চৌত্রিশ', 'পঁয়ত্রিশ', 'ছত্রিশ', 'সাঁইত্রিশ', 'আটত্রিশ', 'উনচল্লিশ',
  'চল্লিশ', 'একচল্লিশ', 'বিয়াল্লিশ', 'তেতাল্লিশ', 'চুয়াল্লিশ', 'পঁয়তাল্লিশ', 'ছেচল্লিশ', 'সাতচল্লিশ', 'আটচল্লিশ', 'উনপঞ্চাশ',
  'পঞ্চাশ', 'একান্ন', 'বায়ান্ন', 'তিপ্পান্ন', 'চুয়ান্ন', 'পঞ্চান্ন', 'ছাপ্পান্ন', 'সাতান্ন', 'আটান্ন', 'উনষাট',
  'ষাট', 'একষট্টি', 'বাষট্টি', 'তেষট্টি', 'চৌষট্টি', 'পঁয়ষট্টি', 'ছেষট্টি', 'সাতষট্টি', 'আটষট্টি', 'উনসত্তর',
  'সত্তর', 'একাত্তর', 'বাহাত্তর', 'তিয়াত্তর', 'চুয়াত্তর', 'পঁচাত্তর', 'ছিয়াত্তর', 'সাতাত্তর', 'আটাত্তর', 'উনআশি',
  'আশি', 'একাশি', 'বিরাশি', 'তিরাশি', 'চুরাশি', 'পঁচাশি', 'ছিয়াশি', 'সাতাশি', 'আটাশি', 'উননব্বই',
  'নব্বই', 'একানব্বই', 'বিরানব্বই', 'তিরানব্বই', 'চুরানব্বই', 'পঁচানব্বই', 'ছিয়ানব্বই', 'সাতানব্বই', 'আটানব্বই', 'নিরানব্বই',
];

function yearToBanglaWords(year: number): string {
  if (!Number.isFinite(year) || year < 1900 || year > 2199) return toBnDigits(year);
  if (year >= 2000 && year < 2100) {
    const rem = year - 2000;
    return rem === 0 ? 'দুই হাজার' : `দুই হাজার ${BN_NUMBERS_0_99[rem]}`;
  }
  if (year >= 2100) {
    const rem = year - 2100;
    return rem === 0 ? 'দুই হাজার একশত' : `দুই হাজার একশত ${BN_NUMBERS_0_99[rem]}`;
  }
  const rem = year - 1900;
  return rem === 0 ? 'উনিশ শত' : `উনিশ শত ${BN_NUMBERS_0_99[rem]}`;
}

export function dateToBanglaWords(isoOrDmyDate: string | undefined | null): string {
  if (!isoOrDmyDate?.trim()) return '';
  const clean = toEnDigits(isoOrDmyDate.trim());
  let y = 0;
  let m = 0;
  let d = 0;
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dmyMatch = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]);
    m = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
  } else {
    return '';
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';
  const dayWord = BN_DAY_ORDINALS[d] ?? BN_NUMBERS_0_99[d] ?? String(d);
  return `${dayWord} ${BN_MONTHS[m - 1]} ${yearToBanglaWords(y)}`;
}

export function formatIsoToBnDate(isoDate: string | undefined | null): string {
  if (!isoDate?.trim()) return '';
  const clean = toEnDigits(isoDate.trim());
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${toBnDigits(Number(d))}/${toBnDigits(Number(m))}/${toBnDigits(y)}`;
  }
  return toBnDigits(clean);
}

export function getDatePartsBn(isoDate: string | undefined | null): { dd: string; mm: string; yyyy: string } {
  const clean = toEnDigits((isoDate ?? new Date().toISOString().slice(0, 10)).trim());
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    return {
      dd: toBnDigits(isoMatch[3].padStart(2, '0')),
      mm: toBnDigits(isoMatch[2].padStart(2, '0')),
      yyyy: toBnDigits(isoMatch[1]),
    };
  }
  const now = new Date();
  return {
    dd: toBnDigits(String(now.getDate()).padStart(2, '0')),
    mm: toBnDigits(String(now.getMonth() + 1).padStart(2, '0')),
    yyyy: toBnDigits(String(now.getFullYear())),
  };
}

export function createDefaultSchoolDocumentSettings(
  school: SchoolRecord,
  updatedBy = 'School Admin'
): SchoolDocumentSettings {
  return {
    schoolId: school.id,
    schoolNameBn: school.nameBn,
    schoolNameEn: school.nameEn,
    villageBn: school.village || '',
    postOfficeBn: school.union || '',
    upazilaBn: school.upazila || '',
    districtBn: school.district || '',
    fullAddressBn: school.fullAddress || '',
    establishedYear: school.establishedYear || '',
    emisCode: school.eiin || '',
    ipemisCode: school.code || '',
    eiinCode: school.eiin || '',
    contactMobile: school.mobile || school.headTeacherMobile || '',
    headerLine1Bn: 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার',
    headerLine2Bn: 'প্রাথমিক ও গণশিক্ষা মন্ত্রণালয়',
    headerLine3Bn: 'প্রাথমিক শিক্ষা অধিদপ্তর',
    headTeacherName: school.headTeacher || '',
    headTeacherTitleBn: 'প্রধান শিক্ষক',
    classTeacherLabelBn: 'শ্রেণি শিক্ষক',
    guardianLabelBn: 'অভিভাবকের স্বাক্ষর',
    logoUrl: school.logoUrl || '',
    authorizedEmblemUrl: '',
    headTeacherSignatureUrl: '',
    classTeacherSignatureUrl: '',
    officialSealUrl: '',
    defaultCertificateTemplate: 'cert_v1_green_pill',
    defaultPromotionTitle: 'প্রশংসা পত্র',
    languageMode: 'bn',
    fontFamily: 'noto_sans_bengali',
    showWatermark: true,
    showQrCode: true,
    showGradeTable: true,
    showAuthorizedEmblemSlot: true,
    showOfficialSealSlot: true,
    showBirthDateInWords: true,
    showOptionalTcFields: true,
    showContactInFooter: true,
    layoutLocked: true,
    updatedAt: new Date().toISOString(),
    updatedBy,
  };
}

export function buildGradingLegendFromRules(
  gradingRules?: GradingRuleItem[]
): DocumentGradeLegendItem[] {
  const source = gradingRules && gradingRules.length > 0 ? gradingRules : DEFAULT_NCTB_GRADING_RULES;
  return [...source]
    .sort((a, b) => b.minPercent - a.minPercent)
    .map((rule) => ({
      rangeLabelBn: `${toBnDigits(rule.minPercent)}%-${toBnDigits(rule.maxPercent)}%`,
      rangeLabelEn: `${rule.minPercent}%-${rule.maxPercent}%`,
      gradeLabel: rule.letterGrade,
      remarkBn: rule.remarkBn || '',
      remarkEn: rule.remarkEn || '',
      minPercent: rule.minPercent,
      maxPercent: rule.maxPercent,
    }));
}

export function formatDocumentSerialNumber(
  schoolCode: string,
  academicYear: string | number,
  docTypeCode: string,
  sequenceNumber: number
): string {
  const cleanSchool = (schoolCode || 'SCH')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 12) || 'SCH';
  const cleanYear = toEnDigits(String(academicYear || new Date().getFullYear()))
    .replace(/\D/g, '')
    .slice(0, 4) || String(new Date().getFullYear());
  const cleanType = (docTypeCode || 'DOC')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'DOC';
  const seq = String(Math.max(1, Math.trunc(sequenceNumber))).padStart(4, '0');
  return `${cleanSchool}-${cleanYear}-${cleanType}-${seq}`;
}

export function getNextSequenceForSchoolDocs(
  existingDocs: OfficialDocumentRecord[],
  schoolId: string,
  docTypePrefix: string,
  academicYear: string | number
): number {
  const cleanYear = toEnDigits(String(academicYear || new Date().getFullYear())).replace(/\D/g, '').slice(0, 4);
  const pattern = new RegExp(`-${cleanYear}-${docTypePrefix.toUpperCase()}-(\\d+)`);
  let maxSeq = 0;
  for (const doc of existingDocs) {
    if (doc.schoolId !== schoolId) continue;
    const match = doc.documentNumber.match(pattern);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  return maxSeq + 1;
}

export function getDefaultPersonalQualities(): MarksheetPersonalQualityRow[] {
  return [
    {
      key: 'activeness',
      labelBn: 'সক্রিয়তা',
      descriptionBn:
        'শিক্ষকের নির্দেশনা মত পাঠ্যপুস্তক এর কাজ ওয়ার্কশিট সম্পন্ন করা; বাড়ির কাজ সময়মত সম্পন্ন করা; জোড়ায়/দলগত কার্যক্রমে সক্রিয় অংশগ্রহণ করা; প্রয়োজনীয় অংশ নেওয়া ইত্যাদি',
      term1: '',
      term2: '',
      term3: '',
    },
    {
      key: 'discipline',
      labelBn: 'শৃঙ্খলা',
      descriptionBn: 'বিদ্যালয়ে নিয়মিত উপস্থিত থাকা; বিদ্যালয়ের সকল নিয়ম-শৃঙ্খলা মেনে চলা; পরিষ্কার পরিচ্ছন্ন থাকা',
      term1: '',
      term2: '',
      term3: '',
    },
    {
      key: 'conduct',
      labelBn: 'আচরণ',
      descriptionBn:
        'শিক্ষক/বড়দের সম্মান করা; ছোটদের স্নেহ করা; অন্যের প্রতি সহানুভূতিশীল হওয়া; সহযোগিতা করা; ভুল হলে স্বীকার করা; অন্যকে কষ্ট না দেওয়া, মিলেমিশে থাকা ইত্যাদি',
      term1: '',
      term2: '',
      term3: '',
    },
  ];
}

function classifyExamTerm(exam: ExamRecord): 1 | 2 | 3 {
  const text = `${exam.titleBn ?? ''} ${exam.titleEn ?? ''} ${exam.examCategory ?? ''}`.toLowerCase();
  if (
    text.includes('১ম') ||
    text.includes('প্রথম') ||
    text.includes('1st') ||
    text.includes('first') ||
    text.includes('half') ||
    text.includes('অর্ধবার্ষিক')
  ) {
    return 1;
  }
  if (
    text.includes('২য়') ||
    text.includes('দ্বিতীয়') ||
    text.includes('2nd') ||
    text.includes('second') ||
    text.includes('mid')
  ) {
    return 2;
  }
  if (
    text.includes('৩য়') ||
    text.includes('তৃতীয়') ||
    text.includes('3rd') ||
    text.includes('third') ||
    text.includes('final') ||
    text.includes('annual') ||
    text.includes('বার্ষিক')
  ) {
    return 3;
  }
  return 1;
}

function toBnOrdinalRank(rank: number): string {
  const special: Record<number, string> = {
    1: '১ম',
    2: '২য়',
    3: '৩য়',
    4: '৪র্থ',
    5: '৫ম',
    6: '৬ষ্ঠ',
    7: '৭ম',
    8: '৮ম',
    9: '৯ম',
    10: '১০ম',
  };
  return special[rank] ?? `${toBnDigits(rank)}তম`;
}

function getEntryContinuousAndSummative(entry: ExamMarkEntry): {
  continuous: number;
  summative: number;
  total: number;
} {
  const continuous = Number.isFinite(entry.continuous) ? Number(entry.continuous) : 0;
  const summative =
    (Number.isFinite(entry.written) ? Number(entry.written) : 0) +
    (Number.isFinite(entry.mcq) ? Number(entry.mcq) : 0) +
    (Number.isFinite(entry.oral) ? Number(entry.oral) : 0);
  const total = entry.absent ? 0 : computeEntryTotalMarks(entry);
  return { continuous, summative, total };
}

/**
 * Computes real 3-term marksheet data strictly from existing PSMS exam records
 * and school grading rules. NEVER fabricates marks or grades.
 */
export function computeThreeTermMarksheetData(params: {
  student: StudentRecord;
  schoolStudents: StudentRecord[];
  exams: ExamRecord[];
  schoolId: string;
  gradingRules?: GradingRuleItem[];
  academicYear?: string;
  examTitleOverride?: string;
  personalQualities?: MarksheetPersonalQualityRow[];
  teacherComments?: MarksheetTeacherComments;
}): MarksheetSnapshotData {
  const { student, schoolStudents, exams, schoolId, gradingRules } = params;
  const activeRules =
    gradingRules && gradingRules.length > 0 ? gradingRules : DEFAULT_NCTB_GRADING_RULES;
  const gradeLegend = buildGradingLegendFromRules(activeRules);

  const relevantExams = exams.filter(
    (e) =>
      (!e.schoolId || e.schoolId === schoolId) &&
      (!e.className || e.className === student.className)
  );

  const subjectMap = new Map<
    string,
    {
      subjectBn: string;
      subjectEn: string;
      fullMarks: number;
      term1: { continuous: number | null; summative: number | null; total: number | null; absent?: boolean };
      term2: { continuous: number | null; summative: number | null; total: number | null; absent?: boolean };
      term3: { continuous: number | null; summative: number | null; total: number | null; absent?: boolean };
    }
  >();

  let hasRealMarks = false;
  let termCountWithData = new Set<1 | 2 | 3>();
  let totalMaxPossible = 0;

  for (const exam of relevantExams) {
    const term = classifyExamTerm(exam);
    const termKey = term === 1 ? 'term1' : term === 2 ? 'term2' : 'term3';
    for (const entry of exam.entries ?? []) {
      if (entry.studentId !== student.id) continue;
      hasRealMarks = true;
      termCountWithData.add(term);
      const key = (entry.subjectEn || entry.subjectBn || 'subject').trim().toLowerCase();
      const existing = subjectMap.get(key) ?? {
        subjectBn: entry.subjectBn || entry.subjectEn,
        subjectEn: entry.subjectEn || entry.subjectBn,
        fullMarks: Number(entry.fullMarks || exam.fullMarks || 100),
        term1: { continuous: null, summative: null, total: null },
        term2: { continuous: null, summative: null, total: null },
        term3: { continuous: null, summative: null, total: null },
      };
      const parts = getEntryContinuousAndSummative(entry);
      existing[termKey] = {
        continuous: entry.absent ? 0 : parts.continuous,
        summative: entry.absent ? 0 : parts.summative,
        total: entry.absent ? 0 : parts.total,
        absent: Boolean(entry.absent),
      };
      if (entry.fullMarks && entry.fullMarks > existing.fullMarks) {
        existing.fullMarks = Number(entry.fullMarks);
      }
      subjectMap.set(key, existing);
    }
  }

  const subjects: MarksheetSubjectRow[] = Array.from(subjectMap.values());

  let term1Continuous = 0;
  let term1Summative = 0;
  let term1Total = 0;
  let term2Continuous = 0;
  let term2Summative = 0;
  let term2Total = 0;
  let term3Continuous = 0;
  let term3Summative = 0;
  let term3Total = 0;
  let grandTotal = 0;

  for (const row of subjects) {
    if (row.term1.total !== null) {
      term1Continuous += row.term1.continuous ?? 0;
      term1Summative += row.term1.summative ?? 0;
      term1Total += row.term1.total;
      totalMaxPossible += row.fullMarks;
    }
    if (row.term2.total !== null) {
      term2Continuous += row.term2.continuous ?? 0;
      term2Summative += row.term2.summative ?? 0;
      term2Total += row.term2.total;
      totalMaxPossible += row.fullMarks;
    }
    if (row.term3.total !== null) {
      term3Continuous += row.term3.continuous ?? 0;
      term3Summative += row.term3.summative ?? 0;
      term3Total += row.term3.total;
      totalMaxPossible += row.fullMarks;
    }
    grandTotal += (row.term1.total ?? 0) + (row.term2.total ?? 0) + (row.term3.total ?? 0);
  }

  const divisor = Math.max(1, termCountWithData.size);
  const average = hasRealMarks ? Math.round((grandTotal / divisor) * 10) / 10 : 0;
  const percentage =
    hasRealMarks && totalMaxPossible > 0
      ? Math.min(100, Math.round((grandTotal / totalMaxPossible) * 1000) / 10)
      : 0;

  const computedGrade = hasRealMarks
    ? calculateCustomGradeAndGPA(percentage, 100, 33, activeRules)
    : null;
  const matchedRule = computedGrade
    ? activeRules.find((r) => r.letterGrade === computedGrade.letterGrade)
    : undefined;
  const evalGrade = computedGrade
    ? {
        grade: computedGrade.letterGrade,
        gpa: computedGrade.gpa,
        remarkBn: matchedRule?.remarkBn || (computedGrade.passed ? 'উত্তীর্ণ' : 'সহায়তা প্রয়োজন'),
        remarkEn: matchedRule?.remarkEn || (computedGrade.passed ? 'Passed' : 'Needs Support'),
      }
    : { grade: '—', gpa: 0, remarkBn: 'ফলাফল যুক্ত করা হয়নি', remarkEn: 'No marks entered' };

  // Compute class merit rank strictly from real exam entries
  let meritRankLabelBn = '—';
  if (hasRealMarks) {
    const classPeers = schoolStudents.filter(
      (s) => s.schoolId === schoolId && s.className === student.className
    );
    const peerTotals = classPeers
      .map((peer) => {
        let sum = 0;
        let seen = false;
        for (const exam of relevantExams) {
          for (const entry of exam.entries ?? []) {
            if (entry.studentId === peer.id) {
              seen = true;
              sum += entry.absent ? 0 : computeEntryTotalMarks(entry);
            }
          }
        }
        return { studentId: peer.id, sum, seen };
      })
      .filter((p) => p.seen)
      .sort((a, b) => b.sum - a.sum);

    let currentRank = 0;
    let prevSum: number | null = null;
    for (let i = 0; i < peerTotals.length; i += 1) {
      if (prevSum === null || peerTotals[i].sum < prevSum) {
        currentRank = i + 1;
        prevSum = peerTotals[i].sum;
      }
      if (peerTotals[i].studentId === student.id) {
        meritRankLabelBn = toBnOrdinalRank(currentRank);
        break;
      }
    }
  }

  return {
    studentName: student.nameBn || student.nameEn,
    className: student.className,
    roll: toBnDigits(student.roll),
    section: student.section || 'প্রযোজ্য নয়',
    academicYear: toBnDigits(params.academicYear || student.academicYear || new Date().getFullYear()),
    examTitleBn:
      params.examTitleOverride ||
      relevantExams[0]?.titleBn ||
      'বার্ষিক মূল্যায়ন',
    hasRealMarks,
    subjects,
    termTotals: {
      term1Continuous,
      term1Summative,
      term1Total,
      term2Continuous,
      term2Summative,
      term2Total,
      term3Continuous,
      term3Summative,
      term3Total,
      grandMaxPossible: totalMaxPossible,
      grandTotal,
      average,
      percentage,
      finalGrade: evalGrade.grade,
      finalGradeRemarkBn: evalGrade.remarkBn,
      meritRankLabelBn,
    },
    gradeLegend,
    personalQualities: params.personalQualities ?? getDefaultPersonalQualities(),
    teacherComments: params.teacherComments ?? { term1: '', term2: '', term3: '' },
  };
}

export function buildImmutableDocumentSnapshot(params: {
  templateId: ReferenceTemplateId;
  school: SchoolRecord;
  student: StudentRecord;
  settings: SchoolDocumentSettings;
  serialNumber: string;
  issueDateIso: string;
  actorName: string;
  actorRole: Role;
  exams?: ExamRecord[];
  schoolStudents?: StudentRecord[];
  gradingRules?: GradingRuleItem[];
  overrides?: DocumentFieldOverrides;
  status?: OfficialDocumentRecord['status'];
  version?: number;
  baseVerifyUrl?: string;
}): ImmutableDocumentSnapshot {
  const meta = getReferenceTemplateMeta(params.templateId);
  const { school, student, settings, overrides } = params;
  const issueDateIso = params.issueDateIso || new Date().toISOString().slice(0, 10);
  const academicYearRaw =
    overrides?.academicYear || student.academicYear || school.academicYear || String(new Date().getFullYear());

  const gradeLegend = buildGradingLegendFromRules(params.gradingRules);

  let marksheet: MarksheetSnapshotData | undefined;
  let computedGradeLabel = overrides?.gradeLabel || '';
  let computedGradeRemark = overrides?.gradeRemarkBn || '';
  let examNameBn = overrides?.examNameBn || '';

  if (
    meta.category === 'marksheet' ||
    meta.category === 'certificate' ||
    meta.category === 'promotion'
  ) {
    const ms = computeThreeTermMarksheetData({
      student,
      schoolStudents: params.schoolStudents ?? [student],
      exams: params.exams ?? [],
      schoolId: school.id,
      gradingRules: params.gradingRules,
      academicYear: academicYearRaw,
      examTitleOverride: overrides?.examNameBn,
      personalQualities: overrides?.personalQualities,
      teacherComments: overrides?.teacherComments,
    });
    if (meta.category === 'marksheet') {
      marksheet = ms;
    }
    if (!computedGradeLabel && ms.hasRealMarks) {
      computedGradeLabel = ms.termTotals.finalGrade;
    }
    if (!computedGradeRemark && ms.hasRealMarks) {
      computedGradeRemark = ms.termTotals.finalGradeRemarkBn;
    }
    if (!examNameBn && ms.hasRealMarks) {
      examNameBn = ms.examTitleBn;
    }
  }

  const dobIso = overrides?.dob || student.dob || '';
  const dobBnDigits = formatIsoToBnDate(dobIso);
  const dobBnWords = dateToBanglaWords(dobIso);

  const originPrefix = (params.baseVerifyUrl ?? '').replace(/\/$/, '');
  const qrVerifyUrl = `${originPrefix}/?verifyDoc=${encodeURIComponent(params.serialNumber)}`;

  const docTitleBn =
    overrides?.customCertificateTitle?.trim() ||
    (meta.category === 'promotion'
      ? settings.defaultPromotionTitle || 'প্রশংসা পত্র'
      : meta.category === 'transfer'
        ? 'ছাড়পত্র'
        : meta.category === 'marksheet'
          ? 'Mark Sheet'
          : meta.category === 'preprimary'
            ? 'প্রাক-প্রাথমিক (৫+ বয়সি) সমাপ্তি প্রত্যয়নপত্র'
            : 'প্রত্যয়নপত্র');

  const villageBn = overrides?.villageBn ?? settings.villageBn ?? school.village ?? '';
  const postOfficeBn = overrides?.postOfficeBn ?? settings.postOfficeBn ?? school.union ?? '';
  const upazilaBn = overrides?.upazilaBn ?? settings.upazilaBn ?? school.upazila ?? '';
  const districtBn = overrides?.districtBn ?? settings.districtBn ?? school.district ?? '';

  return {
    templateId: params.templateId,
    category: meta.category,
    docTitleBn,
    docTitleEn: meta.nameEn,
    orientation: meta.orientation,
    serialNumber: params.serialNumber,
    qrVerifyCode: params.serialNumber,
    qrVerifyUrl,
    issueDateIso,
    issueDateBn: formatIsoToBnDate(issueDateIso),
    academicYear: toBnDigits(academicYearRaw),
    languageMode: settings.languageMode,
    fontFamily: settings.fontFamily,
    showWatermark: settings.showWatermark,
    showQrCode: settings.showQrCode,
    showGradeTable: settings.showGradeTable,
    showAuthorizedEmblemSlot: settings.showAuthorizedEmblemSlot,
    showOfficialSealSlot: settings.showOfficialSealSlot,
    showBirthDateInWords: settings.showBirthDateInWords,
    showOptionalTcFields: settings.showOptionalTcFields,
    showContactInFooter: settings.showContactInFooter,
    school: {
      schoolId: school.id,
      schoolCode: school.code || '',
      schoolNameBn: settings.schoolNameBn || school.nameBn,
      schoolNameEn: settings.schoolNameEn || school.nameEn,
      villageBn: settings.villageBn || school.village || '',
      postOfficeBn: settings.postOfficeBn || school.union || '',
      upazilaBn: settings.upazilaBn || school.upazila || '',
      districtBn: settings.districtBn || school.district || '',
      fullAddressBn: settings.fullAddressBn || school.fullAddress || '',
      establishedYear: settings.establishedYear || school.establishedYear || '',
      emisCode: settings.emisCode || school.eiin || '',
      ipemisCode: settings.ipemisCode || school.code || '',
      eiinCode: settings.eiinCode || school.eiin || '',
      contactMobile: settings.contactMobile || school.mobile || school.headTeacherMobile || '',
      headerLine1Bn: settings.headerLine1Bn ?? 'গণপ্রজাতন্ত্রী বাংলাদেশ সরকার',
      headerLine2Bn: settings.headerLine2Bn ?? 'প্রাথমিক ও গণশিক্ষা মন্ত্রণালয়',
      headerLine3Bn: settings.headerLine3Bn ?? 'প্রাথমিক শিক্ষা অধিদপ্তর',
      headTeacherName: settings.headTeacherName || school.headTeacher || '',
      headTeacherTitleBn: settings.headTeacherTitleBn || 'প্রধান শিক্ষক',
      classTeacherName: overrides?.classTeacherName || '',
      classTeacherLabelBn: settings.classTeacherLabelBn || 'শ্রেণি শিক্ষক',
      guardianLabelBn: settings.guardianLabelBn || 'অভিভাবকের স্বাক্ষর',
      logoUrl: settings.logoUrl || school.logoUrl || '',
      authorizedEmblemUrl: settings.authorizedEmblemUrl || '',
      headTeacherSignatureUrl: settings.headTeacherSignatureUrl || '',
      classTeacherSignatureUrl: settings.classTeacherSignatureUrl || '',
      officialSealUrl: settings.officialSealUrl || '',
    },
    student: {
      studentId: student.id,
      permanentId: student.permanentId,
      nameBn: student.nameBn,
      nameEn: student.nameEn,
      fatherName: overrides?.fatherName ?? student.fatherName ?? '',
      motherName: overrides?.motherName ?? student.motherName ?? '',
      guardianName: overrides?.guardianName ?? student.fatherName ?? student.motherName ?? '',
      className: student.className,
      section: student.section || 'প্রযোজ্য নয়',
      roll: toBnDigits(student.roll),
      academicYear: toBnDigits(academicYearRaw),
      dobIso,
      dobBnDigits,
      dobBnWords,
      villageBn,
      postOfficeBn,
      upazilaBn,
      districtBn,
    },
    examNameBn: examNameBn || 'বার্ষিক মূল্যায়ন',
    gradeLabel: computedGradeLabel,
    gradeRemarkBn: computedGradeRemark,
    promotedToClass: overrides?.promotedToClass || '',
    closingWishBn: overrides?.closingWishBn || 'আমি তার সর্বাঙ্গীন মঙ্গল ও সাফল্য কামনা করি।',
    gradeLegend,
    tcOptional: meta.category === 'transfer' ? overrides?.tcOptional : undefined,
    marksheet,
    version: params.version ?? 1,
    issuedAtIso: new Date().toISOString(),
    issuedBy: params.actorName,
    issuedByRole: params.actorRole,
    status: params.status ?? 'Issued',
  };
}

let _docIdSeq = 0;

export function createOfficialRecordFromSnapshot(
  snapshot: ImmutableDocumentSnapshot,
  actorName: string
): OfficialDocumentRecord {
  const meta = getReferenceTemplateMeta(snapshot.templateId);
  const nowIso = new Date().toISOString();
  _docIdSeq += 1;
  const safeId = `doc-${Date.now()}-${_docIdSeq}-${Math.floor(Math.random() * 900 + 100)}`;
  const bodySummary =
    snapshot.category === 'marksheet'
      ? `${snapshot.student.nameBn} (${snapshot.student.className}, রোল: ${snapshot.student.roll}) — ৩ প্রান্তিক মার্কশিট`
      : snapshot.category === 'transfer'
        ? `এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, ${snapshot.student.nameBn}, পিতা: ${snapshot.student.fatherName}, মাতা: ${snapshot.student.motherName}, শ্রেণি: ${snapshot.student.className}, রোল: ${snapshot.student.roll}। ${snapshot.tcOptional?.leavingReason || 'অভিভাবকের আবেদন অনুযায়ী'} এর কারণে তাকে ছাড়পত্র প্রদান করা হলো।`
        : `${snapshot.student.nameBn}, পিতা: ${snapshot.student.fatherName}, মাতা: ${snapshot.student.motherName}, শ্রেণি: ${snapshot.student.className}, রোল: ${snapshot.student.roll}, শিক্ষাবর্ষ: ${snapshot.academicYear}।`;

  return {
    id: safeId,
    documentNumber: snapshot.serialNumber,
    qrVerifyCode: snapshot.qrVerifyCode,
    category: 'student',
    docType: meta.defaultDocType,
    docTitleBn: snapshot.docTitleBn,
    docTitleEn: snapshot.docTitleEn,
    mode: 'template',
    status: snapshot.status,
    schoolId: snapshot.school.schoolId,
    schoolNameBn: snapshot.school.schoolNameBn,
    targetEntityId: snapshot.student.studentId,
    targetPermanentId: snapshot.student.permanentId,
    targetNameBn: snapshot.student.nameBn,
    targetNameEn: snapshot.student.nameEn,
    targetMetaSummary: `${snapshot.student.className} · ${snapshot.student.section} · Roll #${toEnDigits(snapshot.student.roll)}`,
    renderedBody: bodySummary,
    lockedSystemSnapshot: {
      student_name: snapshot.student.nameBn,
      student_id: snapshot.student.permanentId,
      school_name: snapshot.school.schoolNameBn,
      document_number: snapshot.serialNumber,
      template_id: snapshot.templateId,
      issue_date: snapshot.issueDateIso,
      __ref_snapshot_json: JSON.stringify(snapshot),
    },
    issueDate: snapshot.issueDateIso,
    issuedBy: actorName,
    approvedBy: snapshot.status === 'Issued' || snapshot.status === 'Approved' ? actorName : undefined,
    reissueCount: snapshot.version > 1 ? snapshot.version - 1 : 0,
    auditHistory: [
      {
        id: `da-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        timestamp: nowIso.slice(0, 16).replace('T', ' '),
        actorName,
        action: snapshot.status === 'Issued' ? 'Issued' : snapshot.status,
        status: snapshot.status,
        note: `${snapshot.docTitleBn} (${snapshot.serialNumber}) তৈরি ও সংরক্ষণ করা হয়েছে।`,
      },
    ],
  };
}

export function extractReferenceSnapshot(
  doc: OfficialDocumentRecord
): ImmutableDocumentSnapshot | null {
  const raw = doc.lockedSystemSnapshot?.__ref_snapshot_json;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ImmutableDocumentSnapshot;
    if (!parsed || !parsed.templateId || !parsed.school || !parsed.student) return null;
    // Always sync live lifecycle status and cancellation reason into displayed state
    return {
      ...parsed,
      status: doc.status,
      cancelReason: doc.cancelReason,
    };
  } catch {
    return null;
  }
}

export function buildBulkDocumentBatch(params: {
  templateId: ReferenceTemplateId;
  school: SchoolRecord;
  students: StudentRecord[];
  schoolStudents?: StudentRecord[];
  existingDocs: OfficialDocumentRecord[];
  settings: SchoolDocumentSettings;
  issueDateIso: string;
  actorName: string;
  actorRole: Role;
  exams?: ExamRecord[];
  gradingRules?: GradingRuleItem[];
  overrides?: DocumentFieldOverrides;
  status?: OfficialDocumentRecord['status'];
  baseVerifyUrl?: string;
}): OfficialDocumentRecord[] {
  const meta = getReferenceTemplateMeta(params.templateId);
  const academicYear =
    params.overrides?.academicYear || params.school.academicYear || String(new Date().getFullYear());
  let nextSeq = getNextSequenceForSchoolDocs(
    params.existingDocs,
    params.school.id,
    meta.serialPrefix,
    academicYear
  );

  const created: OfficialDocumentRecord[] = [];
  const usedSerials = new Set(params.existingDocs.map((d) => d.documentNumber));
  const peerPool =
    params.schoolStudents && params.schoolStudents.length > 0
      ? params.schoolStudents
      : params.students;

  for (const student of params.students) {
    if (student.schoolId !== params.school.id) continue;
    let serial = formatDocumentSerialNumber(
      params.school.code || 'SCH',
      academicYear,
      meta.serialPrefix,
      nextSeq
    );
    while (usedSerials.has(serial)) {
      nextSeq += 1;
      serial = formatDocumentSerialNumber(
        params.school.code || 'SCH',
        academicYear,
        meta.serialPrefix,
        nextSeq
      );
    }
    usedSerials.add(serial);
    nextSeq += 1;

    const snap = buildImmutableDocumentSnapshot({
      templateId: params.templateId,
      school: params.school,
      student,
      settings: params.settings,
      serialNumber: serial,
      issueDateIso: params.issueDateIso,
      actorName: params.actorName,
      actorRole: params.actorRole,
      exams: params.exams,
      schoolStudents: peerPool,
      gradingRules: params.gradingRules,
      overrides: params.overrides,
      status: params.status ?? 'Issued',
      baseVerifyUrl: params.baseVerifyUrl,
    });
    created.push(createOfficialRecordFromSnapshot(snap, params.actorName));
  }

  return created;
}

export type DocumentPermissionAction =
  | 'view_school_docs'
  | 'issue_doc'
  | 'cancel_doc'
  | 'edit_template_settings'
  | 'submit_parent_application'
  | 'review_application'
  | 'download_own_child_doc';

/**
 * Strict 3-Role RBAC + multi-school isolation guard.
 * Note: NO Student login exists in PSMS. Parents can only read/download linked children's
 * issued documents and submit applications.
 */
export function validateDocumentPermission(params: {
  role: Role;
  action: DocumentPermissionAction;
  actorSchoolId?: string;
  targetSchoolId: string;
  linkedChildIds?: string[];
  targetStudentId?: string;
}): boolean {
  const { role, action, actorSchoolId, targetSchoolId, linkedChildIds, targetStudentId } = params;

  if (role === 'central_admin') {
    return action !== 'submit_parent_application';
  }

  if (role === 'school_admin') {
    if (!actorSchoolId || actorSchoolId !== targetSchoolId) return false;
    return action !== 'submit_parent_application';
  }

  if (role === 'teacher') {
    if (!actorSchoolId || actorSchoolId !== targetSchoolId) return false;
    return action === 'view_school_docs' || action === 'review_application';
  }

  if (role === 'guardian') {
    if (action === 'submit_parent_application' || action === 'download_own_child_doc') {
      if (!targetStudentId || !linkedChildIds) return false;
      return linkedChildIds.includes(targetStudentId);
    }
    return false;
  }

  return false;
}

/**
 * Public QR Verification sanitizer:
 * Strips ALL sensitive PII (phone, address, birth reg no, parent details, marks).
 * Shows ONLY serial no., school, student name, doc type, issue date, and status.
 */
export function buildPublicDocVerificationSummary(
  doc: OfficialDocumentRecord | null | undefined
): PublicDocVerificationSummary {
  if (!doc || doc.status === 'Draft' || doc.status === 'Pending Approval') {
    return { found: false, valid: false, status: 'Not Found' };
  }
  const cancelled = doc.status === 'Cancelled' || doc.status === 'Rejected';
  const reissued = doc.status === 'Reissued';
  return {
    found: true,
    valid: !cancelled && !reissued,
    status: cancelled ? 'Cancelled' : reissued ? 'Reissued' : 'Valid',
    documentNumber: doc.documentNumber,
    docTitleBn: doc.docTitleBn,
    docTitleEn: doc.docTitleEn,
    schoolNameBn: doc.schoolNameBn,
    studentNameBn: doc.targetNameBn,
    issueDate: doc.issueDate,
    version: (doc.reissueCount ?? 0) + 1,
  };
}
