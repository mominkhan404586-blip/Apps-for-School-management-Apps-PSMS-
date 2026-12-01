import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Copy, Download, Printer, QrCode, X } from 'lucide-react';
import type { Language, SchoolRecord, StudentRecord } from '../types';
import { buildStudentQrPayload } from '../utils/studentQrGenerator';
import { b } from '../i18n/translations';

interface StudentQrGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  student: StudentRecord;
  school?: SchoolRecord;
  lang: Language;
}

export const StudentQrGeneratorModal: React.FC<StudentQrGeneratorModalProps> = ({
  open,
  onClose,
  student,
  school,
  lang,
}) => {
  const [pngDataUrl, setPngDataUrl] = useState<string>('');
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'id' | 'payload' | null>(null);

  const qrPayload = useMemo(
    () =>
      buildStudentQrPayload({
        permanentId: student.permanentId,
        schoolId: student.schoolId,
      }),
    [student.permanentId, student.schoolId]
  );

  useEffect(() => {
    if (!open) return;
    let active = true;

    QRCode.toDataURL(qrPayload, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setPngDataUrl(url);
      })
      .catch(() => {
        if (active) setPngDataUrl('');
      });

    QRCode.toString(qrPayload, {
      type: 'svg',
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });

    return () => {
      active = false;
    };
  }, [open, qrPayload]);

  useEffect(() => {
    const cleanupPrint = () => {
      document.body.classList.remove('printing-student-qr-modal');
    };
    window.addEventListener('afterprint', cleanupPrint);
    return () => {
      window.removeEventListener('afterprint', cleanupPrint);
      cleanupPrint();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const safeFileBase = (student.permanentId || student.id || 'student').replace(/[^a-zA-Z0-9_-]/g, '_');

  const handleDownloadPng = () => {
    if (!pngDataUrl) return;
    const link = document.createElement('a');
    link.href = pngDataUrl;
    link.download = `${safeFileBase}-qr.png`;
    link.click();
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeFileBase}-qr.svg`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopy = (val: string, key: 'id' | 'payload') => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handlePrintQrCard = () => {
    document.body.classList.remove(
      'printing-student-id-card',
      'printing-attendance-report',
      'printing-qr-stickers',
      'printing-exam-pdf-report',
      'printing-admin-pdf-report'
    );
    document.body.classList.add('printing-student-qr-modal');
    setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-qr-modal-title"
        data-testid="student-qr-generator-modal"
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="student-qr-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-white truncate"
              >
                {b('শিক্ষার্থীর QR কোড জেনারেটর', 'Student QR Code Generator', lang)}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {student.nameBn} · {student.permanentId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={b('বন্ধ করুন', 'Close', lang)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* QR Card Display */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-5 flex flex-col items-center text-center space-y-3">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {school?.nameBn ?? student.schoolNameBn}
            </div>
            {pngDataUrl ? (
              <img
                src={pngDataUrl}
                alt={`QR for ${student.permanentId}`}
                data-testid="student-qr-modal-image"
                className="w-52 h-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xs"
              />
            ) : (
              <div className="w-52 h-52 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-400">
                <QrCode className="w-16 h-16" />
              </div>
            )}
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{student.nameBn}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {student.className} ({student.section}) · Roll #{student.roll}
              </div>
            </div>
            <div className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center justify-between gap-2">
              <div className="text-left min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Permanent ID</div>
                <div className="font-mono font-bold text-blue-700 dark:text-blue-400 truncate">
                  {student.permanentId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(student.permanentId, 'id')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedKey === 'id' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                <span>{copiedKey === 'id' ? b('কপি হয়েছে', 'Copied', lang) : b('কপি ID', 'Copy ID', lang)}</span>
              </button>
            </div>
            <div className="w-full flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 px-1">
              <span className="truncate">{qrPayload}</span>
              <button
                type="button"
                onClick={() => handleCopy(qrPayload, 'payload')}
                className="shrink-0 text-blue-700 dark:text-blue-400 font-semibold hover:underline cursor-pointer"
              >
                {copiedKey === 'payload' ? b('কপিড', 'Copied', lang) : b('পেলোড কপি', 'Copy Token', lang)}
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              data-testid="student-qr-download-png-btn"
              onClick={handleDownloadPng}
              disabled={!pngDataUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-45 text-white font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{b('PNG ডাউনলোড', 'Download PNG', lang)}</span>
            </button>
            <button
              type="button"
              data-testid="student-qr-download-svg-btn"
              onClick={handleDownloadSvg}
              disabled={!svgMarkup}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{b('SVG ডাউনলোড', 'Download SVG', lang)}</span>
            </button>
            <button
              type="button"
              data-testid="student-qr-print-btn"
              onClick={handlePrintQrCard}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>{b('প্রিন্ট (A4)', 'Print QR', lang)}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dedicated A4 Print Portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="hidden student-qr-modal-print-portal">
            <div className="w-[95mm] border-2 border-slate-800 rounded-2xl p-6 bg-white text-slate-900 text-center space-y-3">
              <div className="border-b border-slate-300 pb-2">
                <div className="text-sm font-bold">{school?.nameBn ?? student.schoolNameBn}</div>
                <div className="text-[11px] text-slate-600">{school?.nameEn ?? ''}</div>
              </div>
              {pngDataUrl && (
                <img
                  src={pngDataUrl}
                  alt={student.permanentId}
                  className="w-48 h-48 mx-auto border border-slate-300 rounded-lg p-1"
                />
              )}
              <div>
                <div className="text-base font-bold">{student.nameBn}</div>
                <div className="text-xs text-slate-600">{student.nameEn}</div>
                <div className="text-xs font-semibold mt-1">
                  {student.className} ({student.section}) · Roll #{student.roll}
                </div>
              </div>
              <div className="font-mono text-xs font-bold bg-slate-100 rounded-lg py-1.5 px-2 border border-slate-300">
                Permanent ID: {student.permanentId}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
