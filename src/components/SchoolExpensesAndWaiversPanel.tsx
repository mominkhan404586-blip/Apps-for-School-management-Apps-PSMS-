import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Pencil, Plus, Printer, Trash2, Wallet, X } from 'lucide-react';
import type { FeeRecord, Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import { isStaticHostedWithoutBackend } from '../utils/deploymentConfig';
import { authorizedApiFetch, hasActiveApiAuthSession } from '../utils/apiAuthClient';
import {
  buildIncomeVsExpenseSummary,
  EXPENSE_CATEGORY_LABELS,
  feeWaiversToCsv,
  schoolExpensesToCsv,
  type FeeWaiverRecord,
  type SchoolExpenseCategory,
  type SchoolExpenseRecord,
} from '../utils/schoolOperationsPackEngine';

export interface SchoolExpensesAndWaiversPanelProps {
  lang: Language;
  school: SchoolRecord;
  fees: FeeRecord[];
  students: StudentRecord[];
}

function readJsonList<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export const SchoolExpensesAndWaiversPanel: React.FC<SchoolExpensesAndWaiversPanelProps> = ({
  lang,
  school,
  fees,
  students,
}) => {
  const expensesKey = `psms_school_expenses_v1_${school.id}`;
  const waiversKey = `psms_fee_waivers_v1_${school.id}`;

  const [expenses, setExpenses] = useState<SchoolExpenseRecord[]>(() =>
    readJsonList<SchoolExpenseRecord>(expensesKey)
  );
  const [waivers, setWaivers] = useState<FeeWaiverRecord[]>(() =>
    readJsonList<FeeWaiverRecord>(waiversKey)
  );
  const [subTab, setSubTab] = useState<'expenses' | 'waivers'>('expenses');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [isPrinting, setIsPrinting] = useState(false);

  // Expense form state
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState<SchoolExpenseCategory>('stationery');
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expPaidTo, setExpPaidTo] = useState('');

  // Waiver form state
  const [waiverStudentId, setWaiverStudentId] = useState('');
  const [waiverMonth, setWaiverMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [waiverAmount, setWaiverAmount] = useState('');
  const [waiverReason, setWaiverReason] = useState('');
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [editExpTitle, setEditExpTitle] = useState('');
  const [editExpAmount, setEditExpAmount] = useState('');
  const [editExpCategory, setEditExpCategory] = useState<SchoolExpenseCategory>('stationery');
  const dirtyExpensesRef = useRef(false);
  const dirtyWaiversRef = useRef(false);

  useEffect(() => {
    dirtyExpensesRef.current = false;
    dirtyWaiversRef.current = false;
    setExpenses(readJsonList<SchoolExpenseRecord>(expensesKey));
    setWaivers(readJsonList<FeeWaiverRecord>(waiversKey));
    let active = true;
    if (!isStaticHostedWithoutBackend()) {
      void hasActiveApiAuthSession().then((hasAuth) => {
        if (!hasAuth || !active) return;
        authorizedApiFetch(`/api/operations/ledger?schoolId=${encodeURIComponent(school.id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!active || !data?.ok) return;
            if (!dirtyExpensesRef.current && Array.isArray(data.expenses) && data.expenses.length > 0) {
              setExpenses(data.expenses as SchoolExpenseRecord[]);
              try {
                window.localStorage.setItem(expensesKey, JSON.stringify(data.expenses));
              } catch {
                // ignore
              }
            }
            if (!dirtyWaiversRef.current && Array.isArray(data.feeWaivers) && data.feeWaivers.length > 0) {
              setWaivers(data.feeWaivers as FeeWaiverRecord[]);
              try {
                window.localStorage.setItem(waiversKey, JSON.stringify(data.feeWaivers));
              } catch {
                // ignore
              }
            }
          })
          .catch(() => {});
      });
    }
    const onRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ schoolId?: string }>).detail;
      if (!detail?.schoolId || detail.schoolId === school.id) {
        dirtyExpensesRef.current = true;
        dirtyWaiversRef.current = true;
        setExpenses(readJsonList<SchoolExpenseRecord>(expensesKey));
        setWaivers(readJsonList<FeeWaiverRecord>(waiversKey));
      }
    };
    window.addEventListener('psms:operations-restored', onRestored);
    return () => {
      active = false;
      window.removeEventListener('psms:operations-restored', onRestored);
    };
  }, [expensesKey, waiversKey, school.id]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-expenses-report');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-expenses-report');
    };
  }, []);

  const syncLedgerToServer = (payload: {
    expenses?: SchoolExpenseRecord[];
    feeWaivers?: FeeWaiverRecord[];
  }) => {
    if (isStaticHostedWithoutBackend()) return;
    void hasActiveApiAuthSession().then((hasAuth) => {
      if (!hasAuth) return;
      authorizedApiFetch('/api/operations/ledger', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: school.id, ...payload }),
      }).catch(() => {});
    });
  };

  const persistExpenses = (next: SchoolExpenseRecord[]) => {
    dirtyExpensesRef.current = true;
    setExpenses(next);
    try {
      window.localStorage.setItem(expensesKey, JSON.stringify(next));
    } catch {
      // gracefully ignore quota limits
    }
    syncLedgerToServer({ expenses: next });
  };

  const persistWaivers = (next: FeeWaiverRecord[]) => {
    dirtyWaiversRef.current = true;
    setWaivers(next);
    try {
      window.localStorage.setItem(waiversKey, JSON.stringify(next));
    } catch {
      // gracefully ignore quota limits
    }
    syncLedgerToServer({ feeWaivers: next });
  };

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    fees.forEach((f) => f.month && set.add(f.month));
    expenses.forEach((e) => e.month && set.add(e.month));
    waivers.forEach((w) => w.month && set.add(w.month));
    return Array.from(set).sort().reverse();
  }, [fees, expenses, waivers]);

  const summary = useMemo(
    () =>
      buildIncomeVsExpenseSummary({
        schoolId: school.id,
        monthFilter,
        collectedFees: fees,
        expenses,
        waivers,
      }),
    [school.id, monthFilter, fees, expenses, waivers]
  );

  const visibleExpenses = useMemo(
    () =>
      expenses
        .filter((e) => e.schoolId === school.id)
        .filter((e) => monthFilter === 'all' || e.month === monthFilter)
        .sort((a, b2) => b2.date.localeCompare(a.date)),
    [expenses, school.id, monthFilter]
  );

  const visibleWaivers = useMemo(
    () =>
      waivers
        .filter((w) => w.schoolId === school.id)
        .filter((w) => monthFilter === 'all' || w.month === monthFilter)
        .sort((a, b2) => b2.createdAtIso.localeCompare(a.createdAtIso)),
    [waivers, school.id, monthFilter]
  );

  const schoolStudents = useMemo(
    () => students.filter((s) => s.schoolId === school.id && s.status === 'active'),
    [students, school.id]
  );

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(expAmount);
    if (!expTitle.trim() || !Number.isFinite(amount) || amount <= 0) return;
    const maxVoucherNum = expenses.reduce((max, item) => {
      const m = /^V-(\d+)$/i.exec(item.voucherNo || '');
      const n = m ? Number(m[1]) : 0;
      return n > max ? n : max;
    }, 0);
    const record: SchoolExpenseRecord = {
      id: `EXP-${Date.now()}`,
      schoolId: school.id,
      date: expDate,
      month: expDate.slice(0, 7),
      category: expCategory,
      title: expTitle.trim(),
      amount: Math.round(amount),
      voucherNo: `V-${String(maxVoucherNum + 1).padStart(3, '0')}`,
      paidTo: expPaidTo.trim() || undefined,
      createdAtIso: new Date().toISOString(),
    };
    persistExpenses([record, ...expenses]);
    setExpTitle('');
    setExpAmount('');
    setExpPaidTo('');
  };

  const handleAddWaiver = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(waiverAmount);
    const stu = schoolStudents.find((s) => s.id === waiverStudentId);
    if (!stu || !waiverReason.trim() || !Number.isFinite(amount) || amount <= 0) return;
    const record: FeeWaiverRecord = {
      id: `WAV-${Date.now()}`,
      schoolId: school.id,
      studentId: stu.id,
      studentName: stu.nameBn || stu.nameEn,
      className: stu.className,
      month: waiverMonth,
      reason: waiverReason.trim(),
      amount: Math.round(amount),
      approvedBy: school.headTeacher || 'School Admin',
      createdAtIso: new Date().toISOString(),
    };
    persistWaivers([record, ...waivers]);
    setWaiverAmount('');
    setWaiverReason('');
  };

  const downloadCsv = () => {
    const csv =
      subTab === 'expenses'
        ? schoolExpensesToCsv(visibleExpenses, lang)
        : feeWaiversToCsv(visibleWaivers, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download =
      subTab === 'expenses'
        ? `school-expenses-${school.code || school.id}-${monthFilter}.csv`
        : `fee-waivers-${school.code || school.id}-${monthFilter}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    setIsPrinting(true);
    document.body.classList.add('printing-expenses-report');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderPrintableReport = () => (
    <div className="text-slate-900 bg-white space-y-4">
      <div className="text-center border-b-2 border-slate-800 pb-2">
        <div className="text-base font-extrabold">
          {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
        </div>
        <div className="text-xs font-bold">
          {b('মাসিক আয়-ব্যয় ও ফি মওকুফ বিবরণী', 'Monthly Income, Expense & Fee Waiver Report', lang)}
        </div>
        <div className="text-[10px] text-slate-600 mt-0.5">
          {b('মাস:', 'Month:', lang)} {monthFilter === 'all' ? b('সকল মাস', 'All Months', lang) : monthFilter}
          {' · '}
          {b('তারিখ:', 'Printed:', lang)} {new Date().toISOString().slice(0, 10)}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 text-center text-[11px] tabular-nums">
        <div className="border border-slate-300 rounded p-2">
          <div className="text-slate-500">{b('মোট আয়', 'Income', lang)}</div>
          <div className="font-bold">৳{summary.totalIncome.toLocaleString()}</div>
        </div>
        <div className="border border-slate-300 rounded p-2">
          <div className="text-slate-500">{b('মোট খরচ', 'Expense', lang)}</div>
          <div className="font-bold">৳{summary.totalExpense.toLocaleString()}</div>
        </div>
        <div className="border border-slate-300 rounded p-2">
          <div className="text-slate-500">{b('ফি মওকুফ', 'Waivers', lang)}</div>
          <div className="font-bold">৳{summary.totalWaivers.toLocaleString()}</div>
        </div>
        <div className="border border-slate-300 rounded p-2 bg-slate-50">
          <div className="text-slate-500">{b('নীট স্থিতি', 'Net Balance', lang)}</div>
          <div className="font-extrabold">৳{summary.netBalance.toLocaleString()}</div>
        </div>
      </div>

      {visibleExpenses.length > 0 && (
        <div>
          <h3 className="text-xs font-bold mb-1">{b('খরচের তালিকা', 'Expenses Ledger', lang)}</h3>
          <table className="w-full text-[10px] border-collapse border border-slate-400">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1 text-left">{b('তারিখ', 'Date', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-left">{b('ভাউচার', 'Voucher', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-left">{b('খাত', 'Category', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-left">{b('বিবরণ', 'Title', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{b('পরিমাণ', 'Amount', lang)}</th>
              </tr>
            </thead>
            <tbody>
              {visibleExpenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="border border-slate-300 px-2 py-1 tabular-nums">{exp.date}</td>
                  <td className="border border-slate-300 px-2 py-1 font-mono">{exp.voucherNo}</td>
                  <td className="border border-slate-300 px-2 py-1">{EXPENSE_CATEGORY_LABELS[exp.category]?.[lang]}</td>
                  <td className="border border-slate-300 px-2 py-1">{exp.title}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">৳{exp.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {visibleWaivers.length > 0 && (
        <div>
          <h3 className="text-xs font-bold mb-1">{b('ফি মওকুফ তালিকা', 'Fee Waivers', lang)}</h3>
          <table className="w-full text-[10px] border-collapse border border-slate-400">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-300 px-2 py-1 text-left">{b('মাস', 'Month', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-left">{b('শিক্ষার্থী', 'Student', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-left">{b('কারণ', 'Reason', lang)}</th>
                <th className="border border-slate-300 px-2 py-1 text-right">{b('মওকুফ', 'Amount', lang)}</th>
              </tr>
            </thead>
            <tbody>
              {visibleWaivers.map((w) => (
                <tr key={w.id}>
                  <td className="border border-slate-300 px-2 py-1 tabular-nums">{w.month}</td>
                  <td className="border border-slate-300 px-2 py-1">{w.studentName} ({w.className})</td>
                  <td className="border border-slate-300 px-2 py-1">{w.reason}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">৳{w.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-2 gap-12 pt-10 text-center text-[10px] text-slate-700">
        <div className="border-t border-slate-400 pt-1">{b('হিসাবরক্ষক', 'Accountant', lang)}</div>
        <div className="border-t border-slate-400 pt-1">{b('প্রধান শিক্ষক', 'Head Teacher', lang)}</div>
      </div>
    </div>
  );

  return (
    <>
      <section
        data-testid="school-expenses-waivers-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('মাসিক খরচ, ফি মওকুফ ও আয়-ব্যয় হিসাব', 'Monthly Expenses, Fee Waivers & Balance', lang)}
              </h2>
              <p className="text-[11px] text-slate-500">
                {b(
                  'Spark ফ্রি মোড: লোকাল অফলাইন লেজারে সংরক্ষিত হয় (কোনো অতিরিক্ত Firestore খরচ নেই)।',
                  'Spark Free mode: stored safely in local ledger with zero extra Firestore quota.',
                  lang
                )}
              </p>
            </div>
          </div>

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
            <button
              type="button"
              onClick={downloadCsv}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{b('A4 রিপোর্ট', 'Print A4', lang)}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3">
            <div className="text-slate-500">{b('মোট আদায় (আয়)', 'Total Income', lang)}</div>
            <div className="text-base font-bold text-emerald-700 dark:text-emerald-400">
              ৳{summary.totalIncome.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3">
            <div className="text-slate-500">{b('মোট খরচ', 'Total Expense', lang)}</div>
            <div className="text-base font-bold text-rose-600 dark:text-rose-400">
              ৳{summary.totalExpense.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-3">
            <div className="text-slate-500">{b('ফি মওকুফ', 'Fee Waivers', lang)}</div>
            <div className="text-base font-bold text-amber-700 dark:text-amber-400">
              ৳{summary.totalWaivers.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
            <div className="text-slate-500">{b('নীট স্থিতি', 'Net Balance', lang)}</div>
            <div className={`text-base font-bold ${summary.netBalance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600 dark:text-rose-400'}`}>
              ৳{summary.netBalance.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('expenses')}
            className={`px-3 py-2 text-xs font-bold border-b-2 cursor-pointer ${
              subTab === 'expenses'
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500'
            }`}
          >
            {b(`খরচের খাতা (${visibleExpenses.length})`, `Expenses (${visibleExpenses.length})`, lang)}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('waivers')}
            className={`px-3 py-2 text-xs font-bold border-b-2 cursor-pointer ${
              subTab === 'waivers'
                ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                : 'border-transparent text-slate-500'
            }`}
          >
            {b(`ফি মওকুফ (${visibleWaivers.length})`, `Fee Waivers (${visibleWaivers.length})`, lang)}
          </button>
        </div>

        {subTab === 'expenses' ? (
          <div className="space-y-3">
            <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
              <input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as SchoolExpenseCategory)}
                className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                {(Object.keys(EXPENSE_CATEGORY_LABELS) as SchoolExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>{EXPENSE_CATEGORY_LABELS[cat][lang]}</option>
                ))}
              </select>
              <input
                type="text"
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder={b('খরচের বিবরণ', 'Expense title', lang)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 sm:col-span-2"
              />
              <input
                type="number"
                min={1}
                value={expAmount}
                onChange={(e) => setExpAmount(e.target.value)}
                placeholder={b('টাকা', 'Amount', lang)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{b('যোগ করুন', 'Add', lang)}</span>
              </button>
            </form>

            {visibleExpenses.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                {b('এখনো কোনো খরচ যোগ করা হয়নি।', 'No expense entries recorded yet.', lang)}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="px-2 py-2">{b('তারিখ', 'Date', lang)}</th>
                      <th className="px-2 py-2">{b('ভাউচার', 'Voucher', lang)}</th>
                      <th className="px-2 py-2">{b('খাত', 'Category', lang)}</th>
                      <th className="px-2 py-2">{b('বিবরণ', 'Title', lang)}</th>
                      <th className="px-2 py-2 text-right">{b('টাকা', 'Amount', lang)}</th>
                      <th className="px-2 py-2 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleExpenses.map((exp) => {
                      const isEditing = editingExpId === exp.id;
                      return (
                        <tr key={exp.id}>
                          <td className="px-2 py-2 tabular-nums whitespace-nowrap">{exp.date}</td>
                          <td className="px-2 py-2 font-mono">{exp.voucherNo}</td>
                          <td className="px-2 py-2">
                            {isEditing ? (
                              <select
                                value={editExpCategory}
                                onChange={(e) => setEditExpCategory(e.target.value as SchoolExpenseCategory)}
                                className="h-7 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px]"
                              >
                                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, labels]) => (
                                  <option key={k} value={k}>
                                    {labels[lang]}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              EXPENSE_CATEGORY_LABELS[exp.category]?.[lang]
                            )}
                          </td>
                          <td className="px-2 py-2 font-semibold">
                            {isEditing ? (
                              <input
                                type="text"
                                value={editExpTitle}
                                onChange={(e) => setEditExpTitle(e.target.value)}
                                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] w-full min-w-[120px]"
                              />
                            ) : (
                              exp.title
                            )}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums font-bold text-rose-600 dark:text-rose-400">
                            {isEditing ? (
                              <input
                                type="number"
                                min={1}
                                value={editExpAmount}
                                onChange={(e) => setEditExpAmount(e.target.value)}
                                className="h-7 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-[11px] w-24 text-right"
                              />
                            ) : (
                              `৳${exp.amount.toLocaleString()}`
                            )}
                          </td>
                          <td className="px-2 py-2 text-right whitespace-nowrap">
                            {isEditing ? (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={b('সংরক্ষণ', 'Save', lang)}
                                  onClick={() => {
                                    const amt = Number(editExpAmount);
                                    if (!editExpTitle.trim() || !Number.isFinite(amt) || amt <= 0) return;
                                    persistExpenses(
                                      expenses.map((x) =>
                                        x.id === exp.id
                                          ? {
                                              ...x,
                                              category: editExpCategory,
                                              title: editExpTitle.trim(),
                                              amount: Math.round(amt),
                                            }
                                          : x
                                      )
                                    );
                                    setEditingExpId(null);
                                  }}
                                  className="p-1 text-emerald-600 hover:text-emerald-700 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={b('বাতিল', 'Cancel', lang)}
                                  onClick={() => setEditingExpId(null)}
                                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingExpId(exp.id);
                                    setEditExpCategory(exp.category);
                                    setEditExpTitle(exp.title);
                                    setEditExpAmount(String(exp.amount));
                                  }}
                                  aria-label={b('সম্পাদনা', 'Edit', lang)}
                                  className="p-1 text-slate-400 hover:text-blue-600 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => persistExpenses(expenses.filter((x) => x.id !== exp.id))}
                                  aria-label={b('মুছুন', 'Delete', lang)}
                                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <form onSubmit={handleAddWaiver} className="grid grid-cols-1 sm:grid-cols-6 gap-2 text-xs">
              <select
                value={waiverStudentId}
                onChange={(e) => setWaiverStudentId(e.target.value)}
                required
                className="h-9 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 sm:col-span-2"
              >
                <option value="">{b('শিক্ষার্থী নির্বাচন করুন', 'Select Student', lang)}</option>
                {schoolStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nameBn || s.nameEn} ({s.className} · #{s.roll})
                  </option>
                ))}
              </select>
              <input
                type="month"
                value={waiverMonth}
                onChange={(e) => setWaiverMonth(e.target.value)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="text"
                value={waiverReason}
                onChange={(e) => setWaiverReason(e.target.value)}
                placeholder={b('মওকুফের কারণ', 'Reason', lang)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="number"
                min={1}
                value={waiverAmount}
                onChange={(e) => setWaiverAmount(e.target.value)}
                placeholder={b('টাকা', 'Amount', lang)}
                required
                className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 h-9 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{b('মওকুফ দিন', 'Grant', lang)}</span>
              </button>
            </form>

            {visibleWaivers.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">
                {b('কোনো ফি মওকুফ রেকর্ড নেই।', 'No fee waiver records yet.', lang)}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="px-2 py-2">{b('মাস', 'Month', lang)}</th>
                      <th className="px-2 py-2">{b('শিক্ষার্থী', 'Student', lang)}</th>
                      <th className="px-2 py-2">{b('কারণ', 'Reason', lang)}</th>
                      <th className="px-2 py-2">{b('অনুমোদনকারী', 'Approved By', lang)}</th>
                      <th className="px-2 py-2 text-right">{b('মওকুফ', 'Amount', lang)}</th>
                      <th className="px-2 py-2 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleWaivers.map((w) => (
                      <tr key={w.id}>
                        <td className="px-2 py-2 tabular-nums">{w.month}</td>
                        <td className="px-2 py-2 font-semibold">{w.studentName} ({w.className})</td>
                        <td className="px-2 py-2">{w.reason}</td>
                        <td className="px-2 py-2 text-slate-500">{w.approvedBy}</td>
                        <td className="px-2 py-2 text-right tabular-nums font-bold text-amber-700 dark:text-amber-400">
                          ৳{w.amount.toLocaleString()}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => persistWaivers(waivers.filter((x) => x.id !== w.id))}
                            aria-label={b('মুছুন', 'Delete', lang)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="expenses-report-print-portal hidden">{renderPrintableReport()}</div>,
          document.body
        )}
    </>
  );
};
