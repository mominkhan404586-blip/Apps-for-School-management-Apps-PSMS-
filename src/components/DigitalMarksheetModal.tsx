import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Award, CheckCircle2, Printer, ShieldCheck, X, Copy, Check } from 'lucide-react';
import type { Language } from '../types';
import type { DigitalMarksheetData } from '../utils/resultPublicationEngine';
import { b } from '../i18n/translations';
import { SchoolLogoBadge } from './SchoolLogoBadge';

interface DigitalMarksheetModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  marksheets: DigitalMarksheetData[];
  titleBn?: string;
  titleEn?: string;
}

const SingleMarksheetSheet: React.FC<{
  data: DigitalMarksheetData;
  lang: Language;
}> = ({ data, lang }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(data.qrVerifyUrl, {
      width: 140,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [data.qrVerifyUrl]);

  const handleCopyId = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(data.verificationId).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const pubDate = (data.publishedAt || '').slice(0, 10);

  return (
    <div className="relative bg-white text-slate-900 border-2 border-emerald-800/80 rounded-xl p-5 sm:p-7 overflow-hidden break-after-page print:border print:border-slate-700 print:rounded-none print:shadow-none">
      {/* Subtle centered school logo watermark */}
      {data.schoolLogoUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-0"
        >
          <img
            src={data.schoolLogoUrl}
            alt=""
            className="w-60 h-60 object-contain opacity-[0.045]"
          />
        </div>
      )}

      <div className="relative z-10 space-y-5">
        {/* School Letterhead */}
        <div className="flex flex-col sm:flex-row items-center sm:items-start justify-between gap-4 border-b-2 border-emerald-700 pb-4">
          <div className="flex items-center gap-3.5 text-center sm:text-left flex-col sm:flex-row">
            <SchoolLogoBadge
              school={{
                id: data.schoolId,
                nameBn: data.schoolNameBn,
                nameEn: data.schoolNameEn,
                logoUrl: data.schoolLogoUrl,
              }}
              sizeClass="w-16 h-16"
              iconClass="w-7 h-7"
              printFriendly
            />
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-emerald-900 leading-tight">
                {data.schoolNameBn}
              </h2>
              <p className="text-xs font-semibold text-slate-600">{data.schoolNameEn}</p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1 text-[11px] text-slate-500">
                {data.schoolEiin && <span>EIIN: {data.schoolEiin}</span>}
                {data.schoolAddress && <span>• {data.schoolAddress}</span>}
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 text-[11px] font-bold">
                <Award className="w-3.5 h-3.5" />
                {b('ডিজিটাল একাডেমিক মার্কশিট', 'Digital Academic Marksheet', lang)}
                {data.isPublished ? (
                  <span className="ml-1 text-emerald-700">• v{data.versionNumber}</span>
                ) : (
                  <span className="ml-1 text-amber-700">• {b('প্রাক-প্রকাশ প্রিভিউ', 'PRE-PUBLISH PREVIEW', lang)}</span>
                )}
              </div>
            </div>
          </div>

          {/* QR Code & Verification ID */}
          <div className="flex flex-col items-center shrink-0 bg-slate-50 border border-slate-200 rounded-lg p-2">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR ${data.verificationId}`}
                className="w-20 h-20 object-contain"
              />
            ) : (
              <div className="w-20 h-20 flex items-center justify-center text-[10px] text-slate-400">
                QR
              </div>
            )}
            <button
              type="button"
              onClick={handleCopyId}
              className="mt-1 inline-flex items-center gap-1 text-[9px] font-mono font-bold text-slate-700 hover:text-emerald-700 cursor-pointer print:pointer-events-none"
              title={b('ভেরিফিকেশন আইডি কপি করুন', 'Copy Verification ID', lang)}
            >
              <span>{data.verificationId}</span>
              <span className="print:hidden">
                {copied ? <Check className="w-2.5 h-2.5 text-emerald-600" /> : <Copy className="w-2.5 h-2.5" />}
              </span>
            </button>
          </div>
        </div>

        {/* Exam & Student Identity Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50/80 border border-slate-200 rounded-lg p-3.5">
          <div>
            <span className="text-[10px] font-semibold uppercase text-slate-500 block">
              {b('শিক্ষার্থীর নাম', 'Student Name', lang)}
            </span>
            <span className="font-bold text-slate-900">{data.studentNameBn}</span>
            {data.studentNameEn && (
              <span className="block text-[10px] text-slate-500">{data.studentNameEn}</span>
            )}
          </div>
          <div>
            <span className="text-[10px] font-semibold uppercase text-slate-500 block">
              {b('শ্রেণি ও রোল', 'Class & Roll', lang)}
            </span>
            <span className="font-bold text-slate-900">
              {data.className} {data.section ? `(${data.section})` : ''} — {b('রোল', 'Roll', lang)} {data.roll}
            </span>
            {data.permanentId && (
              <span className="block text-[10px] font-mono text-slate-500">ID: {data.permanentId}</span>
            )}
          </div>
          <div>
            <span className="text-[10px] font-semibold uppercase text-slate-500 block">
              {b('পরীক্ষা ও শিক্ষাবর্ষ', 'Exam & Year', lang)}
            </span>
            <span className="font-bold text-slate-900">{lang === 'bn' ? data.examTitleBn : data.examTitleEn}</span>
            <span className="block text-[10px] text-slate-500">{b('শিক্ষাবর্ষ:', 'Session:', lang)} {data.academicYear}</span>
          </div>
          <div>
            <span className="text-[10px] font-semibold uppercase text-slate-500 block">
              {b('প্রকাশের তারিখ', 'Publish Date', lang)}
            </span>
            <span className="font-bold text-slate-900">{pubDate || '—'}</span>
            <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-semibold mt-0.5">
              <ShieldCheck className="w-3 h-3" />
              {data.isPublished ? b('যাচাইকৃত সনদ', 'Verified Copy', lang) : b('খসড়া প্রিভিউ', 'Draft Preview', lang)}
            </span>
          </div>
        </div>

        {(data.fatherName || data.motherName) && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-slate-600 px-1">
            {data.fatherName && (
              <span>
                <strong className="text-slate-800">{b('পিতা:', 'Father:', lang)}</strong> {data.fatherName}
              </span>
            )}
            {data.motherName && (
              <span>
                <strong className="text-slate-800">{b('মাতা:', 'Mother:', lang)}</strong> {data.motherName}
              </span>
            )}
          </div>
        )}

        {/* Subject-wise Marks Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse border border-slate-300">
            <thead>
              <tr className="bg-emerald-800 text-white text-[11px]">
                <th className="border border-emerald-700 px-3 py-2 text-left">{b('বিষয়', 'Subject', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('পূর্ণমান', 'Full', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('লিখিত', 'Written', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">MCQ</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('মৌখিক/ধারাবাহিক', 'Oral/CA', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('প্রাপ্ত নম্বর', 'Obtained', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('গ্রেড', 'Grade', lang)}</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">GPA</th>
                <th className="border border-emerald-700 px-2 py-2 text-center">{b('মন্তব্য', 'Status', lang)}</th>
              </tr>
            </thead>
            <tbody>
              {data.subjects.map((sub) => {
                const isExempt = sub.markStatus === 'exempted';
                const isNa = sub.markStatus === 'not_applicable';
                const isNonScored = sub.absent || isExempt || isNa;
                return (
                  <tr key={sub.subjectEn} className="even:bg-slate-50/70">
                    <td className="border border-slate-300 px-3 py-1.5 font-semibold text-slate-800">
                      {lang === 'bn' ? sub.subjectBn : sub.subjectEn}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">{sub.fullMarks}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {isNonScored ? '—' : sub.written}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {isNonScored ? '—' : sub.mcq}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {isNonScored ? '—' : sub.oral + sub.continuous}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold text-slate-900">
                      {isExempt ? (
                        <span className="text-slate-600 font-bold">{b('অব্যাহতিপ্রাপ্ত', 'Exempted', lang)}</span>
                      ) : isNa ? (
                        <span className="text-slate-500 font-bold">N/A</span>
                      ) : sub.absent ? (
                        <span className="text-amber-700 font-bold">{b('অনুপস্থিত', 'Absent', lang)}</span>
                      ) : (
                        sub.obtained
                      )}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                      {sub.letterGrade}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {isExempt || isNa ? '—' : sub.absent ? '0.00' : sub.gpa.toFixed(2)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {isExempt ? (
                        <span className="text-[10px] font-bold text-slate-600">EX</span>
                      ) : isNa ? (
                        <span className="text-[10px] font-bold text-slate-500">N/A</span>
                      ) : sub.absent ? (
                        <span className="text-[10px] font-bold text-amber-700">ABS</span>
                      ) : sub.passed ? (
                        <span className="text-[10px] font-bold text-emerald-700">{b('পাস', 'Pass', lang)}</span>
                      ) : (
                        <span className="text-[10px] font-bold text-red-700">{b('ফেল', 'Fail', lang)}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Summary Band */}
        <div className={`grid gap-3 text-center text-xs ${data.showMeritList && data.position != null ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">{b('মোট প্রাপ্ত / পূর্ণমান', 'Total / Full', lang)}</span>
            <span className="text-sm font-extrabold text-slate-900">{data.totalObtained} / {data.totalFull}</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">{b('শতকরা হার', 'Percentage', lang)}</span>
            <span className="text-sm font-extrabold text-slate-900">{data.percentage}%</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
            <span className="text-[10px] text-slate-500 block">GPA / {b('গ্রেড', 'Grade', lang)}</span>
            <span className="text-sm font-extrabold text-emerald-800">{data.gpa.toFixed(2)} ({data.letterGrade})</span>
          </div>
          <div className={`border rounded-lg p-2.5 ${data.passed ? 'bg-emerald-50 border-emerald-300' : 'bg-red-50 border-red-300'}`}>
            <span className="text-[10px] text-slate-600 block">{b('সার্বিক ফলাফল', 'Overall Result', lang)}</span>
            <span className={`text-sm font-extrabold ${data.passed ? 'text-emerald-800' : 'text-red-700'}`}>
              {data.passed ? b('উত্তীর্ণ (PASS)', 'PASSED', lang) : data.anyAbsent ? b('অনুপস্থিত/অকৃতকার্য', 'ABSENT/FAIL', lang) : b('অকৃতকার্য (FAIL)', 'FAILED', lang)}
            </span>
          </div>
          {data.showMeritList && data.position != null && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-2.5">
              <span className="text-[10px] text-blue-700 block">{b('শ্রেণিতে মেধাক্রম', 'Class Position', lang)}</span>
              <span className="text-sm font-extrabold text-blue-900">#{data.position}</span>
            </div>
          )}
        </div>

        {/* Official Signatures, Seal Placeholder & Footer */}
        <div className="pt-8 flex flex-col sm:flex-row items-end justify-between gap-6 text-xs">
          <div className="text-center w-full sm:w-48">
            <div className="border-t border-slate-500 pt-1.5 font-semibold text-slate-700">
              {lang === 'bn' ? data.classTeacherLabelBn : data.classTeacherLabelEn}
            </div>
          </div>
          <div className="text-center text-[10px] text-slate-500 flex flex-col items-center gap-1.5">
            <div className="w-24 h-16 rounded-full border border-dashed border-slate-400 flex items-center justify-center text-[9px] font-semibold text-slate-400 px-2 text-center leading-tight">
              {b('বিদ্যালয়ের অফিসিয়াল সিল', 'Official School Seal', lang)}
            </div>
            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
              <CheckCircle2 className="w-3 h-3" />
              {b('QR স্ক্যান করে অনলাইনে যাচাই করুন', 'Scan QR code to verify online', lang)}
            </span>
            <span className="font-mono text-[9px] text-slate-400">{data.verificationId}</span>
          </div>
          <div className="text-center w-full sm:w-48">
            <div className="border-t border-slate-500 pt-1.5 font-semibold text-slate-700">
              {lang === 'bn' ? data.headTeacherLabelBn : data.headTeacherLabelEn}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const DigitalMarksheetModal: React.FC<DigitalMarksheetModalProps> = ({
  open,
  onClose,
  lang,
  marksheets,
  titleBn,
  titleEn,
}) => {
  if (!open || marksheets.length === 0) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      data-testid="digital-marksheet-modal"
    >
      <div className="w-full max-w-4xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden print:border-0 print:shadow-none print:rounded-none print:bg-white print:max-w-none">
        {/* Toolbar (hidden when printing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 print:hidden">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {titleBn || titleEn
                ? b(titleBn || titleEn || '', titleEn || titleBn || '', lang)
                : marksheets.length === 1
                  ? b('ডিজিটাল মার্কশিট প্রিভিউ ও প্রিন্ট', 'Digital Marksheet Preview & Print', lang)
                  : b(`শ্রেণির সকল ডিজিটাল মার্কশিট (${marksheets.length} জন)`, `Class Digital Marksheets Pack (${marksheets.length})`, lang)}
            </h3>
            <p className="text-[11px] text-slate-500">
              {b(
                'প্রতিটি মার্কশিটে QR কোড ও ইউনিক ভেরিফিকেশন আইডি সংযুক্ত রয়েছে।',
                'Each marksheet includes a scannable QR code and unique verification ID.',
                lang
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              {b('প্রিন্ট / PDF সংরক্ষণ', 'Print / Save PDF', lang)}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label={b('বন্ধ করুন', 'Close', lang)}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Sheets */}
        <div className="p-4 sm:p-6 space-y-6 print:p-0 print:space-y-0">
          {marksheets.map((ms) => (
            <SingleMarksheetSheet key={ms.verificationId} data={ms} lang={lang} />
          ))}
        </div>
      </div>
    </div>
  );
};
