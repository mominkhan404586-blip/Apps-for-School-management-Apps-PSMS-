import React, { useEffect, useState } from 'react';
import { CheckCircle2, QrCode, Search, ShieldAlert, X, XCircle } from 'lucide-react';
import type { Language, OfficialDocumentRecord } from '../types';
import type { PublicDocVerificationSummary } from '../types/documentManagement';
import { b } from '../i18n/translations';
import { buildPublicDocVerificationSummary } from '../utils/documentManagementEngine';
import { resolveApiUrl } from '../utils/deploymentConfig';

interface PublicDocumentVerificationModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  initialSerial?: string;
  localDocuments: OfficialDocumentRecord[];
}

/**
 * Public QR Document Verification Portal (`/?verifyDoc={SERIAL}`).
 * Strictly hides ALL sensitive PII — shows ONLY document number, school name,
 * student name, document type, issue date, and status (`Valid` / `Cancelled`).
 */
export const PublicDocumentVerificationModal: React.FC<PublicDocumentVerificationModalProps> = ({
  open,
  onClose,
  lang,
  initialSerial = '',
  localDocuments,
}) => {
  const [query, setQuery] = useState(initialSerial);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<PublicDocVerificationSummary | null>(null);

  const performLookup = async (rawSerial: string) => {
    const clean = rawSerial.trim();
    if (!clean) {
      setSummary(null);
      return;
    }
    setLoading(true);
    try {
      // 1. Check in-memory synced records first
      const localMatch = localDocuments.find(
        (d) =>
          d.documentNumber.toLowerCase() === clean.toLowerCase() ||
          d.qrVerifyCode.toLowerCase() === clean.toLowerCase()
      );
      if (localMatch) {
        setSummary(buildPublicDocVerificationSummary(localMatch));
        return;
      }

      // 2. Fallback to public non-PII verification API endpoint
      const resp = await fetch(
        resolveApiUrl(`/api/public-documents/verify?serial=${encodeURIComponent(clean)}`),
        { signal: AbortSignal.timeout(4500) }
      );
      if (resp.ok) {
        const data = (await resp.json()) as PublicDocVerificationSummary;
        setSummary(data);
      } else {
        setSummary({ found: false, valid: false, status: 'Not Found' });
      }
    } catch {
      setSummary({ found: false, valid: false, status: 'Not Found' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open && initialSerial.trim()) {
      setQuery(initialSerial.trim());
      void performLookup(initialSerial.trim());
    }
  }, [open, initialSerial]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={b('ডকুমেন্ট QR যাচাই', 'Document QR Verification', lang)}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900 dark:text-white">
            <QrCode className="w-4 h-4 text-blue-700" />
            {b('পাবলিক ডকুমেন্ট যাচাই পোর্টাল', 'Public Document Verification', lang)}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={b('বন্ধ করুন', 'Close', lang)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {b(
              'সনদপত্র, মার্কশিট বা ছাড়পত্রের সিরিয়াল নম্বর দিয়ে এর বৈধতা যাচাই করুন। শিক্ষার্থীর ব্যক্তিগত গোপনীয় তথ্য এখানে প্রদর্শিত হয় না।',
              'Verify authenticity of issued certificates, marksheets, or transfer certificates. Private student details are never exposed here.',
              lang
            )}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void performLookup(query);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={b('সিরিয়াল নম্বর লিখুন (যেমন: GPS-2026-CERT-0001)', 'Enter serial number...', lang)}
              className="flex-1 h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold cursor-pointer disabled:opacity-60"
            >
              <Search className="w-3.5 h-3.5" />
              {loading ? '...' : b('যাচাই', 'Verify', lang)}
            </button>
          </form>

          {summary && (
            <div
              data-testid="public-doc-verify-result"
              className={`rounded-xl border p-4 space-y-2.5 ${
                summary.found && summary.valid
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  : summary.found && !summary.valid
                    ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-900 dark:text-red-200'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {summary.found && summary.valid ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-700" />
                    <span>{b('বৈধ ডকুমেন্ট (Valid)', 'Valid Official Document', lang)}</span>
                  </>
                ) : summary.found && !summary.valid ? (
                  <>
                    <XCircle className="w-5 h-5 text-red-700" />
                    <span>{b('বাতিল ডকুমেন্ট (Cancelled)', 'Cancelled Document', lang)}</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-5 h-5 text-amber-700" />
                    <span>{b('কোনো ডকুমেন্ট পাওয়া যায়নি', 'No matching document found', lang)}</span>
                  </>
                )}
              </div>

              {summary.found && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-black/10 dark:border-white/10">
                  <div>
                    <div className="text-[10px] opacity-70">{b('ডকুমেন্ট নম্বর', 'Document No.', lang)}</div>
                    <div className="font-mono font-bold">{summary.documentNumber}</div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">{b('অবস্থা', 'Status', lang)}</div>
                    <div className="font-bold">{summary.status}</div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">{b('বিদ্যালয়', 'School', lang)}</div>
                    <div className="font-semibold">{summary.schoolNameBn}</div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">{b('শিক্ষার্থীর নাম', 'Student Name', lang)}</div>
                    <div className="font-semibold">{summary.studentNameBn}</div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">{b('ডকুমেন্টের ধরন', 'Document Type', lang)}</div>
                    <div className="font-semibold">{summary.docTitleBn || summary.docTitleEn}</div>
                  </div>
                  <div>
                    <div className="text-[10px] opacity-70">{b('প্রদানের তারিখ', 'Issue Date', lang)}</div>
                    <div className="font-semibold">{summary.issueDate}</div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
