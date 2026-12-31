import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Wallet,
  Plus,
  Minus,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  X,
  Search,
  AlertCircle,
  ChevronDown,
  Clock,
  Loader2,
  ReceiptText,
  CalendarDays,
  RotateCcw,
} from 'lucide-react';
import {
  AttendanceSubmission,
  CashierWallet,
  CashierWalletMutation,
  CashierWalletMutationType,
  EmployeeAttendance,
  EmployeeItem,
  UserProfile,
  WalletWithdrawRequest,
} from '../types';
import {
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  parseCurrencyDigits,
} from '../utils/format';
import { CashierWalletMutationPayload } from '../lib/firestoreService';
import { WithdrawApprovalCard } from './WithdrawApprovalCard';

interface OwnerCashierWalletsPanelProps {
  cashierUsers: UserProfile[];
  cashierWallets: CashierWallet[];
  cashierWalletMutations: CashierWalletMutation[];
  withdrawRequests: WalletWithdrawRequest[];
  employees: EmployeeItem[];
  employeeAttendance: EmployeeAttendance[];
  attendanceSubmissions: AttendanceSubmission[];
  onRecordMutation: (payload: CashierWalletMutationPayload) => Promise<void>;
  onApproveWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
  onRejectWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
}

interface CombinedCashierEntry {
  uid: string;
  name: string;
  email: string;
  photoUrl: string | null;
  isActive: boolean;
  balance: number;
  totalEarned: number;
  totalWithdrawn: number;
  updatedAt: string;
}

const QUICK_IN_AMOUNTS = [25000, 35000, 50000, 75000, 100000];

function getTodayShortLabel(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

type WorkHistoryStatus = 'hadir' | 'izin' | 'pending' | 'rejected';

type WorkDatePreset = '7d' | '14d' | 'month' | 'all' | 'custom';

interface CashierWorkHistoryRow {
  key: string;
  date: string; // YYYY-MM-DD
  sortTime: string;
  status: WorkHistoryStatus;
  dailyWage: number;
  mealAllowance: number;
  incentive: number;
  total: number;
  note: string;
  source: 'attendance' | 'submission';
}

function toLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPresetRange(preset: Exclude<WorkDatePreset, 'custom'>): {
  from: string;
  to: string;
} {
  if (preset === 'all') return { from: '', to: '' };
  const today = new Date();
  const to = toLocalDateInput(today);
  if (preset === 'month') {
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: toLocalDateInput(startOfMonth), to };
  }
  const daysBack = preset === '7d' ? 6 : 13;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysBack);
  return { from: toLocalDateInput(start), to };
}

function formatWorkDate(dateStr: string): { main: string; weekday: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { main: dateStr || '-', weekday: '' };
  }
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { main: dateStr, weekday: '' };
  }
  return {
    main: parsed.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    weekday: parsed.toLocaleDateString('id-ID', { weekday: 'short' }),
  };
}

function getWorkStatusMeta(status: WorkHistoryStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'hadir':
      return {
        label: 'Hadir',
        className: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
      };
    case 'izin':
      return {
        label: 'Izin',
        className: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]',
      };
    case 'pending':
      return {
        label: 'Pending',
        className: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
      };
    case 'rejected':
      return {
        label: 'Ditolak',
        className: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
      };
  }
}

export function OwnerCashierWalletsPanel({
  cashierUsers,
  cashierWallets,
  cashierWalletMutations,
  withdrawRequests,
  employees,
  employeeAttendance,
  attendanceSubmissions,
  onRecordMutation,
  onApproveWithdrawRequest,
  onRejectWithdrawRequest,
}: OwnerCashierWalletsPanelProps) {
  const [selectedCashierUid, setSelectedCashierUid] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionMenuOpen, setActionMenuOpen] = useState<boolean>(false);

  // Riwayat Kerja Kasir date filters (default: Bulan Ini)
  const initialMonthRange = useMemo(() => getPresetRange('month'), []);
  const [workDateFrom, setWorkDateFrom] = useState<string>(initialMonthRange.from);
  const [workDateTo, setWorkDateTo] = useState<string>(initialMonthRange.to);
  const [workDatePreset, setWorkDatePreset] = useState<WorkDatePreset>('month');

  // Modal state
  const [modalTarget, setModalTarget] = useState<CombinedCashierEntry | null>(null);
  const [modalType, setModalType] = useState<CashierWalletMutationType>('in');
  const [amountRaw, setAmountRaw] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Combine cashierUsers + any orphaned cashierWallets documents
  const combinedCashiers = useMemo<CombinedCashierEntry[]>(() => {
    const walletMap = new Map<string, CashierWallet>();
    for (const w of cashierWallets) {
      walletMap.set(w.cashierUid, w);
    }
    const seen = new Set<string>();
    const result: CombinedCashierEntry[] = [];

    for (const u of cashierUsers) {
      seen.add(u.uid);
      const w = walletMap.get(u.uid);
      result.push({
        uid: u.uid,
        name: u.name || w?.cashierName || 'Kasir',
        email: u.email || '',
        photoUrl: u.photoUrl ?? null,
        isActive: u.isActive !== false,
        balance: w?.balance ?? 0,
        totalEarned: w?.totalEarned ?? 0,
        totalWithdrawn: w?.totalWithdrawn ?? 0,
        updatedAt: w?.updatedAt ?? '',
      });
    }

    for (const w of cashierWallets) {
      if (seen.has(w.cashierUid)) continue;
      result.push({
        uid: w.cashierUid,
        name: w.cashierName || 'Kasir',
        email: '',
        photoUrl: null,
        isActive: true,
        balance: w.balance,
        totalEarned: w.totalEarned,
        totalWithdrawn: w.totalWithdrawn,
        updatedAt: w.updatedAt,
      });
    }

    return result.sort((a, b) => a.name.localeCompare(b.name, 'id'));
  }, [cashierUsers, cashierWallets]);

  // Keep selected cashier valid when list updates
  useEffect(() => {
    if (combinedCashiers.length === 0) {
      if (selectedCashierUid !== '') setSelectedCashierUid('');
      return;
    }
    if (!combinedCashiers.some((c) => c.uid === selectedCashierUid)) {
      setSelectedCashierUid(combinedCashiers[0].uid);
    }
  }, [combinedCashiers, selectedCashierUid]);

  const selectedCashier = useMemo(
    () => combinedCashiers.find((c) => c.uid === selectedCashierUid) ?? null,
    [combinedCashiers, selectedCashierUid]
  );

  const totalAllBalance = useMemo(
    () => combinedCashiers.reduce((acc, c) => acc + c.balance, 0),
    [combinedCashiers]
  );

  const filteredMutations = useMemo(() => {
    if (!selectedCashier) return [];
    const q = searchQuery.trim().toLowerCase();
    return cashierWalletMutations.filter((m) => {
      if (m.cashierUid !== selectedCashier.uid) return false;
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (q) {
        const hay = `${m.cashierName} ${m.note} ${m.createdBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cashierWalletMutations, selectedCashier, typeFilter, searchQuery]);

  const pendingWithdrawRequests = useMemo(
    () =>
      withdrawRequests
        .filter((r) => r.status === 'pending')
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [withdrawRequests]
  );

  // Combined work history for the selected cashier (employeeAttendance + attendanceSubmissions)
  const workHistoryAll = useMemo<CashierWorkHistoryRow[]>(() => {
    if (!selectedCashier) return [];
    const targetUid = selectedCashier.uid;
    const linkedEmployeeIds = new Set<string>();
    for (const emp of employees) {
      if (emp.linkedUid && emp.linkedUid === targetUid) {
        linkedEmployeeIds.add(emp.id);
      }
    }

    const rows: CashierWorkHistoryRow[] = [];
    const linkedSubmissionIds = new Set<string>();
    const attendanceIds = new Set<string>();
    const attendanceDates = new Set<string>();

    for (const rec of employeeAttendance) {
      const matchesUid = Boolean(rec.userUid && rec.userUid === targetUid);
      const matchesEmp = Boolean(rec.employeeId && linkedEmployeeIds.has(rec.employeeId));
      if (!matchesUid && !matchesEmp) continue;

      if (rec.id) attendanceIds.add(rec.id);
      if (rec.submissionId) linkedSubmissionIds.add(rec.submissionId);
      if (rec.date) attendanceDates.add(rec.date);

      const dailyWage = Number(rec.dailyWage) || 0;
      const mealAllowance = Number(rec.mealAllowance) || 0;
      const incentive = Number(rec.incentive) || 0;
      const total =
        Number.isFinite(rec.total) && rec.total >= 0
          ? rec.total
          : dailyWage + mealAllowance + incentive;

      rows.push({
        key: `att-${rec.id}`,
        date: rec.date || '',
        sortTime: rec.updatedAt || rec.createdAt || rec.date || '',
        status: rec.status === 'izin' ? 'izin' : 'hadir',
        dailyWage,
        mealAllowance,
        incentive,
        total,
        note: (rec.note || '').trim(),
        source: 'attendance',
      });
    }

    for (const sub of attendanceSubmissions) {
      const matchesUid = Boolean(sub.userUid && sub.userUid === targetUid);
      const matchesEmp = Boolean(sub.employeeId && linkedEmployeeIds.has(sub.employeeId));
      if (!matchesUid && !matchesEmp) continue;

      // Avoid duplicating submissions that already produced an employeeAttendance row
      if (sub.id && linkedSubmissionIds.has(sub.id)) continue;
      if (sub.attendanceRecordId && attendanceIds.has(sub.attendanceRecordId)) continue;
      if (sub.status === 'approved' && sub.date && attendanceDates.has(sub.date)) continue;

      const status: WorkHistoryStatus =
        sub.status === 'pending'
          ? 'pending'
          : sub.status === 'rejected'
          ? 'rejected'
          : 'hadir';

      const dailyWage = Number(sub.dailyWage) || 0;
      const mealAllowance = Number(sub.mealAllowance) || 0;
      const incentive = Number(sub.incentive) || 0;
      const total =
        Number.isFinite(sub.total) && sub.total >= 0
          ? sub.total
          : dailyWage + mealAllowance + incentive;

      const noteParts: string[] = [];
      if (sub.employeeNote?.trim()) noteParts.push(sub.employeeNote.trim());
      if (sub.status === 'rejected' && sub.ownerNote?.trim()) {
        noteParts.push(`Catatan Owner: ${sub.ownerNote.trim()}`);
      } else if (sub.status === 'approved' && sub.ownerNote?.trim()) {
        noteParts.push(sub.ownerNote.trim());
      } else if (sub.isLate && sub.lateMinutes > 0 && status === 'pending') {
        noteParts.push(`Telat ${sub.lateMinutes} menit`);
      }

      rows.push({
        key: `sub-${sub.id}`,
        date: sub.date || '',
        sortTime: sub.reviewedAt || sub.submittedAt || sub.date || '',
        status,
        dailyWage,
        mealAllowance,
        incentive,
        total,
        note: noteParts.join(' · '),
        source: 'submission',
      });
    }

    return rows.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.sortTime.localeCompare(a.sortTime);
    });
  }, [selectedCashier, employees, employeeAttendance, attendanceSubmissions]);

  const filteredWorkHistory = useMemo(() => {
    const start = workDateFrom && workDateTo && workDateFrom > workDateTo ? workDateTo : workDateFrom;
    const end = workDateFrom && workDateTo && workDateFrom > workDateTo ? workDateFrom : workDateTo;
    return workHistoryAll.filter((row) => {
      if (start && row.date < start) return false;
      if (end && row.date > end) return false;
      return true;
    });
  }, [workHistoryAll, workDateFrom, workDateTo]);

  const workSummary = useMemo(() => {
    let totalHadir = 0;
    let totalIzin = 0;
    let totalPending = 0;
    let totalWages = 0;

    for (const row of filteredWorkHistory) {
      if (row.status === 'hadir') {
        totalHadir += 1;
        totalWages += row.total;
      } else if (row.status === 'izin') {
        totalIzin += 1;
        totalWages += row.total;
      } else if (row.status === 'pending') {
        totalPending += 1;
      }
    }

    return { totalHadir, totalIzin, totalPending, totalWages };
  }, [filteredWorkHistory]);

  const applyWorkDatePreset = (preset: Exclude<WorkDatePreset, 'custom'>) => {
    const range = getPresetRange(preset);
    setWorkDateFrom(range.from);
    setWorkDateTo(range.to);
    setWorkDatePreset(preset);
  };

  // Close modal on Escape
  useEffect(() => {
    if (!modalTarget || submitting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalTarget, submitting]);

  // Close Kelola dropdown on outside click/tap or Escape
  useEffect(() => {
    if (!actionMenuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('[data-cashier-action-menu="true"]')) {
        return;
      }
      setActionMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuOpen]);

  const openMutationModal = (
    cashier: CombinedCashierEntry,
    type: CashierWalletMutationType
  ) => {
    setActionMenuOpen(false);
    setModalTarget(cashier);
    setModalType(type);
    setAmountRaw('');
    setNoteInput(
      type === 'in'
        ? `Bayaran shift ${getTodayShortLabel()}`
        : `Ambil uang ${getTodayShortLabel()}`
    );
    setFormError(null);
    setSubmitting(false);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalTarget(null);
    setFormError(null);
  };

  const handleScrollToHistory = () => {
    setActionMenuOpen(false);
    window.setTimeout(() => {
      document
        .getElementById('riwayat-mutasi-kasir')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const parsedAmount = parseCurrencyDigits(amountRaw);
  const currentModalBalance = modalTarget
    ? combinedCashiers.find((c) => c.uid === modalTarget.uid)?.balance ?? modalTarget.balance
    : 0;
  const exceedsBalance =
    modalType === 'out' && parsedAmount > 0 && parsedAmount > currentModalBalance;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalTarget || submitting) return;

    const amount = parseCurrencyDigits(amountRaw);
    if (amount <= 0) {
      setFormError('Masukkan nominal lebih dari Rp 0.');
      return;
    }
    if (modalType === 'out' && amount > currentModalBalance) {
      setFormError(
        `Nominal pengambilan melebihi saldo tersedia (${formatRupiah(currentModalBalance)}).`
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onRecordMutation({
        cashierUid: modalTarget.uid,
        cashierName: modalTarget.name,
        type: modalType,
        amount,
        note: noteInput.trim(),
      });
      setModalTarget(null);
      setAmountRaw('');
      setNoteInput('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan mutasi dompet kasir.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Antrean Pengajuan Tarik Saldo (Pending) */}
      {pendingWithdrawRequests.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#FCD34D] bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FDE68A] bg-[#FFFBEB]/70 px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <span className="animate-sekop-pulse flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                <Clock className="h-4 w-4" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                    Antrean Pengajuan Tarik Saldo
                  </h2>
                  <span className="animate-sekop-pulse rounded-full border border-[#FCD34D] bg-white px-2 py-0.5 text-[11px] font-bold text-[#92400E] tabular-nums">
                    {pendingWithdrawRequests.length} menunggu
                  </span>
                </div>
                <p className="text-xs text-[#78350F]">
                  Periksa metode pencairan dan nomor rekening tujuan sebelum menyetujui.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-[#F3F4F6]">
            {pendingWithdrawRequests.map((req) => (
              <WithdrawApprovalCard
                key={req.id}
                request={req}
                onApprove={onApproveWithdrawRequest}
                onReject={onRejectWithdrawRequest}
              />
            ))}
          </div>
        </section>
      )}

      {combinedCashiers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
          <Users className="h-7 w-7 text-[#9CA3AF]" />
          <p className="mt-2 text-sm font-semibold text-[#111827]">
            Belum ada akun kasir terdaftar
          </p>
          <p className="mt-1 max-w-sm text-xs text-[#6B7280]">
            Daftarkan akun kasir terlebih dahulu melalui menu Manajemen → Karyawan agar dompet masing-masing kasir dapat dikelola di sini.
          </p>
        </div>
      ) : (
        <>
          {/* Single Cashier Dropdown Selector + Compact Kelola Action */}
          <section className="rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="select-cashier-wallet"
                    className="text-xs font-semibold tracking-wide text-[#374151] uppercase"
                  >
                    Pilih Akun Kasir
                  </label>
                  <span className="text-[11px] font-medium text-[#6B7280] tabular-nums">
                    Total saldo {combinedCashiers.length} kasir:{' '}
                    <strong className="font-mono font-bold text-[#111827]">
                      {formatRupiah(totalAllBalance)}
                    </strong>
                  </span>
                </div>
                <select
                  id="select-cashier-wallet"
                  value={selectedCashierUid}
                  onChange={(e) => {
                    setSelectedCashierUid(e.target.value);
                    setActionMenuOpen(false);
                    setSearchQuery('');
                    setTypeFilter('all');
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                >
                  {combinedCashiers.map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.name} — {formatRupiah(c.balance)}
                      {c.isActive ? '' : ' (Nonaktif)'}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCashier && (
                <div
                  className="relative shrink-0 self-end sm:self-auto"
                  data-cashier-action-menu="true"
                >
                  <button
                    type="button"
                    aria-expanded={actionMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setActionMenuOpen((prev) => !prev)}
                    className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] sm:w-auto`}
                  >
                    <span>Kelola</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                        actionMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {actionMenuOpen && (
                    <div
                      role="menu"
                      aria-label={`Aksi dompet ${selectedCashier.name}`}
                      className="animate-sekop-dropdown absolute top-[calc(100%+6px)] right-0 z-30 w-52 overflow-hidden rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openMutationModal(selectedCashier, 'in')}
                        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-semibold text-[#047857] transition-colors hover:bg-[#ECFDF5]"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#ECFDF5] text-[#047857]">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                        <span>Isi / Bayaran</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        disabled={selectedCashier.balance <= 0}
                        onClick={() => openMutationModal(selectedCashier, 'out')}
                        title={
                          selectedCashier.balance <= 0
                            ? 'Saldo kasir masih Rp 0'
                            : `Catat ambil uang ${selectedCashier.name}`
                        }
                        className="mt-0.5 flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-semibold text-[#B45309] transition-colors hover:bg-[#FFFBEB] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FFFBEB] text-[#B45309]">
                          <Minus className="h-3.5 w-3.5" />
                        </span>
                        <span>Ambil Uang</span>
                      </button>

                      <div className="my-1 border-t border-[#F3F4F6]" role="separator" />

                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleScrollToHistory}
                        className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F3F4F6] text-[#4B5563]">
                          <ReceiptText className="h-3.5 w-3.5" />
                        </span>
                        <span>Riwayat</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Selected Cashier Identity & 3 Summary Cards */}
            {selectedCashier && (
              <div className="mt-4 space-y-4 border-t border-[#F3F4F6] pt-4">
                <div className="flex items-center gap-3">
                  {selectedCashier.photoUrl ? (
                    <img
                      src={selectedCashier.photoUrl}
                      alt={selectedCashier.name}
                      className="h-11 w-11 shrink-0 rounded-full border border-[#E5E7EB] object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#F0FDFA] text-sm font-bold text-[#0F766E]">
                      {getInitials(selectedCashier.name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="truncate font-display text-base font-bold text-[#111827] sm:text-lg">
                        {selectedCashier.name}
                      </h2>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          selectedCashier.isActive
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#F3F4F6] text-[#6B7280]'
                        }`}
                      >
                        {selectedCashier.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </div>
                    {selectedCashier.email && (
                      <p className="truncate text-xs text-[#6B7280]">{selectedCashier.email}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#111827] bg-[#111827] p-4 text-white">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wider text-[#9CA3AF] uppercase">
                        Saldo Tersedia
                      </span>
                      <Wallet className="h-4 w-4 text-[#5EEAD4]" />
                    </div>
                    <p className="mt-2 font-mono text-2xl font-bold tracking-tight tabular-nums">
                      {formatRupiah(selectedCashier.balance)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
                        Total Masuk
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ECFDF5] text-[#047857]">
                        <ArrowDownLeft className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xl font-bold tracking-tight text-[#047857] tabular-nums">
                      +{formatPlainNumber(selectedCashier.totalEarned)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
                        Total Diambil
                      </span>
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FFFBEB] text-[#B45309]">
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-xl font-bold tracking-tight text-[#B45309] tabular-nums">
                      -{formatPlainNumber(selectedCashier.totalWithdrawn)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Riwayat Mutasi Kasir Terpilih */}
          <section
            id="riwayat-mutasi-kasir"
            className="scroll-mt-20 rounded-2xl border border-[#E5E7EB] bg-white"
          >
            <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Riwayat Mutasi · {selectedCashier?.name ?? 'Kasir'}
                </h2>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Catatan pengisian bayaran harian, transfer dari dompet bisnis, dan pencairan saldo akun ini.
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari catatan..."
                    className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-white pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none sm:w-[180px]"
                  />
                </div>

                <div className="inline-flex rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-0.5">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'in', label: 'Masuk' },
                      { id: 'out', label: 'Ambil' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTypeFilter(opt.id)}
                      className={`flex-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors sm:flex-initial ${
                        typeFilter === opt.id
                          ? 'bg-[#0F766E] text-white'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredMutations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <ReceiptText className="h-7 w-7 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  Belum ada mutasi untuk {selectedCashier?.name ?? 'kasir ini'}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Klik &quot;Kelola ▾&quot; lalu pilih &quot;Isi / Bayaran&quot; untuk mulai mencatat bayaran harian.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#F3F4F6]">
                {filteredMutations.map((mut) => {
                  const isIn = mut.type === 'in';
                  return (
                    <li
                      key={mut.id}
                      className="flex items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#F9FAFB] sm:items-center sm:px-5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:mt-0 ${
                            isIn
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {isIn ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                                isIn
                                  ? 'bg-[#ECFDF5] text-[#047857]'
                                  : 'bg-[#FFFBEB] text-[#B45309]'
                              }`}
                            >
                              {isIn ? 'Uang Masuk' : 'Ambil Uang'}
                            </span>
                            <span className="text-[11px] text-[#6B7280]">
                              {formatDateTime(mut.createdAt)}
                            </span>
                          </div>
                          <p className="mt-0.5 break-words text-xs font-medium text-[#111827] sm:text-sm">
                            {mut.note || (isIn ? 'Bayaran harian / bonus' : 'Pengambilan uang')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            Dicatat oleh: {mut.createdBy}
                          </p>
                        </div>
                      </div>
                      <p
                        className={`shrink-0 font-mono text-sm font-bold tabular-nums sm:text-base ${
                          isIn ? 'text-[#047857]' : 'text-[#B45309]'
                        }`}
                      >
                        {isIn ? '+' : '-'}
                        {formatRupiah(mut.amount)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Riwayat Kerja Kasir Terpilih */}
          <section
            id="riwayat-kerja-kasir"
            className="scroll-mt-20 overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white"
          >
            <div className="space-y-3 border-b border-[#E5E7EB] p-4 sm:p-5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F0FDFA] text-[#0F766E]">
                      <CalendarDays className="h-4 w-4" />
                    </span>
                    <h2 className="truncate font-display text-lg font-bold text-[#111827]">
                      Riwayat Kerja Kasir · {selectedCashier?.name ?? 'Kasir'}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Ringkasan kehadiran, pengajuan absen, serta upah dan tunjangan pada rentang tanggal terpilih.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: '7d', label: '7 Hari' },
                      { id: '14d', label: '14 Hari' },
                      { id: 'month', label: 'Bulan Ini' },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyWorkDatePreset(preset.id)}
                      className={`min-h-[32px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                        workDatePreset === preset.id
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:border-[#0F766E] hover:text-[#0F766E]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => applyWorkDatePreset('all')}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                      workDatePreset === 'all'
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                    }`}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>

              {/* Date Inputs */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:max-w-md">
                <div>
                  <label
                    htmlFor="work-date-from"
                    className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                  >
                    Dari Tanggal
                  </label>
                  <input
                    id="work-date-from"
                    type="date"
                    value={workDateFrom}
                    onChange={(e) => {
                      setWorkDateFrom(e.target.value);
                      setWorkDatePreset('custom');
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="work-date-to"
                    className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                  >
                    Sampai Tanggal
                  </label>
                  <input
                    id="work-date-to"
                    type="date"
                    value={workDateTo}
                    onChange={(e) => {
                      setWorkDateTo(e.target.value);
                      setWorkDatePreset('custom');
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              {/* Summary Strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#6B7280]">Total Hari Hadir:</span>
                  <strong className="font-mono font-bold text-[#047857] tabular-nums">
                    {workSummary.totalHadir} hari
                  </strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#6B7280]">Total Upah &amp; Insentif:</span>
                  <strong className="font-mono font-bold text-[#111827] tabular-nums">
                    {formatRupiah(workSummary.totalWages)}
                  </strong>
                </div>
                {workSummary.totalIzin > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#6B7280]">Izin:</span>
                    <strong className="font-mono font-bold text-[#0369A1] tabular-nums">
                      {workSummary.totalIzin} hari
                    </strong>
                  </div>
                )}
                {workSummary.totalPending > 0 && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#6B7280]">Pending:</span>
                    <strong className="font-mono font-bold text-[#B45309] tabular-nums">
                      {workSummary.totalPending}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            {filteredWorkHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                <CalendarDays className="h-7 w-7 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#111827]">
                  Belum ada riwayat kerja pada rentang tanggal ini.
                </p>
                {workDatePreset !== 'all' && workHistoryAll.length > 0 && (
                  <button
                    type="button"
                    onClick={() => applyWorkDatePreset('all')}
                    className="mt-3 rounded-lg border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                  >
                    Tampilkan semua riwayat ({workHistoryAll.length})
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold tracking-wide text-[#4B5563] uppercase">
                      <th className="px-4 py-2.5 sm:px-5">Tanggal</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Upah &amp; Tunjangan</th>
                      <th className="px-4 py-2.5 sm:px-5">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {filteredWorkHistory.map((row) => {
                      const dateFmt = formatWorkDate(row.date);
                      const statusMeta = getWorkStatusMeta(row.status);
                      const isExcludedFromTotal = row.status === 'rejected' || row.status === 'pending';
                      const breakdownParts: string[] = [];
                      if (row.dailyWage > 0) breakdownParts.push(`Upah ${formatPlainNumber(row.dailyWage)}`);
                      if (row.mealAllowance > 0) breakdownParts.push(`Makan ${formatPlainNumber(row.mealAllowance)}`);
                      if (row.incentive > 0) breakdownParts.push(`Insentif ${formatPlainNumber(row.incentive)}`);

                      return (
                        <tr
                          key={row.key}
                          className="transition-colors hover:bg-[#F9FAFB]/80"
                        >
                          <td className="whitespace-nowrap px-4 py-3 align-top sm:px-5">
                            <div className="font-semibold text-[#111827]">{dateFmt.main}</div>
                            {dateFmt.weekday && (
                              <div className="text-[11px] text-[#6B7280]">{dateFmt.weekday}</div>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 align-top">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right align-top">
                            <div
                              className={`font-mono font-bold tabular-nums ${
                                isExcludedFromTotal ? 'text-[#9CA3AF]' : 'text-[#111827]'
                              }`}
                            >
                              {formatRupiah(row.total)}
                            </div>
                            {breakdownParts.length > 0 && (
                              <div className="hidden text-[10px] text-[#6B7280] tabular-nums sm:block">
                                {breakdownParts.join(' · ')}
                              </div>
                            )}
                          </td>
                          <td className="max-w-[260px] px-4 py-3 align-top text-xs text-[#4B5563] sm:px-5">
                            <p className="line-clamp-2 break-words">
                              {row.note || '-'}
                            </p>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {/* Modal Isi / Catat Ambil Uang */}
      {modalTarget && (
        <ModalPortal>
        <div
          className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cashier-wallet-modal-title"
          onClick={closeModal}
        >
          <div
            className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h3
                  id="cashier-wallet-modal-title"
                  className="font-display text-base font-bold text-[#111827]"
                >
                  {modalType === 'in'
                    ? '+ Isi / Bayaran Harian'
                    : '- Catat Ambil Uang'}
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Akun kasir: <strong className="text-[#111827]">{modalTarget.name}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="pos-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                {/* Saldo Saat Ini Preview */}
                <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[#4B5563]">Saldo saat ini</span>
                  <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                    {formatRupiah(currentModalBalance)}
                  </span>
                </div>

                {/* Nominal */}
                <div>
                  <label
                    htmlFor="cw-amount-input"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Nominal (Rp)
                  </label>
                  <input
                    id="cw-amount-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={amountRaw ? formatPlainNumber(parseCurrencyDigits(amountRaw)) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setAmountRaw(digits);
                      setFormError(null);
                    }}
                    placeholder="Contoh: 50.000"
                    className={`min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-base font-bold text-[#111827] focus:outline-none ${
                      exceedsBalance
                        ? 'border-[#DC2626] bg-[#FEF2F2]/40 focus:border-[#DC2626]'
                        : 'border-[#D1D5DB] bg-white focus:border-[#0F766E]'
                    }`}
                  />

                  {/* Quick presets */}
                  {modalType === 'in' ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {QUICK_IN_AMOUNTS.map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => {
                            setAmountRaw(String(val));
                            setFormError(null);
                          }}
                          className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#374151] hover:border-[#0F766E] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                        >
                          +{formatPlainNumber(val)}
                        </button>
                      ))}
                    </div>
                  ) : (
                    currentModalBalance > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setAmountRaw(String(currentModalBalance));
                            setFormError(null);
                          }}
                          className="rounded-lg border border-[#D97706]/40 bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#B45309] hover:bg-[#FEF3C7]"
                        >
                          Ambil Semua ({formatRupiah(currentModalBalance)})
                        </button>
                      </div>
                    )
                  )}

                  {parsedAmount > 0 && !exceedsBalance && (
                    <p className="mt-2 text-xs text-[#4B5563]">
                      Estimasi saldo setelah disimpan:{' '}
                      <strong className="font-mono text-[#111827] tabular-nums">
                        {formatRupiah(
                          modalType === 'in'
                            ? currentModalBalance + parsedAmount
                            : currentModalBalance - parsedAmount
                        )}
                      </strong>
                    </p>
                  )}

                  {exceedsBalance && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Melebihi saldo tersedia ({formatRupiah(currentModalBalance)}).
                      </span>
                    </p>
                  )}
                </div>

                {/* Note */}
                <div>
                  <label
                    htmlFor="cw-note-input"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Catatan / Keterangan
                  </label>
                  <textarea
                    id="cw-note-input"
                    rows={3}
                    maxLength={400}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder={
                      modalType === 'in'
                        ? 'Contoh: Bayaran shift tanggal 30 Des 2026'
                        : 'Contoh: Ambil uang tunai / pencairan gaji'
                    }
                    className="w-full resize-none rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:py-3.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || exceedsBalance}
                  className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold text-white transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                    modalType === 'in'
                      ? 'bg-[#0F766E] hover:bg-[#115E59]'
                      : 'bg-[#B45309] hover:bg-[#92400E]'
                  }`}
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {modalType === 'in' ? 'Simpan Bayaran Masuk' : 'Simpan Ambil Uang'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
