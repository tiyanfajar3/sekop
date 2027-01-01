import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Info,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AuditAction,
  AuditLogEntry,
  EmployeeItem,
  EmployeeWageSettings,
  KasirNote,
  KasirNotePriority,
  KasirNoteTarget,
  SecuritySettings,
  UserProfile,
} from '../types';
import { formatDateTime, formatRupiahCompact } from '../utils/format';
import {
  KasirNotePayload,
  ResetPasswordResult,
  SelfProfileUpdatePayload,
} from '../lib/firestoreService';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { ConfirmDialog } from './ConfirmDialog';
import { KasirSettingsView } from './KasirSettingsView';

type SettingsSection = 'accounts' | 'notes' | 'audit' | 'security' | 'profile';

interface SettingsViewProps {
  userProfile: UserProfile | null;
  cashierUsers: UserProfile[];
  employees: EmployeeItem[];
  wageSettings: EmployeeWageSettings;
  kasirNotes: KasirNote[];
  auditLogs: AuditLogEntry[];
  onResetCashierPassword: (cashier: UserProfile) => Promise<ResetPasswordResult>;
  onCreateKasirNote: (payload: KasirNotePayload) => Promise<void>;
  onUpdateKasirNote: (existing: KasirNote, payload: KasirNotePayload) => Promise<void>;
  onDeleteKasirNote: (noteId: string) => Promise<void>;
  securitySettings: SecuritySettings;
  onSaveSecuritySettings: (
    next: Pick<SecuritySettings, 'autoLockEnabled' | 'autoLockMinutes'>
  ) => Promise<void>;
  onLockNow?: () => void;
  onUpdateProfile: (payload: SelfProfileUpdatePayload) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onCopyRules?: () => void;
}

const ACTION_LABELS: Record<AuditAction, { label: string; group: string; badge: string }> = {
  'auth.login': { label: 'Login', group: 'Autentikasi', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'auth.logout': { label: 'Logout', group: 'Autentikasi', badge: 'bg-[#F3F4F6] text-[#4B5563]' },
  'transaction.create': { label: 'Buat Transaksi', group: 'Transaksi POS', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'transaction.update': { label: 'Edit Struk', group: 'Transaksi POS', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  transaction_price_overridden: { label: 'Ubah Harga Struk', group: 'Transaksi POS', badge: 'bg-[#FFFBEB] text-[#92400E]' },
  'transaction.delete': { label: 'Hapus Transaksi', group: 'Transaksi POS', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'transaction_delete.request': { label: 'Ajukan Hapus Struk', group: 'Transaksi POS', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'transaction_delete.approve': { label: 'Setujui Hapus Struk', group: 'Transaksi POS', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'transaction_delete.reject': { label: 'Tolak Hapus Struk', group: 'Transaksi POS', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'transaction_edit.request': { label: 'Ajukan Edit Struk', group: 'Transaksi POS', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'transaction_edit.approve': { label: 'Setujui Edit Struk', group: 'Transaksi POS', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'transaction_edit.reject': { label: 'Tolak Edit Struk', group: 'Transaksi POS', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'menu.create': { label: 'Tambah Menu', group: 'Menu & Kategori', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'menu.update': { label: 'Edit Menu', group: 'Menu & Kategori', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'menu.delete': { label: 'Hapus Menu', group: 'Menu & Kategori', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'menu.toggle': { label: 'Status Menu', group: 'Menu & Kategori', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'category.create': { label: 'Tambah Kategori', group: 'Menu & Kategori', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'category.update': { label: 'Edit Kategori', group: 'Menu & Kategori', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'category.delete': { label: 'Hapus Kategori', group: 'Menu & Kategori', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'category.reorder': { label: 'Urut Kategori', group: 'Menu & Kategori', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'wallet.create': { label: 'Tambah Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'wallet.update': { label: 'Edit Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'wallet.delete': { label: 'Hapus Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'wallet_mutation.create': { label: 'Catat Mutasi', group: 'Dompet & Mutasi', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'wallet_mutation.update': { label: 'Edit Mutasi', group: 'Dompet & Mutasi', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'wallet_mutation.delete': { label: 'Hapus Mutasi', group: 'Dompet & Mutasi', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'wallet_transfer.create': { label: 'Transfer Antar Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'wallet_transfer.delete': { label: 'Hapus Transfer Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'wallet_note.create': { label: 'Buat Catatan Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'wallet_note.update': { label: 'Edit Catatan Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'wallet_note.delete': { label: 'Hapus Catatan Dompet', group: 'Dompet & Mutasi', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'cashier_wallet.in': { label: 'Isi Dompet Kasir', group: 'Dompet Kasir', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'cashier_wallet.out': { label: 'Tarik Dompet Kasir', group: 'Dompet Kasir', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'wallet_withdraw.request': { label: 'Ajukan Tarik Saldo', group: 'Dompet Kasir', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'wallet_withdraw.approve': { label: 'Setujui Pencairan', group: 'Dompet Kasir', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'wallet_withdraw.reject': { label: 'Tolak Tarik Saldo', group: 'Dompet Kasir', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'owner_note.create': { label: 'Buat Catatan Owner', group: 'Catatan Owner', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'owner_note.update': { label: 'Edit Catatan Owner', group: 'Catatan Owner', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'owner_note.delete': { label: 'Hapus Catatan Owner', group: 'Catatan Owner', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'stock_item.create': { label: 'Tambah Item Stok', group: 'Stock Opname', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'stock_item.update': { label: 'Edit Item Stok', group: 'Stock Opname', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'stock_item.delete': { label: 'Hapus Item Stok', group: 'Stock Opname', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'stock_opname.create': { label: 'Simpan Stock Opname', group: 'Stock Opname', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'stock_opname.submit': { label: 'Ajukan Stock Opname', group: 'Stock Opname', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'stock_opname.approve': { label: 'Setujui Opname Kasir', group: 'Stock Opname', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'stock_opname.reject': { label: 'Tolak Opname Kasir', group: 'Stock Opname', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'stock_opname_session.open': { label: 'Buka Sesi Opname', group: 'Stock Opname', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'stock_opname_session.opening': { label: 'Simpan Opname Datang', group: 'Stock Opname', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'stock_opname_session.submit': { label: 'Ajukan Opname Shift', group: 'Stock Opname', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'stock_opname_session.approve': { label: 'Setujui Opname Shift', group: 'Stock Opname', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'stock_opname_session.reject': { label: 'Tolak / Cek Ulang', group: 'Stock Opname', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'stock_opname_session.bypass': { label: 'Bypass Opname Datang', group: 'Stock Opname', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'cashier.stock_opname_permission': { label: 'Izin Stock Opname', group: 'Manajemen', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'attendance.submit': { label: 'Ajukan Absen', group: 'Absensi & Upah', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  attendance_resubmitted: { label: 'Ajukan Ulang Absen', group: 'Absensi & Upah', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'attendance.approve': { label: 'Setujui Absen', group: 'Absensi & Upah', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'attendance.reject': { label: 'Tolak Absen', group: 'Absensi & Upah', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'attendance.delete': { label: 'Hapus Pengajuan', group: 'Absensi & Upah', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'attendance_record.save': { label: 'Simpan Upah', group: 'Absensi & Upah', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'attendance_record.delete': { label: 'Hapus Upah', group: 'Absensi & Upah', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'settings.attendance': { label: 'Atur Jam Absen', group: 'Pengaturan', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'settings.security': { label: 'Atur Kunci Layar', group: 'Pengaturan', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'settings.incentive': { label: 'Atur Insentif Cup', group: 'Pengaturan', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'settings.wages': { label: 'Atur Upah Default', group: 'Pengaturan', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'settings.qris': { label: 'Atur QRIS', group: 'Pengaturan', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'settings.paper': { label: 'Ukuran Kertas', group: 'Pengaturan', badge: 'bg-[#F3F4F6] text-[#374151]' },
  'settings.expense_category': { label: 'Kategori Beban', group: 'Pengaturan', badge: 'bg-[#F5F3FF] text-[#6D28D9]' },
  'owner.lock': { label: 'Kunci Layar', group: 'Autentikasi', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'owner.unlock': { label: 'Buka Kunci Layar', group: 'Autentikasi', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'cashier.register': { label: 'Daftar Kasir', group: 'Akun Kasir', badge: 'bg-[#ECFDF5] text-[#047857]' },
  'cashier.update': { label: 'Edit Akun Kasir', group: 'Akun Kasir', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'cashier.reset_password': { label: 'Reset Password', group: 'Akun Kasir', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'cashier.reset_password_request': { label: 'Minta Reset PW', group: 'Akun Kasir', badge: 'bg-[#FFFBEB] text-[#B45309]' },
  'kasir_note.create': { label: 'Buat Catatan', group: 'Catatan Kasir', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'kasir_note.update': { label: 'Edit Catatan', group: 'Catatan Kasir', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'kasir_note.delete': { label: 'Hapus Catatan', group: 'Catatan Kasir', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  'announcement.create': { label: 'Kirim Pengumuman', group: 'Pengumuman', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'announcement.update': { label: 'Edit Pengumuman', group: 'Pengumuman', badge: 'bg-[#EFF6FF] text-[#1D4ED8]' },
  'announcement.delete': { label: 'Hapus Pengumuman', group: 'Pengumuman', badge: 'bg-[#FEF2F2] text-[#B91C1C]' },
  password_changed: { label: 'Ganti Password', group: 'Autentikasi', badge: 'bg-[#ECFDF5] text-[#047857]' },
  profile_updated: { label: 'Edit Profil', group: 'Profil & Akun', badge: 'bg-[#F0FDFA] text-[#0F766E]' },
  'seed.catalog': { label: 'Seed Katalog', group: 'Sistem', badge: 'bg-[#F3F4F6] text-[#374151]' },
};

function getActionMeta(action: string) {
  return (
    ACTION_LABELS[action as AuditAction] ?? {
      label: action,
      group: 'Lainnya',
      badge: 'bg-[#F3F4F6] text-[#374151]',
    }
  );
}

function getLocalDateKey(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function SettingsView({
  userProfile,
  cashierUsers,
  employees,
  wageSettings,
  kasirNotes,
  auditLogs,
  onResetCashierPassword,
  onCreateKasirNote,
  onUpdateKasirNote,
  onDeleteKasirNote,
  securitySettings,
  onSaveSecuritySettings,
  onLockNow,
  onUpdateProfile,
  onChangePassword,
  onCopyRules,
}: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>('accounts');

  // Security / Auto-lock settings form state
  const [autoLockEnabled, setAutoLockEnabled] = useState(securitySettings.autoLockEnabled);
  const [autoLockMinutesInput, setAutoLockMinutesInput] = useState(
    String(securitySettings.autoLockMinutes)
  );
  const [savingSecurity, setSavingSecurity] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [securitySuccess, setSecuritySuccess] = useState<string | null>(null);

  useEffect(() => {
    setAutoLockEnabled(securitySettings.autoLockEnabled);
    setAutoLockMinutesInput(String(securitySettings.autoLockMinutes));
  }, [securitySettings.autoLockEnabled, securitySettings.autoLockMinutes]);

  // Reset password confirmation & feedback
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resettingUid, setResettingUid] = useState<string | null>(null);
  const [resetBanner, setResetBanner] = useState<ResetPasswordResult | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  // Kasir Notes form / modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<KasirNote | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [notePriority, setNotePriority] = useState<KasirNotePriority>('info');
  const [noteTargetType, setNoteTargetType] = useState<KasirNoteTarget>('all');
  const [noteTargetUid, setNoteTargetUid] = useState('');
  const [noteActive, setNoteActive] = useState(true);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteFormError, setNoteFormError] = useState<string | null>(null);
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<KasirNote | null>(null);

  // Audit Log filters
  const [filterActorUid, setFilterActorUid] = useState('all');
  const [filterRole, setFilterRole] = useState<'all' | 'owner' | 'kasir'>('all');
  const [filterAction, setFilterAction] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  const isOwner = Boolean(userProfile && userProfile.isActive && userProfile.role === 'owner');
  const endpointConfigured = Boolean(
    String(import.meta.env.VITE_RESET_PASSWORD_ENDPOINT ?? '').trim()
  );

  const employeeByUid = useMemo(() => {
    const map = new Map<string, EmployeeItem>();
    for (const emp of employees) {
      if (emp.linkedUid) map.set(emp.linkedUid, emp);
    }
    return map;
  }, [employees]);

  const auditActorOptions = useMemo(() => {
    const map = new Map<string, { uid: string; name: string; role: string }>();
    for (const log of auditLogs) {
      if (!map.has(log.actorUid)) {
        map.set(log.actorUid, {
          uid: log.actorUid,
          name: log.actorName || log.actorUid,
          role: log.actorRole,
        });
      }
    }
    if (userProfile && !map.has(userProfile.uid)) {
      map.set(userProfile.uid, {
        uid: userProfile.uid,
        name: userProfile.name,
        role: userProfile.role,
      });
    }
    for (const c of cashierUsers) {
      if (!map.has(c.uid)) {
        map.set(c.uid, { uid: c.uid, name: c.name, role: c.role });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [auditLogs, userProfile, cashierUsers]);

  const auditActionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const log of auditLogs) set.add(log.action);
    return Array.from(set).sort((a, b) =>
      getActionMeta(a).label.localeCompare(getActionMeta(b).label, 'id')
    );
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (filterActorUid !== 'all' && log.actorUid !== filterActorUid) return false;
      if (filterRole !== 'all' && log.actorRole !== filterRole) return false;
      if (filterAction !== 'all' && log.action !== filterAction) return false;
      if (filterDate && getLocalDateKey(log.createdAt) !== filterDate) return false;
      return true;
    });
  }, [auditLogs, filterActorUid, filterRole, filterAction, filterDate]);

  if (!isOwner) {
    return <OwnerAccessDenied featureName="Pengaturan Owner" userProfile={userProfile} />;
  }

  const openCreateNote = () => {
    setEditingNote(null);
    setNoteTitle('');
    setNoteContent('');
    setNotePriority('info');
    setNoteTargetType('all');
    setNoteTargetUid(cashierUsers[0]?.uid ?? '');
    setNoteActive(true);
    setNoteFormError(null);
    setNoteModalOpen(true);
  };

  const openEditNote = (note: KasirNote) => {
    setEditingNote(note);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNotePriority(note.priority);
    setNoteTargetType(note.targetType);
    setNoteTargetUid(note.targetUid ?? cashierUsers[0]?.uid ?? '');
    setNoteActive(note.isActive);
    setNoteFormError(null);
    setNoteModalOpen(true);
  };

  const handleSaveNote = async (e: FormEvent) => {
    e.preventDefault();
    const title = noteTitle.trim();
    const content = noteContent.trim();
    if (!title || !content) {
      setNoteFormError('Judul dan isi catatan wajib diisi.');
      return;
    }
    if (noteTargetType === 'specific' && !noteTargetUid) {
      setNoteFormError('Pilih akun kasir tujuan terlebih dahulu.');
      return;
    }

    const matchedCashier =
      noteTargetType === 'specific'
        ? cashierUsers.find((c) => c.uid === noteTargetUid)
        : undefined;

    const payload: KasirNotePayload = {
      title,
      content,
      priority: notePriority,
      targetType: noteTargetType,
      targetUid: noteTargetType === 'specific' ? noteTargetUid : null,
      targetName: noteTargetType === 'specific' ? matchedCashier?.name ?? editingNote?.targetName ?? 'Kasir' : null,
      isActive: noteActive,
    };

    setNoteSaving(true);
    setNoteFormError(null);
    try {
      if (editingNote) {
        await onUpdateKasirNote(editingNote, payload);
      } else {
        await onCreateKasirNote(payload);
      }
      setNoteModalOpen(false);
    } catch (error) {
      setNoteFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan catatan kasir.'
      );
    } finally {
      setNoteSaving(false);
    }
  };

  const handleConfirmResetPassword = async () => {
    if (!resetTarget) return;
    const target = resetTarget;
    setResetTarget(null);
    setResettingUid(target.uid);
    setResetError(null);
    setResetBanner(null);
    try {
      const result = await onResetCashierPassword(target);
      setResetBanner(result);
    } catch (error) {
      setResetError(
        error instanceof Error ? error.message : 'Gagal memproses reset password.'
      );
    } finally {
      setResettingUid(null);
    }
  };

  const hasAuditFilters =
    filterActorUid !== 'all' ||
    filterRole !== 'all' ||
    filterAction !== 'all' ||
    filterDate !== '';

  return (
    <div className="no-print mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-5 pb-24 sm:px-6 sm:py-6 md:pb-10 print:hidden">
      {/* Page Header */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
                Pengaturan
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                <ShieldCheck className="h-3 w-3" />
                Khusus Owner
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6B7280] sm:text-sm">
              Kelola akun kasir, catatan dashboard kasir, keamanan, profil Owner, dan pantau audit log seluruh aktivitas akun.
            </p>
          </div>
          {onCopyRules && (
            <button
              type="button"
              onClick={onCopyRules}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
              title="Salin isi firestore.rules terbaru untuk dipublikasikan di Firebase Console"
            >
              <Copy className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Salin Firestore Rules</span>
            </button>
          )}
        </div>

        {/* Sub-tab Switcher */}
        <div className="mt-5 flex flex-wrap gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1">
          <button
            type="button"
            onClick={() => setSection('accounts')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              section === 'accounts'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Akun Kasir</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                section === 'accounts'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#E5E7EB] text-[#374151]'
              }`}
            >
              {cashierUsers.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('notes')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              section === 'notes'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
            }`}
          >
            <Megaphone className="h-4 w-4" />
            <span>Catatan Kasir</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                section === 'notes'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#E5E7EB] text-[#374151]'
              }`}
            >
              {kasirNotes.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('audit')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              section === 'audit'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Audit Log</span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                section === 'audit'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#E5E7EB] text-[#374151]'
              }`}
            >
              {auditLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSection('security')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              section === 'security'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Keamanan</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              section === 'profile'
                ? 'bg-[#0F766E] text-white shadow-xs'
                : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
            }`}
          >
            <User className="h-4 w-4" />
            <span>Profil Saya</span>
          </button>
        </div>
      </section>

      {/* SECTION 1: Akun Kasir & Reset Password */}
      {section === 'accounts' && (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 text-xs text-[#115E59]">
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold text-[#0F766E]">
                  Status Reset Password Default (<span className="font-mono">sekop69</span>):{' '}
                  {endpointConfigured
                    ? 'Endpoint server terhubung.'
                    : 'Mode fallback aman (endpoint Cloud Function belum dikonfigurasi).'}
                </p>
                <p>
                  {endpointConfigured
                    ? 'Tombol Reset Password mengirim permintaan terverifikasi token Owner ke endpoint server, menandai wajib ganti password, dan mencatat aktivitas di Audit Log.'
                    : 'Saat endpoint belum terpasang, aplikasi tidak menyimpan kunci admin di browser. Klik Reset Password akan menandai mustChangePassword: true & resetRequestedAt di profil kasir serta mencatat log agar Anda dapat menyelesaikan reset di Firebase Console atau Cloud Function.'}
                </p>
              </div>
            </div>
          </div>

          {resetBanner && (
            <div
              className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs ${
                resetBanner.mode === 'backend'
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
                  : 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
              }`}
            >
              {resetBanner.mode === 'backend' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="flex-1">
                <p className="font-semibold">{resetBanner.message}</p>
                {resetBanner.mode === 'fallback' && (
                  <p className="mt-1">
                    Langkah lanjut: buka Firebase Console → Authentication → Users untuk menyetel ulang password ke <strong className="font-mono">sekop69</strong>, atau pasang Cloud Function di variabel <strong className="font-mono">VITE_RESET_PASSWORD_ENDPOINT</strong>.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setResetBanner(null)}
                className="rounded-lg p-1 hover:bg-black/5"
                aria-label="Tutup pesan"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {resetError && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="flex-1 font-medium">{resetError}</p>
              <button
                type="button"
                onClick={() => setResetError(null)}
                className="rounded-lg p-1 hover:bg-black/5"
                aria-label="Tutup pesan"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
            <h2 className="font-display text-lg font-bold text-[#111827]">
              Daftar Akun Kasir
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Menampilkan akun Firestore ber-role <span className="font-mono font-semibold">kasir</span> beserta tarif harian terkait.
            </p>

            {cashierUsers.length === 0 ? (
              <div className="mt-5 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-10 text-center">
                <Users className="mx-auto h-8 w-8 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#374151]">
                  Belum ada akun kasir terdaftar
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Daftarkan profil kasir melalui tab Karyawan agar muncul di daftar ini.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                      <th className="py-3 pr-4">Nama & Email</th>
                      <th className="py-3 pr-4">Status Akun</th>
                      <th className="py-3 pr-4">Tarif Harian</th>
                      <th className="py-3 pr-4">Status Password</th>
                      <th className="py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {cashierUsers.map((cashier) => {
                      const emp = employeeByUid.get(cashier.uid);
                      const dailyWage = emp?.dailyWage ?? wageSettings.dailyWage;
                      const mealAllowance = emp?.mealAllowance ?? wageSettings.mealAllowance;
                      const isBusy = resettingUid === cashier.uid;
                      return (
                        <tr key={cashier.uid} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 pr-4">
                            <p className="font-semibold text-[#111827]">{cashier.name}</p>
                            <p className="text-[11px] text-[#6B7280]">{cashier.email || '-'}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-[#9CA3AF]">
                              UID: {cashier.uid}
                            </p>
                          </td>
                          <td className="py-3 pr-4">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                cashier.isActive
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                  : 'bg-[#FEF2F2] text-[#B91C1C]'
                              }`}
                            >
                              <UserCheck className="h-3 w-3" />
                              {cashier.isActive ? 'Aktif' : 'Nonaktif'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 tabular-nums">
                            <p className="font-semibold text-[#111827]">
                              {formatRupiahCompact(dailyWage)}
                            </p>
                            <p className="text-[11px] text-[#6B7280]">
                              Makan: {formatRupiahCompact(mealAllowance)}
                            </p>
                          </td>
                          <td className="py-3 pr-4">
                            {cashier.mustChangePassword ? (
                              <div className="space-y-0.5">
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                                  <Clock className="h-3 w-3" />
                                  Wajib ganti password
                                </span>
                                {cashier.resetRequestedAt && (
                                  <p className="text-[10px] text-[#6B7280]">
                                    Diminta: {formatDateTime(cashier.resetRequestedAt)}
                                  </p>
                                )}
                                {!cashier.resetRequestedAt && cashier.resetCompletedAt && (
                                  <p className="text-[10px] text-[#059669]">
                                    Direset: {formatDateTime(cashier.resetCompletedAt)}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                                Normal
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setResetTarget(cashier)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FEF3C7] disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <KeyRound className="h-3.5 w-3.5" />
                              )}
                              <span>Reset Password</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 2: Catatan Dashboard Khusus Kasir */}
      {section === 'notes' && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Catatan Dashboard Kasir
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Pengumuman & instruksi operasional yang tampil langsung di halaman Kasir (khusus role kasir).
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateNote}
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Catatan</span>
            </button>
          </div>

          {kasirNotes.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-10 text-center">
              <Megaphone className="mx-auto h-8 w-8 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#374151]">
                Belum ada catatan untuk kasir
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Buat pengumuman promo, pengingat stok, atau instruksi shift khusus untuk tim kasir.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {kasirNotes.map((note) => {
                const priorityBadge =
                  note.priority === 'urgent'
                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                    : note.priority === 'important'
                      ? 'bg-[#FEF3C7] text-[#92400E]'
                      : 'bg-[#CCFBF1] text-[#0F766E]';
                const priorityLabel =
                  note.priority === 'urgent'
                    ? 'Mendesak'
                    : note.priority === 'important'
                      ? 'Penting'
                      : 'Info';
                return (
                  <article
                    key={note.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 ${
                      note.isActive
                        ? 'border-[#E5E7EB] bg-white'
                        : 'border-[#E5E7EB] bg-[#F9FAFB] opacity-75'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${priorityBadge}`}>
                            {priorityLabel}
                          </span>
                          <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold text-[#374151]">
                            Target:{' '}
                            {note.targetType === 'all'
                              ? 'Semua Kasir'
                              : note.targetName || note.targetUid || 'Kasir Tertentu'}
                          </span>
                          {!note.isActive && (
                            <span className="rounded-md bg-[#E5E7EB] px-2 py-0.5 text-[10px] font-semibold text-[#4B5563]">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditNote(note)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6]"
                            aria-label="Edit catatan"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteNoteTarget(note)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                            aria-label="Hapus catatan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <h3 className="mt-2.5 font-display text-base font-bold text-[#111827]">
                        {note.title}
                      </h3>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#4B5563]">
                        {note.content}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-[#F3F4F6] pt-2.5 text-[11px] text-[#6B7280]">
                      <p>
                        Dibuat: <strong className="font-semibold text-[#374151]">{note.createdByName}</strong> ({formatDateTime(note.createdAt)})
                      </p>
                      <p>
                        Diperbarui: <strong className="font-semibold text-[#374151]">{note.updatedByName}</strong> ({formatDateTime(note.updatedAt)})
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: Audit Log Aktivitas */}
      {section === 'audit' && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Audit Log Aktivitas
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Riwayat append-only seluruh aksi akun Owner & Kasir ({filteredAuditLogs.length} dari {auditLogs.length} log).
              </p>
            </div>
            {hasAuditFilters && (
              <button
                type="button"
                onClick={() => {
                  setFilterActorUid('all');
                  setFilterRole('all');
                  setFilterAction('all');
                  setFilterDate('');
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
          </div>

          {/* Filter Bar */}
          <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Akun
              </span>
              <select
                value={filterActorUid}
                onChange={(e) => setFilterActorUid(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none"
              >
                <option value="all">Semua Akun</option>
                {auditActorOptions.map((a) => (
                  <option key={a.uid} value={a.uid}>
                    {a.name} ({a.role})
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Role
              </span>
              <select
                value={filterRole}
                onChange={(e) =>
                  setFilterRole(
                    e.target.value === 'owner'
                      ? 'owner'
                      : e.target.value === 'kasir'
                        ? 'kasir'
                        : 'all'
                  )
                }
                className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none"
              >
                <option value="all">Semua Role</option>
                <option value="owner">Owner</option>
                <option value="kasir">Kasir</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Jenis Aksi
              </span>
              <select
                value={filterAction}
                onChange={(e) => setFilterAction(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none"
              >
                <option value="all">Semua Aksi</option>
                {auditActionOptions.map((act) => (
                  <option key={act} value={act}>
                    {getActionMeta(act).label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                Tanggal
              </span>
              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </label>
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-10 text-center">
              <ClipboardList className="mx-auto h-8 w-8 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#374151]">
                Belum ada catatan audit yang cocok
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {hasAuditFilters
                  ? 'Coba ubah atau reset filter untuk melihat log lainnya.'
                  : 'Aktivitas login, transaksi, menu, dompet, absensi, dan pengaturan akan tercatat otomatis di sini.'}
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                    <th className="py-2.5 pr-3">Waktu</th>
                    <th className="py-2.5 pr-3">Pelaku</th>
                    <th className="py-2.5 pr-3">Aksi</th>
                    <th className="py-2.5 pr-3">Target</th>
                    <th className="py-2.5">Ringkasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F4F6]">
                  {filteredAuditLogs.map((log) => {
                    const meta = getActionMeta(log.action);
                    return (
                      <tr key={log.id} className="align-top hover:bg-[#F9FAFB]">
                        <td className="py-2.5 pr-3 whitespace-nowrap text-[11px] text-[#6B7280] tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span className="block font-semibold text-[#111827]">
                            {log.actorName}
                          </span>
                          <span
                            className={`mt-0.5 inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              log.actorRole === 'owner'
                                ? 'bg-[#F0FDFA] text-[#0F766E]'
                                : 'bg-[#EFF6FF] text-[#1D4ED8]'
                            }`}
                          >
                            {log.actorRole}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <span className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-[#6B7280]">
                          {log.targetType}
                          {log.targetId && log.targetId !== '-' ? (
                            <span className="block max-w-[140px] truncate text-[10px] text-[#9CA3AF]">
                              {log.targetId}
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 text-[#374151] leading-relaxed">
                          {log.summary}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modal Tambah/Edit Catatan Kasir */}
      {noteModalOpen && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            onClick={() => !noteSaving && setNoteModalOpen(false)}
          >
            <form
              onSubmit={handleSaveNote}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
            >
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#111827]">
                    {editingNote ? 'Edit Catatan Kasir' : 'Tambah Catatan Kasir'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Catatan aktif akan muncul langsung di halaman Kasir sesuai target penerima.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={noteSaving}
                  onClick={() => setNoteModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="pos-scroll flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
                {noteFormError && (
                  <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#B91C1C]">
                    {noteFormError}
                  </div>
                )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#374151]">
                  Judul Catatan
                </span>
                <input
                  type="text"
                  maxLength={120}
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Misal: Promo Akhir Pekan / Pengingat Stok Es"
                  className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  required
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#374151]">
                  Isi Catatan / Instruksi
                </span>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Tulis informasi operasional untuk kasir..."
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white p-3 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  required
                />
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-[#374151]">
                    Prioritas
                  </span>
                  <select
                    value={notePriority}
                    onChange={(e) =>
                      setNotePriority(
                        e.target.value === 'urgent'
                          ? 'urgent'
                          : e.target.value === 'important'
                            ? 'important'
                            : 'info'
                      )
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="info">Info</option>
                    <option value="important">Penting</option>
                    <option value="urgent">Mendesak</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-[#374151]">
                    Target Penerima
                  </span>
                  <select
                    value={noteTargetType}
                    onChange={(e) =>
                      setNoteTargetType(e.target.value === 'specific' ? 'specific' : 'all')
                    }
                    className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="all">Semua Kasir</option>
                    <option value="specific">Kasir Tertentu</option>
                  </select>
                </label>
              </div>

              {noteTargetType === 'specific' && (
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-[#374151]">
                    Pilih Akun Kasir
                  </span>
                  <select
                    value={noteTargetUid}
                    onChange={(e) => setNoteTargetUid(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                    required
                  >
                    <option value="">-- Pilih kasir --</option>
                    {cashierUsers.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.name} ({c.email})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2.5 text-xs font-semibold text-[#374151]">
                <input
                  type="checkbox"
                  checked={noteActive}
                  onChange={(e) => setNoteActive(e.target.checked)}
                  className="h-4 w-4 accent-[#0F766E]"
                />
                <span>Tampilkan catatan ini di dashboard kasir</span>
              </label>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={noteSaving}
                onClick={() => setNoteModalOpen(false)}
                className="min-h-[40px] rounded-xl border border-[#E5E7EB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={noteSaving}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
              >
                {noteSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{editingNote ? 'Simpan Perubahan' : 'Simpan Catatan'}</span>
              </button>
            </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* SECTION 4: Keamanan (Auto Lock Screen Khusus Owner) */}
      {section === 'security' && (
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Lock className="h-5 w-5 text-[#0F766E]" />
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Kunci Layar Otomatis (Password Only)
                </h2>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                    autoLockEnabled
                      ? 'border border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                      : 'border border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]'
                  }`}
                >
                  {autoLockEnabled ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#6B7280]">
                Hanya berlaku untuk akun <strong>Owner</strong>. Saat idle melewati batas waktu, seluruh halaman tertutup dan hanya bisa dibuka kembali dengan password Owner (akun kasir tidak terpengaruh).
              </p>
            </div>

            {onLockNow && (
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
              >
                <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Kunci Layar Sekarang</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSecurityError(null);
              setSecuritySuccess(null);
              const parsed = Math.round(Number(autoLockMinutesInput));
              if (!Number.isFinite(parsed) || parsed < 3) {
                setSecurityError('Durasi kunci layar saat nganggur minimal 3 menit.');
                return;
              }
              if (parsed > 120) {
                setSecurityError('Durasi kunci layar maksimal 120 menit.');
                return;
              }
              setSavingSecurity(true);
              void onSaveSecuritySettings({
                autoLockEnabled,
                autoLockMinutes: parsed,
              })
                .then(() => {
                  setSecuritySuccess(
                    autoLockEnabled
                      ? `Auto-lock aktif (${parsed} menit) dan disimpan ke Firestore.`
                      : 'Auto-lock dinonaktifkan dan disimpan ke Firestore.'
                  );
                })
                .catch((err) => {
                  setSecurityError(
                    err instanceof Error ? err.message : 'Gagal menyimpan pengaturan keamanan.'
                  );
                })
                .finally(() => setSavingSecurity(false));
            }}
            className="mt-5 max-w-xl space-y-5"
          >
            {/* Active / Inactive Toggle */}
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
              <div>
                <span className="block text-sm font-semibold text-[#111827]">
                  Aktifkan Kunci Layar Saat Nganggur
                </span>
                <span className="mt-0.5 block text-xs text-[#6B7280]">
                  Sesi login tetap aktif agar Anda cukup memasukkan password tanpa input email ulang.
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoLockEnabled}
                onChange={(e) => {
                  setAutoLockEnabled(e.target.checked);
                  setSecuritySuccess(null);
                }}
                className="h-5 w-5 shrink-0 rounded border-[#D1D5DB] accent-[#0F766E]"
              />
            </label>

            {/* Duration Controls */}
            <div className={autoLockEnabled ? '' : 'opacity-60'}>
              <label
                htmlFor="owner-autolock-minutes"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Durasi Kunci Layar Saat Nganggur (Menit)
              </label>

              <div className="mb-2.5 flex flex-wrap gap-2">
                {[3, 5, 10, 15].map((preset) => {
                  const selected = Number(autoLockMinutesInput) === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setAutoLockMinutesInput(String(preset));
                        setSecurityError(null);
                        setSecuritySuccess(null);
                      }}
                      className={`min-h-[36px] rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E5E7EB] bg-white text-[#374151] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      {preset} Menit
                    </button>
                  );
                })}
              </div>

              <div className="flex max-w-[200px] items-center gap-2">
                <input
                  id="owner-autolock-minutes"
                  type="number"
                  min={3}
                  max={120}
                  step={1}
                  value={autoLockMinutesInput}
                  onChange={(e) => {
                    setAutoLockMinutesInput(e.target.value);
                    setSecurityError(null);
                    setSecuritySuccess(null);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
                <span className="shrink-0 text-xs font-medium text-[#6B7280]">menit</span>
              </div>
              <p className="mt-1 text-[11px] text-[#6B7280]">
                Minimal 3 menit, maksimal 120 menit (default: 3 menit).
              </p>
            </div>

            {securitySettings.updatedAt && (
              <p className="text-[11px] text-[#6B7280]">
                Terakhir diperbarui oleh{' '}
                <strong className="text-[#374151]">
                  {securitySettings.updatedByName || 'Owner'}
                </strong>{' '}
                · {formatDateTime(securitySettings.updatedAt)}
              </p>
            )}

            {securityError && (
              <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{securityError}</span>
              </div>
            )}
            {securitySuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{securitySuccess}</span>
              </div>
            )}

            <div>
              <button
                type="submit"
                disabled={savingSecurity}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
              >
                {savingSecurity ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Simpan Pengaturan Keamanan</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SECTION 5: Profil Saya (Khusus Owner) */}
      {section === 'profile' && (
        <section>
          <KasirSettingsView
            userProfile={userProfile}
            expectedRole="owner"
            embedded
            onUpdateProfile={onUpdateProfile}
            onChangePassword={onChangePassword}
          />
        </section>
      )}

      {/* Confirm Reset Password */}
      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset Password Kasir"
        description={
          resetTarget
            ? `Reset password akun "${resetTarget.name}" (${resetTarget.email}) ke password default "sekop69" dan tandai wajib ganti password? Aktivitas ini akan dicatat di Audit Log.`
            : ''
        }
        confirmLabel="Ya, Reset ke sekop69"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmResetPassword()}
        onCancel={() => setResetTarget(null)}
      />

      {/* Confirm Delete Note */}
      <ConfirmDialog
        open={Boolean(deleteNoteTarget)}
        title="Hapus Catatan Kasir"
        description={
          deleteNoteTarget
            ? `Yakin ingin menghapus catatan "${deleteNoteTarget.title}"? Tindakan ini tidak dapat dibatalkan.`
            : ''
        }
        confirmLabel="Hapus Catatan"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          if (deleteNoteTarget) {
            void onDeleteKasirNote(deleteNoteTarget.id);
          }
          setDeleteNoteTarget(null);
        }}
        onCancel={() => setDeleteNoteTarget(null)}
      />
    </div>
  );
}
