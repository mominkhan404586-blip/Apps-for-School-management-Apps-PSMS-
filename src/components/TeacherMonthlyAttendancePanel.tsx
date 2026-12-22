import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarCheck2, Download, Printer } from 'lucide-react';
import type { Language, SchoolRecord, TeacherAttendanceLog, TeacherRecord } from '../types';
import { b } from '../i18n/translations';
import { isStaticHostedWithoutBackend } from '../utils/deploymentConfig';
import { authorizedApiFetch, hasActiveApiAuthSession } from '../utils/apiAuthClient';
import {
  buildTeacherMonthlyAttendanceMatrix,
  teacherAttendanceMatrixToCsv,
  type TeacherDailyCode,
} from '../utils/schoolOperationsPackEngine';

export interface TeacherMonthlyAttendancePanelProps {
  lang: Language;
  school: SchoolRecord;
  teachers: TeacherRecord[];
  logs?: TeacherAttendanceLog[];
}

const CYCLE_ORDER: TeacherDailyCode[] = ['', 'P', 'L', 'LV', 'A'];

export const TeacherMonthlyAttendancePanel: React.FC<TeacherMonthlyAttendancePanelProps> = ({
  lang,
  school,
  teachers,
  logs = [],
}) => {
  const storageKey = `psms_teacher_att_overrides_v1_${school.id}`;
  const now = useMemo(() => new Date(), []);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [overrides, setOverrides] = useState<Record<string, TeacherDailyCode>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, TeacherDailyCode>) : {};
    } catch {
      return {};
    }
  });
  const [isPrinting, setIsPrinting] = useState(false);
  const dirtyOverridesRef = useRef(false);

  useEffect(() => {
    dirtyOverridesRef.current = false;
    let active = true;
    if (!isStaticHostedWithoutBackend()) {
      void hasActiveApiAuthSession().then((hasAuth) => {
        if (!hasAuth || !active) return;
        authorizedApiFetch(`/api/operations/ledger?schoolId=${encodeURIComponent(school.id)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!active || dirtyOverridesRef.current || !data?.ok || !data.teacherAttendanceOverrides) return;
            const serverMap = data.teacherAttendanceOverrides as Record<string, TeacherDailyCode>;
            if (Object.keys(serverMap).length > 0) {
              setOverrides(serverMap);
              try {
                window.localStorage.setItem(storageKey, JSON.stringify(serverMap));
              } catch {
                // ignore
              }
            }
          })
          .catch(() => {});
      });
    }
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-teacher-attendance');
      setIsPrinting(false);
    };
    const onRestored = (ev: Event) => {
      const detail = (ev as CustomEvent<{ schoolId?: string }>).detail;
      if (!detail?.schoolId || detail.schoolId === school.id) {
        try {
          const raw = window.localStorage.getItem(storageKey);
          const restored = raw ? (JSON.parse(raw) as Record<string, TeacherDailyCode>) : {};
          dirtyOverridesRef.current = true;
          setOverrides(restored);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('afterprint', handleAfterPrint);
    window.addEventListener('psms:operations-restored', onRestored);
    return () => {
      active = false;
      window.removeEventListener('afterprint', handleAfterPrint);
      window.removeEventListener('psms:operations-restored', onRestored);
      document.body.classList.remove('printing-teacher-attendance');
    };
  }, [storageKey, school.id]);

  const matrix = useMemo(
    () =>
      buildTeacherMonthlyAttendanceMatrix({
        schoolId: school.id,
        teachers,
        logs,
        overrides,
        year,
        month,
      }),
    [school.id, teachers, logs, overrides, year, month]
  );

  const toggleCell = (teacherId: string, day: number) => {
    const dateIso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const key = `${teacherId}:${dateIso}`;
    const current = overrides[key] ?? '';
    const nextCode = CYCLE_ORDER[(CYCLE_ORDER.indexOf(current) + 1) % CYCLE_ORDER.length];
    const next = { ...overrides, [key]: nextCode };
    if (!nextCode) delete next[key];
    dirtyOverridesRef.current = true;
    setOverrides(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
    if (!isStaticHostedWithoutBackend()) {
      void hasActiveApiAuthSession().then((hasAuth) => {
        if (!hasAuth) return;
        authorizedApiFetch('/api/operations/ledger', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ schoolId: school.id, teacherAttendanceOverrides: next }),
        }).catch(() => {});
      });
    }
  };

  const handleDownloadCsv = () => {
    if (matrix.rows.length === 0) return;
    const csv = teacherAttendanceMatrixToCsv(matrix, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teacher-attendance-${school.code || school.id}-${year}-${String(month).padStart(2, '0')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    if (matrix.rows.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-teacher-attendance');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const codeClass = (code: TeacherDailyCode) => {
    if (code === 'P') return 'text-emerald-700 dark:text-emerald-400 font-bold';
    if (code === 'L') return 'text-amber-700 dark:text-amber-400 font-bold';
    if (code === 'LV') return 'text-sky-700 dark:text-sky-400 font-bold';
    if (code === 'A') return 'text-rose-600 dark:text-rose-400 font-bold';
    return 'text-slate-300 dark:text-slate-600';
  };

  const renderGrid = (isPrintView: boolean) => (
    <div className={isPrintView ? 'text-slate-900 bg-white' : ''}>
      {isPrintView && (
        <div className="text-center border-b-2 border-slate-800 pb-2 mb-2">
          <div className="text-sm font-extrabold">
            {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
          </div>
          <div className="text-[11px] font-bold">
            {b('শিক্ষকদের মাসিক হাজিরা রেজিস্টার', 'Teacher Monthly Attendance Register', lang)} · {year}-{String(month).padStart(2, '0')}
          </div>
        </div>
      )}
      <div className={isPrintView ? '' : 'overflow-x-auto'}>
        <table className={`w-full border-collapse ${isPrintView ? 'text-[8px] border border-slate-400' : 'text-[10px]'}`}>
          <thead>
            <tr className={isPrintView ? 'bg-slate-100' : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'}>
              <th className="border border-slate-200 dark:border-slate-700 px-1.5 py-1 text-left whitespace-nowrap">
                {b('শিক্ষক', 'Teacher', lang)}
              </th>
              {matrix.dayNumbers.map((d) => (
                <th key={d} className="border border-slate-200 dark:border-slate-700 px-0.5 py-1 text-center tabular-nums min-w-[20px]">
                  {d}
                </th>
              ))}
              <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center">P</th>
              <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center">L</th>
              <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center">LV</th>
              <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center">A</th>
              <th className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center">%</th>
            </tr>
          </thead>
          <tbody>
            {matrix.rows.map((r) => (
              <tr key={r.teacherId} className="break-inside-avoid">
                <td className="border border-slate-200 dark:border-slate-700 px-1.5 py-1 whitespace-nowrap font-semibold">
                  {lang === 'bn' ? r.nameBn : r.nameEn}
                </td>
                {matrix.dayNumbers.map((d) => {
                  const code = r.days[d];
                  return (
                    <td
                      key={d}
                      className="border border-slate-200 dark:border-slate-700 p-0 text-center"
                    >
                      {isPrintView ? (
                        <span className="inline-block py-0.5">{code || ''}</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleCell(r.teacherId, d)}
                          title={b('ক্লিক করে পরিবর্তন করুন (P / L / LV / A)', 'Click to cycle P / L / LV / A', lang)}
                          className={`w-full h-6 text-[9px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${codeClass(code)}`}
                        >
                          {code || '·'}
                        </button>
                      )}
                    </td>
                  );
                })}
                <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                  {r.presentCount}
                </td>
                <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center tabular-nums text-amber-700 dark:text-amber-400">
                  {r.lateCount}
                </td>
                <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center tabular-nums text-sky-700 dark:text-sky-400">
                  {r.leaveCount}
                </td>
                <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center tabular-nums text-rose-600 dark:text-rose-400">
                  {r.absentCount}
                </td>
                <td className="border border-slate-200 dark:border-slate-700 px-1 py-1 text-center tabular-nums font-bold">
                  {r.ratePct}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {isPrintView && (
        <div className="flex justify-between items-center text-[9px] text-slate-600 mt-4 pt-6">
          <span>P = Present · L = Late · LV = Leave · A = Absent</span>
          <span className="border-t border-slate-400 px-8 pt-1">
            {b('প্রধান শিক্ষকের স্বাক্ষর', 'Head Teacher Signature', lang)}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <>
      <section
        data-testid="teacher-monthly-attendance-panel"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 no-print"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('শিক্ষকদের মাসিক হাজিরা রেজিস্টার', 'Teacher Monthly Attendance Register', lang)}
              </h2>
              <p className="text-[11px] text-slate-500">
                {b(
                  'যেকোনো তারিখের ঘরে ক্লিক করে P / L / LV / A চিহ্নিত করুন।',
                  'Click any day cell to cycle P / L / LV / A.',
                  lang
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`}
              onChange={(e) => {
                const [y, m] = e.target.value.split('-').map(Number);
                if (y && m) {
                  setYear(y);
                  setMonth(m);
                }
              }}
              aria-label={b('মাস', 'Month', lang)}
              className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
            />
            <button
              type="button"
              onClick={handleDownloadCsv}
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
              <span>{b('A4 ল্যান্ডস্কেপ', 'Print A4', lang)}</span>
            </button>
          </div>
        </div>

        {matrix.rows.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">
            {b('এই বিদ্যালয়ে কোনো শিক্ষক পাওয়া যায়নি।', 'No teachers found for this school.', lang)}
          </p>
        ) : (
          renderGrid(false)
        )}
      </section>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="teacher-attendance-print-portal hidden">{renderGrid(true)}</div>,
          document.body
        )}
    </>
  );
};
