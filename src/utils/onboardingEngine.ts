import type { Role } from '../types';

export const CURRENT_TUTORIAL_VERSION = '2026.2.0';
export const ONBOARDING_STORAGE_PREFIX = 'psms_onboarding_progress_v1_';

export interface OnboardingProgressRecord {
  userId: string;
  userRole: Role;
  onboardingCompleted: boolean;
  tutorialSkipped: boolean;
  hideFutureIntroduction: boolean;
  currentTutorialStep: number;
  completedTutorials: string[];
  lastTutorialViewed: string | null;
  seenUpdateIds: string[];
  tutorialVersion: string;
  lastUpdated: string;
}

export interface TutorialStepDefinition {
  id: string;
  order: number;
  roles: Role[];
  targetTab: string;
  targetSelector: string;
  iconKey:
    | 'dashboard'
    | 'schools'
    | 'approval'
    | 'admin'
    | 'teachers'
    | 'parents'
    | 'students'
    | 'classes'
    | 'attendance'
    | 'exams'
    | 'routine'
    | 'notices'
    | 'reports'
    | 'settings'
    | 'security'
    | 'teaching'
    | 'homework'
    | 'messages'
    | 'child';
  featureNameBn: string;
  featureNameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  whatItDoesBn: string;
  whatItDoesEn: string;
  howToUseBn: string;
  howToUseEn: string;
  stepsBn: string[];
  stepsEn: string[];
}

export interface ContextualHelpGuide {
  id: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
  rulesBn: string[];
  rulesEn: string[];
}

export interface HelpFaqItem {
  id: string;
  roles: Role[];
  questionBn: string;
  questionEn: string;
  answerBn: string;
  answerEn: string;
}

export interface HelpManualChapter {
  id: string;
  roles: Role[];
  titleBn: string;
  titleEn: string;
  overviewBn: string;
  overviewEn: string;
  stepsBn: string[];
  stepsEn: string[];
}

export interface WhatsNewFeatureItem {
  id: string;
  version: string;
  titleBn: string;
  titleEn: string;
  summaryBn: string;
  summaryEn: string;
}

const ROLE_TUTORIAL_STEPS: Record<Role, TutorialStepDefinition[]> = {
  central_admin: [
    {
      id: 'ca_dashboard',
      order: 1,
      roles: ['central_admin'],
      targetTab: 'dashboard',
      targetSelector: '[data-tour="sidebar-nav-dashboard"]',
      iconKey: 'dashboard',
      featureNameBn: 'কেন্দ্রীয় ড্যাশবোর্ড ওভারভিউ',
      featureNameEn: 'Central Dashboard Overview',
      descriptionBn: 'সারা দেশের নিবন্ধিত বিদ্যালয়, শিক্ষক, শিক্ষার্থী ও অভিভাবকের সারসংক্ষেপ এক নজরে দেখুন।',
      descriptionEn: 'Monitor registered schools, teachers, students, and guardians nationwide from one screen.',
      whatItDoesBn: 'মোট বিদ্যালয় সংখ্যা, অপেক্ষমাণ অনুমোদন এবং আজকের উপস্থিতি হারের লাইভ পরিসংখ্যান প্রদর্শন করে।',
      whatItDoesEn: 'Displays real-time KPI counts, pending approval queues, and attendance rates.',
      howToUseBn: 'বাম মেনু থেকে Dashboard খুলুন এবং কার্ডে ক্লিক করে সরাসরি সংশ্লিষ্ট বিভাগে যান।',
      howToUseEn: 'Open Dashboard from the sidebar and click summary cards to jump directly to modules.',
      stepsBn: ['ড্যাশবোর্ডে প্রবেশ করুন', 'মোট পরিসংখ্যান কার্ড দেখুন', 'জরুরি পেন্ডিং রিকোয়েস্টে ক্লিক করুন'],
      stepsEn: ['Open Dashboard', 'Review summary KPIs', 'Click pending alerts to act immediately'],
    },
    {
      id: 'ca_schools',
      order: 2,
      roles: ['central_admin'],
      targetTab: 'schools',
      targetSelector: '[data-tour="sidebar-nav-schools"]',
      iconKey: 'schools',
      featureNameBn: 'বিদ্যালয় ব্যবস্থাপনা (School Management)',
      featureNameEn: 'School Management',
      descriptionBn: 'সকল নিবন্ধিত বিদ্যালয়ের প্রোফাইল, কোড, প্রধান শিক্ষক ও লোকেশন পরিচালনা করুন।',
      descriptionEn: 'Manage all registered school profiles, institution codes, head teachers, and addresses.',
      whatItDoesBn: 'বিভাগ, জেলা, উপজেলা বা স্কুল কোড দিয়ে বিদ্যালয় খুঁজে তথ্য আপডেট ও স্থিতি নিয়ন্ত্রণ করে।',
      whatItDoesEn: 'Filters institutions by division/district/upazila or code and controls school lifecycle status.',
      howToUseBn: 'বিদ্যালয়ের তালিকা থেকে যেকোনো বিদ্যালয়ে ক্লিক করে বিস্তারিত প্রোফাইল ও স্ট্যাটাস দেখুন।',
      howToUseEn: 'Select any school row to inspect its profile, assigned staff, and status.',
      stepsBn: ['বিদ্যালয় ব্যবস্থাপনা খুলুন', 'বিভাগ/জেলা বা নাম দিয়ে সার্চ করুন', 'প্রোফাইল ভিজিট বা স্ট্যাটাস পরিবর্তন করুন'],
      stepsEn: ['Open Schools Management', 'Search or filter by region', 'Inspect school profile or adjust status'],
    },
    {
      id: 'ca_approval',
      order: 3,
      roles: ['central_admin'],
      targetTab: 'approval',
      targetSelector: '[data-tour="sidebar-nav-approval"]',
      iconKey: 'approval',
      featureNameBn: 'স্কুল রেজিস্ট্রেশন ও অনুমোদন কেন্দ্র',
      featureNameEn: 'School Registration & Approval',
      descriptionBn: 'অনলাইনে আবেদনকৃত নতুন বিদ্যালয়, শিক্ষক ও অভিভাবকের নিবন্ধন যাচাই ও অনুমোদন করুন।',
      descriptionEn: 'Verify and approve incoming online school, teacher, and parent registration requests.',
      whatItDoesBn: 'প্রতিটি আবেদনের কাগজপত্র ও ঠিকানা যাচাই করে Approve, Revision বা Reject সিদ্ধান্ত নেয়।',
      whatItDoesEn: 'Reviews application details and processes Approve, Revision Requested, or Reject decisions.',
      howToUseBn: 'Approval Center-এ গিয়ে Waiting তালিকা থেকে আবেদন নির্বাচন করে নোটসহ অনুমোদন দিন।',
      howToUseEn: 'Open Approval Center, inspect pending request details, and approve or request revision.',
      stepsBn: ['Approval Center খুলুন', 'তথ্য ও ডকুমেন্ট যাচাই করুন', 'অনুমোদন বা সংশোধন মন্তব্য দিন'],
      stepsEn: ['Open Approval Center', 'Verify details and documents', 'Approve or request revision with notes'],
    },
    {
      id: 'ca_school_admins',
      order: 4,
      roles: ['central_admin'],
      targetTab: 'school_operations',
      targetSelector: '[data-tour="sidebar-nav-school_operations"]',
      iconKey: 'admin',
      featureNameBn: 'স্কুল অ্যাডমিন ও কার্যক্রম নিয়ন্ত্রণ',
      featureNameEn: 'School Admin & Operations Control',
      descriptionBn: 'স্কুল অ্যাডমিন অ্যাকাউন্ট, দায়িত্ব হস্তান্তর ও বিদ্যালয়ের দৈনিক কার্যক্রম তদারকি করুন।',
      descriptionEn: 'Oversee school admin assignments, handovers, and daily school operational status.',
      whatItDoesBn: 'কোনো বিদ্যালয়ের প্রধান শিক্ষক বা স্কুল অ্যাডমিন পরিবর্তন, ছুটি ও সক্রিয়তা নিয়ন্ত্রণ করে।',
      whatItDoesEn: 'Manages acting/primary school admins, leave plans, and active teaching schedules.',
      howToUseBn: 'School Operations বা Schools প্রোফাইল থেকে School Admin সেকশন নির্বাচন করুন।',
      howToUseEn: 'Open School Operations or a school profile to manage School Admin roles.',
      stepsBn: ['School Operations খুলুন', 'সংশ্লিষ্ট বিদ্যালয় নির্বাচন করুন', 'অ্যাডমিন বা ছুটি তালিকা পর্যালোচনা করুন'],
      stepsEn: ['Open School Operations', 'Select target school', 'Review admin assignments or holidays'],
    },
    {
      id: 'ca_teachers',
      order: 5,
      roles: ['central_admin'],
      targetTab: 'teachers',
      targetSelector: '[data-tour="sidebar-nav-teachers"]',
      iconKey: 'teachers',
      featureNameBn: 'শিক্ষক ব্যবস্থাপনা ও বদলি',
      featureNameEn: 'Teacher Management',
      descriptionBn: 'সকল বিদ্যালয়ের শিক্ষকদের প্রোফাইল ভিজিট, অনুমোদন, বদলি ও সাসপেনশন পরিচালনা করুন।',
      descriptionEn: 'Inspect teacher profiles across schools, approve joins, process transfers, or suspend.',
      whatItDoesBn: 'শিক্ষক কোড ও স্কুল অনুযায়ী প্রোফাইল পরিচালনা এবং অ্যাক্টিভ/সাসপেন্ড স্ট্যাটাস নিয়ন্ত্রণ করে।',
      whatItDoesEn: 'Controls teacher approval, transfers, activation, suspension, and digital IDs.',
      howToUseBn: 'Teacher Approvals মেনুতে গিয়ে শিক্ষকের প্রোফাইল খুলুন ও প্রয়োজনীয় অ্যাকশন নিন।',
      howToUseEn: 'Open Teacher Approvals, click a teacher card, and perform management actions.',
      stepsBn: ['Teacher Approvals খুলুন', 'স্কুল বা নাম দিয়ে খুঁজুন', 'প্রোফাইল ভিজিট ও স্ট্যাটাস আপডেট করুন'],
      stepsEn: ['Open Teacher Approvals', 'Filter by school or name', 'Visit profile and apply action'],
    },
    {
      id: 'ca_parents',
      order: 6,
      roles: ['central_admin'],
      targetTab: 'parents',
      targetSelector: '[data-tour="sidebar-nav-parents"]',
      iconKey: 'parents',
      featureNameBn: 'অভিভাবক (Parent) অ্যাকাউন্ট ব্যবস্থাপনা',
      featureNameEn: 'Parent Account Management',
      descriptionBn: 'অভিভাবকের প্রোফাইল ভিজিট, সংযুক্ত সন্তানের তালিকা দেখা ও অ্যাকাউন্ট স্ট্যাটাস নিয়ন্ত্রণ।',
      descriptionEn: 'Inspect parent profiles, view connected children, and control parent account access.',
      whatItDoesBn: 'যেকোনো বিদ্যালয়ের অভিভাবকের অ্যাকাউন্ট সক্রিয়, নিষ্ক্রিয়, সাসপেন্ড বা আনসাসপেন্ড করে।',
      whatItDoesEn: 'Activates, deactivates, suspends, or unsuspends parent accounts across registered schools.',
      howToUseBn: 'Parents মেনুতে গিয়ে অভিভাবক নির্বাচন করে সংযুক্ত সন্তান ও অ্যাকশন বাটন ব্যবহার করুন।',
      howToUseEn: 'Open Parents & Visit, select a parent row, inspect linked children, and update status.',
      stepsBn: ['Parents & Visit খুলুন', 'অভিভাবক খুঁজুন', 'সন্তান তালিকা ও স্ট্যাটাস অ্যাকশন ব্যবহার করুন'],
      stepsEn: ['Open Parents & Visit', 'Search or filter parents', 'Review children and manage status'],
    },
    {
      id: 'ca_reg_mode',
      order: 7,
      roles: ['central_admin'],
      targetTab: 'settings',
      targetSelector: '[data-tour="sidebar-nav-settings"]',
      iconKey: 'settings',
      featureNameBn: 'নিবন্ধন মোড কন্ট্রোল (Registration Mode)',
      featureNameEn: 'Registration Mode Control',
      descriptionBn: 'স্কুল, শিক্ষক, শিক্ষার্থী ও অভিভাবকের অনলাইন নিবন্ধন চালু বা বন্ধ করুন।',
      descriptionEn: 'Toggle online school, teacher, student, and parent registration modes safely.',
      whatItDoesBn: 'পূর্বের ডাটা অক্ষত রেখে শুধুমাত্র নতুন নিবন্ধন আবেদন চালু বা সাময়িক স্থগিত করে।',
      whatItDoesEn: 'Pauses or enables new registrations non-destructively without touching existing records.',
      howToUseBn: 'Settings > System & Feature Control থেকে Registration Control সেকশনে সুইচ পরিবর্তন করুন।',
      howToUseEn: 'Go to Settings > System & Feature Control > Registration Control and toggle switches.',
      stepsBn: ['Settings খুলুন', 'System & Feature Control নির্বাচন করুন', 'নিবন্ধন সুইচ অন/অফ করে নিশ্চিত করুন'],
      stepsEn: ['Open Settings', 'Select System & Feature Control', 'Toggle registration switches safely'],
    },
    {
      id: 'ca_service_control',
      order: 8,
      roles: ['central_admin'],
      targetTab: 'settings',
      targetSelector: '[data-tour="sidebar-nav-settings"]',
      iconKey: 'settings',
      featureNameBn: 'সার্ভিস ও ফিচার কন্ট্রোল',
      featureNameEn: 'Service Control',
      descriptionBn: 'হাজিরা, রুটিন, পরীক্ষা, রেজাল্ট, ফি ও নোটিশ মডিউলের সার্ভিস নিয়ন্ত্রণ করুন।',
      descriptionEn: 'Control availability of attendance, routines, exams, results, fees, and notices.',
      whatItDoesBn: 'মেইনটেন্যান্স মোড ও প্রতিটি সিস্টেম মডিউল কেন্দ্রীয়ভাবে পরিচালনা করে।',
      whatItDoesEn: 'Governs system maintenance mode and module-by-module service availability.',
      howToUseBn: 'Settings > System & Feature Control-এ যেকোনো সার্ভিস সুইচ পরিবর্তন করে কারণ লিখুন।',
      howToUseEn: 'Toggle any module switch inside System & Feature Control and log an optional reason.',
      stepsBn: ['Settings > System & Feature Control খুলুন', 'সার্ভিস গ্রুপ বেছে নিন', 'কারণ উল্লেখ করে সেভ করুন'],
      stepsEn: ['Open System & Feature Control', 'Pick service group', 'Confirm toggle with audit note'],
    },
    {
      id: 'ca_reports_audit',
      order: 9,
      roles: ['central_admin'],
      targetTab: 'audit',
      targetSelector: '[data-tour="sidebar-nav-audit"]',
      iconKey: 'reports',
      featureNameBn: 'রিপোর্ট ও অডিট লগ (Reports & Audit Logs)',
      featureNameEn: 'Reports & Audit Logs',
      descriptionBn: 'সকল প্রশাসনিক পরিবর্তন, অনুমোদন, লগইন ও সিস্টেম অডিট ইতিহাস পর্যবেক্ষণ করুন।',
      descriptionEn: 'Inspect immutable audit logs for approvals, role changes, and institutional actions.',
      whatItDoesBn: 'কে, কখন, কোন রেকর্ডে কী পরিবর্তন করেছে তার সম্পূর্ণ ইতিহাস সংরক্ষণ করে।',
      whatItDoesEn: 'Tracks actor, timestamp, old/new values, and reasons for critical changes.',
      howToUseBn: 'Reports বা Audit Log ট্যাব থেকে তারিখ বা রোল অনুযায়ী লগ ফিল্টার ও এক্সপোর্ট করুন।',
      howToUseEn: 'Open Reports or Audit Log to filter entries by actor, school, or action.',
      stepsBn: ['Reports বা Audit Log খুলুন', 'ফিল্টার প্রয়োগ করুন', 'রিপোর্ট বা অডিট তথ্য যাচাই করুন'],
      stepsEn: ['Open Reports or Audit Log', 'Filter logs by criteria', 'Inspect change history'],
    },
    {
      id: 'ca_system_settings',
      order: 10,
      roles: ['central_admin'],
      targetTab: 'settings',
      targetSelector: '[data-tour="sidebar-nav-settings"]',
      iconKey: 'settings',
      featureNameBn: 'সিস্টেম সেটিংস ও ব্যাকআপ',
      featureNameEn: 'System Settings & Backup',
      descriptionBn: 'ভাষা, থিম, আঞ্চলিক সেটিংস, ক্লাউড ব্যাকআপ ও অ্যাপ ডিপ্লয়মেন্ট লিংক পরিচালনা করুন।',
      descriptionEn: 'Configure language, theme, regional rules, cloud backups, and app links.',
      whatItDoesBn: 'সিস্টেমের সাধারণ পছন্দ এবং রোল-ভিত্তিক নীতিমালা সংরক্ষণ করে।',
      whatItDoesEn: 'Saves user/system preferences, backups, and published web/APK deployment links.',
      howToUseBn: 'Settings মেনু থেকে Appearance, Regional বা Data & Backup ট্যাবে যান।',
      howToUseEn: 'Open Appearance, Regional, or Data & Backup tabs inside Settings.',
      stepsBn: ['Settings খুলুন', 'পছন্দের বিভাগ বেছে নিন', 'পরিবর্তন করে সংরক্ষণ করুন'],
      stepsEn: ['Open Settings', 'Pick configuration tab', 'Save preferences or backup'],
    },
    {
      id: 'ca_security',
      order: 11,
      roles: ['central_admin'],
      targetTab: 'security',
      targetSelector: '[data-tour="sidebar-nav-security"]',
      iconKey: 'security',
      featureNameBn: 'নিরাপত্তা ব্যবস্থাপনা (Security Management)',
      featureNameEn: 'Security Management',
      descriptionBn: 'আপনার নিজস্ব পাসওয়ার্ড, ইমেইল, মোবাইল, 2FA, সক্রিয় ডিভাইস ও অ্যাকাউন্ট স্ট্যাটাস নিয়ন্ত্রণ করুন।',
      descriptionEn: 'Manage password, email, mobile verification, 2FA, active devices, and account status.',
      whatItDoesBn: 'রি-অথেনটিকেশন, অপরিচিত ডিভাইস লগআউট এবং সুরক্ষা ইতিহাস প্রদান করে।',
      whatItDoesEn: 'Enforces re-authentication, remote session revocation, and login history tracking.',
      howToUseBn: 'Security বা Settings > Account & Profile / Security & Privacy থেকে সিকিউরিটি পরিচালনা করুন।',
      howToUseEn: 'Manage credentials and devices via Security or Settings > Security & Privacy.',
      stepsBn: ['Account & Security খুলুন', 'পাসওয়ার্ড/2FA/ডিভাইস যাচাই করুন', 'সন্দেহজনক সেশন লগআউট করুন'],
      stepsEn: ['Open Account & Security', 'Review devices & 2FA', 'Revoke unknown sessions if needed'],
    },
  ],
  school_admin: [
    {
      id: 'sa_dashboard',
      order: 1,
      roles: ['school_admin'],
      targetTab: 'dashboard',
      targetSelector: '[data-tour="sidebar-nav-dashboard"]',
      iconKey: 'dashboard',
      featureNameBn: 'স্কুল ড্যাশবোর্ড',
      featureNameEn: 'School Dashboard',
      descriptionBn: 'আপনার বিদ্যালয়ের শিক্ষার্থী, শিক্ষক, আজকের উপস্থিতি এবং চলমান ক্লাস পরিস্থিতি দেখুন।',
      descriptionEn: 'View your school students, teachers, daily attendance, and live class status.',
      whatItDoesBn: 'বিদ্যালয়ের দৈনিক অপারেশন শুরু, তাৎক্ষণিক অ্যাকশন এবং পারফরম্যান্স সারসংক্ষেপ দেখায়।',
      whatItDoesEn: 'Displays daily school operation controls, quick actions, and performance metrics.',
      howToUseBn: 'লগইন করার পর Dashboard থেকে দ্রুত Admission, Attendance বা Notice-এ প্রবেশ করুন।',
      howToUseEn: 'Use quick cards on Dashboard to launch Admission, Attendance, or Notice views.',
      stepsBn: ['Dashboard পর্যবেক্ষণ করুন', 'দৈনিক কার্যক্রম চালু করুন', 'দ্রুত লিংক থেকে মডিউলে যান'],
      stepsEn: ['Review Dashboard KPIs', 'Start daily school operation', 'Click quick action cards'],
    },
    {
      id: 'sa_admission',
      order: 2,
      roles: ['school_admin'],
      targetTab: 'students',
      targetSelector: '[data-tour="sidebar-nav-students"]',
      iconKey: 'students',
      featureNameBn: 'শিক্ষার্থী ভর্তি (Student Admission)',
      featureNameEn: 'Student Admission',
      descriptionBn: 'নতুন শিক্ষার্থী ভর্তি ফর্ম পূরণ ও স্থায়ী ডিজিটাল আইডি তৈরি করুন।',
      descriptionEn: 'Admit new students with birth registration, guardian details, and permanent ID.',
      whatItDoesBn: 'স্বয়ংক্রিয়ভাবে রোল, স্থায়ী আইডি এবং অভিভাবক লিংক কোড জেনারেট করে।',
      whatItDoesEn: 'Generates permanent student ID, guardian link code, and digital ID card automatically.',
      howToUseBn: 'Students মেনুতে গিয়ে "নতুন শিক্ষার্থী ভর্তি" বাটনে ক্লিক করে ফর্ম পূরণ করুন।',
      howToUseEn: 'Go to Students tab and click New Student Admission to complete enrollment.',
      stepsBn: ['Students ট্যাব খুলুন', 'ভর্তি ফর্ম চালু করুন', 'সঠিক ঠিকানা ও অভিভাবক নম্বর দিয়ে সংরক্ষণ করুন'],
      stepsEn: ['Open Students tab', 'Click New Admission', 'Fill details and save record'],
    },
    {
      id: 'sa_students',
      order: 3,
      roles: ['school_admin'],
      targetTab: 'students',
      targetSelector: '[data-tour="sidebar-nav-students"]',
      iconKey: 'students',
      featureNameBn: 'শিক্ষার্থী ব্যবস্থাপনা (Student Management)',
      featureNameEn: 'Student Management',
      descriptionBn: 'শ্রেণি ও শাখা অনুযায়ী সকল শিক্ষার্থীর প্রোফাইল, তথ্য পরিবর্তন ও ট্রান্সফার পরিচালনা করুন।',
      descriptionEn: 'Manage student directories, profile edits, digital IDs, and class promotion.',
      whatItDoesBn: 'রোল, শ্রেণি বা আইডি দিয়ে শিক্ষার্থী খুঁজে প্রোফাইল, স্বাস্থ্য ও বৃত্তি তথ্য আপডেট করে।',
      whatItDoesEn: 'Searches students by class/roll/ID and updates records or promotion status.',
      howToUseBn: 'তালিকা থেকে শিক্ষার্থীর নাম নির্বাচন করে প্রোফাইল বা Edit অপশন ব্যবহার করুন।',
      howToUseEn: 'Select any student from the list to inspect or update their profile.',
      stepsBn: ['Students তালিকা খুলুন', 'শ্রেণি বা রোল দিয়ে ফিল্টার করুন', 'প্রোফাইল বা আইডি কার্ড দেখুন'],
      stepsEn: ['Open Students list', 'Filter by class or search', 'Inspect profile or print ID'],
    },
    {
      id: 'sa_teachers',
      order: 4,
      roles: ['school_admin'],
      targetTab: 'teachers',
      targetSelector: '[data-tour="sidebar-nav-teachers"]',
      iconKey: 'teachers',
      featureNameBn: 'শিক্ষক ব্যবস্থাপনা (Teacher Management)',
      featureNameEn: 'Teacher Management',
      descriptionBn: 'নিজ বিদ্যালয়ের শিক্ষকদের যোগদান অনুমোদন, বিষয় বণ্টন ও প্রোফাইল পরিচালনা করুন।',
      descriptionEn: 'Approve joining teachers, assign subjects/classes, and manage school staff.',
      whatItDoesBn: 'শিক্ষককে শ্রেণি ও বিষয়ের অনুমতি (Attendance, Marks, Notice) নির্ধারণ করে দেয়।',
      whatItDoesEn: 'Configures teacher permissions for attendance taking, mark entry, and notices.',
      howToUseBn: 'Teachers মেনুতে গিয়ে অপেক্ষমাণ আবেদন অনুমোদন বা শিক্ষকের প্রোফাইল আপডেট করুন।',
      howToUseEn: 'Open Teachers & Join Requests to approve applicants or update staff details.',
      stepsBn: ['Teachers মেনু খুলুন', 'যোগদান আবেদন যাচাই করুন', 'বিষয় ও শ্রেণি দায়িত্ব নির্ধারণ করুন'],
      stepsEn: ['Open Teachers menu', 'Review join requests', 'Assign subjects and classes'],
    },
    {
      id: 'sa_parents',
      order: 5,
      roles: ['school_admin'],
      targetTab: 'parents',
      targetSelector: '[data-tour="sidebar-nav-parents"]',
      iconKey: 'parents',
      featureNameBn: 'অভিভাবক ব্যবস্থাপনা (Parent Management)',
      featureNameEn: 'Parent Management',
      descriptionBn: 'নিজ বিদ্যালয়ের অভিভাবকদের প্রোফাইল ভিজিট ও সন্তান সংযোগ যাচাই করুন।',
      descriptionEn: 'Visit parent profiles within your school, verify linked children, and manage access.',
      whatItDoesBn: 'শুধুমাত্র নিজ বিদ্যালয়ের অভিভাবকের তথ্য দেখায় এবং অ্যাকাউন্ট সক্রিয়/সাসপেন্ড করে।',
      whatItDoesEn: 'Shows parents belonging strictly to your school and manages their account status.',
      howToUseBn: 'Parents & Visit মেনুতে অভিভাবকের নামে ক্লিক করে তার সংযুক্ত সন্তান দেখুন।',
      howToUseEn: 'Open Parents & Visit and select any parent row to view children and status controls.',
      stepsBn: ['Parents & Visit খুলুন', 'অভিভাবক খুঁজুন', 'সন্তানের সংযোগ ও অ্যাকাউন্ট স্ট্যাটাস দেখুন'],
      stepsEn: ['Open Parents & Visit', 'Search parent', 'Inspect linked students and status'],
    },
    {
      id: 'sa_classes_subjects',
      order: 6,
      roles: ['school_admin'],
      targetTab: 'classes',
      targetSelector: '[data-tour="sidebar-nav-classes"]',
      iconKey: 'classes',
      featureNameBn: 'শ্রেণি ও বিষয় ব্যবস্থাপনা',
      featureNameEn: 'Class & Subject Management',
      descriptionBn: 'বিদ্যালয়ের শ্রেণি, শাখা, রুম এবং শ্রেণিভিত্তিক বিষয় কাঠামো কনফিগার করুন।',
      descriptionEn: 'Configure school classes, sections, classrooms, and assigned subjects.',
      whatItDoesBn: 'শিক্ষাবর্ষ অনুযায়ী শ্রেণি, রুম নম্বর, আসন সংখ্যা এবং পূর্ণমান-পাস নম্বর নির্ধারণ করে।',
      whatItDoesEn: 'Sets class capacity, rooms, compulsory/optional subjects, and pass marks.',
      howToUseBn: 'Classes & Sections অথবা Subject Registry মেনু থেকে কাঠামো সেভ করুন।',
      howToUseEn: 'Manage structure in Classes & Sections and subjects in Subject Registry.',
      stepsBn: ['Classes & Sections খুলুন', 'শ্রেণি ও রুম যুক্ত করুন', 'Subject Registry থেকে বিষয় সেট করুন'],
      stepsEn: ['Open Classes & Sections', 'Add classes/rooms', 'Configure subjects in Subject Registry'],
    },
    {
      id: 'sa_attendance',
      order: 7,
      roles: ['school_admin'],
      targetTab: 'attendance',
      targetSelector: '[data-tour="sidebar-nav-attendance"]',
      iconKey: 'attendance',
      featureNameBn: 'উপস্থিতি ও Kiosk ব্যবস্থাপনা',
      featureNameEn: 'Attendance Management',
      descriptionBn: 'দৈনিক শিক্ষার্থী ও শিক্ষক উপস্থিতি, QR স্ক্যান এবং অনুপস্থিত সতর্কতা দেখুন।',
      descriptionEn: 'Monitor daily student/teacher attendance, QR kiosk scans, and absence alerts.',
      whatItDoesBn: 'প্রতিদিনের উপস্থিতি হার হিসেব করে এবং অভিভাবকদের জন্য উপস্থিতি তথ্য আপডেট রাখে।',
      whatItDoesEn: 'Tracks daily attendance percentages and notifies parents on entry/absence.',
      howToUseBn: 'Attendance & Kiosk অথবা Student Attendance QR মেনু থেকে দৈনিক হাজিরা দেখুন।',
      howToUseEn: 'Open Attendance & Kiosk or Student Attendance QR to track daily scans.',
      stepsBn: ['Attendance মেনু খুলুন', 'তারিখ ও শ্রেণি নির্বাচন করুন', 'উপস্থিতি রিপোর্ট বা QR স্ক্যান দেখুন'],
      stepsEn: ['Open Attendance tab', 'Select date and class', 'Review attendance register or QR logs'],
    },
    {
      id: 'sa_exams_results',
      order: 8,
      roles: ['school_admin'],
      targetTab: 'results',
      targetSelector: '[data-tour="sidebar-nav-results"]',
      iconKey: 'exams',
      featureNameBn: 'পরীক্ষা ও ফলাফল ব্যবস্থাপনা',
      featureNameEn: 'Exam & Result Management',
      descriptionBn: 'পরীক্ষা তৈরি, শিক্ষকদের নম্বর যাচাই, মেধাতালিকা ও মার্কশিট প্রকাশ করুন।',
      descriptionEn: 'Schedule exams, verify teacher mark submissions, and publish official results.',
      whatItDoesBn: 'স্বয়ংক্রিয়ভাবে GPA, গ্রেড, পাসের হার ও প্রিন্টযোগ্য মার্কশিট তৈরি করে।',
      whatItDoesEn: 'Computes grades, GPA, merit rank, and generates printable marksheets.',
      howToUseBn: 'Exams ও Results & Certificates মেনুতে গিয়ে পরীক্ষার নম্বর যাচাই করে Publish দিন।',
      howToUseEn: 'Review submitted marks in Results & Certificates and publish when verified.',
      stepsBn: ['Exams / Results মেনু খুলুন', 'নম্বর জমা যাচাই করুন', 'Publish করে মার্কশিট প্রকাশ করুন'],
      stepsEn: ['Open Exams & Results', 'Verify teacher submissions', 'Publish results and certificates'],
    },
    {
      id: 'sa_routine',
      order: 9,
      roles: ['school_admin'],
      targetTab: 'routine',
      targetSelector: '[data-tour="sidebar-nav-routine"]',
      iconKey: 'routine',
      featureNameBn: 'ক্লাস রুটিন ব্যবস্থাপনা',
      featureNameEn: 'Routine Management',
      descriptionBn: 'সাপ্তাহিক ক্লাস রুটিন তৈরি ও দ্বন্দ্বমুক্ত (Conflict-free) পিরিয়ড নির্ধারণ করুন।',
      descriptionEn: 'Build conflict-free weekly class routines with teacher and room assignments.',
      whatItDoesBn: 'একই সময়ে এক শিক্ষক বা রুম দুই ক্লাসে পড়ে গেলে তাৎক্ষণিক সতর্কতা দেয়।',
      whatItDoesEn: 'Detects teacher, classroom, or section timetable conflicts automatically.',
      howToUseBn: 'Routine & Live Classes মেনুতে শ্রেণি নির্বাচন করে পিরিয়ড ও শিক্ষক সেট করুন।',
      howToUseEn: 'Open Routine & Live Classes, select class/section, and assign periods.',
      stepsBn: ['Routine মেনু খুলুন', 'শ্রেণি ও দিন নির্বাচন করুন', 'পিরিয়ড সেভ করে Publish করুন'],
      stepsEn: ['Open Routine tab', 'Pick class and day', 'Assign teachers/rooms and publish'],
    },
    {
      id: 'sa_notices',
      order: 10,
      roles: ['school_admin'],
      targetTab: 'notices',
      targetSelector: '[data-tour="sidebar-nav-notices"]',
      iconKey: 'notices',
      featureNameBn: 'নোটিশ প্রকাশনা (Notice Publication)',
      featureNameEn: 'Notice Publication',
      descriptionBn: 'শিক্ষক, শিক্ষার্থী ও অভিভাবকদের উদ্দেশ্যে জরুরি বা সাধারণ নোটিশ প্রকাশ করুন।',
      descriptionEn: 'Publish school announcements and targeted notices for teachers and parents.',
      whatItDoesBn: 'নির্দিষ্ট শ্রেণি বা সকল অভিভাবকের ড্যাশবোর্ডে সাথে সাথে নোটিশ পৌঁছে দেয়।',
      whatItDoesEn: 'Delivers notices instantly to targeted roles, classes, or all school guardians.',
      howToUseBn: 'Notices & SMS মেনুতে নতুন নোটিশ লিখে লক্ষ্য দর্শক নির্বাচন করে Publish করুন।',
      howToUseEn: 'Open Notices & SMS, compose notice title/body, choose audience, and publish.',
      stepsBn: ['Notices মেনু খুলুন', 'শিরোনাম ও বিবরণ লিখুন', 'লক্ষ্য শ্রেণি/দর্শক নির্বাচন করে প্রকাশ করুন'],
      stepsEn: ['Open Notices tab', 'Write title & message', 'Select target audience and publish'],
    },
    {
      id: 'sa_reports',
      order: 11,
      roles: ['school_admin'],
      targetTab: 'reports',
      targetSelector: '[data-tour="sidebar-nav-reports"]',
      iconKey: 'reports',
      featureNameBn: 'স্কুল রিপোর্ট ও অ্যাকাউন্ট সেটিংস',
      featureNameEn: 'School Reports & Settings',
      descriptionBn: 'বিদ্যালয়ের ১৪টি একাডেমিক রিপোর্ট দেখুন এবং প্রোফাইল ও নিরাপত্তা সেট করুন।',
      descriptionEn: 'Review school academic reports and manage your school admin security settings.',
      whatItDoesBn: 'উপস্থিতি, পরীক্ষা, ফি এবং শিক্ষার্থীর অগ্রগতির পূর্ণাঙ্গ বিশ্লেষণ প্রদান করে।',
      whatItDoesEn: 'Generates institutional summaries for attendance, finance, and academic growth.',
      howToUseBn: 'Academic Reports থেকে রিপোর্ট দেখুন এবং Settings থেকে প্রোফাইল ও পাসওয়ার্ড পরিবর্তন করুন।',
      howToUseEn: 'Inspect metrics in Academic Reports and configure account security in Settings.',
      stepsBn: ['Academic Reports খুলুন', 'প্রয়োজনীয় রিপোর্ট নির্বাচন করুন', 'Settings থেকে নিরাপত্তা নিশ্চিত করুন'],
      stepsEn: ['Open Academic Reports', 'Select report category', 'Configure security in Settings'],
    },
  ],
  teacher: [
    {
      id: 'tch_dashboard',
      order: 1,
      roles: ['teacher'],
      targetTab: 'dashboard',
      targetSelector: '[data-tour="sidebar-nav-dashboard"]',
      iconKey: 'dashboard',
      featureNameBn: 'শিক্ষক ড্যাশবোর্ড',
      featureNameEn: 'Teacher Dashboard',
      descriptionBn: 'আপনার আজকের ক্লাস, নির্ধারিত বিষয়, রুটিন এবং করণীয় কাজের তালিকা একসাথে দেখুন।',
      descriptionEn: 'See your daily classes, assigned subjects, schedule, and priority tasks at a glance.',
      whatItDoesBn: 'শিক্ষকের দৈনিক কাজ, ক্লাস শুরু ও আসন্ন পরীক্ষার সময়সূচি সরাসরি সামনে নিয়ে আসে।',
      whatItDoesEn: 'Summarizes daily teaching tasks, check-in status, and upcoming schedule alerts.',
      howToUseBn: 'ড্যাশবোর্ডের কাজ কার্ডে ক্লিক করে সরাসরি হাজিরা বা ক্লাস মডিউলে চলে যান।',
      howToUseEn: 'Click any task card on your Teacher Dashboard to start attendance or lessons.',
      stepsBn: ['Dashboard খুলুন', 'আজকের ক্লাস তালিকা দেখুন', 'দ্রুত টাস্ক বাটনে ক্লিক করুন'],
      stepsEn: ['Open Dashboard', 'Review today’s classes', 'Launch task directly'],
    },
    {
      id: 'tch_attendance',
      order: 2,
      roles: ['teacher'],
      targetTab: 'attendance',
      targetSelector: '[data-tour="sidebar-nav-attendance"]',
      iconKey: 'attendance',
      featureNameBn: 'দৈনিক উপস্থিতি গ্রহণ (Daily Attendance)',
      featureNameEn: 'Daily Attendance',
      descriptionBn: 'প্রতিদিনের ক্লাস অনুযায়ী শিক্ষার্থীদের উপস্থিত, অনুপস্থিত ও বিলম্বিত হাজিরা রেকর্ড করুন।',
      descriptionEn: 'Mark daily Present, Late, or Absent attendance for your assigned classes.',
      whatItDoesBn: 'তারিখ ও শ্রেণি অনুযায়ী হাজিরা সংরক্ষণ করে এবং অভিভাবকের অ্যাপে আপডেট পাঠায়।',
      whatItDoesEn: 'Records class attendance accurately and reflects immediately in parent views.',
      howToUseBn: 'Attendance মেনুতে শ্রেণি বেছে নিয়ে শিক্ষার্থীদের স্ট্যাটাস সেট করে সেভ করুন।',
      howToUseEn: 'Open Attendance, pick your class/section, mark statuses, and submit.',
      stepsBn: ['Auto ID Attendance খুলুন', 'শ্রেণি ও তারিখ বাছাই করুন', 'হাজিরা চিহ্নিত করে সংরক্ষণ করুন'],
      stepsEn: ['Open Attendance tab', 'Select class and date', 'Mark status and save register'],
    },
    {
      id: 'tch_register',
      order: 3,
      roles: ['teacher'],
      targetTab: 'student_attendance_qr',
      targetSelector: '[data-tour="sidebar-nav-student_attendance_qr"]',
      iconKey: 'attendance',
      featureNameBn: 'শিক্ষার্থী হাজিরা রেজিস্টার ও QR স্ক্যান',
      featureNameEn: 'Student Attendance Register',
      descriptionBn: 'শিক্ষার্থীদের QR আইডি কার্ড স্ক্যান করে দ্রুত উপস্থিতি এবং মাসিক রেজিস্টার দেখুন।',
      descriptionEn: 'Scan student QR IDs for instant check-in and review attendance logs.',
      whatItDoesBn: 'প্রতিটি শিক্ষার্থীর প্রবেশ সময় রেকর্ড করে ও মাসিক হাজিরার হিসাব রাখে।',
      whatItDoesEn: 'Logs exact entry/exit timestamps and maintains monthly student attendance sheets.',
      howToUseBn: 'Student Attendance QR ট্যাবে গিয়ে QR স্ক্যানার বা রেজিস্টার তালিকা খুলুন।',
      howToUseEn: 'Open Student Attendance QR to scan IDs or inspect class attendance sheets.',
      stepsBn: ['Attendance QR খুলুন', 'শিক্ষার্থীর QR স্ক্যান বা নির্বাচন করুন', 'হাজিরা রেজিস্টার মিলিয়ে নিন'],
      stepsEn: ['Open Attendance QR', 'Scan or select student', 'Confirm register log'],
    },
    {
      id: 'tch_diary',
      order: 4,
      roles: ['teacher'],
      targetTab: 'teaching',
      targetSelector: '[data-tour="sidebar-nav-teaching"]',
      iconKey: 'teaching',
      featureNameBn: 'দৈনিক পাঠদান ডায়েরি (Daily Teaching Diary)',
      featureNameEn: 'Daily Teaching Diary',
      descriptionBn: 'আজ ক্লাসে কী পড়ানো হয়েছে তার বিষয়বস্তু ও ক্লাসওয়ার্ক নথিভুক্ত করুন।',
      descriptionEn: 'Log topics taught today, classwork summaries, and student completion.',
      whatItDoesBn: 'অভিভাবক ও স্কুল অ্যাডমিনের সাথে প্রতিদিনের পাঠদান তথ্য শেয়ার করে।',
      whatItDoesEn: 'Keeps guardians and school admins informed about daily classroom progress.',
      howToUseBn: 'Teaching মেনুতে শ্রেণি ও বিষয় নির্বাচন করে আজকের পাঠ (Today’s Lesson) যুক্ত করুন।',
      howToUseEn: 'Open Teaching & Lessons, pick class/subject, and record today’s topic.',
      stepsBn: ['Teaching মেনু খুলুন', 'শ্রেণি ও বিষয় দিন', 'আজকের পাঠের বিবরণ সংরক্ষণ করুন'],
      stepsEn: ['Open Teaching tab', 'Choose class and subject', 'Save daily lesson record'],
    },
    {
      id: 'tch_lesson_plan',
      order: 5,
      roles: ['teacher'],
      targetTab: 'teaching',
      targetSelector: '[data-tour="sidebar-nav-teaching"]',
      iconKey: 'teaching',
      featureNameBn: 'পাঠ পরিকল্পনা (Lesson Planning)',
      featureNameEn: 'Lesson Planning',
      descriptionBn: 'আগামী ক্লাসের অধ্যায়, শিক্ষণ পদ্ধতি ও শিখনফল আগে থেকেই পরিকল্পনা করুন।',
      descriptionEn: 'Prepare upcoming lesson chapters, teaching methods, and learning objectives.',
      whatItDoesBn: 'সিলেবাস অনুযায়ী অধ্যায়ভিত্তিক প্রস্তুতি ও শিক্ষাদানের মান বজায় রাখে।',
      whatItDoesEn: 'Structures chapter-by-chapter teaching plans aligned with school syllabus.',
      howToUseBn: 'Teaching মেনুর Lesson Plan অংশ থেকে নতুন অধ্যায় পরিকল্পনা তৈরি করুন।',
      howToUseEn: 'Switch to Lesson Plan inside Teaching and add chapter topics and duration.',
      stepsBn: ['Teaching > Lesson Plan খুলুন', 'অধ্যায় ও শিখনফল লিখুন', 'স্ট্যাটাস আপডেট করুন'],
      stepsEn: ['Open Lesson Plan section', 'Enter chapter & objective', 'Save or mark taught'],
    },
    {
      id: 'tch_homework',
      order: 6,
      roles: ['teacher'],
      targetTab: 'my_work',
      targetSelector: '[data-tour="sidebar-nav-my_work"]',
      iconKey: 'homework',
      featureNameBn: 'বাড়ির কাজ ব্যবস্থাপনা (Homework Management)',
      featureNameEn: 'Homework Management',
      descriptionBn: 'শিক্ষার্থীদের জন্য বাড়ির কাজ নির্ধারণ, জমার শেষ তারিখ ও মূল্যায়ন করুন।',
      descriptionEn: 'Assign homework tasks, set due dates, and track student submissions.',
      whatItDoesBn: 'প্রকাশিত বাড়ির কাজ অভিভাবকদের ড্যাশবোর্ডে সরাসরি প্রদর্শিত হয়।',
      whatItDoesEn: 'Publishes homework directly to students and guardians with deadline alerts.',
      howToUseBn: 'My Work বা Teaching থেকে Homework যুক্ত করে জমাদানের অবস্থা যাচাই করুন।',
      howToUseEn: 'Open My Work or Teaching, enter homework instructions, and publish.',
      stepsBn: ['My Work / Teaching খুলুন', 'বাড়ির কাজ ও শেষ তারিখ লিখুন', 'প্রকাশ করে জমা মূল্যায়ন করুন'],
      stepsEn: ['Open My Work', 'Set homework & due date', 'Publish and review work'],
    },
    {
      id: 'tch_marks',
      order: 7,
      roles: ['teacher'],
      targetTab: 'assessment',
      targetSelector: '[data-tour="sidebar-nav-assessment"]',
      iconKey: 'exams',
      featureNameBn: 'পরীক্ষা ও নম্বর এন্ট্রি (Exam & Marks Entry)',
      featureNameEn: 'Exam & Marks Entry',
      descriptionBn: 'লিখিত, MCQ, মৌখিক ও ধারাবাহিক মূল্যায়নের নম্বর নিরাপদে এন্ট্রি করুন।',
      descriptionEn: 'Enter written, MCQ, oral, and continuous assessment marks for your subjects.',
      whatItDoesBn: 'পূর্ণমানের বেশি নম্বর এন্ট্রি আটকায় এবং স্কুল অ্যাডমিনের যাচাইয়ের জন্য জমা দেয়।',
      whatItDoesEn: 'Validates mark limits and submits subject sheets for school admin verification.',
      howToUseBn: 'Assessment মেনুতে পরীক্ষা ও বিষয় বেছে নিয়ে প্রতি শিক্ষার্থীর নম্বর লিখুন।',
      howToUseEn: 'Open Assessment & Marks, choose exam and subject, enter marks, and submit.',
      stepsBn: ['Assessment মেনু খুলুন', 'পরীক্ষা ও শ্রেণি বেছে নিন', 'নম্বর এন্ট্রি করে Submit করুন'],
      stepsEn: ['Open Assessment tab', 'Pick exam and class', 'Enter marks and submit'],
    },
    {
      id: 'tch_results',
      order: 8,
      roles: ['teacher'],
      targetTab: 'progress',
      targetSelector: '[data-tour="sidebar-nav-progress"]',
      iconKey: 'reports',
      featureNameBn: 'ফলাফল ও অগ্রগতি পর্যবেক্ষণ',
      featureNameEn: 'Result Management & Progress',
      descriptionBn: 'শিক্ষার্থীদের পরীক্ষার ফলাফল, গ্রেড এবং ধারাবাহিক অগ্রগতি বিশ্লেষণ করুন।',
      descriptionEn: 'Track student exam performance, subject grades, and improvement trends.',
      whatItDoesBn: 'দুর্বল শিক্ষার্থীদের চিহ্নিত করতে ও সংশোধনী নির্দেশনা দিতে সাহায্য করে।',
      whatItDoesEn: 'Helps spot students needing extra coaching across terms and assessments.',
      howToUseBn: 'Student Progress মেনু থেকে শ্রেণি ও শিক্ষার্থী অনুযায়ী অগ্রগতি দেখুন।',
      howToUseEn: 'Open Student Progress to compare exam results and attendance trends.',
      stepsBn: ['Student Progress খুলুন', 'শ্রেণি বা শিক্ষার্থী বাছাই করুন', 'বিষয়ভিত্তিক অগ্রগতি দেখুন'],
      stepsEn: ['Open Student Progress', 'Filter by class or student', 'Review score progression'],
    },
    {
      id: 'tch_parent_comm',
      order: 9,
      roles: ['teacher'],
      targetTab: 'notices',
      targetSelector: '[data-tour="sidebar-nav-notices"]',
      iconKey: 'messages',
      featureNameBn: 'অভিভাবক যোগাযোগ ও নোটিশ',
      featureNameEn: 'Parent Communication',
      descriptionBn: 'শ্রেণিভিত্তিক নোটিশ ও অভিভাবকদের বার্তার উত্তর প্রদান করুন।',
      descriptionEn: 'View notices and communicate with parents regarding student progress.',
      whatItDoesBn: 'অভিভাবক ও শিক্ষকের মধ্যে সরাসরি নিরাপদ যোগাযোগ মাধ্যম বজায় রাখে।',
      whatItDoesEn: 'Keeps parent-teacher communication organized inside school context.',
      howToUseBn: 'Notices & Communication মেনু থেকে নোটিশ ও বার্তা দেখুন ও উত্তর দিন।',
      howToUseEn: 'Open Notices & Communication to read updates and reply to messages.',
      stepsBn: ['Notices & Communication খুলুন', 'সংশ্লিষ্ট শ্রেণি/অভিভাবক দেখুন', 'বার্তা বা নোটিশ পাঠান'],
      stepsEn: ['Open Notices tab', 'Check incoming notes', 'Send updates cleanly'],
    },
    {
      id: 'tch_profile',
      order: 10,
      roles: ['teacher'],
      targetTab: 'settings',
      targetSelector: '[data-tour="sidebar-nav-settings"]',
      iconKey: 'security',
      featureNameBn: 'শিক্ষক প্রোফাইল ও অ্যাকাউন্ট নিরাপত্তা',
      featureNameEn: 'Teacher Profile & Security',
      descriptionBn: 'আপনার ব্যক্তিগত প্রোফাইল ছবি, ঠিকানা, পাসওয়ার্ড ও ডিভাইস নিরাপত্তা নিয়ন্ত্রণ করুন।',
      descriptionEn: 'Update personal info, photo, password, email/mobile, and device security.',
      whatItDoesBn: 'শুধুমাত্র ব্যক্তিগত তথ্য এডিটের অনুমতি দেয়; শিক্ষক আইডি ও পদবি সুরক্ষিত রাখে।',
      whatItDoesEn: 'Allows safe personal edits while protecting system-assigned Teacher ID & role.',
      howToUseBn: 'Settings মেনুতে গিয়ে Account & Profile বা Security & Privacy ব্যবহার করুন।',
      howToUseEn: 'Go to Settings > Account & Profile or Security & Privacy to manage your account.',
      stepsBn: ['Settings খুলুন', 'ব্যক্তিগত তথ্য বা পাসওয়ার্ড আপডেট করুন', 'সক্রিয় ডিভাইস যাচাই করুন'],
      stepsEn: ['Open Settings', 'Edit allowed profile details', 'Check active devices & 2FA'],
    },
  ],
  guardian: [
    {
      id: 'par_dashboard',
      order: 1,
      roles: ['guardian'],
      targetTab: 'dashboard',
      targetSelector: '[data-tour="sidebar-nav-dashboard"]',
      iconKey: 'dashboard',
      featureNameBn: 'অভিভাবক ড্যাশবোর্ড',
      featureNameEn: 'Parent Dashboard',
      descriptionBn: 'আপনার সন্তানের আজকের উপস্থিতি, পড়া, পরীক্ষা ও বিদ্যালয়ের নোটিশ একসাথে দেখুন।',
      descriptionEn: 'See your child’s daily attendance, lessons, exams, and school notices in one view.',
      whatItDoesBn: 'একাধিক সন্তান সংযুক্ত থাকলে উপরের তালিকা থেকে সহজে সন্তান পরিবর্তন করা যায়।',
      whatItDoesEn: 'Lets you switch between multiple linked children and inspect live school updates.',
      howToUseBn: 'ড্যাশবোর্ড কার্ডগুলোর মাধ্যমে সন্তানের দৈনিক অবস্থা তাৎক্ষণিক দেখুন।',
      howToUseEn: 'Check summary cards on your Parent Dashboard or switch active child at top.',
      stepsBn: ['Dashboard দেখুন', 'একাধিক সন্তান থাকলে বাছাই করুন', 'দ্রুত কার্ড থেকে বিস্তারিত খুলুন'],
      stepsEn: ['Review Dashboard', 'Select active child if multiple', 'Click cards for full details'],
    },
    {
      id: 'par_child',
      order: 2,
      roles: ['guardian'],
      targetTab: 'child',
      targetSelector: '[data-tour="sidebar-nav-child"]',
      iconKey: 'child',
      featureNameBn: 'সন্তানের প্রোফাইল ও ডিজিটাল QR ID',
      featureNameEn: 'Child Profile & QR ID',
      descriptionBn: 'সন্তানের শ্রেণি, রোল, স্থায়ী আইডি, বিদ্যালয়ের তথ্য ও ডিজিটাল পরিচয়পত্র দেখুন।',
      descriptionEn: 'View your child’s permanent student ID, class, roll, and digital QR ID card.',
      whatItDoesBn: 'সন্তানের সকল প্রাতিষ্ঠানিক পরিচয় ও নথির অবস্থা নিরাপদভাবে প্রদর্শন করে।',
      whatItDoesEn: 'Displays verified academic profile and downloadable QR student ID.',
      howToUseBn: 'Child Profile & QR ID মেনু থেকে সন্তানের প্রোফাইল ও আইডি কার্ড দেখুন।',
      howToUseEn: 'Open Child Profile & QR ID from the menu to inspect details.',
      stepsBn: ['Child Profile খুলুন', 'রোল ও স্থায়ী আইডি মিলিয়ে নিন', 'প্রয়োজনে QR আইডি দেখুন'],
      stepsEn: ['Open Child Profile', 'Check class, roll & ID', 'Inspect QR card details'],
    },
    {
      id: 'par_attendance',
      order: 3,
      roles: ['guardian'],
      targetTab: 'attendance',
      targetSelector: '[data-tour="sidebar-nav-attendance"]',
      iconKey: 'attendance',
      featureNameBn: 'উপস্থিতি ও ছুটির আবেদন',
      featureNameEn: 'Attendance Information & Leave',
      descriptionBn: 'সন্তান বিদ্যালয়ে কখন প্রবেশ করেছে, মাসিক উপস্থিতির হার এবং ছুটির আবেদন দেখুন।',
      descriptionEn: 'Check daily school entry time, monthly attendance percentage, and submit leave requests.',
      whatItDoesBn: 'অনুপস্থিতি বা অসুস্থতার জন্য অনলাইনে ছুটির আবেদন পাঠানোর সুবিধা দেয়।',
      whatItDoesEn: 'Tracks daily attendance records and sends leave requests to teachers/school.',
      howToUseBn: 'Attendance & Leave ট্যাবে উপস্থিতি ক্যালেন্ডার দেখুন ও প্রয়োজনে ছুটির আবেদন করুন।',
      howToUseEn: 'Open Attendance & Leave to review history or submit a leave application.',
      stepsBn: ['Attendance & Leave খুলুন', 'মাসিক হাজিরার হিসাব দেখুন', 'প্রয়োজনে ছুটির ফর্ম জমা দিন'],
      stepsEn: ['Open Attendance & Leave', 'Check daily records', 'Submit leave request if needed'],
    },
    {
      id: 'par_results',
      order: 4,
      roles: ['guardian'],
      targetTab: 'results',
      targetSelector: '[data-tour="sidebar-nav-results"]',
      iconKey: 'exams',
      featureNameBn: 'একাডেমিক ফলাফল ও মার্কশিট',
      featureNameEn: 'Academic Results',
      descriptionBn: 'প্রকাশিত পরীক্ষার নম্বর, বিষয়ভিত্তিক গ্রেড, GPA ও মেধাক্রম দেখুন।',
      descriptionEn: 'View published exam scores, subject grades, GPA, and printable report cards.',
      whatItDoesBn: 'কেবলমাত্র বিদ্যালয় কর্তৃক প্রকাশিত ফলাফলগুলোই এখানে দৃশ্যমান হয়।',
      whatItDoesEn: 'Displays verified published exam report cards and progress summaries.',
      howToUseBn: 'Results & Marksheet ট্যাবে পরীক্ষা নির্বাচন করে বিষয়ভিত্তিক নম্বর দেখুন।',
      howToUseEn: 'Open Results & Marksheet and choose a published examination.',
      stepsBn: ['Results & Marksheet খুলুন', 'পরীক্ষার নাম বাছাই করুন', 'বিষয়ভিত্তিক নম্বর ও গ্রেড দেখুন'],
      stepsEn: ['Open Results & Marksheet', 'Select published exam', 'Review marks and grades'],
    },
    {
      id: 'par_homework',
      order: 5,
      roles: ['guardian'],
      targetTab: 'homework',
      targetSelector: '[data-tour="sidebar-nav-homework"]',
      iconKey: 'homework',
      featureNameBn: 'আজকের পড়া ও বাড়ির কাজ (Homework)',
      featureNameEn: 'Homework & Daily Lessons',
      descriptionBn: 'শিক্ষকের দেওয়া প্রতিদিনের ক্লাসের পড়া ও বাড়ির কাজের তালিকা ও শেষ তারিখ দেখুন।',
      descriptionEn: 'Review daily class lessons, homework instructions, and submission deadlines.',
      whatItDoesBn: 'সন্তানের বাসায় পড়াশোনা তদারকিতে অভিভাবককে স্পষ্ট নির্দেশনা দেয়।',
      whatItDoesEn: 'Helps guardians guide their children’s daily homework completion.',
      howToUseBn: 'Today’s Lessons অথবা Homework ট্যাবে তারিখ অনুযায়ী বাড়ির কাজ দেখুন।',
      howToUseEn: 'Check Today’s Lessons or Homework tabs for daily tasks.',
      stepsBn: ['Homework বা Today’s Lessons খুলুন', 'বিষয় ও শেষ তারিখ দেখুন', 'সম্পন্ন হওয়া কাজ ট্র্যাক করুন'],
      stepsEn: ['Open Homework / Today’s Lessons', 'Read subject task & due date', 'Track completion status'],
    },
    {
      id: 'par_routine',
      order: 6,
      roles: ['guardian'],
      targetTab: 'routine',
      targetSelector: '[data-tour="sidebar-nav-routine"]',
      iconKey: 'routine',
      featureNameBn: 'ক্লাস রুটিন (Class Routine)',
      featureNameEn: 'Class Routine',
      descriptionBn: 'সন্তানের সাপ্তাহিক ক্লাসের সময়সূচি, বিষয় ও শ্রেণি শিক্ষকের নাম দেখুন।',
      descriptionEn: 'View your child’s weekly timetable, subjects, periods, and assigned teachers.',
      whatItDoesBn: 'কোন দিন কোন বই ও পিরিয়ড আছে তা আগাম জানিয়ে দেয়।',
      whatItDoesEn: 'Shows daily period timings and subjects for easy bag preparation.',
      howToUseBn: 'Class Routine ট্যাবে দিন অনুযায়ী ক্লাস সূচি দেখুন।',
      howToUseEn: 'Open Class Routine to browse day-by-day class timings.',
      stepsBn: ['Class Routine খুলুন', 'বার নির্বাচন করুন', 'বিষয় ও সময় মিলিয়ে নিন'],
      stepsEn: ['Open Class Routine', 'Pick day of week', 'Check subject and period time'],
    },
    {
      id: 'par_notices',
      order: 7,
      roles: ['guardian'],
      targetTab: 'notices',
      targetSelector: '[data-tour="sidebar-nav-notices"]',
      iconKey: 'notices',
      featureNameBn: 'বিদ্যালয়ের নোটিশ ও বিজ্ঞপ্তি',
      featureNameEn: 'School Notices',
      descriptionBn: 'ছুটি, পরীক্ষা, অভিভাবক সমাবেশ ও জরুরি বিদ্যালয় ঘোষণা পড়ুন।',
      descriptionEn: 'Read official holidays, exam schedules, parent meetings, and emergency notices.',
      whatItDoesBn: 'সকল গুরুত্বপূর্ণ বিদ্যালয় ঘোষণা এক জায়গায় সংরক্ষিত রাখে।',
      whatItDoesEn: 'Keeps important institutional announcements organized and accessible.',
      howToUseBn: 'Notices মেনুতে ক্লিক করে নতুন বা জরুরি বিজ্ঞপ্তি পড়ুন।',
      howToUseEn: 'Open Notices tab to read latest published announcements.',
      stepsBn: ['Notices ট্যাব খুলুন', 'বিজ্ঞপ্তির বিস্তারিত পড়ুন', 'প্রয়োজনীয় তারিখ সংরক্ষণ করুন'],
      stepsEn: ['Open Notices tab', 'Read announcement details', 'Note dates for school events'],
    },
    {
      id: 'par_messages',
      order: 8,
      roles: ['guardian'],
      targetTab: 'messages',
      targetSelector: '[data-tour="sidebar-nav-messages"]',
      iconKey: 'messages',
      featureNameBn: 'শিক্ষকের সাথে যোগাযোগ',
      featureNameEn: 'Teacher Communication',
      descriptionBn: 'সন্তানের পড়াশোনা বা উপস্থিতি বিষয়ে শ্রেণি শিক্ষকের সাথে সরাসরি বার্তা বিনিময় করুন।',
      descriptionEn: 'Message your child’s teachers safely regarding academics or attendance.',
      whatItDoesBn: 'সন্তানভিত্তিক যোগাযোগ থ্রেডে নিরাপদ বার্তা প্রেরণ ও গ্রহণ করে।',
      whatItDoesEn: 'Maintains direct, child-scoped messaging with school teachers.',
      howToUseBn: 'Teacher Contact ট্যাবে বার্তা লিখে পাঠান।',
      howToUseEn: 'Open Teacher Contact, type your inquiry, and send.',
      stepsBn: ['Teacher Contact খুলুন', 'আপনার প্রশ্ন বা তথ্য লিখুন', 'বার্তা পাঠান ও উত্তর দেখুন'],
      stepsEn: ['Open Teacher Contact', 'Write message about your child', 'Send and review reply'],
    },
    {
      id: 'par_settings',
      order: 9,
      roles: ['guardian'],
      targetTab: 'settings',
      targetSelector: '[data-tour="sidebar-nav-settings"]',
      iconKey: 'security',
      featureNameBn: 'অ্যাকাউন্ট সেটিংস ও নিরাপত্তা',
      featureNameEn: 'Account Settings & Security',
      descriptionBn: 'আপনার প্রোফাইল, পাসওয়ার্ড, ইমেইল, মোবাইল ও অ্যাকাউন্ট নিরাপত্তা নিয়ন্ত্রণ করুন।',
      descriptionEn: 'Manage your profile details, password, verification channels, and account status.',
      whatItDoesBn: 'ব্যক্তিগত প্রোফাইল এডিট, পাসওয়ার্ড পরিবর্তন ও ডিভাইস সেশন নিয়ন্ত্রণ করে।',
      whatItDoesEn: 'Controls your personal details, password, active devices, and recovery info.',
      howToUseBn: 'Settings মেনুতে গিয়ে Account & Profile বা Security & Privacy ব্যবহার করুন।',
      howToUseEn: 'Open Settings from the menu to update your profile and security.',
      stepsBn: ['Settings খুলুন', 'ব্যক্তিগত তথ্য বা পাসওয়ার্ড পরিবর্তন করুন', 'সক্রিয় ডিভাইস ও লগইন ইতিহাস দেখুন'],
      stepsEn: ['Open Settings', 'Update profile or password', 'Inspect devices & security'],
    },
  ],
  student: [],
};

export const CONTEXTUAL_HELP_GUIDES: Record<string, ContextualHelpGuide> = {
  attendance: {
    id: 'attendance',
    titleBn: 'হাজিরা (Attendance) ব্যবহার নির্দেশিকা',
    titleEn: 'Attendance Guide',
    summaryBn: 'দৈনিক উপস্থিতি, দেরি (Late) ও অনুপস্থিতি সঠিকভাবে রেকর্ড ও পর্যবেক্ষণের নিয়ম।',
    summaryEn: 'Rules for recording and reviewing daily Present, Late, and Absent records.',
    rulesBn: [
      'শ্রেণি ও তারিখ নির্বাচন করে প্রতিটি শিক্ষার্থীর উপস্থিতি চিহ্নিত করুন।',
      'QR ID স্ক্যান করলে সময় স্বয়ংক্রিয়ভাবে প্রবেশ (Entry) হিসেবে যুক্ত হয়।',
      'সেভ করার পর অভিভাবক এবং স্কুল রিপোর্টে উপস্থিতি হার তাৎক্ষণিক আপডেট হয়।',
    ],
    rulesEn: [
      'Select date and class before marking attendance statuses.',
      'QR scans automatically record exact check-in timestamps.',
      'Saved records immediately update guardian dashboards and monthly reports.',
    ],
  },
  exams_results: {
    id: 'exams_results',
    titleBn: 'পরীক্ষা ও ফলাফল নির্দেশিকা',
    titleEn: 'Exams & Results Guide',
    summaryBn: 'নম্বর এন্ট্রি, যাচাই ও চূড়ান্ত ফলাফল প্রকাশের ধাপসমূহ।',
    summaryEn: 'Workflow for marks entry, verification, and publishing final report cards.',
    rulesBn: [
      'লিখিত, MCQ ও মৌখিক নম্বর নির্ধারিত পূর্ণমানের বেশি হতে পারবে না।',
      'শিক্ষক নম্বর জমা দিলে স্কুল অ্যাডমিন যাচাই করে Publish করবেন।',
      'প্রকাশের আগে ফলাফল খসড়া অবস্থায় থাকে এবং অভিভাবক দেখতে পান না।',
    ],
    rulesEn: [
      'Entered written, MCQ, and oral scores cannot exceed subject full marks.',
      'School Admins verify teacher submissions before publishing.',
      'Unpublished results remain hidden from parent portals until approved.',
    ],
  },
  student_admission: {
    id: 'student_admission',
    titleBn: 'শিক্ষার্থী ভর্তি (Admission) নির্দেশিকা',
    titleEn: 'Student Admission Guide',
    summaryBn: 'নতুন শিক্ষার্থী ভর্তি, স্থায়ী আইডি ও অভিভাবক সংযোগের নিয়ম।',
    summaryEn: 'Guidelines for student enrollment, permanent ID, and parent linking.',
    rulesBn: [
      'জন্ম নিবন্ধন নম্বর ও অভিভাবকের সঠিক মোবাইল নম্বর প্রদান করুন।',
      'ভর্তির পর স্বয়ংক্রিয়ভাবে স্থায়ী শিক্ষার্থী আইডি ও Guardian Link Code তৈরি হয়।',
      'প্রশাসনিক ঠিকানা বাংলাদেশ লোকেশন ডাটাবেজ থেকে ড্রপডাউনে নির্বাচন করুন।',
    ],
    rulesEn: [
      'Provide verified birth registration number and guardian mobile number.',
      'A permanent Student ID and Guardian Link Code are created upon admission.',
      'Select Division, District, Upazila, and Union from official dropdowns.',
    ],
  },
  fees_notices: {
    id: 'fees_notices',
    titleBn: 'ফি, পেমেন্ট ও নোটিশ নির্দেশিকা',
    titleEn: 'Fees & Notices Guide',
    summaryBn: 'শিক্ষার্থীর ফি রসিদ ব্যবস্থাপনা এবং লক্ষ্যভিত্তিক নোটিশ প্রকাশ।',
    summaryEn: 'Managing student fee receipts and publishing audience-targeted notices.',
    rulesBn: [
      'ফি গ্রহণের পর প্রতিটি লেনদেনের বিপরীতে ইউনিক রসিদ নম্বর সংরক্ষিত হয়।',
      'নোটিশ প্রকাশের আগে দর্শক (সকল, শিক্ষক, বা অভিভাবক) সঠিকভাবে নির্বাচন করুন।',
      'জরুরি নোটিশ ড্যাশবোর্ডে অগ্রাধিকার ভিত্তিতে প্রদর্শিত হয়।',
    ],
    rulesEn: [
      'Every fee payment records a unique receipt reference number.',
      'Select the exact target audience before publishing any notice.',
      'Emergency notices are highlighted cleanly for recipients.',
    ],
  },
  routine: {
    id: 'routine',
    titleBn: 'ক্লাস ও পরীক্ষার রুটিন নির্দেশিকা',
    titleEn: 'Routine Management Guide',
    summaryBn: 'দ্বন্দ্বমুক্ত (Conflict-free) পিরিয়ড ও শিক্ষক বণ্টনের নিয়ম।',
    summaryEn: 'Rules for creating conflict-free class and examination routines.',
    rulesBn: [
      'একই সময়ে এক শিক্ষক বা কক্ষ দুই শ্রেণিতে নির্ধারণ করা হলে সিস্টেম সতর্ক করবে।',
      'রুটিন Publish করলে সংশ্লিষ্ট শিক্ষক ও অভিভাবকের ড্যাশবোর্ডে সাথে সাথে দেখা যাবে।',
    ],
    rulesEn: [
      'Automatic checks warn if a teacher or room overlaps in the same slot.',
      'Publishing a routine makes it immediately visible to teachers and parents.',
    ],
  },
  account_security: {
    id: 'account_security',
    titleBn: 'অ্যাকাউন্ট ও নিরাপত্তা নির্দেশিকা',
    titleEn: 'Account & Security Guide',
    summaryBn: 'পাসওয়ার্ড, ইমেইল, মোবাইল, 2FA ও অ্যাকাউন্ট স্থিতি সুরক্ষিত রাখার নিয়ম।',
    summaryEn: 'Safety rules for password, email, phone, 2FA, and account status.',
    rulesBn: [
      'গুরুত্বপূর্ণ পরিবর্তনের আগে বর্তমান পাসওয়ার্ড বা Google দিয়ে পরিচয় যাচাই বাধ্যতামূলক।',
      'ইমেইল পরিবর্তনে নতুন ঠিকানায় ভেরিফিকেশন লিংক নিশ্চিত না হওয়া পর্যন্ত পুরোনো ইমেইল সক্রিয় থাকে।',
      'অ্যাকাউন্ট সাময়িক বন্ধ বা ডিলিট অনুরোধ করলে বিদ্যালয়ের একাডেমিক ডাটা কখনোই মুছে যায় না।',
    ],
    rulesEn: [
      'Sensitive edits require live password or Google identity re-authentication.',
      'Changing email keeps your previous verified email active until you confirm the new link.',
      'Deactivating or deleting a personal account never deletes institutional school records.',
    ],
  },
};

export const HELP_FAQ_ITEMS: HelpFaqItem[] = [
  {
    id: 'faq_password_reset',
    roles: ['central_admin', 'school_admin', 'teacher', 'guardian'],
    questionBn: 'পাসওয়ার্ড ভুলে গেলে বা পরিবর্তন করতে চাইলে কী করব?',
    questionEn: 'How do I change or recover my password?',
    answerBn:
      'Settings > Account & Profile অথবা লগইন স্ক্রিনের "Forgot Password?" ব্যবহার করুন। আপনার নিবন্ধিত Gmail ঠিকানায় রিসেট লিংক পাঠানো হবে অথবা বর্তমান পাসওয়ার্ড দিয়ে সরাসরি নতুন পাসওয়ার্ড সেট করতে পারবেন।',
    answerEn:
      'Open Settings > Account & Profile or use Forgot Password on the login page to receive a reset link or update with your current password.',
  },
  {
    id: 'faq_email_phone_change',
    roles: ['central_admin', 'school_admin', 'teacher', 'guardian'],
    questionBn: 'ইমেইল বা মোবাইল নম্বর পরিবর্তন করলে কি লগইন বন্ধ হবে?',
    questionEn: 'Will changing my email or phone lock my account?',
    answerBn:
      'না। নতুন Gmail ভেরিফিকেশন লিংক নিশ্চিত না হওয়া পর্যন্ত আপনার পুরোনো Gmail সচল থাকবে। মোবাইল পরিবর্তনের ক্ষেত্রে OTP যাচাই সম্পন্ন হলেই নম্বর আপডেট হবে।',
    answerEn:
      'No. Your current email stays active until the new address is verified, and phone updates sync cleanly after verification.',
  },
  {
    id: 'faq_deactivate_delete',
    roles: ['central_admin', 'school_admin', 'teacher', 'guardian'],
    questionBn: 'অ্যাকাউন্ট সাময়িক বন্ধ করলে বা ডিলিট অনুরোধ করলে কি স্কুলের তথ্য মুছে যাবে?',
    questionEn: 'Does deactivating or deleting an account erase school academic records?',
    answerBn:
      'কখনোই না। শিক্ষার্থীর ভর্তি, হাজিরা, পরীক্ষার নম্বর, রেজাল্ট ও বিদ্যালয়ের সব নথি সম্পূর্ণ অক্ষত থাকে। স্থায়ী ডিলিটের ক্ষেত্রে ৩০ দিনের গ্রেস পিরিয়ড পাওয়া যায়, যার মধ্যে লগইন করে বাতিল করা সম্ভব।',
    answerEn:
      'Never. Student admissions, attendance, marks, and school records always stay intact. Permanent deletion also includes a 30-day grace period to cancel.',
  },
  {
    id: 'faq_parent_visit',
    roles: ['central_admin', 'school_admin'],
    questionBn: 'অ্যাডমিনরা কীভাবে অভিভাবকের অ্যাকাউন্ট ভিজিট ও নিয়ন্ত্রণ করবেন?',
    questionEn: 'How do admins visit and manage parent accounts?',
    answerBn:
      'বাম মেনুর "অভিভাবক (Parent) ও ভিজিট" ট্যাবে গিয়ে অভিভাবকের প্রোফাইল, সংযুক্ত সন্তান এবং সক্রিয়/নিষ্ক্রিয় বা সাসপেন্ড/আনসাসপেন্ড অ্যাকশন ব্যবহার করতে পারবেন। স্কুল অ্যাডমিন শুধু নিজ বিদ্যালয়ের অভিভাবকদের দেখতে পাবেন।',
    answerEn:
      'Open Parents & Visit in the sidebar to inspect parent details, linked children, and activate/suspend controls scoped to your authorized institution.',
  },
  {
    id: 'faq_teacher_marks',
    roles: ['teacher', 'school_admin'],
    questionBn: 'শিক্ষক নম্বর জমা দেওয়ার পর কখন অভিভাবক ফলাফল দেখতে পাবেন?',
    questionEn: 'When can parents see marks submitted by teachers?',
    answerBn:
      'শিক্ষক Assessment মেনুতে নম্বর জমা দেওয়ার পর স্কুল অ্যাডমিন যাচাই করে Results & Certificates থেকে Publish করলেই কেবল অভিভাবকের পোর্টালে ফলাফল দেখা যায়।',
    answerEn:
      'Parents see results only after the School Admin verifies teacher submissions and publishes the exam.',
  },
  {
    id: 'faq_guardian_link',
    roles: ['guardian'],
    questionBn: 'সন্তানের ফলাফল ও উপস্থিতি দেখতে না পেলে কী করণীয়?',
    questionEn: 'What if I cannot see my child’s attendance or results?',
    answerBn:
      'Child Profile ট্যাবে গিয়ে আপনার সন্তানের সংযোগ (Link) সঠিক আছে কিনা যাচাই করুন এবং বিদ্যালয়ের মাধ্যমে Guardian Link Code সংযুক্ত করে নিন।',
    answerEn:
      'Verify in Child Profile that your student is linked via your registered mobile or Guardian Link Code.',
  },
];

export const HELP_MANUAL_CHAPTERS: HelpManualChapter[] = [
  {
    id: 'man_getting_started',
    roles: ['central_admin', 'school_admin', 'teacher', 'guardian'],
    titleBn: '১. সিস্টেমে প্রবেশ ও প্রাথমিক পরিচিতি',
    titleEn: '1. Getting Started & Navigation',
    overviewBn: 'লগইন, ভাষা পরিবর্তন (বাংলা/English), থিম ও পাশের মেনু ব্যবহারের মৌলিক নিয়ম।',
    overviewEn: 'Basics of logging in, switching Bangla/English, theme modes, and sidebar navigation.',
    stepsBn: [
      'উপরের হেডার বার থেকে বাংলা / English ও Light / Dark থিম নির্বাচন করুন।',
      'বাম পাশের মেনু থেকে আপনার অনুমোদিত বিভাগগুলোতে সহজে প্রবেশ করুন।',
      'যেকোনো জটিল মডেলের পাশে থাকা (?) আইকনে ক্লিক করে তাৎক্ষণিক নির্দেশিকা দেখুন।',
    ],
    stepsEn: [
      'Toggle Bangla / English and Light / Dark themes from the top header bar.',
      'Use the left navigation sidebar to access your permitted role modules.',
      'Click (?) help icons beside key sections for quick contextual rules.',
    ],
  },
  {
    id: 'man_account_security',
    roles: ['central_admin', 'school_admin', 'teacher', 'guardian'],
    titleBn: '২. অ্যাকাউন্ট, পাসওয়ার্ড ও নিরাপত্তা পরিচালনা',
    titleEn: '2. Account, Password & Security Management',
    overviewBn: 'নিজস্ব প্রোফাইল সম্পাদনা, পাসওয়ার্ড, ইমেইল/মোবাইল যাচাই, সক্রিয় ডিভাইস ও অ্যাকাউন্ট স্থিতি।',
    overviewEn: 'Editing personal fields, updating password/email/mobile, managing devices, and account status.',
    stepsBn: [
      'Settings > Account & Profile থেকে ব্যক্তিগত তথ্য ও ছবি হালনাগাদ করুন (রোল ও ইউজার আইডি অপরিবর্তনীয়)।',
      'পাসওয়ার্ড বা ইমেইল পরিবর্তনের আগে বর্তমান পরিচয় (Password বা Google) দিয়ে পুনঃযাচাই করুন।',
      'সন্দেহজনক লগইন দেখলে Security & Privacy থেকে সকল ডিভাইস থেকে লগআউট করুন।',
    ],
    stepsEn: [
      'Update allowed personal details in Settings > Account & Profile (Role & IDs remain locked).',
      'Re-authenticate with your password or Google before password, email, or lifecycle changes.',
      'Use Logout From All Devices in Security & Privacy if you spot an unfamiliar session.',
    ],
  },
  {
    id: 'man_school_workflow',
    roles: ['central_admin', 'school_admin'],
    titleBn: '৩. বিদ্যালয় পরিচালনা, শিক্ষক ও অভিভাবক ব্যবস্থাপনা',
    titleEn: '3. School Administration, Teachers & Parents',
    overviewBn: 'নতুন নিবন্ধন যাচাই, শিক্ষক-শিক্ষার্থী ব্যবস্থাপনা, ক্লাস ও রুটিন গঠন।',
    overviewEn: 'Approving registrations, managing teachers/students/parents, and organizing schedules.',
    stepsBn: [
      'Approval Center / Teachers / Parents থেকে প্রতিটি অ্যাকাউন্টের নথি যাচাই করে সক্রিয় বা স্থগিত করুন।',
      'Classes, Subject Registry এবং Routine মডিউল ব্যবহার করে শিক্ষাবর্ষ সাজান।',
      'সকল পরিবর্তন স্বয়ংক্রিয়ভাবে Audit Log-এ সংরক্ষিত থাকে।',
    ],
    stepsEn: [
      'Review documents in Approval Center, Teachers, and Parents before activating accounts.',
      'Configure Classes, Subject Registry, and Routines per academic year.',
      'All governance actions are automatically logged in Audit Log.',
    ],
  },
  {
    id: 'man_teacher_daily',
    roles: ['teacher'],
    titleBn: '৪. শিক্ষকের দৈনিক ক্লাস, হাজিরা ও নম্বর এন্ট্রি',
    titleEn: '4. Teacher Daily Attendance, Diary & Marks',
    overviewBn: 'প্রতিদিন ক্লাস শুরু, উপস্থিতি, পাঠদান ডায়েরি ও পরীক্ষার নম্বর প্রদানের পূর্ণ ধাপ।',
    overviewEn: 'Daily workflow for taking attendance, logging teaching diaries, and entering exam marks.',
    stepsBn: [
      'প্রতিদিন বিদ্যালয়ে প্রবেশ করে Auto ID Attendance থেকে শ্রেণি হাজিরা সম্পন্ন করুন।',
      'Teaching মেনুতে আজকের পাঠ ও Homework যুক্ত করুন।',
      'পরীক্ষার পর Assessment মেনু থেকে নম্বর এন্ট্রি করে অনুমোদনের জন্য জমা দিন।',
    ],
    stepsEn: [
      'Complete daily student attendance in Auto ID Attendance or QR tab.',
      'Record Today’s Lesson and Homework inside Teaching.',
      'Submit exam scores in Assessment for School Admin publication.',
    ],
  },
  {
    id: 'man_parent_tracking',
    roles: ['guardian'],
    titleBn: '৫. অভিভাবক কর্তৃক সন্তানের অগ্রগতি পর্যবেক্ষণ',
    titleEn: '5. Tracking Your Child as a Parent',
    overviewBn: 'হাজিরা, পরীক্ষার মার্কশিট, বাড়ির কাজ, রুটিন ও শিক্ষকের সাথে যোগাযোগ।',
    overviewEn: 'Monitoring child attendance, results, homework, routine, and teacher messages.',
    stepsBn: [
      'ড্যাশবোর্ডে সন্তানের প্রতিদিনের উপস্থিতি ও আজকের পড়া দেখুন।',
      'Results & Marksheet থেকে প্রকাশিত পরীক্ষার ফলাফল ডাউনলোড করুন।',
      'প্রয়োজনে Teacher Contact থেকে শ্রেণি শিক্ষকের সাথে সরাসরি কথা বলুন।',
    ],
    stepsEn: [
      'Check daily attendance and homework alerts from the Parent Dashboard.',
      'View and print published report cards in Results & Marksheet.',
      'Reach out directly to class teachers via Teacher Contact.',
    ],
  },
];

export const WHATS_NEW_FEATURES: WhatsNewFeatureItem[] = [
  {
    id: 'wn_account_security_2026',
    version: CURRENT_TUTORIAL_VERSION,
    titleBn: 'সম্পূর্ণ অ্যাকাউন্ট, নিরাপত্তা ও ৩০ দিনের ডিলিট সুরক্ষা',
    titleEn: 'Complete Account Security & 30-Day Deletion Grace Period',
    summaryBn:
      'পাসওয়ার্ড শক্তি যাচাই, ইমেইল ও মোবাইল ভেরিফিকেশন, ডিভাইস সেশন লগআউট এবং ৩০ দিনের নিরাপদ অ্যাকাউন্ট ডিলিট বাতিল সুবিধা যুক্ত হয়েছে।',
    summaryEn:
      'Added password strength checks, verified email/mobile updates, remote device logout, and reversible 30-day deletion protection.',
  },
  {
    id: 'wn_help_center_2026',
    version: CURRENT_TUTORIAL_VERSION,
    titleBn: 'রোল-ভিত্তিক ইন্টারঅ্যাক্টিভ টিউটোরিয়াল ও সাহায্য কেন্দ্র',
    titleEn: 'Role-Based Interactive Tour & Help Center',
    summaryBn:
      'প্রতিটি গুরুত্বপূর্ণ ফিচারের পাশে (?) তাৎক্ষণিক সহায়তা আইকন এবং Settings-এর ভেতর সম্পূর্ণ ইউজার ম্যানুয়াল যুক্ত করা হয়েছে।',
    summaryEn:
      'Added contextual (?) help popovers beside core modules and a full searchable Help & Learning Center inside Settings.',
  },
];

export function getRoleTutorialSteps(role: Role): TutorialStepDefinition[] {
  return ROLE_TUTORIAL_STEPS[role] ?? [];
}

export function getOnboardingStorageKey(userId: string): string {
  return `${ONBOARDING_STORAGE_PREFIX}${userId.trim() || 'anon'}`;
}

export function createDefaultOnboardingProgress(
  userId: string,
  userRole: Role,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  return {
    userId,
    userRole,
    onboardingCompleted: false,
    tutorialSkipped: false,
    hideFutureIntroduction: false,
    currentTutorialStep: 0,
    completedTutorials: [],
    lastTutorialViewed: null,
    seenUpdateIds: [],
    tutorialVersion: CURRENT_TUTORIAL_VERSION,
    lastUpdated: nowIso,
  };
}

export function sanitizeOnboardingProgress(
  raw: Partial<OnboardingProgressRecord> | null | undefined,
  userId: string,
  userRole: Role
): OnboardingProgressRecord {
  const base = createDefaultOnboardingProgress(userId, userRole);
  if (!raw || typeof raw !== 'object') return base;
  const maxStep = Math.max(0, getRoleTutorialSteps(userRole).length - 1);
  const rawStep = typeof raw.currentTutorialStep === 'number' && Number.isFinite(raw.currentTutorialStep)
    ? Math.max(0, Math.min(Math.floor(raw.currentTutorialStep), maxStep))
    : 0;
  return {
    userId,
    userRole,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    tutorialSkipped: Boolean(raw.tutorialSkipped),
    hideFutureIntroduction: Boolean(raw.hideFutureIntroduction),
    currentTutorialStep: rawStep,
    completedTutorials: Array.isArray(raw.completedTutorials)
      ? raw.completedTutorials.filter((item): item is string => typeof item === 'string').slice(0, 50)
      : [],
    lastTutorialViewed: typeof raw.lastTutorialViewed === 'string' ? raw.lastTutorialViewed : null,
    seenUpdateIds: Array.isArray(raw.seenUpdateIds)
      ? raw.seenUpdateIds.filter((item): item is string => typeof item === 'string').slice(0, 50)
      : [],
    tutorialVersion:
      typeof raw.tutorialVersion === 'string' && raw.tutorialVersion.trim()
        ? raw.tutorialVersion.trim()
        : CURRENT_TUTORIAL_VERSION,
    lastUpdated:
      typeof raw.lastUpdated === 'string' && raw.lastUpdated.trim()
        ? raw.lastUpdated.trim()
        : base.lastUpdated,
  };
}

/**
 * First-login welcome screen shows ONLY when the user has never completed
 * onboarding AND has not skipped or hidden introductions, and NOT during ?autostart=1.
 */
export function shouldShowFirstLoginWelcome(
  progress: OnboardingProgressRecord | null | undefined,
  isAutostart = false
): boolean {
  if (isAutostart || !progress) return false;
  if (progress.userRole === 'student') return false;
  if (progress.onboardingCompleted) return false;
  if (progress.tutorialSkipped) return false;
  if (progress.hideFutureIntroduction) return false;
  return true;
}

export function advanceTutorialStep(
  progress: OnboardingProgressRecord,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  const steps = getRoleTutorialSteps(progress.userRole);
  if (steps.length === 0) {
    return completeTutorial(progress, nowIso);
  }
  const currentStepDef = steps[Math.min(progress.currentTutorialStep, steps.length - 1)];
  const nextCompleted = currentStepDef
    ? Array.from(new Set([...progress.completedTutorials, currentStepDef.id]))
    : progress.completedTutorials;
  const nextIdx = progress.currentTutorialStep + 1;

  if (nextIdx >= steps.length) {
    return {
      ...progress,
      onboardingCompleted: true,
      tutorialSkipped: false,
      currentTutorialStep: steps.length - 1,
      completedTutorials: nextCompleted,
      lastTutorialViewed: currentStepDef?.id ?? progress.lastTutorialViewed,
      tutorialVersion: CURRENT_TUTORIAL_VERSION,
      lastUpdated: nowIso,
    };
  }

  return {
    ...progress,
    currentTutorialStep: nextIdx,
    completedTutorials: nextCompleted,
    lastTutorialViewed: currentStepDef?.id ?? progress.lastTutorialViewed,
    lastUpdated: nowIso,
  };
}

export function previousTutorialStep(
  progress: OnboardingProgressRecord,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  const nextIdx = Math.max(0, progress.currentTutorialStep - 1);
  return {
    ...progress,
    currentTutorialStep: nextIdx,
    lastUpdated: nowIso,
  };
}

export function skipTutorial(
  progress: OnboardingProgressRecord,
  hideFuture = false,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  return {
    ...progress,
    tutorialSkipped: true,
    hideFutureIntroduction: progress.hideFutureIntroduction || hideFuture,
    lastUpdated: nowIso,
  };
}

export function completeTutorial(
  progress: OnboardingProgressRecord,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  const steps = getRoleTutorialSteps(progress.userRole);
  const allIds = steps.map((s) => s.id);
  const lastStep = steps[steps.length - 1];
  return {
    ...progress,
    onboardingCompleted: true,
    tutorialSkipped: false,
    currentTutorialStep: Math.max(0, steps.length - 1),
    completedTutorials: Array.from(new Set([...progress.completedTutorials, ...allIds])),
    lastTutorialViewed: lastStep?.id ?? progress.lastTutorialViewed,
    tutorialVersion: CURRENT_TUTORIAL_VERSION,
    lastUpdated: nowIso,
  };
}

export function resumeTutorial(
  progress: OnboardingProgressRecord,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  const steps = getRoleTutorialSteps(progress.userRole);
  const clamped = Math.max(0, Math.min(progress.currentTutorialStep, Math.max(0, steps.length - 1)));
  return {
    ...progress,
    tutorialSkipped: false,
    currentTutorialStep: clamped,
    lastUpdated: nowIso,
  };
}

export function restartTutorial(
  progress: OnboardingProgressRecord,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  return {
    ...progress,
    onboardingCompleted: false,
    tutorialSkipped: false,
    currentTutorialStep: 0,
    completedTutorials: [],
    lastTutorialViewed: null,
    tutorialVersion: CURRENT_TUTORIAL_VERSION,
    lastUpdated: nowIso,
  };
}

export function setHideFutureIntroduction(
  progress: OnboardingProgressRecord,
  hide: boolean,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  return {
    ...progress,
    hideFutureIntroduction: hide,
    lastUpdated: nowIso,
  };
}

export function getUnseenWhatsNew(
  progress: OnboardingProgressRecord | null | undefined
): WhatsNewFeatureItem[] {
  const seen = new Set(progress?.seenUpdateIds ?? []);
  return WHATS_NEW_FEATURES.filter((item) => !seen.has(item.id));
}

export function markWhatsNewSeen(
  progress: OnboardingProgressRecord,
  featureId: string,
  nowIso = new Date().toISOString()
): OnboardingProgressRecord {
  return {
    ...progress,
    seenUpdateIds: Array.from(new Set([...progress.seenUpdateIds, featureId])),
    lastUpdated: nowIso,
  };
}

export function getRoleDisplayLabel(role: Role, lang: 'bn' | 'en'): string {
  switch (role) {
    case 'central_admin':
      return lang === 'bn' ? 'সুপার সেন্ট্রাল অ্যাডমিন' : 'Super Central Admin';
    case 'school_admin':
      return lang === 'bn' ? 'স্কুল অ্যাডমিন / প্রধান শিক্ষক' : 'School Admin';
    case 'teacher':
      return lang === 'bn' ? 'শিক্ষক' : 'Teacher';
    case 'guardian':
      return lang === 'bn' ? 'অভিভাবক (Parent)' : 'Parent / Guardian';
    default:
      return lang === 'bn' ? 'শিক্ষার্থী' : 'Student';
  }
}

export function getTutorialsForRole(role: Role): TutorialStepDefinition[] {
  return getRoleTutorialSteps(role);
}

export function getContextualHelpGuide(topicId: string): ContextualHelpGuide | null {
  return CONTEXTUAL_HELP_GUIDES[topicId] ?? null;
}

export function getHelpFaqsForRole(role: Role): HelpFaqItem[] {
  return HELP_FAQ_ITEMS.filter((item) => item.roles.includes(role));
}

export function getManualChaptersForRole(role: Role): HelpManualChapter[] {
  return HELP_MANUAL_CHAPTERS.filter((chapter) => chapter.roles.includes(role));
}
