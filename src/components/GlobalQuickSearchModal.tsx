import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Search, UserCheck, Users, Wallet, X } from 'lucide-react';
import type {
  FeeRecord,
  Language,
  NoticeItem,
  Role,
  StudentRecord,
  TeacherRecord,
} from '../types';
import { b } from '../i18n/translations';

export interface GlobalQuickSearchModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  role: Role;
  students: StudentRecord[];
  teachers: TeacherRecord[];
  fees: FeeRecord[];
  notices: NoticeItem[];
  onNavigateTab: (tab: string) => void;
}

interface QuickItem {
  id: string;
  group: 'nav' | 'student' | 'teacher' | 'fee' | 'notice';
  title: string;
  subtitle: string;
  targetTab: string;
}

export const GlobalQuickSearchModal: React.FC<GlobalQuickSearchModalProps> = ({
  open,
  onClose,
  lang,
  role,
  students,
  teachers,
  fees,
  notices,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const items = useMemo<QuickItem[]>(() => {
    const out: QuickItem[] = [];
    const navMap: Array<{ tab: string; bn: string; en: string; roles: Role[] }> = [
      { tab: 'dashboard', bn: 'ড্যাশবোর্ড', en: 'Dashboard', roles: ['central_admin', 'school_admin', 'teacher', 'guardian'] },
      { tab: 'students', bn: 'শিক্ষার্থী ডিরেক্টরি ও রোস্টার', en: 'Students Directory & Roster', roles: ['central_admin', 'school_admin'] },
      { tab: 'teachers', bn: 'শিক্ষক ব্যবস্থাপনা ও মাসিক হাজিরা', en: 'Teachers & Monthly Attendance', roles: ['central_admin', 'school_admin'] },
      { tab: 'attendance', bn: 'হাজিরা ও মাসিক রেজিস্টার', en: 'Attendance & Monthly Register', roles: ['school_admin', 'teacher', 'guardian'] },
      { tab: 'exams', bn: 'পরীক্ষা, প্রবেশপত্র ও আসন বিন্যাস', en: 'Exams, Admit Cards & Seat Plan', roles: ['school_admin'] },
      { tab: 'results', bn: 'ফলাফল ও রিপোর্ট কার্ড', en: 'Results & Report Cards', roles: ['school_admin', 'guardian'] },
      { tab: 'finance', bn: 'আর্থিক, ফি, খরচ ও মওকুফ', en: 'Finance, Fees, Expenses & Waivers', roles: ['school_admin'] },
      { tab: 'fees', bn: 'ফি ও রসিদ', en: 'Fees & Receipts', roles: ['guardian'] },
      { tab: 'classwork', bn: 'ক্লাসওয়ার্ক ও স্মার্ট টিচিং অ্যাসিস্ট্যান্ট', en: 'Classwork & Smart Teaching Assistant', roles: ['teacher'] },
      { tab: 'exam_routine', bn: 'পরীক্ষার রুটিন ও প্রবেশপত্র', en: 'Exam Routine & Admit Cards', roles: ['teacher'] },
      { tab: 'documents', bn: 'সার্টিফিকেট ও অফলাইন ব্যাকআপ', en: 'Documents & Offline Backup', roles: ['school_admin'] },
      { tab: 'notices', bn: 'নোটিশ ও অভিভাবক বার্তা', en: 'Notices & Messages', roles: ['central_admin', 'school_admin', 'teacher', 'guardian'] },
      { tab: 'settings', bn: 'সেটিংস ও নিরাপত্তা', en: 'Settings & Security', roles: ['central_admin', 'school_admin', 'teacher', 'guardian'] },
    ];

    navMap
      .filter((n) => n.roles.includes(role))
      .forEach((n) => {
        out.push({
          id: `nav-${n.tab}`,
          group: 'nav',
          title: b(n.bn, n.en, lang),
          subtitle: b('দ্রুত নেভিগেশন', 'Quick navigation', lang),
          targetTab: n.tab,
        });
      });

    if (role !== 'guardian') {
      students.slice(0, 60).forEach((s) => {
        out.push({
          id: `stu-${s.id}`,
          group: 'student',
          title: `${s.nameBn || s.nameEn} (${s.className})`,
          subtitle: `${b('রোল', 'Roll', lang)} ${s.roll} · ${s.guardianMobile || s.permanentId}`,
          targetTab: role === 'teacher' ? 'my_students' : 'students',
        });
      });
    }

    if (role === 'central_admin' || role === 'school_admin') {
      teachers.slice(0, 40).forEach((t) => {
        out.push({
          id: `tch-${t.id}`,
          group: 'teacher',
          title: t.nameBn || t.nameEn,
          subtitle: `${t.designation} · ${t.mobile || t.teacherCode}`,
          targetTab: 'teachers',
        });
      });
    }

    if (role === 'school_admin' || role === 'guardian') {
      fees.slice(0, 40).forEach((f) => {
        out.push({
          id: `fee-${f.id}`,
          group: 'fee',
          title: `${f.receiptNo} — ${f.studentName}`,
          subtitle: `${b(f.categoryBn, f.categoryEn, lang)} · ${f.month} · ৳${f.totalAmount}`,
          targetTab: role === 'guardian' ? 'fees' : 'finance',
        });
      });
    }

    notices.slice(0, 20).forEach((n) => {
      out.push({
        id: `ntc-${n.id}`,
        group: 'notice',
        title: b(n.titleBn, n.titleEn, lang),
        subtitle: n.date || b('নোটিশ', 'Notice', lang),
        targetTab: 'notices',
      });
    });

    return out;
  }, [lang, role, students, teachers, fees, notices]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [items, query]);

  if (!open) return null;

  const renderIcon = (group: QuickItem['group']) => {
    if (group === 'student') return <Users className="w-4 h-4 text-teal-600 shrink-0" />;
    if (group === 'teacher') return <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />;
    if (group === 'fee') return <Wallet className="w-4 h-4 text-amber-600 shrink-0" />;
    if (group === 'notice') return <Bell className="w-4 h-4 text-rose-600 shrink-0" />;
    return <Search className="w-4 h-4 text-slate-400 shrink-0" />;
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter' && filtered.length > 0) {
      e.preventDefault();
      const target = filtered[Math.min(activeIndex, filtered.length - 1)];
      if (target) {
        onNavigateTab(target.targetTab);
        onClose();
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] bg-slate-950/60 p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label={b('দ্রুত অনুসন্ধান', 'Global quick search', lang)}
      data-testid="global-quick-search-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            aria-label={b('অনুসন্ধান ইনপুট', 'Search input', lang)}
            placeholder={b(
              'শিক্ষার্থী, শিক্ষক, রসিদ, নোটিশ বা মেনু খুঁজুন... (↑↓ Enter · Esc বন্ধ)',
              'Search students, teachers, receipts, notices or pages... (↑↓ Enter · Esc)',
              lang
            )}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={b('বন্ধ করুন', 'Close', lang)}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          role="listbox"
          aria-label={b('অনুসন্ধানের ফলাফল', 'Search results', lang)}
          className="max-h-[55vh] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
        >
          {filtered.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              {b('কোনো ফলাফল পাওয়া যায়নি।', 'No matching results found.', lang)}
            </p>
          ) : (
            filtered.map((item, idx) => {
              const isActive = idx === Math.min(activeIndex, filtered.length - 1);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onNavigateTab(item.targetTab);
                    onClose();
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition cursor-pointer ${
                    isActive
                      ? 'bg-teal-50 dark:bg-teal-950/50'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                  }`}
                >
                  {renderIcon(item.group)}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
