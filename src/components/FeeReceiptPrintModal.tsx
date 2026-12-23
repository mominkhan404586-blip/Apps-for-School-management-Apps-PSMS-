import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { FeeRecord, Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import { SchoolLogoBadge } from './SchoolLogoBadge';

export interface FeeReceiptPrintModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  fee: FeeRecord | null;
  school?: SchoolRecord | null;
  student?: StudentRecord | null;
}

export const FeeReceiptPrintModal: React.FC<FeeReceiptPrintModalProps> = ({
  open,
  onClose,
  lang,
  fee,
  school,
  student,
}) => {
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-fee-receipt');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-fee-receipt');
    };
  }, []);

  if (!open || !fee) return null;

  const due = Math.max(0, (fee.totalAmount || 0) - (fee.paidAmount || 0));
  const isPaid = due === 0 && (fee.totalAmount || 0) > 0;

  const handlePrint = () => {
    setIsPrinting(true);
    document.body.classList.add('printing-fee-receipt');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const receiptBody = (
    <div className="p-6 sm:p-8 space-y-6 text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
      <div className="text-center border-b-2 border-slate-800 dark:border-slate-600 pb-4 space-y-1">
        <div className="flex justify-center mb-1.5">
          <SchoolLogoBadge
            school={school}
            expectedSchoolId={school?.id}
            sizeClass="w-12 h-12"
            iconClass="w-6 h-6"
            printFriendly
          />
        </div>
        <h3 className="text-lg font-extrabold">
          {school
            ? lang === 'bn'
              ? school.nameBn
              : school.nameEn || school.nameBn
            : b('প্রাথমিক ও মাধ্যমিক বিদ্যালয়', 'Primary & Secondary School', lang)}
        </h3>
        {(school?.eiin || school?.code) && (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {school.code ? `Code: ${school.code}` : ''}
            {school.code && school.eiin ? ' · ' : ''}
            {school.eiin ? `EIIN: ${school.eiin}` : ''}
            {school.mobile ? ` · ${school.mobile}` : ''}
          </p>
        )}
        <p className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 pt-1">
          {b('ফি পরিশোধ রসিদ / মানি রসিদ', 'OFFICIAL FEE PAYMENT RECEIPT', lang)}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <span className="text-slate-500">{b('রসিদ নং:', 'Receipt No:', lang)}</span>{' '}
          <span className="font-mono font-bold">{fee.receiptNo}</span>
        </div>
        <div className="text-right">
          <span className="text-slate-500">{b('তারিখ:', 'Date:', lang)}</span>{' '}
          <span className="font-mono font-semibold">{fee.paidDate || fee.month}</span>
        </div>
        <div>
          <span className="text-slate-500">{b('শিক্ষার্থী:', 'Student:', lang)}</span>{' '}
          <span className="font-bold">
            {student
              ? lang === 'bn'
                ? student.nameBn || student.nameEn
                : student.nameEn || student.nameBn
              : fee.studentName}
          </span>
        </div>
        <div className="text-right">
          <span className="text-slate-500">{b('শ্রেণি / রোল:', 'Class / Roll:', lang)}</span>{' '}
          <span className="font-semibold">
            {student ? `${student.className} · ${student.roll}` : fee.className}
          </span>
        </div>
      </div>

      <table className="w-full text-xs border-collapse border border-slate-300 dark:border-slate-700">
        <thead>
          <tr className="bg-slate-100 dark:bg-slate-800">
            <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-left">
              {b('বিবরণ', 'Description', lang)}
            </th>
            <th className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right">
              {b('পরিমাণ (৳)', 'Amount (BDT)', lang)}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 font-medium">
              {b(fee.categoryBn, fee.categoryEn, lang)} · {fee.month}
            </td>
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right tabular-nums">
              ৳{(fee.totalAmount || 0).toLocaleString()}
            </td>
          </tr>
          <tr>
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-emerald-700 dark:text-emerald-400 font-semibold">
              {b('পরিশোধিত', 'Paid Amount', lang)}
            </td>
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              ৳{(fee.paidAmount || 0).toLocaleString()}
            </td>
          </tr>
          <tr className="bg-slate-50 dark:bg-slate-800/50">
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 font-bold">
              {b('বকেয়া', 'Balance Due', lang)}
            </td>
            <td className="border border-slate-300 dark:border-slate-700 px-3 py-2 text-right font-bold tabular-nums">
              ৳{due.toLocaleString()}
            </td>
          </tr>
        </tbody>
      </table>

      <div className="flex items-center justify-between text-xs">
        <span>
          {b('স্ট্যাটাস:', 'Status:', lang)}{' '}
          <strong
            className={
              isPaid
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-400'
            }
          >
            {isPaid ? b('পরিশোধিত (PAID)', 'PAID', lang) : b('বকেয়া / আংশিক (DUE)', 'DUE / PARTIAL', lang)}
          </strong>
        </span>
        <span className="text-slate-500">
          {b('পরিশোধ মাধ্যম:', 'Method:', lang)} {fee.method || 'Cash'}
        </span>
      </div>

      <div className="pt-10 grid grid-cols-2 gap-12 text-xs text-slate-600 dark:text-slate-400">
        <div className="border-t border-slate-400 pt-1.5 text-center">
          {b('আদায়কারীর স্বাক্ষর', 'Collector Signature', lang)}
        </div>
        <div className="border-t border-slate-400 pt-1.5 text-center">
          {b('প্রধান শিক্ষকের স্বাক্ষর', 'Head Teacher Signature', lang)}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto no-print"
        role="dialog"
        aria-modal="true"
        data-testid="fee-receipt-print-modal"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800 no-print">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('ফি পরিশোধ রসিদ (A4 প্রিন্ট)', 'Fee Payment Voucher (A4 Print)', lang)}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                data-testid="fee-receipt-print-btn"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{b('প্রিন্ট / PDF', 'Print / PDF', lang)}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={b('বন্ধ করুন', 'Close', lang)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          {receiptBody}
        </div>
      </div>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fee-receipt-print-portal hidden">{receiptBody}</div>,
          document.body
        )}
    </>
  );
};
