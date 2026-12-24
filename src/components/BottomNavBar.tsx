import React, { useEffect, useState } from 'react';
import {
  Archive,
  Award,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  Database,
  FileBarChart2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  History,
  Layers,
  LayoutDashboard,
  Lock,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  QrCode,
  School,
  Send,
  Settings,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserCheck,
  UserCircle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { Language, Role } from '../types';
import { b } from '../i18n/translations';
import {
  getBottomNavConfig,
  isMoreDrawerTabActive,
  type BottomNavIconKey,
} from '../utils/bottomNavConfig';

interface BottomNavBarProps {
  role: Role;
  activeTab: string;
  lang: Language;
  onSelectTab: (tab: string) => void;
  unreadAlertsCount?: number;
  showUpdateBadge?: boolean;
}

const renderNavIcon = (icon: BottomNavIconKey, className = 'w-4 h-4') => {
  switch (icon) {
    case 'dashboard':
      return <LayoutDashboard className={className} />;
    case 'schools':
      return <Building2 className={className} />;
    case 'teachers':
      return <UserCheck className={className} />;
    case 'academics':
      return <GraduationCap className={className} />;
    case 'notices':
      return <Megaphone className={className} />;
    case 'approval':
      return <CheckSquare className={className} />;
    case 'verification':
      return <ShieldCheck className={className} />;
    case 'security':
      return <Lock className={className} />;
    case 'realtime_db':
      return <Database className={className} />;
    case 'students':
    case 'my_students':
      return <Users className={className} />;
    case 'exams':
    case 'exam_routine':
      return <ClipboardList className={className} />;
    case 'reports':
      return <FileBarChart2 className={className} />;
    case 'school_operations':
    case 'my_work':
      return <Briefcase className={className} />;
    case 'class_promotion_release':
      return <TrendingUp className={className} />;
    case 'subject_registry':
    case 'subjects':
      return <BookOpen className={className} />;
    case 'locations':
      return <MapPin className={className} />;
    case 'documents':
      return <FileCheck2 className={className} />;
    case 'settings':
      return <Settings className={className} />;
    case 'audit':
      return <History className={className} />;
    case 'archive':
      return <Archive className={className} />;
    case 'notifications':
      return <Bell className={className} />;
    case 'student_attendance_qr':
      return <QrCode className={className} />;
    case 'classes':
    case 'my_classes':
      return <Layers className={className} />;
    case 'routine':
    case 'my_routine':
      return <CalendarDays className={className} />;
    case 'results':
    case 'result_marksheets':
    case 'assessment':
      return <Award className={className} />;
    case 'result_statement':
      return <FileSpreadsheet className={className} />;
    case 'result_merit':
      return <Trophy className={className} />;
    case 'result_publish':
      return <Send className={className} />;
    case 'events':
      return <CalendarDays className={className} />;
    case 'attendance':
      return <ClipboardCheck className={className} />;
    case 'teaching':
    case 'todays_lessons':
    case 'classwork':
    case 'homework':
      return <BookOpen className={className} />;
    case 'assignments':
      return <FileText className={className} />;
    case 'progress':
      return <TrendingUp className={className} />;
    case 'join_schools':
      return <UserPlus className={className} />;
    case 'child':
      return <School className={className} />;
    case 'messages':
      return <MessageSquare className={className} />;
    case 'profile':
      return <UserCircle className={className} />;
    case 'fees':
      return <CreditCard className={className} />;
    default:
      return <LayoutDashboard className={className} />;
  }
};

export const BottomNavBar: React.FC<BottomNavBarProps> = ({
  role,
  activeTab,
  lang,
  onSelectTab,
  unreadAlertsCount = 0,
  showUpdateBadge = false,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const config = getBottomNavConfig(role);
  const isMoreActive = isMoreDrawerTabActive(role, activeTab);

  useEffect(() => {
    setMoreOpen(false);
  }, [role, activeTab]);

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  const handleSelect = (tabId: string) => {
    onSelectTab(tabId);
    setMoreOpen(false);
  };

  return (
    <>
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] flex flex-col justify-end no-print"
          onClick={() => setMoreOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={b('অতিরিক্ত মেনু', 'More Navigation Menu', lang)}
            data-testid="bottom-nav-more-drawer"
            className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 rounded-t-2xl shadow-2xl max-h-[75vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                {b('সকল মডিউল ও মেনু', 'All Role Modules & Tools', lang)}
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label={b('বন্ধ করুন', 'Close menu', lang)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pb-6">
              {config.moreTabs.map((item) => {
                const active = activeTab === item.id;
                const showBadge = item.id === 'notifications' && unreadAlertsCount > 0;
                const showUpdatePill = item.id === 'settings' && showUpdateBadge;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`bottom-nav-more-item-${item.id}`}
                    onClick={() => handleSelect(item.id)}
                    className={`relative flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-50/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="shrink-0">
                      {renderNavIcon(item.icon, 'w-4 h-4')}
                    </span>
                    <span className="truncate">{b(item.labelBn, item.labelEn, lang)}</span>
                    {showBadge && (
                      <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                        {unreadAlertsCount}
                      </span>
                    )}
                    {showUpdatePill && (
                      <span className="ml-auto shrink-0 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold">
                        {b('আপডেট', 'New', lang)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <nav
        aria-label={b('মোবাইল কুইক মেনু', 'Mobile role navigation', lang)}
        data-testid="mobile-role-bottom-nav"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-6 no-print"
      >
        {config.primaryTabs.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`bottom-nav-tab-${item.id}`}
              onClick={() => handleSelect(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] leading-tight font-semibold transition-colors cursor-pointer ${
                active
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {renderNavIcon(item.icon, 'w-4 h-4 shrink-0')}
              <span className="truncate max-w-full">{b(item.labelBn, item.labelEn, lang)}</span>
            </button>
          );
        })}

        <button
          type="button"
          data-testid="bottom-nav-more-btn"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((prev) => !prev)}
          className={`relative flex flex-col items-center justify-center gap-0.5 px-1 text-[10px] leading-tight font-semibold transition-colors cursor-pointer ${
            moreOpen || isMoreActive
              ? 'text-blue-700 dark:text-blue-400'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Menu className="w-4 h-4 shrink-0" />
          <span className="truncate max-w-full">{b('More', 'More', lang)}</span>
          {(unreadAlertsCount > 0 || showUpdateBadge) && (
            <span
              aria-hidden="true"
              className={`absolute top-1.5 right-3 w-2 h-2 rounded-full ${
                unreadAlertsCount > 0 ? 'bg-red-600' : 'bg-emerald-500 animate-pulse'
              }`}
            />
          )}
        </button>
      </nav>
    </>
  );
};
