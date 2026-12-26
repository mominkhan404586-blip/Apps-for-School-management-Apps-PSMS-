import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Link2,
  Lock,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Language, SchoolRecord } from '../types';
import type {
  ReferenceTemplateId,
  SchoolDocumentSettings,
} from '../types/documentManagement';
import { b } from '../i18n/translations';
import { CERTIFICATE_VARIATION_TEMPLATES } from '../utils/documentManagementEngine';
import { validateAndNormalizeExternalUrl } from '../utils/hybridMediaEngine';

interface DocumentTemplateEditorPanelProps {
  lang: Language;
  school: SchoolRecord;
  settings: SchoolDocumentSettings;
  actorName: string;
  onSaveSettings: (next: SchoolDocumentSettings) => void;
  onUploadAsset?: (file: File, field: AssetFieldKey) => Promise<string | null>;
}

type AssetFieldKey =
  | 'logoUrl'
  | 'authorizedEmblemUrl'
  | 'headTeacherSignatureUrl'
  | 'classTeacherSignatureUrl'
  | 'officialSealUrl';

const MAX_INLINE_DATA_URL_LEN = 180000;

function readFileAsCompressedDataUrl(file: File, maxDim = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngDataUrl = canvas.toDataURL('image/png');
        if (pngDataUrl.length <= MAX_INLINE_DATA_URL_LEN) {
          resolve(pngDataUrl);
          return;
        }
        // Fallback to JPEG with white background only when PNG exceeds inline budget
        const jpgCanvas = document.createElement('canvas');
        jpgCanvas.width = canvas.width;
        jpgCanvas.height = canvas.height;
        const jpgCtx = jpgCanvas.getContext('2d');
        if (!jpgCtx) {
          resolve(pngDataUrl);
          return;
        }
        jpgCtx.fillStyle = '#ffffff';
        jpgCtx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
        jpgCtx.drawImage(canvas, 0, 0);
        const jpg82 = jpgCanvas.toDataURL('image/jpeg', 0.82);
        resolve(jpg82.length <= MAX_INLINE_DATA_URL_LEN ? jpg82 : jpgCanvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = () => resolve(String(reader.result));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export const DocumentTemplateEditorPanel: React.FC<DocumentTemplateEditorPanelProps> = ({
  lang,
  school,
  settings,
  actorName,
  onSaveSettings,
  onUploadAsset,
}) => {
  const [draft, setDraft] = useState<SchoolDocumentSettings>(settings);
  const [uploadingKey, setUploadingKey] = useState<AssetFieldKey | null>(null);
  const [urlSlotKey, setUrlSlotKey] = useState<AssetFieldKey | null>(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
    setSavedNotice(false);
    setUploadError(null);
  }, [settings.schoolId, settings.updatedAt]);

  const handleField = <K extends keyof SchoolDocumentSettings>(
    key: K,
    val: SchoolDocumentSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
    setSavedNotice(false);
  };

  const handleUpload = async (field: AssetFieldKey, file: File | undefined) => {
    if (!file) return;
    setUploadingKey(field);
    setUploadError(null);
    try {
      let url: string | null = null;
      if (onUploadAsset) {
        url = await onUploadAsset(file, field).catch(() => null);
      }
      if (!url) {
        url = await readFileAsCompressedDataUrl(file, 320);
      }
      if (url && url.startsWith('data:') && url.length > 210000) {
        setUploadError(
          b(
            'ছবিটি অনেক বড়। অনুগ্রহ করে ছোট বা কম রেজোলিউশনের ছবি আপলোড করুন।',
            'Image is too large for inline storage. Please upload a smaller image.',
            lang
          )
        );
        return;
      }
      handleField(field, url);
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = () => {
    onSaveSettings({
      ...draft,
      schoolId: school.id,
      layoutLocked: true,
      updatedAt: new Date().toISOString(),
      updatedBy: actorName,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const assetSlots: { key: AssetFieldKey; labelBn: string; labelEn: string; hintBn: string }[] = [
    {
      key: 'logoUrl',
      labelBn: 'বিদ্যালয়ের লোগো',
      labelEn: 'School Logo',
      hintBn: 'সকল সনদ, মার্কশিট ও ছাড়পত্রে ব্যবহৃত হবে।',
    },
    {
      key: 'authorizedEmblemUrl',
      labelBn: 'অনুমোদিত প্রতীক (ঐচ্ছিক)',
      labelEn: 'Authorized Emblem (Optional)',
      hintBn: 'বিদ্যালয়ের নিজস্ব অনুমোদিত প্রতীক থাকলেই আপলোড করুন।',
    },
    {
      key: 'headTeacherSignatureUrl',
      labelBn: 'প্রধান শিক্ষকের স্বাক্ষর',
      labelEn: 'Head Teacher Signature',
      hintBn: 'স্বচ্ছ PNG হলে প্রিন্টে সুন্দর দেখায়।',
    },
    {
      key: 'classTeacherSignatureUrl',
      labelBn: 'শ্রেণি শিক্ষকের স্বাক্ষর',
      labelEn: 'Class Teacher Signature',
      hintBn: 'প্রত্যয়নপত্র ও মার্কশিটে ব্যবহৃত হবে।',
    },
    {
      key: 'officialSealUrl',
      labelBn: 'বিদ্যালয়ের অফিশিয়াল সীল',
      labelEn: 'Official School Seal',
      hintBn: 'নিচের অংশে সীল হিসেবে বসবে।',
    },
  ];

  return (
    <div className="space-y-5 text-xs">
      {/* Layout Lock Notice */}
      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-amber-900 dark:text-amber-200">
              {b('রেফারেন্স ডিজাইন লেআউট লক সক্রিয় (Layout Lock ON)', 'Reference Design Layout Lock Enabled', lang)}
            </div>
            <p className="text-amber-800/90 dark:text-amber-300/90 mt-0.5">
              {b(
                'মূল রেফারেন্স ডিজাইনের কাঠামো, বর্ডার, অনুপাত ও টেবিল সুরক্ষিত রাখা হয়েছে। শুধু বিদ্যালয়ের তথ্য, লোগো, স্বাক্ষর, সীল, টেমপ্লেট ভ্যারিয়েশন ও ঐচ্ছিক ফিল্ড পরিবর্তন করা যাবে।',
                'Original reference structure, borders, proportions, and tables are locked. Customize school details, logo, signature, seal, template variation, and optional toggles.',
                lang
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold shrink-0 cursor-pointer"
        >
          {savedNotice ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {savedNotice ? b('সংরক্ষিত!', 'Saved!', lang) : b('সেটিংস সংরক্ষণ করুন', 'Save Settings', lang)}
        </button>
      </div>

      {/* Default Certificate Design Variation Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">
          {b('ডিফল্ট প্রত্যয়নপত্র ডিজাইন নির্বাচন (৫টি রেফারেন্স ভ্যারিয়েশন)', 'Default Certificate Variation (5 Reference Designs)', lang)}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {CERTIFICATE_VARIATION_TEMPLATES.map((tpl) => {
            const active = draft.defaultCertificateTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => handleField('defaultCertificateTemplate', tpl.id as ReferenceTemplateId)}
                className={`text-left p-3 rounded-xl border-2 transition cursor-pointer ${
                  active
                    ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white shadow-xs"
                    style={{ backgroundColor: tpl.primaryColor }}
                  />
                  <span className="font-bold text-slate-900 dark:text-white leading-snug">
                    {b(tpl.nameBn, tpl.nameEn, lang)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {b(tpl.descriptionBn, tpl.descriptionEn, lang)}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* School Dynamic Header Info */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">
          {b('বিদ্যালয়ের ডকুমেন্ট হেডার ও ঠিকানা তথ্য', 'School Document Header & Address Details', lang)}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            { key: 'schoolNameBn', label: 'বিদ্যালয়ের নাম (বাংলা)' },
            { key: 'schoolNameEn', label: 'School Name (English)' },
            { key: 'headerLine1Bn', label: 'শীর্ষ লাইন ১ (ঐচ্ছিক)' },
            { key: 'headerLine2Bn', label: 'শীর্ষ লাইন ২ (ঐচ্ছিক)' },
            { key: 'headerLine3Bn', label: 'শীর্ষ লাইন ৩ (ঐচ্ছিক)' },
            { key: 'villageBn', label: 'গ্রাম' },
            { key: 'postOfficeBn', label: 'ডাকঘর' },
            { key: 'upazilaBn', label: 'উপজেলা / থানা' },
            { key: 'districtBn', label: 'জেলা' },
            { key: 'establishedYear', label: 'প্রতিষ্ঠার সন' },
            { key: 'emisCode', label: 'EMIS Code' },
            { key: 'ipemisCode', label: 'IPEMIS Code' },
            { key: 'eiinCode', label: 'EIIN Code' },
            { key: 'headTeacherName', label: 'প্রধান শিক্ষকের নাম' },
            { key: 'headTeacherTitleBn', label: 'প্রধান শিক্ষকের পদবি' },
            { key: 'contactMobile', label: 'যোগাযোগের মোবাইল নম্বর' },
          ].map((field) => (
            <label key={field.key} className="block space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{field.label}</span>
              <input
                type="text"
                value={String(draft[field.key as keyof SchoolDocumentSettings] ?? '')}
                onChange={(e) =>
                  handleField(field.key as keyof SchoolDocumentSettings, e.target.value)
                }
                className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 outline-none focus:border-blue-600"
              />
            </label>
          ))}

          <label className="block space-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {b('প্রশংসা / উত্তীর্ণ সনদের শিরোনাম', 'Promotion Certificate Title', lang)}
            </span>
            <select
              value={draft.defaultPromotionTitle}
              onChange={(e) =>
                handleField(
                  'defaultPromotionTitle',
                  e.target.value as SchoolDocumentSettings['defaultPromotionTitle']
                )
              }
              className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="প্রশংসা পত্র">প্রশংসা পত্র</option>
              <option value="শ্রেণি উত্তীর্ণের সনদ">শ্রেণি উত্তীর্ণের সনদ</option>
            </select>
          </label>
        </div>
      </div>

      {/* Upload Assets: Logo, Emblem, Signatures, Seal */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <ImagePlus className="w-4 h-4 text-blue-700" />
          {b('লোগো, প্রতীক, স্বাক্ষর ও অফিশিয়াল সীল আপলোড', 'Logo, Emblem, Signatures & Official Seal', lang)}
        </h3>
        {uploadError && (
          <div className="p-2.5 rounded-lg border border-red-300 bg-red-50 text-red-700 text-[11px] font-semibold">
            {uploadError}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {assetSlots.map((slot) => {
            const url = draft[slot.key] ?? '';
            return (
              <div
                key={slot.key}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-3 flex flex-col items-center text-center gap-2 bg-slate-50/70 dark:bg-slate-800/40"
              >
                <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 bg-white flex items-center justify-center overflow-hidden">
                  {url ? (
                    <img
                      src={url}
                      alt={slot.labelBn}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain p-1"
                    />
                  ) : (
                    <span className="text-[10px] text-slate-400 px-1">{b('খালি', 'Empty', lang)}</span>
                  )}
                </div>
                <div className="font-bold text-[11px] leading-tight text-slate-900 dark:text-white">
                  {b(slot.labelBn, slot.labelEn, lang)}
                </div>
                <div className="text-[10px] text-slate-500 leading-snug">{slot.hintBn}</div>
                <div className="flex flex-wrap items-center justify-center gap-1 mt-auto pt-1">
                  <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-700 text-white text-[10.5px] font-semibold cursor-pointer hover:bg-blue-800">
                    <Upload className="w-3 h-3" />
                    {uploadingKey === slot.key ? '...' : b('আপলোড', 'Upload', lang)}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void handleUpload(slot.key, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (urlSlotKey === slot.key) {
                        setUrlSlotKey(null);
                        setUrlDraft('');
                      } else {
                        setUrlSlotKey(slot.key);
                        setUrlDraft(url && /^https:\/\//i.test(url) ? url : '');
                        setUploadError(null);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold cursor-pointer"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>URL</span>
                  </button>
                  {url && (
                    <button
                      type="button"
                      onClick={() => handleField(slot.key, '')}
                      aria-label={`Remove ${slot.labelEn}`}
                      className="p-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {urlSlotKey === slot.key && (
                  <div className="w-full pt-1.5 space-y-1">
                    <input
                      type="url"
                      value={urlDraft}
                      onChange={(e) => setUrlDraft(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-7 px-2 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-[10px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = validateAndNormalizeExternalUrl(urlDraft, { requireImage: true });
                        if (!res.valid || !res.normalizedUrl) {
                          setUploadError(b(res.errorBn ?? 'অবৈধ URL।', res.errorEn ?? 'Invalid HTTPS URL.', lang));
                          return;
                        }
                        handleField(slot.key, res.normalizedUrl);
                        setUploadError(null);
                        setUrlSlotKey(null);
                        setUrlDraft('');
                      }}
                      className="w-full h-6 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                    >
                      {b('URL যুক্ত করুন', 'Apply URL', lang)}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Show / Hide Optional Elements */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white">
          {b('ঐচ্ছিক অংশ দেখানো / লুকানো (Field Visibility)', 'Optional Field Visibility & Display', lang)}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(
            [
              ['showWatermark', 'জলছাপ (Watermark) দেখাবে'],
              ['showQrCode', 'QR যাচাই কোড দেখাবে'],
              ['showGradeTable', 'মিনি গ্রেডিং ছক দেখাবে'],
              ['showAuthorizedEmblemSlot', 'অনুমোদিত প্রতীক স্থান দেখাবে'],
              ['showOfficialSealSlot', 'অফিশিয়াল সীল স্থান দেখাবে'],
              ['showBirthDateInWords', 'জন্ম তারিখ কথায় দেখাবে'],
              ['showOptionalTcFields', 'ছাড়পত্রের ঐচ্ছিক তথ্য দেখাবে'],
              ['showContactInFooter', 'ফুটারে মোবাইল নম্বর দেখাবে'],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
              <input
                type="checkbox"
                checked={Boolean(draft[key])}
                onChange={(e) => handleField(key, e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
