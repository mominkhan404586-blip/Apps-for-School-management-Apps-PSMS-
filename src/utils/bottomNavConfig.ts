import type { Role } from '../types';

export type BottomNavIconKey =
  | 'dashboard'
  | 'schools'
  | 'teachers'
  | 'academics'
  | 'notices'
  | 'approval'
  | 'verification'
  | 'security'
  | 'realtime_db'
  | 'students'
  | 'exams'
  | 'reports'
  | 'school_operations'
  | 'class_promotion_release'
  | 'subject_registry'
  | 'locations'
  | 'documents'
  | 'settings'
  | 'audit'
  | 'archive'
  | 'notifications'
  | 'student_attendance_qr'
  | 'classes'
  | 'subjects'
  | 'routine'
  | 'results'
  | 'result_statement'
  | 'result_merit'
  | 'result_marksheets'
  | 'result_publish'
  | 'events'
  | 'attendance'
  | 'my_work'
  | 'my_classes'
  | 'teaching'
  | 'my_routine'
  | 'my_students'
  | 'assessment'
  | 'classwork'
  | 'exam_routine'
  | 'progress'
  | 'join_schools'
  | 'child'
  | 'todays_lessons'
  | 'assignments'
  | 'homework'
  | 'messages'
  | 'profile'
  | 'fees';

export interface BottomNavItem {
  id: string;
  labelBn: string;
  labelEn: string;
  icon: BottomNavIconKey;
}

export interface RoleBottomNavConfig {
  role: Role;
  primaryTabs: BottomNavItem[];
  moreTabs: BottomNavItem[];
}

const ROLE_BOTTOM_NAV_MAP: Partial<Record<Role, RoleBottomNavConfig>> = {
  central_admin: {
    role: 'central_admin',
    primaryTabs: [
      { id: 'dashboard', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'dashboard' },
      { id: 'schools', labelBn: 'স্কুল অনুমোদন', labelEn: 'Schools', icon: 'schools' },
      { id: 'teachers', labelBn: 'শিক্ষক অনুমোদন', labelEn: 'Teachers', icon: 'teachers' },
      { id: 'academics', labelBn: 'একাডেমিক ব্যবস্থাপনা', labelEn: 'Academics', icon: 'academics' },
      { id: 'notices', labelBn: 'নোটিশ', labelEn: 'Notices', icon: 'notices' },
    ],
    moreTabs: [
      { id: 'approval', labelBn: 'অনুমোদন কেন্দ্র', labelEn: 'Approval Center', icon: 'approval' },
      { id: 'verification', labelBn: 'যাচাই কেন্দ্র', labelEn: 'Verification', icon: 'verification' },
      { id: 'security', labelBn: 'নিরাপত্তা ও অনুমতি', labelEn: 'Security & RBAC', icon: 'security' },
      { id: 'realtime_db', labelBn: 'রিয়েল-টাইম ডেটা', labelEn: 'Realtime DB', icon: 'realtime_db' },
      { id: 'students', labelBn: 'শিক্ষার্থী ডিরেক্টরি', labelEn: 'Students', icon: 'students' },
      { id: 'exams', labelBn: 'পরীক্ষা নিয়ন্ত্রণ', labelEn: 'Exams', icon: 'exams' },
      { id: 'reports', labelBn: 'রিপোর্ট ও বিশ্লেষণ', labelEn: 'Reports', icon: 'reports' },
      { id: 'school_operations', labelBn: 'স্কুল অপারেশন', labelEn: 'School Ops', icon: 'school_operations' },
      { id: 'class_promotion_release', labelBn: 'উত্তীর্ণ ও রিলিজ', labelEn: 'Promotion', icon: 'class_promotion_release' },
      { id: 'subject_registry', labelBn: 'বিষয় রেজিস্ট্রি', labelEn: 'Subject Registry', icon: 'subject_registry' },
      { id: 'locations', labelBn: 'লোকেশন ডাটাবেস', labelEn: 'Locations', icon: 'locations' },
      { id: 'documents', labelBn: 'সনদ ও নথিপত্র', labelEn: 'Documents', icon: 'documents' },
      { id: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings', icon: 'settings' },
      { id: 'audit', labelBn: 'অডিট লগ', labelEn: 'Audit Logs', icon: 'audit' },
      { id: 'archive', labelBn: 'আর্কাইভ', labelEn: 'Archive', icon: 'archive' },
      { id: 'notifications', labelBn: 'বিজ্ঞপ্তি', labelEn: 'Notifications', icon: 'notifications' },
    ],
  },
  school_admin: {
    role: 'school_admin',
    primaryTabs: [
      { id: 'dashboard', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'dashboard' },
      { id: 'student_attendance_qr', labelBn: 'হাজিরা/স্ক্যান', labelEn: 'QR Scan', icon: 'student_attendance_qr' },
      { id: 'school_operations', labelBn: 'দৈনিক কাজ', labelEn: 'Operations', icon: 'school_operations' },
      { id: 'classes', labelBn: 'আমার ক্লাস', labelEn: 'Classes', icon: 'classes' },
      { id: 'notices', labelBn: 'নোটিশ', labelEn: 'Notices', icon: 'notices' },
    ],
    moreTabs: [
      { id: 'students', labelBn: 'শিক্ষার্থী', labelEn: 'Students', icon: 'students' },
      { id: 'teachers', labelBn: 'শিক্ষক', labelEn: 'Teachers', icon: 'teachers' },
      { id: 'academics', labelBn: 'একাডেমিক হাব', labelEn: 'Academics', icon: 'academics' },
      { id: 'subjects', labelBn: 'বিষয় সমূহ', labelEn: 'Subjects', icon: 'subjects' },
      { id: 'routine', labelBn: 'ক্লাস রুটিন', labelEn: 'Routine', icon: 'routine' },
      { id: 'results', labelBn: 'ফলাফল ও সনদ', labelEn: 'Results Hub', icon: 'results' },
      { id: 'result_statement', labelBn: 'ফলাফল বিবরণী', labelEn: 'Result Statement', icon: 'result_statement' },
      { id: 'result_merit', labelBn: 'মেধা তালিকা', labelEn: 'Merit List', icon: 'result_merit' },
      { id: 'result_marksheets', labelBn: 'মার্কশিট তালিকা', labelEn: 'Marksheet List', icon: 'result_marksheets' },
      { id: 'result_publish', labelBn: 'ফলাফল প্রকাশ', labelEn: 'Result Publish', icon: 'result_publish' },
      { id: 'exams', labelBn: 'পরীক্ষা', labelEn: 'Exams', icon: 'exams' },
      { id: 'events', labelBn: 'ইভেন্ট ও ছুটি', labelEn: 'Events', icon: 'events' },
      { id: 'attendance', labelBn: 'উপস্থিতি শীট', labelEn: 'Attendance', icon: 'attendance' },
      { id: 'reports', labelBn: 'রিপোর্ট', labelEn: 'Reports', icon: 'reports' },
      { id: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings', icon: 'settings' },
      { id: 'audit', labelBn: 'অডিট লগ', labelEn: 'Audit Logs', icon: 'audit' },
      { id: 'notifications', labelBn: 'বিজ্ঞপ্তি', labelEn: 'Notifications', icon: 'notifications' },
    ],
  },
  teacher: {
    role: 'teacher',
    primaryTabs: [
      { id: 'dashboard', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'dashboard' },
      { id: 'student_attendance_qr', labelBn: 'হাজিরা/স্ক্যান', labelEn: 'QR Scan', icon: 'student_attendance_qr' },
      { id: 'my_work', labelBn: 'দৈনিক কাজ', labelEn: 'Daily Work', icon: 'my_work' },
      { id: 'my_classes', labelBn: 'আমার ক্লাস', labelEn: 'My Classes', icon: 'my_classes' },
      { id: 'notices', labelBn: 'নোটিশ', labelEn: 'Notices', icon: 'notices' },
    ],
    moreTabs: [
      { id: 'teaching', labelBn: 'পাঠদান ও পাঠ্যক্রম', labelEn: 'Teaching', icon: 'teaching' },
      { id: 'my_routine', labelBn: 'আমার রুটিন', labelEn: 'My Routine', icon: 'my_routine' },
      { id: 'my_students', labelBn: 'আমার শিক্ষার্থী', labelEn: 'My Students', icon: 'my_students' },
      { id: 'assessment', labelBn: 'নম্বর ও মূল্যায়ন', labelEn: 'Assessment', icon: 'assessment' },
      { id: 'classwork', labelBn: 'ক্লাসওয়ার্ক', labelEn: 'Classwork', icon: 'classwork' },
      { id: 'exam_routine', labelBn: 'পরীক্ষার রুটিন', labelEn: 'Exam Routine', icon: 'exam_routine' },
      { id: 'reports', labelBn: 'রিপোর্ট', labelEn: 'Reports', icon: 'reports' },
      { id: 'progress', labelBn: 'অগ্রগতি', labelEn: 'Progress', icon: 'progress' },
      { id: 'join_schools', labelBn: 'বিদ্যালয়ে যোগদান', labelEn: 'Join Schools', icon: 'join_schools' },
      { id: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings', icon: 'settings' },
      { id: 'notifications', labelBn: 'বিজ্ঞপ্তি', labelEn: 'Notifications', icon: 'notifications' },
    ],
  },
  guardian: {
    role: 'guardian',
    primaryTabs: [
      { id: 'dashboard', labelBn: 'ড্যাশবোর্ড', labelEn: 'Dashboard', icon: 'dashboard' },
      { id: 'child', labelBn: 'আমার সন্তান', labelEn: 'My Child', icon: 'child' },
      { id: 'attendance', labelBn: 'উপস্থিতি', labelEn: 'Attendance', icon: 'attendance' },
      { id: 'routine', labelBn: 'আজকের ক্লাস', labelEn: "Today's Class", icon: 'routine' },
      { id: 'todays_lessons', labelBn: 'আজকের পড়া', labelEn: "Today's Study", icon: 'todays_lessons' },
    ],
    moreTabs: [
      { id: 'results', labelBn: 'ফলাফল', labelEn: 'Results', icon: 'results' },
      { id: 'assignments', labelBn: 'অ্যাসাইনমেন্ট', labelEn: 'Assignments', icon: 'assignments' },
      { id: 'homework', labelBn: 'বাড়ির কাজ', labelEn: 'Homework', icon: 'homework' },
      { id: 'exams', labelBn: 'পরীক্ষা ও রুটিন', labelEn: 'Exams', icon: 'exams' },
      { id: 'notices', labelBn: 'নোটিশ', labelEn: 'Notices', icon: 'notices' },
      { id: 'messages', labelBn: 'শিক্ষক বার্তা', labelEn: 'Messages', icon: 'messages' },
      { id: 'profile', labelBn: 'প্রোফাইল', labelEn: 'Profile', icon: 'profile' },
      { id: 'fees', labelBn: 'ফি ও রশিদ', labelEn: 'Fees', icon: 'fees' },
      { id: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings', icon: 'settings' },
      { id: 'notifications', labelBn: 'বিজ্ঞপ্তি', labelEn: 'Notifications', icon: 'notifications' },
    ],
  },
};

export const getBottomNavConfig = (role: Role): RoleBottomNavConfig => {
  return (ROLE_BOTTOM_NAV_MAP[role] ?? ROLE_BOTTOM_NAV_MAP.guardian)!;
};

export const isMoreDrawerTabActive = (role: Role, activeTab: string): boolean => {
  const cfg = getBottomNavConfig(role);
  return cfg.moreTabs.some((t) => t.id === activeTab);
};
