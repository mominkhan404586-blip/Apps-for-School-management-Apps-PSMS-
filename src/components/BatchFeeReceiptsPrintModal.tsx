import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import type { FeeRecord, Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import { SchoolLogoBadge } from './SchoolLogoBadge';

export interface BatchFeeReceiptsPrintModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  fees: FeeRecord[];
  school?: SchoolRecord | null;
  students: StudentRecord[];
}

export const BatchFeeReceiptsPrintModal: React.FC<BatchFeeReceiptsPrintModalProps> = ({
  open,
  onClose,
  lang,
  fees,
  school,
  students,
}) => {
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'due'>('all');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-batch-fee-receipts');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-batch-fee-receipts');
    };
  }, []);

  const monthOptions = useMemo(
    () => Array.from(new Set(fees.map((f) => f.month).filter(Boolean))).sort().reverse(),
    [fees]
  );

  const studentMap = useMemo(
    () => new Map(students.map((s) => [s.id, s])),
    [students]
  );

  const filteredFees = useMemo(() => {
    return fees.filter((f) => {
      if (monthFilter !== 'all' && f.month !== monthFilter) return false;
      const due = Math.max(0, (f.totalAmount || 0) - (f.paidAmount || 0));
      if (statusFilter === 'paid' && due > 0) return false;
      if (statusFilter === 'due' && due === 0) return false;
      return true;
    });
  }, [fees, monthFilter, statusFilter]);

  if (!open) return null;

  const handlePrint = () => {
    if (filteredFees.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-batch-fee-receipts');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderVouchers = (list: FeeRecord[]) => (
    <div className="space-y-4">
      {list.map((fee, idx) => {
        const stu = studentMap.get(fee.studentId);
        const due = Math.max(0, (fee.totalAmount || 0) - (fee.paidAmount || 0));
        const isPaid = due === 0 && (fee.totalAmount || 0) > 0;
        const isPageBreak = (idx + 1) % 2 === 0 && idx < list.length - 1;
        return (
          <div
            key={fee.id}
            className={`border-2 border-slate-300 rounded-xl p-4 space-y-2.5 bg-white text-slate-900 text-[11px] break-inside-avoid ${
              isPageBreak ? 'break-after-page' : 'border-b-2 border-dashed'
            }`}
          >
            <div className="flex items-start justify-between border-b border-slate-300 pb-2 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <SchoolLogoBadge
                  school={school}
                  expectedSchoolId={school?.id}
                  sizeClass="w-9 h-9"
                  roundedClass="rounded-lg"
                  iconClass="w-4 h-4"
                  printFriendly
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {school
                      ? lang === 'bn'
                        ? school.nameBn
                        : school.nameEn || school.nameBn
                      : b('বিদ্যালয়ের নাম', 'School Name', lang)}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {b('ফি পরিশোধ রসিদ', 'FEE PAYMENT RECEIPT', lang)}
                    {school?.code ? ` · ${school.code}` : ''}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono text-[10px]">
                <div className="font-bold">{fee.receiptNo}</div>
                <div className="text-slate-500">{fee.paidDate || fee.month}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <span className="text-slate-500">{b('শিক্ষার্থী:', 'Student:', lang)}</span>{' '}
                <strong>
                  {stu ? (lang === 'bn' ? stu.nameBn || stu.nameEn : stu.nameEn || stu.nameBn) : fee.studentName}
                </strong>
              </div>
              <div className="text-right">
                <span className="text-slate-500">{b('শ্রেণি/রোল:', 'Class/Roll:', lang)}</span>{' '}
                <strong>{stu ? `${stu.className} · ${stu.roll}` : fee.className}</strong>
              </div>
              <div>
                <span className="text-slate-500">{b('খাত:', 'Category:', lang)}</span>{' '}
                {b(fee.categoryBn, fee.categoryEn, lang)} · {fee.month}
              </div>
              <div className="text-right">
                <span className="text-slate-500">{b('মাধ্যম:', 'Method:', lang)}</span> {fee.method}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200 text-center tabular-nums">
              <div className="bg-slate-50 rounded-md py-1 px-2">
                <div className="text-[10px] text-slate-500">{b('মোট', 'Total', lang)}</div>
                <div className="font-bold">৳{(fee.totalAmount || 0).toLocaleString()}</div>
              </div>
              <div className="bg-emerald-50 rounded-md py-1 px-2 text-emerald-800">
                <div className="text-[10px]">{b('পরিশোধিত', 'Paid', lang)}</div>
                <div className="font-bold">৳{(fee.paidAmount || 0).toLocaleString()}</div>
              </div>
              <div className={`rounded-md py-1 px-2 ${isPaid ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                <div className="text-[10px]">{b('বকেয়া', 'Due', lang)}</div>
                <div className="font-bold">৳{due.toLocaleString()}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-6 text-center text-[10px] text-slate-600">
              <div className="border-t border-slate-400 pt-1">
                {b('আদায়কারীর স্বাক্ষর', 'Collector Signature', lang)}
              </div>
              <div className="border-t border-slate-400 pt-1">
                {b('প্রধান শিক্ষকের স্বাক্ষর', 'Head Teacher Signature', lang)}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto no-print"
        role="dialog"
        aria-modal="true"
        data-testid="batch-fee-receipts-modal"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {b('ব্যাচ ফি রসিদ প্রিন্ট (প্রতি পেজে ২টি)', 'Batch Fee Receipts Print (2 per A4)', lang)}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                aria-label={b('মাস', 'Month', lang)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="all">{b('সকল মাস', 'All Months', lang)}</option>
                {monthOptions.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'due')}
                aria-label={b('অবস্থা', 'Status', lang)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="all">{b('সব রসিদ', 'All Receipts', lang)}</option>
                <option value="paid">{b('পরিশোধিত', 'Paid Only', lang)}</option>
                <option value="due">{b('বকেয়া', 'Due Only', lang)}</option>
              </select>
              <button
                type="button"
                disabled={filteredFees.length === 0}
                onClick={handlePrint}
                data-testid="batch-fee-receipts-print-btn"
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{b(`প্রিন্ট (${filteredFees.length})`, `Print (${filteredFees.length})`, lang)}</span>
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

          <div className="p-5 overflow-y-auto">
            {filteredFees.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                {b('নির্বাচিত ফিল্টারে কোনো ফি রসিদ নেই।', 'No fee receipts match this filter.', lang)}
              </p>
            ) : (
              renderVouchers(filteredFees)
            )}
          </div>
        </div>
      </div>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="batch-fee-receipts-print-portal hidden">
            {renderVouchers(filteredFees)}
          </div>,
          document.body
        )}
    </>
  );
};
