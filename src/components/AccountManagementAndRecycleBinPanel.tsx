import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Ban,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAccount,
  Language,
  ParentAccountRecord,
  Role,
  SchoolRecord,
  TeacherRecord,
} from '../types';
import {
  buildUnifiedAccountDirectory,
  filterRecycledAccountsForActor,
  type AccountAuthSyncStatus,
  type ManagedAccountRole,
  type RecycledAccountRecord,
  type UnifiedManagedAccountItem,
} from '../utils/accountRecycleBinEngine';
import { authorizedApiFetch } from '../utils/apiAuthClient';
import {
  callAccountLifecycleCloudFunction,
  deleteRecycledAccountFromFirestore,
  syncRecycledAccountToFirestore,
} from '../firebaseCollections';
import { MediaSourceBadge } from './HybridMediaSourceControl';

export interface AccountManagementAndRecycleBinPanelProps {
  lang: Language;
  actorRole: Role;
  actorId?: string;
  actorEmail?: string;
  actorIsMainOwner?: boolean;
  actorSchoolId?: string;
  adminAccounts: AdminAccount[];
  teachers: TeacherRecord[];
  parents: ParentAccountRecord[];
  schools: SchoolRecord[];
  initialTab?: 'accounts' | 'recycle_bin';
  onToast?: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
  onDirectoryChanged?: (payload: {
    action: 'suspend' | 'reactivate' | 'soft_delete' | 'restore' | 'permanent_delete';
    role: ManagedAccountRole;
    accountId: string;
    recycled?: RecycledAccountRecord;
    restored?: RecycledAccountRecord;
    deletedRecycleId?: string;
  }) => void;
}

const b = (bn: string, en: string, lang: Language) => (lang === 'bn' ? bn : en);

function formatDeletedAt(iso: string, lang: Language): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso || '—';
  try {
    return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return iso.replace('T', ' ').slice(0, 16);
  }
}

function getAuthSyncBadge(status: AccountAuthSyncStatus, lang: Language) {
  if (status === 'synced') {
    return {
      label: b('Auth সিঙ্ক সম্পন্ন', 'Auth Synced', lang),
      className:
        'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    };
  }
  if (status === 'not_applicable') {
    return {
      label: b('Auth প্রযোজ্য নয়', 'Auth N/A', lang),
      className:
        'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    };
  }
  return {
    label: b('Cloud Function অপেক্ষমান', 'Pending Cloud Function', lang),
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  };
}

export const AccountManagementAndRecycleBinPanel: React.FC<
  AccountManagementAndRecycleBinPanelProps
> = ({
  lang,
  actorRole,
  actorId,
  actorEmail,
  actorIsMainOwner,
  actorSchoolId,
  adminAccounts,
  teachers,
  parents,
  schools,
  initialTab = 'accounts',
  onToast,
  onDirectoryChanged,
}) => {
  const [subTab, setSubTab] = useState<'accounts' | 'recycle_bin'>(initialTab);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | ManagedAccountRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const [serverAccounts, setServerAccounts] = useState<UnifiedManagedAccountItem[] | null>(null);
  const [recycleBin, setRecycleBin] = useState<RecycledAccountRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loadNotice, setLoadNotice] = useState<string | null>(null);

  const [suspendTarget, setSuspendTarget] = useState<UnifiedManagedAccountItem | null>(null);
  const [suspendReason, setSuspendReason] = useState('');

  const [softDeleteTarget, setSoftDeleteTarget] = useState<UnifiedManagedAccountItem | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  const [permanentDeleteTarget, setPermanentDeleteTarget] =
    useState<RecycledAccountRecord | null>(null);
  const [confirmPermanentCheck, setConfirmPermanentCheck] = useState(false);

  const actorContext = useMemo(
    () => ({
      actorRole,
      actorId,
      actorEmail,
      actorIsMainOwner,
      actorSchoolId,
    }),
    [actorRole, actorId, actorEmail, actorIsMainOwner, actorSchoolId]
  );

  const fallbackAccounts = useMemo(
    () =>
      buildUnifiedAccountDirectory({
        admins: adminAccounts,
        teachers,
        parents,
        schools,
        actor: actorContext,
      }),
    [adminAccounts, teachers, parents, schools, actorContext]
  );

  const accounts = serverAccounts ?? fallbackAccounts;

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setLoadNotice(null);
    try {
      const resp = await authorizedApiFetch('/api/admin/accounts/overview', {
        method: 'GET',
      });
      if (!resp.ok) {
        if (resp.status === 403 || resp.status === 401) {
          setLoadNotice(
            b(
              'সার্ভার-ভিত্তিক অ্যাকাউন্ট পরিচালনার জন্য যাচাইকৃত Admin সেশন প্রয়োজন। নিচে বর্তমান ডিরেক্টরি দেখানো হচ্ছে।',
              'Verified Admin backend session required for live mutations. Showing current directory view.',
              lang
            )
          );
        }
        return;
      }
      const data = (await resp.json()) as {
        ok?: boolean;
        accounts?: UnifiedManagedAccountItem[];
        recycleBin?: RecycledAccountRecord[];
      };
      if (data.ok) {
        if (Array.isArray(data.accounts)) setServerAccounts(data.accounts);
        if (Array.isArray(data.recycleBin)) setRecycleBin(data.recycleBin);
      }
    } catch {
      // Keep directory preview available if network fails
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((item) => {
      if (roleFilter !== 'all' && item.role !== roleFilter) return false;
      if (statusFilter === 'active' && item.status !== 'active') return false;
      if (statusFilter === 'suspended' && item.status !== 'suspended') return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.accountId.toLowerCase().includes(q) ||
        (item.email ?? '').toLowerCase().includes(q) ||
        (item.mobile ?? '').toLowerCase().includes(q) ||
        (item.schoolName ?? '').toLowerCase().includes(q)
      );
    });
  }, [accounts, roleFilter, statusFilter, search]);

  const visibleRecycled = useMemo(() => {
    const scoped = filterRecycledAccountsForActor(recycleBin, actorContext);
    const q = search.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.accountId.toLowerCase().includes(q) ||
        (r.email ?? '').toLowerCase().includes(q) ||
        (r.schoolName ?? '').toLowerCase().includes(q) ||
        r.role.toLowerCase().includes(q)
    );
  }, [recycleBin, actorContext, search]);

  const handleStatusChange = async (
    target: UnifiedManagedAccountItem,
    action: 'suspend' | 'reactivate',
    reason?: string
  ) => {
    setBusyId(target.accountId);
    try {
      const resp = await authorizedApiFetch('/api/admin/accounts/status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: target.role,
          accountId: target.accountId,
          action,
          reason: reason?.trim() || '',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errorBn?: string;
        accounts?: UnifiedManagedAccountItem[];
        recycleBin?: RecycledAccountRecord[];
      };
      if (!resp.ok || !data.ok) {
        onToast?.(
          (lang === 'bn' ? data.errorBn : data.error) ||
            data.error ||
            b('স্ট্যাটাস পরিবর্তন করা যায়নি।', 'Failed to update account status.', lang),
          'error'
        );
        return;
      }
      if (Array.isArray(data.accounts)) setServerAccounts(data.accounts);
      if (Array.isArray(data.recycleBin)) setRecycleBin(data.recycleBin);
      onDirectoryChanged?.({ action, role: target.role, accountId: target.accountId });
      onToast?.(
        action === 'suspend'
          ? b(`${target.name} স্থগিত করা হয়েছে।`, `${target.name} has been suspended.`, lang)
          : b(`${target.name} পুনরায় সক্রিয় করা হয়েছে।`, `${target.name} has been reactivated.`, lang),
        'success'
      );
      setSuspendTarget(null);
      setSuspendReason('');
    } catch {
      onToast?.(b('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'Server connection failed.', lang), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!softDeleteTarget) return;
    setBusyId(softDeleteTarget.accountId);
    try {
      const resp = await authorizedApiFetch('/api/admin/accounts/soft-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: softDeleteTarget.role,
          accountId: softDeleteTarget.accountId,
          reason: deleteReason.trim() || 'Moved to Recycle Bin by Admin',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errorBn?: string;
        recycled?: RecycledAccountRecord;
        accounts?: UnifiedManagedAccountItem[];
        recycleBin?: RecycledAccountRecord[];
      };
      if (!resp.ok || !data.ok || !data.recycled) {
        onToast?.(
          (lang === 'bn' ? data.errorBn : data.error) ||
            data.error ||
            b('অ্যাকাউন্ট রিসাইকেল বিনে সরানো যায়নি।', 'Failed to move account to Recycle Bin.', lang),
          'error'
        );
        return;
      }

      let finalRecycled = data.recycled;

      // Best-effort Firestore Recycle Bin mirror + Cloud Function Auth disable
      const cfRes = await callAccountLifecycleCloudFunction('softDeleteAccountCascade', {
        targetRole: finalRecycled.role,
        targetId: finalRecycled.accountId,
        targetUid: finalRecycled.uid,
        schoolId: finalRecycled.schoolId,
        reason: finalRecycled.deletionReason,
      });
      if (cfRes.ok) {
        finalRecycled = { ...finalRecycled, authSyncStatus: 'synced' };
      } else {
        await syncRecycledAccountToFirestore({
          recycleId: finalRecycled.recycleId,
          accountId: finalRecycled.accountId,
          uid: finalRecycled.uid,
          name: finalRecycled.name,
          email: finalRecycled.email,
          mobile: finalRecycled.mobile,
          role: finalRecycled.role,
          subRole: finalRecycled.subRole,
          schoolId: finalRecycled.schoolId,
          schoolName: finalRecycled.schoolName,
          photoUrl: finalRecycled.photoUrl,
          previousStatus: finalRecycled.previousStatus,
          deletedAt: finalRecycled.deletedAt,
          deletedByUid: finalRecycled.deletedByUid,
          deletedByName: finalRecycled.deletedByName,
          deletedByRole: finalRecycled.deletedByRole,
          deletionReason: finalRecycled.deletionReason,
          authSyncStatus: finalRecycled.authSyncStatus,
          snapshot: finalRecycled.snapshot,
        });
      }

      if (Array.isArray(data.accounts)) setServerAccounts(data.accounts);
      setRecycleBin(
        (Array.isArray(data.recycleBin) ? data.recycleBin : []).map((r) =>
          r.recycleId === finalRecycled.recycleId ? finalRecycled : r
        )
      );
      onDirectoryChanged?.({
        action: 'soft_delete',
        role: softDeleteTarget.role,
        accountId: softDeleteTarget.accountId,
        recycled: finalRecycled,
      });
      onToast?.(
        cfRes.ok
          ? b(
              `${softDeleteTarget.name} রিসাইকেল বিনে সরানো হয়েছে এবং Firebase Auth নিষ্ক্রিয় করা হয়েছে।`,
              `${softDeleteTarget.name} moved to Recycle Bin and Firebase Auth disabled.`,
              lang
            )
          : b(
              `${softDeleteTarget.name} রিসাইকেল বিনে সরানো হয়েছে (Auth নিষ্ক্রিয় করতে Cloud Function ডিপ্লয় প্রয়োজন)।`,
              `${softDeleteTarget.name} moved to Recycle Bin (Cloud Function needed to sync Auth disable).`,
              lang
            ),
        cfRes.ok ? 'success' : 'warning'
      );
      setSoftDeleteTarget(null);
      setDeleteReason('');
    } catch {
      onToast?.(b('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'Server connection failed.', lang), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRestore = async (rec: RecycledAccountRecord) => {
    setBusyId(rec.recycleId);
    try {
      const resp = await authorizedApiFetch('/api/admin/accounts/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recycleId: rec.recycleId }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errorBn?: string;
        restored?: RecycledAccountRecord;
        accounts?: UnifiedManagedAccountItem[];
        recycleBin?: RecycledAccountRecord[];
      };
      if (!resp.ok || !data.ok) {
        onToast?.(
          (lang === 'bn' ? data.errorBn : data.error) ||
            data.error ||
            b('অ্যাকাউন্ট পুনরুদ্ধার করা যায়নি।', 'Failed to restore account.', lang),
          'error'
        );
        return;
      }

      const cfRes = await callAccountLifecycleCloudFunction('restoreDeletedAccount', {
        recycleId: rec.recycleId,
      });
      if (!cfRes.ok) {
        await deleteRecycledAccountFromFirestore(rec.recycleId);
      }

      if (Array.isArray(data.accounts)) setServerAccounts(data.accounts);
      if (Array.isArray(data.recycleBin)) setRecycleBin(data.recycleBin);
      onDirectoryChanged?.({
        action: 'restore',
        role: rec.role,
        accountId: rec.accountId,
        restored: data.restored ?? rec,
      });
      onToast?.(
        cfRes.ok
          ? b(
              `${rec.name} মূল প্রোফাইল ও ছবি সহ পুনরুদ্ধার করা হয়েছে।`,
              `${rec.name} restored with original profile and photo.`,
              lang
            )
          : b(
              `${rec.name} পুনরুদ্ধার হয়েছে (Firebase Auth পুনরায় সক্রিয় করতে Cloud Function প্রয়োজন)।`,
              `${rec.name} restored (Cloud Function needed to re-enable Firebase Auth).`,
              lang
            ),
        cfRes.ok ? 'success' : 'warning'
      );
    } catch {
      onToast?.(b('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'Server connection failed.', lang), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteTarget || !confirmPermanentCheck) return;
    setBusyId(permanentDeleteTarget.recycleId);
    try {
      const resp = await authorizedApiFetch('/api/admin/accounts/permanent-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recycleId: permanentDeleteTarget.recycleId,
          confirmPermanent: true,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        errorBn?: string;
        recycleBin?: RecycledAccountRecord[];
      };
      if (!resp.ok || !data.ok) {
        onToast?.(
          (lang === 'bn' ? data.errorBn : data.error) ||
            data.error ||
            b('স্থায়ীভাবে মুছে ফেলা যায়নি।', 'Permanent deletion failed.', lang),
          'error'
        );
        return;
      }

      const cfRes = await callAccountLifecycleCloudFunction('permanentDeleteRecycledAccount', {
        recycleId: permanentDeleteTarget.recycleId,
        confirmPermanent: true,
      });
      if (!cfRes.ok) {
        await deleteRecycledAccountFromFirestore(permanentDeleteTarget.recycleId);
      }

      if (Array.isArray(data.recycleBin)) setRecycleBin(data.recycleBin);
      onDirectoryChanged?.({
        action: 'permanent_delete',
        role: permanentDeleteTarget.role,
        accountId: permanentDeleteTarget.accountId,
        deletedRecycleId: permanentDeleteTarget.recycleId,
      });
      onToast?.(
        cfRes.ok
          ? b(
              `${permanentDeleteTarget.name} ও এর Firebase Auth অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে।`,
              `${permanentDeleteTarget.name} and its Firebase Auth account permanently deleted.`,
              lang
            )
          : b(
              `${permanentDeleteTarget.name} রিসাইকেল বিন থেকে স্থায়ীভাবে মুছে ফেলা হয়েছে (Firebase Auth মুছতে Cloud Function ডিপ্লয় করুন)।`,
              `${permanentDeleteTarget.name} permanently deleted from Recycle Bin (deploy Cloud Function to delete Firebase Auth).`,
              lang
            ),
        cfRes.ok ? 'success' : 'warning'
      );
      setPermanentDeleteTarget(null);
      setConfirmPermanentCheck(false);
    } catch {
      onToast?.(b('সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।', 'Server connection failed.', lang), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
      data-testid="account-management-recycle-bin-panel"
    >
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {b('অ্যাকাউন্ট ম্যানেজমেন্ট ও রিসাইকেল বিন', 'Account Management & Recycle Bin', lang)}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {actorRole === 'central_admin'
              ? b(
                  'সকল বিদ্যালয়ের Admin, Teacher ও Parent অ্যাকাউন্ট স্থগিত, সক্রিয়, রিসাইকেল বিনে স্থানান্তর ও পুনরুদ্ধার করুন।',
                  'Suspend, reactivate, soft-delete to Recycle Bin, restore, or permanently delete Admin, Teacher, and Parent accounts across schools.',
                  lang
                )
              : b(
                  'আপনার বিদ্যালয়ের শিক্ষক ও অভিভাবক অ্যাকাউন্ট পরিচালনা ও রিসাইকেল বিন থেকে পুনরুদ্ধার করুন।',
                  'Manage Teacher and Parent accounts strictly within your own school and restore from Recycle Bin.',
                  lang
                )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1">
            <button
              type="button"
              onClick={() => setSubTab('accounts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'accounts'
                  ? 'bg-blue-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{b('অ্যাকাউন্ট তালিকা', 'Accounts', lang)}</span>
              <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px]">
                {accounts.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('recycle_bin')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer inline-flex items-center gap-1.5 ${
                subTab === 'recycle_bin'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{b('রিসাইকেল বিন', 'Recycle Bin', lang)}</span>
              <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px]">
                {visibleRecycled.length}
              </span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{b('রিফ্রেশ', 'Refresh', lang)}</span>
          </button>
        </div>
      </div>

      {/* Honest Auth Sync Notice */}
      <div className="px-4 sm:px-5 pt-3">
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              {b(
                'নিরাপদ Soft Delete ও Firebase Auth সিঙ্ক নীতি:',
                'Safe Soft Delete & Firebase Auth Sync Policy:',
                lang
              )}
            </p>
            <p>
              {b(
                'Delete করলে অ্যাকাউন্ট সরাসরি মুছে না গিয়ে রিসাইকেল বিনে যায় এবং সেশন তাৎক্ষণিকভাবে বাতিল হয়। Firebase Authentication নিষ্ক্রিয়/স্থায়ীভাবে মুছতে আপনার Firebase প্রজেক্টে Cloud Functions ডিপ্লয় থাকতে হবে — ডিপ্লয় না থাকা পর্যন্ত ব্যাজে "Pending Cloud Function" দেখানো হবে।',
                'Deleting moves the account to Recycle Bin and immediately revokes portal sessions without removing school/academic data. Disabling or deleting Firebase Authentication requires deployed Cloud Functions on your project — otherwise the badge honestly displays "Pending Cloud Function".',
                lang
              )}
            </p>
          </div>
        </div>
        {loadNotice && (
          <div className="mt-2 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 px-3.5 py-2 text-[11px] text-blue-800 dark:text-blue-200">
            {loadNotice}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="p-4 sm:px-5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={b(
              'নাম, User ID, ইমেইল, মোবাইল বা বিদ্যালয়ের নাম দিয়ে খুঁজুন...',
              'Search by name, User ID, email, mobile, or school...',
              lang
            )}
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>
        {subTab === 'accounts' && (
          <>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | ManagedAccountRole)}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="all">{b('সকল রোল', 'All Roles', lang)}</option>
              {actorRole === 'central_admin' && (
                <option value="admin">{b('Admin', 'Admin', lang)}</option>
              )}
              <option value="teacher">{b('Teacher', 'Teacher', lang)}</option>
              <option value="parent">{b('Parent', 'Parent', lang)}</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="all">{b('সকল অবস্থা', 'All Status', lang)}</option>
              <option value="active">{b('সক্রিয়', 'Active', lang)}</option>
              <option value="suspended">{b('স্থগিত', 'Suspended', lang)}</option>
            </select>
          </>
        )}
      </div>

      {/* Content */}
      {subTab === 'accounts' ? (
        <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">{b('অ্যাকাউন্ট', 'Account', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('রোল', 'Role', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('বিদ্যালয়', 'School', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('অবস্থা', 'Status', lang)}</th>
                <th className="py-2.5 px-4 font-semibold text-right">
                  {b('কার্যক্রম', 'Actions', lang)}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {b('কোনো অ্যাকাউন্ট পাওয়া যায়নি।', 'No matching accounts found.', lang)}
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((item) => {
                  const isSuspended = item.status === 'suspended';
                  const isBusy = busyId === item.accountId;
                  return (
                    <tr
                      key={`${item.role}-${item.accountId}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            {item.photoUrl ? (
                              <img
                                src={item.photoUrl}
                                alt={item.name}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-bold text-slate-500 dark:text-slate-300 text-xs">
                                {item.name.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{item.name}</span>
                              {item.isMainOwner && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-200 text-[10px] font-semibold">
                                  Main Owner
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              ID: {item.accountId}
                              {item.email ? ` · ${item.email}` : item.mobile ? ` · ${item.mobile}` : ''}
                            </div>
                            {item.photoUrl && (
                              <div className="mt-0.5">
                                <MediaSourceBadge url={item.photoUrl} lang={lang} />
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                          {lang === 'bn' ? item.roleLabelBn : item.roleLabelEn}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                        {item.schoolName || '—'}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${
                            isSuspended
                              ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
                              : item.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isSuspended ? <Ban className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!item.canManage ? (
                          <span
                            title={lang === 'bn' ? item.lockReasonBn : item.lockReasonEn}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[10px] font-semibold"
                          >
                            <Lock className="w-3 h-3" />
                            {b('সুরক্ষিত', 'Protected', lang)}
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            {isSuspended ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusChange(item, 'reactivate')}
                                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <UserCheck className="w-3 h-3" />
                                {b('সক্রিয়', 'Reactivate', lang)}
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setSuspendTarget(item);
                                  setSuspendReason('');
                                }}
                                className="h-7 px-2.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <Ban className="w-3 h-3" />
                                {b('স্থগিত', 'Suspend', lang)}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setSoftDeleteTarget(item);
                                setDeleteReason('');
                              }}
                              className="h-7 px-2.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3 h-3" />
                              {b('ডিলিট', 'Delete', lang)}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-semibold">{b('মুছে ফেলা অ্যাকাউন্ট', 'Deleted Account', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('রোল / বিদ্যালয়', 'Role / School', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('মুছে ফেলার তারিখ ও কারণ', 'Deleted Date & Reason', lang)}</th>
                <th className="py-2.5 px-3 font-semibold">{b('Auth সিঙ্ক', 'Auth Sync', lang)}</th>
                <th className="py-2.5 px-4 font-semibold text-right">{b('কার্যক্রম', 'Actions', lang)}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleRecycled.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    <Trash2 className="w-7 h-7 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                    <div className="font-semibold">
                      {b('রিসাইকেল বিন খালি', 'Recycle Bin is empty', lang)}
                    </div>
                    <div className="text-[11px] mt-0.5">
                      {b(
                        'কোনো অ্যাকাউন্ট Soft Delete করলে তা এখানে সংরক্ষিত থাকবে এবং যেকোনো সময় পুনরুদ্ধার করা যাবে।',
                        'Soft-deleted accounts appear here and can be restored with their full profile and photo.',
                        lang
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                visibleRecycled.map((rec) => {
                  const badge = getAuthSyncBadge(rec.authSyncStatus, lang);
                  const isBusy = busyId === rec.recycleId;
                  return (
                    <tr
                      key={rec.recycleId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                            {rec.photoUrl ? (
                              <img
                                src={rec.photoUrl}
                                alt={rec.name}
                                loading="lazy"
                                decoding="async"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <span className="font-bold text-slate-500 text-xs">
                                {rec.name.slice(0, 1).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">{rec.name}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              ID: {rec.accountId}
                              {rec.email ? ` · ${rec.email}` : ''}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 uppercase text-[10px]">
                          {rec.role}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                          {rec.schoolName || rec.schoolId || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-200 font-medium">
                          <Clock className="w-3 h-3 text-slate-400" />
                          {formatDeletedAt(rec.deletedAt, lang)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {b('মুছেছেন:', 'By:', lang)} {rec.deletedByName}
                        </div>
                        {rec.deletionReason && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                            {rec.deletionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRestore(rec)}
                            className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <ArchiveRestore className="w-3 h-3" />
                            {b('পুনরুদ্ধার', 'Restore', lang)}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setPermanentDeleteTarget(rec);
                              setConfirmPermanentCheck(false);
                            }}
                            className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3 h-3" />
                            {b('স্থায়ী মুছুন', 'Permanent Delete', lang)}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Suspend Reason Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                <Ban className="w-5 h-5" />
                <h3 className="text-sm font-bold">
                  {b('অ্যাকাউন্ট স্থগিত করুন', 'Suspend Account', lang)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {b(
                `${suspendTarget.name} (${suspendTarget.accountId}) স্থগিত করলে তাদের বর্তমান সেশন বাতিল হবে। পরবর্তীতে যেকোনো সময় পুনরায় সক্রিয় করতে পারবেন।`,
                `Suspending ${suspendTarget.name} (${suspendTarget.accountId}) revokes their active session. You can reactivate them anytime.`,
                lang
              )}
            </p>
            <textarea
              rows={2}
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              placeholder={b('স্থগিত করার কারণ (ঐচ্ছিক)...', 'Reason for suspension (optional)...', lang)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                type="button"
                disabled={busyId === suspendTarget.accountId}
                onClick={() => void handleStatusChange(suspendTarget, 'suspend', suspendReason)}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {b('স্থগিত নিশ্চিত করুন', 'Confirm Suspend', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Soft Delete Modal */}
      {softDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <Trash2 className="w-5 h-5" />
                <h3 className="text-sm font-bold">
                  {b('রিসাইকেল বিনে স্থানান্তর করুন', 'Move Account to Recycle Bin', lang)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSoftDeleteTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {b(
                `${softDeleteTarget.name} (${softDeleteTarget.accountId}) সরাসরি মুছে যাবে না; এটি নিরাপদে রিসাইকেল বিনে সংরক্ষিত থাকবে এবং বিদ্যালয়ের একাডেমিক রেকর্ড অক্ষত থাকবে।`,
                `${softDeleteTarget.name} (${softDeleteTarget.accountId}) will NOT be permanently deleted. It will move to the Recycle Bin while preserving school and academic records.`,
                lang
              )}
            </p>
            <textarea
              rows={2}
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              placeholder={b('রিসাইকেল বিনে পাঠানোর কারণ...', 'Reason for moving to Recycle Bin...', lang)}
              className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSoftDeleteTarget(null)}
                className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                type="button"
                disabled={busyId === softDeleteTarget.accountId}
                onClick={() => void handleConfirmSoftDelete()}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {b('রিসাইকেল বিনে পাঠান', 'Move to Recycle Bin', lang)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {permanentDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800 rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="text-sm font-bold">
                  {b('স্থায়ীভাবে মুছে ফেলার নিশ্চিতকরণ', 'Confirm Permanent Deletion', lang)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPermanentDeleteTarget(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-900 dark:text-rose-200 space-y-1">
              <div className="font-bold">
                {permanentDeleteTarget.name} ({permanentDeleteTarget.accountId})
              </div>
              <div>
                {b(
                  'এই কাজটি আর ফিরিয়ে আনা যাবে না। অ্যাকাউন্টটি রিসাইকেল বিন থেকে স্থায়ীভাবে মুছে যাবে।',
                  'This action cannot be undone. The account record will be permanently removed from the Recycle Bin.',
                  lang
                )}
              </div>
            </div>
            <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmPermanentCheck}
                onChange={(e) => setConfirmPermanentCheck(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                {b(
                  'আমি বুঝেছি যে এই অ্যাকাউন্টটি স্থায়ীভাবে মুছে যাবে এবং পুনরুদ্ধার করা যাবে না।',
                  'I understand this account will be permanently deleted and cannot be restored.',
                  lang
                )}
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPermanentDeleteTarget(null)}
                className="h-9 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {b('বাতিল', 'Cancel', lang)}
              </button>
              <button
                type="button"
                disabled={!confirmPermanentCheck || busyId === permanentDeleteTarget.recycleId}
                onClick={() => void handleConfirmPermanentDelete()}
                className="h-9 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer"
              >
                {b('স্থায়ীভাবে মুছে ফেলুন', 'Permanently Delete', lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
