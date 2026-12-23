import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGrid, Printer, X } from 'lucide-react';
import type { ExamRecord, Language, SchoolRecord, StudentRecord } from '../types';
import { b } from '../i18n/translations';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { buildExamSeatPlanRooms } from '../utils/schoolOperationsPackEngine';

export interface ExamSeatPlanPrintModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  school: SchoolRecord;
  students: StudentRecord[];
  exam?: ExamRecord | null;
}

export const ExamSeatPlanPrintModal: React.FC<ExamSeatPlanPrintModalProps> = ({
  open,
  onClose,
  lang,
  school,
  students,
  exam,
}) => {
  const [classFilter, setClassFilter] = useState<string>('all');
  const [seatsPerRoom, setSeatsPerRoom] = useState<number>(20);
  const [roomsInput, setRoomsInput] = useState<string>('Room 101, Room 102, Room 103, Room 104');
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove('printing-seat-plan');
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => {
      window.removeEventListener('afterprint', handleAfterPrint);
      document.body.classList.remove('printing-seat-plan');
    };
  }, []);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    students.forEach((s) => {
      if (s.schoolId === school.id && s.className) set.add(s.className);
    });
    return Array.from(set).sort((a, b2) => a.localeCompare(b2));
  }, [students, school.id]);

  const rooms = useMemo(
    () =>
      buildExamSeatPlanRooms({
        students,
        schoolId: school.id,
        classFilter,
        roomLabels: roomsInput.split(','),
        seatsPerRoom,
      }),
    [students, school.id, classFilter, roomsInput, seatsPerRoom]
  );

  if (!open) return null;

  const handlePrint = () => {
    if (rooms.length === 0) return;
    setIsPrinting(true);
    document.body.classList.add('printing-seat-plan');
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const renderSeatPlan = () => (
    <div className="space-y-6 text-slate-900">
      {rooms.map((room, rIdx) => (
        <section
          key={room.roomLabel}
          className={`bg-white border-2 border-slate-400 rounded-xl p-4 space-y-3 ${
            rIdx < rooms.length - 1 ? 'break-after-page' : ''
          }`}
        >
          <div className="text-center border-b-2 border-slate-800 pb-2">
            <div className="flex justify-center mb-1">
              <SchoolLogoBadge
                school={school}
                expectedSchoolId={school.id}
                sizeClass="w-10 h-10"
                roundedClass="rounded-lg"
                iconClass="w-5 h-5"
                printFriendly
              />
            </div>
            <div className="text-sm font-extrabold">
              {lang === 'bn' ? school.nameBn : school.nameEn || school.nameBn}
            </div>
            <div className="text-xs font-bold">
              {exam ? b(exam.titleBn, exam.titleEn, lang) : b('পরীক্ষার আসন বিন্যাস', 'Exam Seat Plan', lang)}
              {' · '}
              {room.roomLabel}
            </div>
            <div className="text-[10px] text-slate-600">
              {b('মোট পরীক্ষার্থী:', 'Total Candidates:', lang)} {room.students.length}
              {room.startRoll !== null && room.endRoll !== null
                ? ` · ${b('রোল:', 'Roll:', lang)} ${room.startRoll}–${room.endRoll}`
                : ''}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {room.students.map((st, idx) => (
              <div
                key={st.id}
                className="border border-dashed border-slate-400 rounded-md p-2 text-center bg-slate-50/70 break-inside-avoid"
              >
                <div className="text-[9px] text-slate-500 font-semibold">
                  {b(`আসন #${idx + 1}`, `Seat #${idx + 1}`, lang)} · {room.roomLabel}
                </div>
                <div className="text-sm font-extrabold tabular-nums">
                  {b('রোল', 'Roll', lang)} {st.roll}
                </div>
                <div className="text-[10px] font-semibold truncate">
                  {lang === 'bn' ? st.nameBn || st.nameEn : st.nameEn || st.nameBn}
                </div>
                <div className="text-[9px] text-slate-600">
                  {st.className} {st.section ? `· ${st.section}` : ''}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 overflow-y-auto no-print"
        role="dialog"
        aria-modal="true"
        data-testid="exam-seat-plan-modal"
      >
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {b('পরীক্ষার আসন বিন্যাস ও ডেস্ক লেবেল প্রিন্ট', 'Exam Seat Plan & Desk Labels Print', lang)}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label={b('শ্রেণি', 'Class', lang)}
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold"
              >
                <option value="all">{b('সকল শ্রেণি', 'All Classes', lang)}</option>
                {classOptions.map((cls) => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
              <input
                type="number"
                min={4}
                max={120}
                value={seatsPerRoom}
                onChange={(e) => setSeatsPerRoom(Number(e.target.value) || 20)}
                aria-label={b('প্রতি কক্ষে আসন', 'Seats per room', lang)}
                className="h-8 w-20 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold tabular-nums"
              />
              <input
                type="text"
                value={roomsInput}
                onChange={(e) => setRoomsInput(e.target.value)}
                placeholder="Room 101, Room 102"
                aria-label={b('কক্ষ নম্বর', 'Room labels', lang)}
                className="h-8 w-44 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <button
                type="button"
                disabled={rooms.length === 0}
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{b(`প্রিন্ট (${rooms.length} কক্ষ)`, `Print (${rooms.length})`, lang)}</span>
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
          <div className="p-4 overflow-y-auto bg-slate-50/70 dark:bg-slate-950/40">
            {rooms.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">
                {b('আসন বিন্যাসের জন্য কোনো সক্রিয় শিক্ষার্থী নেই।', 'No active students found for seat plan.', lang)}
              </p>
            ) : (
              renderSeatPlan()
            )}
          </div>
        </div>
      </div>

      {isPrinting &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="seat-plan-print-portal hidden">{renderSeatPlan()}</div>,
          document.body
        )}
    </>
  );
};
