import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, MessageSquare, TrendingUp, Wallet } from 'lucide-react';
import type { FeeRecord, Language, StudentRecord } from '../types';
import { buildFeeAnalyticsSummary } from '../utils/feeAnalytics';
import { b } from '../i18n/translations';

interface FeeAnalyticsDashboardProps {
  lang: Language;
  fees: FeeRecord[];
  students: StudentRecord[];
  onOpenPendingFeesSms?: (classFilter?: string) => void;
}

const STATUS_BAR_COLORS: Record<'paid' | 'partial' | 'pending', string> = {
  paid: '#059669',
  partial: '#d97706',
  pending: '#dc2626',
};

export const FeeAnalyticsDashboard: React.FC<FeeAnalyticsDashboardProps> = ({
  lang,
  fees,
  students,
  onOpenPendingFeesSms,
}) => {
  const summary = useMemo(() => buildFeeAnalyticsSummary(fees, students), [fees, students]);

  const statusChartData = useMemo(
    () =>
      summary.statusBreakdown.map((item) => ({
        ...item,
        label: b(item.labelBn, item.labelEn, lang),
      })),
    [summary.statusBreakdown, lang]
  );

  const defaulterClasses = useMemo(
    () => summary.topDefaulterClasses.filter((c) => c.pending > 0).slice(0, 6),
    [summary.topDefaulterClasses]
  );

  return (
    <section
      data-testid="fee-analytics-dashboard"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {b(
                'ফি সংগ্রহ ও বকেয়া বিশ্লেষণ (Fee Analytics Dashboard)',
                'Fee Collection & Pending Dues Analytics',
                lang
              )}
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {b(
              'মাসিক সংগ্রহের প্রবণতা, বকেয়া স্থিতি এবং শীর্ষ বকেয়া শ্রেণিগুলোর বিশ্লেষণ।',
              'Monthly collection trends, pending fee breakdown, and top-defaulter classes.',
              lang
            )}
          </p>
        </div>
        {onOpenPendingFeesSms && (
          <button
            type="button"
            data-testid="open-pending-fee-sms-btn"
            onClick={() => onOpenPendingFeesSms('all')}
            disabled={summary.defaulterStudentCount === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>
              {b('বকেয়া অভিভাবকদের SMS', 'Send Due Fee SMS', lang)} ({summary.defaulterStudentCount})
            </span>
          </button>
        )}
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
          <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{b('আদায়ের হার', 'Collection Rate', lang)}</span>
          </div>
          <div className="text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
            {summary.collectionRatePct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {summary.paidRecordCount} {b('পরিশোধিত রসিদ', 'paid receipts', lang)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
          <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{b('মোট আদায়', 'Total Collected', lang)}</span>
          </div>
          <div className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
            ৳ {summary.totalCollected.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {b('মোট ধার্য:', 'Assessed:', lang)} ৳ {summary.totalAssessed.toLocaleString()}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
          <div className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            <span>{b('মোট বকেয়া', 'Pending Dues', lang)}</span>
          </div>
          <div className="text-xl font-extrabold tabular-nums text-red-600 dark:text-red-400 mt-1">
            ৳ {summary.totalPending.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {summary.unpaidRecordCount + summary.partialRecordCount}{' '}
            {b('টি বকেয়া রসিদ', 'open invoices', lang)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5">
          <div className="text-slate-500 dark:text-slate-400">
            {b('বকেয়া শিক্ষার্থী', 'Students With Dues', lang)}
          </div>
          <div className="text-xl font-extrabold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
            {summary.defaulterStudentCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {defaulterClasses[0]
              ? `${b('শীর্ষ বকেয়া:', 'Top due:', lang)} ${defaulterClasses[0].className}`
              : b('কোনো বকেয়া শ্রেণি নেই', 'No pending classes', lang)}
          </div>
        </div>
      </div>

      {fees.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {b(
            'এখনো এই বিদ্যালয়ের কোনো ফি রেকর্ড তৈরি হয়নি। ফি রেকর্ড যুক্ত হলে মাসিক চার্ট ও বকেয়া শ্রেণির তালিকা স্বয়ংক্রিয়ভাবে দেখাবে।',
            'No fee records recorded for this school yet. Charts and class defaulter insights will populate automatically once invoices are added.',
            lang
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {/* Monthly Collection vs Pending Trend */}
          <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                {b(
                  'মাসিক সংগ্রহ ও বকেয়া প্রবণতা (Monthly Collection Trend)',
                  'Monthly Collection & Pending Trend',
                  lang
                )}
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                  {b('আদায়', 'Collected', lang)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
                  {b('বকেয়া', 'Pending', lang)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-xs bg-blue-700 inline-block" />
                  {b('ধার্য', 'Assessed', lang)}
                </span>
              </div>
            </div>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={summary.monthlyTrends}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: unknown) => `৳ ${Number(value ?? 0).toLocaleString()}`}
                  />
                  <Bar
                    dataKey="collected"
                    name={b('আদায় (৳)', 'Collected (৳)', lang)}
                    fill="#059669"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="pending"
                    name={b('বকেয়া (৳)', 'Pending (৳)', lang)}
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                  />
                  <Line
                    type="monotone"
                    dataKey="assessed"
                    name={b('ধার্য (৳)', 'Assessed (৳)', lang)}
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Pending vs Paid Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">
              {b('পেমেন্ট অবস্থা বিশ্লেষণ (Payment Status)', 'Payment Status Breakdown', lang)}
            </h3>
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={statusChartData}
                  margin={{ top: 8, right: 10, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value: unknown) => `৳ ${Number(value ?? 0).toLocaleString()}`}
                  />
                  <Bar dataKey="amount" name={b('পরিমাণ (৳)', 'Amount (৳)', lang)} radius={[6, 6, 0, 0]}>
                    {statusChartData.map((entry) => (
                      <Cell key={entry.key} fill={STATUS_BAR_COLORS[entry.key]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top-Defaulter Classes Chart & Actionable Table */}
          <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                {b(
                  'সর্বোচ্চ বকেয়া শ্রেণি তালিকা (Top-Defaulter Classes)',
                  'Top-Defaulter Classes',
                  lang
                )}
              </h3>
              <span className="text-[11px] text-slate-500">
                {defaulterClasses.length > 0
                  ? b(
                      `মোট ${defaulterClasses.length}টি শ্রেণিতে বকেয়া রয়েছে`,
                      `${defaulterClasses.length} classes with pending dues`,
                      lang
                    )
                  : b('সকল শ্রেণির ফি পরিশোধিত', 'All classes settled', lang)}
              </span>
            </div>

            {defaulterClasses.length === 0 ? (
              <div className="py-5 text-center text-xs text-emerald-700 dark:text-emerald-400 font-semibold bg-emerald-50/50 dark:bg-emerald-950/20 rounded-xl">
                {b('বর্তমানে কোনো শ্রেণিতে বকেয়া ফি নেই।', 'No classes have pending fees right now.', lang)}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                <div className="h-56 w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={defaulterClasses}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.45} />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis type="category" dataKey="className" width={88} tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value: unknown) => `৳ ${Number(value ?? 0).toLocaleString()}`}
                      />
                      <Bar
                        dataKey="pending"
                        name={b('বকেয়া (৳)', 'Pending (৳)', lang)}
                        fill="#dc2626"
                        radius={[0, 6, 6, 0]}
                        barSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 px-2.5 font-semibold">{b('শ্রেণি', 'Class', lang)}</th>
                        <th className="py-2 px-2.5 font-semibold text-right">
                          {b('বকেয়া ছাত্র/ছাত্রী', 'Defaulters', lang)}
                        </th>
                        <th className="py-2 px-2.5 font-semibold text-right">
                          {b('বকেয়া (৳)', 'Pending', lang)}
                        </th>
                        <th className="py-2 px-2.5 font-semibold text-right">
                          {b('আদায় (%)', 'Rate', lang)}
                        </th>
                        {onOpenPendingFeesSms && (
                          <th className="py-2 px-2.5 font-semibold text-right">
                            {b('বার্তা', 'Notify', lang)}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {defaulterClasses.map((row) => (
                        <tr key={row.className}>
                          <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-white">
                            {row.className}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums">{row.defaulterCount}</td>
                          <td className="py-2 px-2.5 text-right tabular-nums font-bold text-red-600 dark:text-red-400">
                            ৳ {row.pending.toLocaleString()}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {row.collectionRatePct}%
                          </td>
                          {onOpenPendingFeesSms && (
                            <td className="py-2 px-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => onOpenPendingFeesSms(row.className)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 font-semibold cursor-pointer"
                              >
                                <MessageSquare className="w-3 h-3 shrink-0" />
                                <span>{b('বকেয়া SMS', 'Due SMS', lang)}</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
