import { useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Search,
  X,
  Printer,
  Eye,
  Pencil,
  Trash2,
  Calendar,
  Banknote,
  QrCode,
  Landmark,
  ClipboardList,
  Lock,
  RotateCcw,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  ApprovalRequest,
  ApprovalRequestTransactionState,
  MenuItem,
  Transaction,
  UserProfile,
} from '../types';
import {
  formatDateOnly,
  formatDateTime,
  formatPaymentMethodLabel,
  formatPaymentMethodLong,
  formatPlainNumber,
  formatRupiah,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { EditTransactionModal } from './EditTransactionModal';
import { RequestEditTransactionModal } from './RequestEditTransactionModal';
import { TablePagination } from './TablePagination';

interface OrdersViewProps {
  transactions: Transaction[];
  menuItems: MenuItem[];
  userProfile: UserProfile | null;
  approvalRequests: ApprovalRequest[];
  onReprintTransaction: (transaction: Transaction) => void;
  onUpdateTransaction: (transaction: Transaction) => Promise<void> | void;
  onDeleteTransaction: (id: string) => void;
  onRequestDeleteTransaction: (transaction: Transaction, reason: string) => Promise<void>;
  onRequestEditTransaction: (
    transaction: Transaction,
    proposed: ApprovalRequestTransactionState,
    reason: string
  ) => Promise<void>;
}

type OrderDateMode = 'today' | 'date' | 'range' | 'all';

function getLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOffsetLocalDateInput(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return getLocalDateInput(d);
}

function getTransactionEffectiveDate(trx: Transaction): Date | null {
  const candidate =
    (trx as Transaction & { effectiveDate?: string }).effectiveDate ||
    trx.createdAt ||
    trx.recordedAt;
  if (!candidate) return null;
  const parsed = new Date(candidate);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  if (trx.recordedAt && trx.recordedAt !== candidate) {
    const fallback = new Date(trx.recordedAt);
    if (!Number.isNaN(fallback.getTime())) return fallback;
  }
  return null;
}

function getEffectiveDateKey(trx: Transaction): string {
  const d = getTransactionEffectiveDate(trx);
  return d ? getLocalDateInput(d) : '';
}

export function OrdersView({
  transactions,
  menuItems,
  userProfile,
  approvalRequests,
  onReprintTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onRequestDeleteTransaction,
  onRequestEditTransaction,
}: OrdersViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  const [dateMode, setDateMode] = useState<OrderDateMode>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLocalDateInput(new Date())
  );
  const [rangeStartInput, setRangeStartInput] = useState<string>(() =>
    getOffsetLocalDateInput(-6)
  );
  const [rangeEndInput, setRangeEndInput] = useState<string>(() =>
    getLocalDateInput(new Date())
  );
  const [appliedRangeStart, setAppliedRangeStart] = useState<string>(() =>
    getOffsetLocalDateInput(-6)
  );
  const [appliedRangeEnd, setAppliedRangeEnd] = useState<string>(() =>
    getLocalDateInput(new Date())
  );
  const [rangeNotice, setRangeNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Detail modal
  const [detailTarget, setDetailTarget] = useState<Transaction | null>(null);

  // Owner-only delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  // Owner-only edit modal state
  const [editingTrx, setEditingTrx] = useState<Transaction | null>(null);

  // Kasir delete request modal state
  const [requestDeleteTarget, setRequestDeleteTarget] = useState<Transaction | null>(null);
  const [requestDeleteReason, setRequestDeleteReason] = useState<string>('');
  const [requestDeleteError, setRequestDeleteError] = useState<string | null>(null);
  const [submittingDeleteRequest, setSubmittingDeleteRequest] = useState<boolean>(false);

  // Kasir edit request modal state
  const [requestEditTarget, setRequestEditTarget] = useState<Transaction | null>(null);

  // Lookup maps for delete & edit approval status per transaction
  const {
    pendingDeleteByTrxId,
    latestRejectedDeleteByTrxId,
    pendingEditByTrxId,
    latestRejectedEditByTrxId,
  } = useMemo(() => {
    const pendingDelMap = new Map<string, ApprovalRequest>();
    const rejectedDelMap = new Map<string, ApprovalRequest>();
    const pendingEditMap = new Map<string, ApprovalRequest>();
    const rejectedEditMap = new Map<string, ApprovalRequest>();

    for (const req of approvalRequests) {
      if (!req.targetId) continue;
      if (req.type === 'delete_transaction') {
        if (req.status === 'pending') {
          if (!pendingDelMap.has(req.targetId)) pendingDelMap.set(req.targetId, req);
        } else if (req.status === 'rejected') {
          const existing = rejectedDelMap.get(req.targetId);
          const existingTime = existing?.reviewedAt || existing?.requestedAt || '';
          const currTime = req.reviewedAt || req.requestedAt || '';
          if (!existing || currTime > existingTime) rejectedDelMap.set(req.targetId, req);
        }
      } else if (req.type === 'edit_transaction') {
        if (req.status === 'pending') {
          if (!pendingEditMap.has(req.targetId)) pendingEditMap.set(req.targetId, req);
        } else if (req.status === 'rejected') {
          const existing = rejectedEditMap.get(req.targetId);
          const existingTime = existing?.reviewedAt || existing?.requestedAt || '';
          const currTime = req.reviewedAt || req.requestedAt || '';
          if (!existing || currTime > existingTime) rejectedEditMap.set(req.targetId, req);
        }
      }
    }

    return {
      pendingDeleteByTrxId: pendingDelMap,
      latestRejectedDeleteByTrxId: rejectedDelMap,
      pendingEditByTrxId: pendingEditMap,
      latestRejectedEditByTrxId: rejectedEditMap,
    };
  }, [approvalRequests]);

  // Close detail modal on Escape
  useEffect(() => {
    if (!detailTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailTarget(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [detailTarget]);

  // Close Kasir delete request modal on Escape
  useEffect(() => {
    if (!requestDeleteTarget) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingDeleteRequest) {
        setRequestDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [requestDeleteTarget, submittingDeleteRequest]);

  const openRequestDeleteModal = (trx: Transaction) => {
    setRequestDeleteTarget(trx);
    setRequestDeleteReason('');
    setRequestDeleteError(null);
  };

  const handleSubmitDeleteRequest = async () => {
    if (!requestDeleteTarget) return;
    const cleanReason = requestDeleteReason.trim();
    if (cleanReason.length < 5) {
      setRequestDeleteError('Alasan penghapusan wajib diisi minimal 5 karakter.');
      return;
    }
    setSubmittingDeleteRequest(true);
    setRequestDeleteError(null);
    try {
      await onRequestDeleteTransaction(requestDeleteTarget, cleanReason);
      setRequestDeleteTarget(null);
      setRequestDeleteReason('');
    } catch (error) {
      setRequestDeleteError(
        error instanceof Error
          ? error.message
          : 'Gagal mengirim pengajuan hapus struk. Coba lagi.'
      );
    } finally {
      setSubmittingDeleteRequest(false);
    }
  };

  const todayKey = getLocalDateInput(new Date());
  const defaultRangeStart = getOffsetLocalDateInput(-6);

  const handleApplyRange = () => {
    const start = rangeStartInput.trim();
    const end = rangeEndInput.trim();
    if (!start && !end) {
      setRangeNotice('Pilih minimal satu tanggal (Dari atau Sampai Tanggal).');
      return;
    }
    if (start && end && start > end) {
      setRangeStartInput(end);
      setRangeEndInput(start);
      setAppliedRangeStart(end);
      setAppliedRangeEnd(start);
      setRangeNotice(
        'Tanggal awal lebih besar dari tanggal akhir — rentang ditukar otomatis.'
      );
      return;
    }
    setAppliedRangeStart(start);
    setAppliedRangeEnd(end);
    setRangeNotice(null);
  };

  const handleResetRange = () => {
    setRangeStartInput(defaultRangeStart);
    setRangeEndInput(todayKey);
    setAppliedRangeStart(defaultRangeStart);
    setAppliedRangeEnd(todayKey);
    setRangeNotice(null);
  };

  // 1. Date-filtered orders (newest first by effective date) — feeds summary strip
  const { dateFilteredOrders, dateLabel, summaryStats } = useMemo(() => {
    const sorted = [...transactions].sort((a, b) => {
      const timeA = getTransactionEffectiveDate(a)?.getTime() ?? 0;
      const timeB = getTransactionEffectiveDate(b)?.getTime() ?? 0;
      return timeB - timeA;
    });

    let label = `Hari Ini (${formatDateOnly(`${todayKey}T00:00:00`)})`;
    const filtered = sorted.filter((trx) => {
      if (dateMode === 'all') return true;
      const key = getEffectiveDateKey(trx);
      if (dateMode === 'today') return key === todayKey;
      if (dateMode === 'range') {
        if (!appliedRangeStart && !appliedRangeEnd) return true;
        if (!key) return false;
        if (appliedRangeStart && key < appliedRangeStart) return false;
        if (appliedRangeEnd && key > appliedRangeEnd) return false;
        return true;
      }
      return selectedDate ? key === selectedDate : true;
    });

    if (dateMode === 'all') {
      label = 'Semua Tanggal';
    } else if (dateMode === 'date') {
      label = selectedDate
        ? formatDateOnly(`${selectedDate}T00:00:00`)
        : 'Semua Tanggal';
    } else if (dateMode === 'range') {
      if (appliedRangeStart && appliedRangeEnd) {
        label =
          appliedRangeStart === appliedRangeEnd
            ? formatDateOnly(`${appliedRangeStart}T00:00:00`)
            : `${formatDateOnly(`${appliedRangeStart}T00:00:00`)} s/d ${formatDateOnly(`${appliedRangeEnd}T00:00:00`)}`;
      } else if (appliedRangeStart) {
        label = `Mulai ${formatDateOnly(`${appliedRangeStart}T00:00:00`)}`;
      } else if (appliedRangeEnd) {
        label = `Sampai ${formatDateOnly(`${appliedRangeEnd}T00:00:00`)}`;
      } else {
        label = 'Semua Tanggal';
      }
    }

    let totalRevenue = 0;
    let cashCount = 0;
    let qrisCount = 0;
    let transferCount = 0;
    for (const trx of filtered) {
      totalRevenue += trx.total;
      if (trx.paymentMethod === 'qris') qrisCount += 1;
      else if (trx.paymentMethod === 'transfer') transferCount += 1;
      else cashCount += 1;
    }

    return {
      dateFilteredOrders: filtered,
      dateLabel: label,
      summaryStats: {
        count: filtered.length,
        totalRevenue,
        cashCount,
        qrisCount,
        transferCount,
      },
    };
  }, [transactions, dateMode, selectedDate, appliedRangeStart, appliedRangeEnd, todayKey]);

  // 2. Real-time search inside date-filtered orders
  const searchedOrders = useMemo(() => {
    const rawQuery = searchQuery.trim().toLowerCase();
    if (!rawQuery) return dateFilteredOrders;
    const digitsQuery = rawQuery.replace(/[^\d]/g, '');

    return dateFilteredOrders.filter((trx) => {
      const paymentLabel =
        trx.paymentMethod === 'qris'
          ? 'qris lunas'
          : trx.paymentMethod === 'transfer'
            ? 'transfer bank lunas'
            : 'cash tunai';
      const itemNames = trx.items.map((item) => item.name).join(' ');
      const totalRaw = String(trx.total);
      const totalPlain = formatPlainNumber(trx.total);
      const totalRupiah = formatRupiah(trx.total);
      const effectiveDate = getTransactionEffectiveDate(trx);
      const timeStr = effectiveDate
        ? formatDateTime(effectiveDate.toISOString())
        : formatDateTime(trx.createdAt);

      const haystack = [
        trx.id,
        trx.receiptNo,
        trx.customerName || 'umum',
        trx.note || '',
        trx.isBackdated ? 'backdate susulan manual' : '',
        paymentLabel,
        itemNames,
        timeStr,
        totalRaw,
        totalPlain,
        totalRupiah,
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(rawQuery)) return true;
      if (digitsQuery.length > 0 && totalRaw.includes(digitsQuery)) return true;
      return false;
    });
  }, [dateFilteredOrders, searchQuery]);

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [dateMode, selectedDate, appliedRangeStart, appliedRangeEnd, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(searchedOrders.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchedOrders.slice(start, start + pageSize);
  }, [searchedOrders, safePage, pageSize]);

  const openEditModal = (trx: Transaction) => {
    if (!isOwner) return;
    setEditingTrx(trx);
  };

  return (
    <div className="no-print mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
            Pesanan
          </h1>
          <p className="mt-1 text-xs text-[#6B7280]">
            Kroscek pesanan masuk dan cetak ulang struk yang sempat terlewat ({dateLabel}).
          </p>
        </div>

        {!isOwner && (
          <div className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-medium text-[#4B5563] sm:self-auto">
            <Lock className="h-3.5 w-3.5 text-[#6B7280]" />
            <span>Mode Kasir: Baca &amp; Cetak Struk</span>
          </div>
        )}
      </div>

      {/* Compact Summary Strip (Synced with active date filter) */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">Pesanan Masuk</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {summaryStats.count}
            <span className="ml-1.5 font-sans text-xs font-medium text-[#6B7280]">
              transaksi
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">Total Nilai Pesanan</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            {formatRupiah(summaryStats.totalRevenue)}
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">Metode Pembayaran</div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[#111827]">
              <Banknote className="h-4 w-4 text-[#4B5563]" />
              {summaryStats.cashCount} Cash
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0F766E]">
              <QrCode className="h-4 w-4 text-[#0F766E]" />
              {summaryStats.qrisCount} QRIS
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#1D4ED8]">
              <Landmark className="h-4 w-4 text-[#1D4ED8]" />
              {summaryStats.transferCount} Transfer
            </span>
          </div>
        </div>
      </div>

      {/* Filter Date & Search Bar */}
      <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Date mode tabs + single date picker */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
              role="tablist"
              aria-label="Filter tanggal pesanan"
            >
              <button
                type="button"
                role="tab"
                aria-selected={dateMode === 'today'}
                onClick={() => {
                  setDateMode('today');
                  setSelectedDate(todayKey);
                  setRangeNotice(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  dateMode === 'today'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Hari Ini
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dateMode === 'date'}
                onClick={() => {
                  setDateMode('date');
                  setRangeNotice(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  dateMode === 'date'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Pilih Tanggal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dateMode === 'range'}
                onClick={() => {
                  setDateMode('range');
                  setRangeNotice(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  dateMode === 'range'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Rentang Tanggal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dateMode === 'all'}
                onClick={() => {
                  setDateMode('all');
                  setRangeNotice(null);
                }}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  dateMode === 'all'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Semua
              </button>
            </div>

            {dateMode === 'date' && (
              <div className="relative flex items-center">
                <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                <input
                  id="orders-date-picker"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Pilih tanggal pesanan"
                  className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              id="orders-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari a.n., catatan, metode, ID / no. struk..."
              aria-label="Cari pesanan"
              className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian pesanan"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Date Range Inputs Row */}
        {dateMode === 'range' && (
          <div className="mt-3 border-t border-[#F3F4F6] pt-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="orders-range-start"
                  className="text-[11px] font-semibold text-[#4B5563]"
                >
                  Dari Tanggal
                </label>
                <div className="relative flex items-center">
                  <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                  <input
                    id="orders-range-start"
                    type="date"
                    value={rangeStartInput}
                    onChange={(e) => {
                      setRangeStartInput(e.target.value);
                      if (rangeNotice) setRangeNotice(null);
                    }}
                    aria-label="Dari Tanggal"
                    className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                  />
                </div>
              </div>

              <span className="pb-2.5 text-xs font-semibold text-[#6B7280]">s/d</span>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="orders-range-end"
                  className="text-[11px] font-semibold text-[#4B5563]"
                >
                  Sampai Tanggal
                </label>
                <div className="relative flex items-center">
                  <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                  <input
                    id="orders-range-end"
                    type="date"
                    value={rangeEndInput}
                    onChange={(e) => {
                      setRangeEndInput(e.target.value);
                      if (rangeNotice) setRangeNotice(null);
                    }}
                    aria-label="Sampai Tanggal"
                    className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleApplyRange}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0D655E]"
                >
                  Terapkan
                </button>
                <button
                  type="button"
                  onClick={handleResetRange}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {rangeNotice && (
              <p
                role="status"
                className="mt-2 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-1.5 text-xs font-medium text-[#92400E]"
              >
                {rangeNotice}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="mt-4 hidden overflow-hidden rounded-xl border border-[#E5E7EB] bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                <th className="px-4 py-3.5">No. Struk &amp; Waktu</th>
                <th className="px-4 py-3.5">Pesanan a.n.</th>
                <th className="px-4 py-3.5">Ringkasan Item</th>
                <th className="px-4 py-3.5">Metode</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-4 py-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-[#6B7280]">
                    <div className="flex flex-col items-center gap-2">
                      <ClipboardList className="h-7 w-7 text-[#9CA3AF]" />
                      {searchQuery.trim() ? (
                        <>
                          <p>
                            Tidak ada pesanan yang cocok dengan{' '}
                            <span className="font-semibold text-[#111827]">
                              &quot;{searchQuery.trim()}&quot;
                            </span>
                            .
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="mt-1 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Hapus Pencarian</span>
                          </button>
                        </>
                      ) : (
                        <p>Belum ada pesanan tercatat untuk {dateLabel}.</p>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((trx) => {
                  const totalQty = trx.items.reduce((sum, i) => sum + i.qty, 0);
                  const pendingDelReq = pendingDeleteByTrxId.get(trx.id);
                  const rejectedDelReq = latestRejectedDeleteByTrxId.get(trx.id);
                  const pendingEditReq = pendingEditByTrxId.get(trx.id);
                  const rejectedEditReq = latestRejectedEditByTrxId.get(trx.id);
                  return (
                    <tr key={trx.id} className="align-top transition-colors hover:bg-[#F9FAFB]">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
                          <span>{trx.receiptNo}</span>
                          {trx.isBackdated && (
                            <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                              Backdate
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                          {formatDateTime(trx.createdAt)}
                        </div>
                        {(pendingEditReq || pendingDelReq || rejectedEditReq || rejectedDelReq) && (
                          <div className="mt-1 flex flex-col items-start gap-1">
                            {pendingEditReq && (
                              <div className="inline-flex items-center gap-1 rounded border border-[#93C5FD] bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>Menunggu Persetujuan Edit</span>
                              </div>
                            )}
                            {pendingDelReq && (
                              <div className="inline-flex items-center gap-1 rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>Menunggu Persetujuan Hapus</span>
                              </div>
                            )}
                            {!pendingEditReq && rejectedEditReq && (
                              <div
                                className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B5563]"
                                title={
                                  rejectedEditReq.ownerNote
                                    ? `Alasan Owner: ${rejectedEditReq.ownerNote}`
                                    : 'Pengajuan edit sebelumnya ditolak Owner'
                                }
                              >
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>Pengajuan Edit Ditolak</span>
                              </div>
                            )}
                            {!pendingDelReq && rejectedDelReq && (
                              <div
                                className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B5563]"
                                title={
                                  rejectedDelReq.ownerNote
                                    ? `Alasan Owner: ${rejectedDelReq.ownerNote}`
                                    : 'Pengajuan hapus sebelumnya ditolak Owner'
                                }
                              >
                                <AlertCircle className="h-3 w-3 shrink-0" />
                                <span>Pengajuan Hapus Ditolak</span>
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-[#111827]">
                          {trx.customerName || 'Umum'}
                        </span>
                        {trx.note && trx.note.trim() && (
                          <p className="mt-1 max-w-[220px] break-words rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                            Catatan: {trx.note.trim()}
                          </p>
                        )}
                      </td>

                      <td className="max-w-xs px-4 py-3.5">
                        <ul className="space-y-0.5 text-xs text-[#374151]">
                          {trx.items.slice(0, 3).map((item) => (
                            <li
                              key={`${trx.id}-${item.menuId}-${item.name}`}
                              className="truncate tabular-nums"
                            >
                              <span className="font-mono font-semibold text-[#111827]">
                                {item.qty}×
                              </span>{' '}
                              {item.name}
                            </li>
                          ))}
                        </ul>
                        {trx.items.length > 3 && (
                          <p className="mt-0.5 text-[11px] font-medium text-[#6B7280]">
                            +{trx.items.length - 3} menu lain ({totalQty} pcs)
                          </p>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-semibold">
                        <span
                          className={
                            trx.paymentMethod === 'qris'
                              ? 'text-[#0F766E]'
                              : trx.paymentMethod === 'transfer'
                                ? 'text-[#1D4ED8]'
                                : 'text-[#374151]'
                          }
                        >
                          {formatPaymentMethodLabel(trx.paymentMethod)}
                        </span>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                        {formatRupiah(trx.total)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(trx)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                            title="Lihat detail pesanan"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Detail</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onReprintTransaction(trx)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#111827] bg-[#111827] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
                            title="Cetak ulang struk"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Cetak Struk</span>
                          </button>
                          {isOwner ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(trx)}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors hover:border-[#99F6E4] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                                aria-label={`Edit pesanan ${trx.receiptNo}`}
                                title="Edit pesanan (Owner)"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(trx)}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] transition-colors hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                aria-label={`Hapus pesanan ${trx.receiptNo}`}
                                title="Hapus pesanan (Owner)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(pendingEditReq)}
                                onClick={() => setRequestEditTarget(trx)}
                                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                                  pendingEditReq
                                    ? 'cursor-not-allowed border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] opacity-80'
                                    : 'border-[#BFDBFE] bg-white text-[#1D4ED8] hover:bg-[#EFF6FF]'
                                }`}
                                title={
                                  pendingEditReq
                                    ? 'Menunggu persetujuan Owner untuk diedit'
                                    : 'Ajukan perubahan struk ke Owner'
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>{pendingEditReq ? 'Edit Diajukan' : 'Ajukan Edit'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(pendingDelReq)}
                                onClick={() => openRequestDeleteModal(trx)}
                                className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                                  pendingDelReq
                                    ? 'cursor-not-allowed border-[#FCD34D] bg-[#FFFBEB] text-[#92400E] opacity-80'
                                    : 'border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]'
                                }`}
                                title={
                                  pendingDelReq
                                    ? 'Menunggu persetujuan Owner untuk dihapus'
                                    : 'Ajukan penghapusan struk ke Owner'
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{pendingDelReq ? 'Diajukan' : 'Ajukan Hapus'}</span>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="mt-4 space-y-3 md:hidden">
        {paginatedOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white px-4 py-10 text-center text-sm text-[#6B7280]">
            <ClipboardList className="mx-auto mb-2 h-7 w-7 text-[#9CA3AF]" />
            {searchQuery.trim() ? (
              <div className="space-y-2">
                <p>
                  Tidak ada pesanan yang cocok dengan{' '}
                  <span className="font-semibold text-[#111827]">
                    &quot;{searchQuery.trim()}&quot;
                  </span>
                  .
                </p>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Hapus Pencarian</span>
                </button>
              </div>
            ) : (
              <p>Belum ada pesanan tercatat untuk {dateLabel}.</p>
            )}
          </div>
        ) : (
          paginatedOrders.map((trx) => {
            const totalQty = trx.items.reduce((sum, i) => sum + i.qty, 0);
            const pendingDelReq = pendingDeleteByTrxId.get(trx.id);
            const rejectedDelReq = latestRejectedDeleteByTrxId.get(trx.id);
            const pendingEditReq = pendingEditByTrxId.get(trx.id);
            const rejectedEditReq = latestRejectedEditByTrxId.get(trx.id);
            return (
              <div key={trx.id} className="rounded-xl border border-[#E5E7EB] bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
                      <span>{trx.receiptNo}</span>
                      {trx.isBackdated && (
                        <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                          Backdate
                        </span>
                      )}
                      {pendingEditReq && (
                        <span className="inline-flex items-center gap-1 rounded border border-[#93C5FD] bg-[#EFF6FF] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#1D4ED8]">
                          <Clock className="h-3 w-3" />
                          Menunggu Persetujuan Edit
                        </span>
                      )}
                      {pendingDelReq && (
                        <span className="inline-flex items-center gap-1 rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                          <Clock className="h-3 w-3" />
                          Menunggu Persetujuan Hapus
                        </span>
                      )}
                      {!pendingEditReq && rejectedEditReq && (
                        <span
                          className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#4B5563]"
                          title={
                            rejectedEditReq.ownerNote
                              ? `Alasan Owner: ${rejectedEditReq.ownerNote}`
                              : 'Pengajuan edit sebelumnya ditolak Owner'
                          }
                        >
                          <AlertCircle className="h-3 w-3" />
                          Pengajuan Edit Ditolak
                        </span>
                      )}
                      {!pendingDelReq && rejectedDelReq && (
                        <span
                          className="inline-flex items-center gap-1 rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#4B5563]"
                          title={
                            rejectedDelReq.ownerNote
                              ? `Alasan Owner: ${rejectedDelReq.ownerNote}`
                              : 'Pengajuan hapus sebelumnya ditolak Owner'
                          }
                        >
                          <AlertCircle className="h-3 w-3" />
                          Pengajuan Hapus Ditolak
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                      a.n.{' '}
                      <span className="font-semibold text-[#111827]">
                        {trx.customerName || 'Umum'}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={
                          trx.paymentMethod === 'qris'
                            ? 'font-semibold text-[#0F766E]'
                            : trx.paymentMethod === 'transfer'
                              ? 'font-semibold text-[#1D4ED8]'
                              : 'font-semibold text-[#374151]'
                        }
                      >
                        {formatPaymentMethodLabel(trx.paymentMethod)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      {formatDateTime(trx.createdAt)}
                    </div>
                    {trx.note && trx.note.trim() && (
                      <p className="mt-1.5 inline-block max-w-full break-words rounded bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#4B5563]">
                        Catatan: {trx.note.trim()}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 font-mono text-sm font-bold text-[#111827] tabular-nums">
                    {formatRupiah(trx.total)}
                  </div>
                </div>

                <ul className="mt-3 space-y-1 border-t border-[#F3F4F6] pt-2.5 text-xs text-[#374151]">
                  {trx.items.slice(0, 3).map((item) => (
                    <li
                      key={`${trx.id}-${item.menuId}-${item.name}`}
                      className="flex justify-between gap-2"
                    >
                      <span className="truncate">
                        <span className="font-mono font-semibold text-[#111827]">{item.qty}×</span>{' '}
                        {item.name}
                      </span>
                      <span className="shrink-0 font-mono text-[#6B7280] tabular-nums">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  ))}
                  {trx.items.length > 3 && (
                    <li className="text-[11px] font-medium text-[#6B7280]">
                      +{trx.items.length - 3} menu lain ({totalQty} pcs total)
                    </li>
                  )}
                </ul>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailTarget(trx)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Detail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReprintTransaction(trx)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 text-xs font-semibold text-white"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak Struk</span>
                  </button>
                  {isOwner ? (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(trx)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
                        aria-label={`Edit pesanan ${trx.receiptNo}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(trx)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                        aria-label={`Hapus pesanan ${trx.receiptNo}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  ) : (
                    <div className="flex w-full items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(pendingEditReq)}
                        onClick={() => setRequestEditTarget(trx)}
                        className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                          pendingEditReq
                            ? 'cursor-not-allowed border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8] opacity-80'
                            : 'border-[#BFDBFE] bg-white text-[#1D4ED8] active:bg-[#EFF6FF]'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>{pendingEditReq ? 'Edit Diajukan' : 'Ajukan Edit'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(pendingDelReq)}
                        onClick={() => openRequestDeleteModal(trx)}
                        className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                          pendingDelReq
                            ? 'cursor-not-allowed border-[#FCD34D] bg-[#FFFBEB] text-[#92400E] opacity-80'
                            : 'border-[#FECACA] bg-white text-[#B91C1C] active:bg-[#FEF2F2]'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{pendingDelReq ? 'Diajukan' : 'Ajukan Hapus'}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <TablePagination
          totalItems={searchedOrders.length}
          currentPage={safePage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
          itemLabel="pesanan"
          idPrefix="orders-list"
          showTopBorder={false}
        />
      </div>

      {/* Order Detail Modal (Read-only for Kasir & Owner) */}
      {detailTarget && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-detail-title"
            onClick={() => setDetailTarget(null)}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="order-detail-title"
                  className="font-display text-base font-bold text-[#111827]"
                >
                  Detail Pesanan
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#6B7280] tabular-nums">
                  {detailTarget.receiptNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label="Tutup detail pesanan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
              <div className="space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">ID Transaksi</span>
                  <span className="truncate font-mono font-medium text-[#111827]">
                    {detailTarget.id}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Waktu Transaksi</span>
                  <span className="text-right font-mono font-semibold text-[#111827] tabular-nums">
                    {formatDateTime(detailTarget.createdAt)}
                    {detailTarget.isBackdated && (
                      <span className="ml-1.5 rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                        Backdate
                      </span>
                    )}
                  </span>
                </div>
                {detailTarget.isBackdated && detailTarget.recordedAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#6B7280]">Diinput pada</span>
                    <span className="text-right font-mono text-[#6B7280] tabular-nums">
                      {formatDateTime(detailTarget.recordedAt)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Pesanan a.n.</span>
                  <span className="font-semibold text-[#111827]">
                    {detailTarget.customerName || 'Umum'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B7280]">Metode Bayar</span>
                  <span
                    className={`font-bold ${
                      detailTarget.paymentMethod === 'qris'
                        ? 'text-[#0F766E]'
                        : detailTarget.paymentMethod === 'transfer'
                          ? 'text-[#1D4ED8]'
                          : 'text-[#111827]'
                    }`}
                  >
                    {formatPaymentMethodLong(detailTarget.paymentMethod)}
                  </span>
                </div>
                {detailTarget.note && detailTarget.note.trim() && (
                  <div className="border-t border-[#E5E7EB] pt-2">
                    <span className="block text-[#6B7280]">Catatan Pesanan</span>
                    <p className="mt-0.5 font-medium text-[#111827]">
                      {detailTarget.note.trim()}
                    </p>
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-xs font-semibold text-[#374151]">Daftar Item</h3>
                <ul className="divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB] bg-white">
                  {detailTarget.items.map((item, idx) => {
                    const isOverridden = Boolean(item.priceOverridden || item.priceOverride);
                    const effectiveUnitPrice =
                      typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
                        ? item.unitPrice
                        : item.price;
                    const masterPrice =
                      typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
                        ? item.masterPrice
                        : typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
                          ? item.originalPrice
                          : null;
                    return (
                      <li
                        key={`${detailTarget.id}-d-${item.menuId}-${idx}`}
                        className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-[#111827]">
                              {item.name}
                            </span>
                            {isOverridden && (
                              <span className="rounded border border-[#F59E0B]/50 bg-[#FEF3C7] px-1.5 py-0.5 text-[9.5px] font-bold text-[#92400E]">
                                Harga Disesuaikan (HPP)
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                            {item.qty} × {formatRupiah(effectiveUnitPrice)}
                            {isOverridden &&
                              masterPrice !== null &&
                              masterPrice !== effectiveUnitPrice && (
                                <span className="ml-1.5 text-[10px] text-[#9CA3AF] line-through">
                                  Master {formatRupiah(masterPrice)}
                                </span>
                              )}
                          </div>
                          {isOverridden && item.priceOverrideReason?.trim() && (
                            <div className="mt-0.5 text-[10.5px] text-[#92400E]">
                              Catatan: {item.priceOverrideReason.trim()}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 font-mono font-bold text-[#111827] tabular-nums">
                          {formatRupiah(item.subtotal)}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                <div className="flex justify-between text-sm font-bold text-[#111827]">
                  <span>Total Tagihan</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(detailTarget.total)}
                  </span>
                </div>
                {detailTarget.paymentMethod === 'qris' ? (
                  <div className="flex justify-between font-semibold text-[#0F766E]">
                    <span>Status QRIS</span>
                    <span>Lunas</span>
                  </div>
                ) : detailTarget.paymentMethod === 'transfer' ? (
                  <div className="flex justify-between font-semibold text-[#1D4ED8]">
                    <span>Status Transfer</span>
                    <span>Lunas</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-[#4B5563]">
                      <span>Uang Diterima</span>
                      <span className="font-mono tabular-nums">
                        {formatRupiah(detailTarget.paid)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-[#0F766E]">
                      <span>Kembalian</span>
                      <span className="font-mono tabular-nums">
                        {formatRupiah(detailTarget.change)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => {
                  const trx = detailTarget;
                  setDetailTarget(null);
                  onReprintTransaction(trx);
                }}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#111827] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
              >
                <Printer className="h-4 w-4" />
                <span>Cetak Struk</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTarget(null)}
                className="min-h-[44px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
              >
                Tutup
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Owner-Only Edit Transaction Modal (shared with ReportView) */}
      {isOwner && (
        <EditTransactionModal
          transaction={editingTrx}
          menuItems={menuItems}
          userProfile={userProfile}
          onSave={onUpdateTransaction}
          onClose={() => setEditingTrx(null)}
        />
      )}

      {/* Owner-Only Delete Confirmation */}
      {isOwner && (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          title="Hapus Pesanan?"
          description={
            deleteTarget
              ? `Pesanan ${deleteTarget.receiptNo} (a.n. ${deleteTarget.customerName || 'Umum'}) senilai ${formatRupiah(deleteTarget.total)} akan dihapus permanen dan laporan otomatis diperbarui.`
              : ''
          }
          confirmLabel="Hapus Pesanan"
          cancelLabel="Batal"
          destructive
          onConfirm={() => {
            if (deleteTarget) onDeleteTransaction(deleteTarget.id);
            setDeleteTarget(null);
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {/* Kasir Request Edit Transaction Modal */}
      {!isOwner && (
        <RequestEditTransactionModal
          transaction={requestEditTarget}
          menuItems={menuItems}
          userProfile={userProfile}
          onSubmit={onRequestEditTransaction}
          onClose={() => setRequestEditTarget(null)}
        />
      )}

      {/* Kasir Request Delete Transaction Modal */}
      {!isOwner && requestDeleteTarget && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-delete-title"
            onClick={() => {
              if (!submittingDeleteRequest) setRequestDeleteTarget(null);
            }}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h3
                    id="request-delete-title"
                    className="font-display text-base font-bold text-[#111827] sm:text-lg"
                  >
                    Ajukan Hapus Struk
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Permohonan akan dikirim ke Owner untuk ditinjau sebelum struk dihapus.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submittingDeleteRequest}
                  onClick={() => setRequestDeleteTarget(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  aria-label="Tutup dialog pengajuan hapus"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
                {/* Receipt Summary */}
                <div className="space-y-1.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">No. Struk</span>
                <span className="font-mono font-bold text-[#111827] tabular-nums">
                  {requestDeleteTarget.receiptNo}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Customer</span>
                <span className="font-semibold text-[#111827]">
                  {requestDeleteTarget.customerName || 'Umum'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Total &amp; Metode</span>
                <span className="font-mono font-bold text-[#111827] tabular-nums">
                  {formatRupiah(requestDeleteTarget.total)} ·{' '}
                  <span className="font-sans font-semibold text-[#4B5563]">
                    {formatPaymentMethodLabel(requestDeleteTarget.paymentMethod)}
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#6B7280]">Waktu Transaksi</span>
                <span className="font-medium text-[#374151] tabular-nums">
                  {formatDateTime(requestDeleteTarget.createdAt)}
                </span>
              </div>
            </div>

            {/* Reason Textarea */}
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="delete-request-reason"
                  className="text-xs font-semibold text-[#111827]"
                >
                  Alasan Penghapusan <span className="text-[#B91C1C]">*</span>
                </label>
                <span
                  className={`text-[11px] font-medium tabular-nums ${
                    requestDeleteReason.trim().length >= 5
                      ? 'text-[#0F766E]'
                      : 'text-[#6B7280]'
                  }`}
                >
                  {requestDeleteReason.trim().length}/400 (min. 5)
                </span>
              </div>
              <textarea
                id="delete-request-reason"
                value={requestDeleteReason}
                onChange={(e) => {
                  setRequestDeleteReason(e.target.value);
                  if (requestDeleteError) setRequestDeleteError(null);
                }}
                rows={3}
                maxLength={400}
                disabled={submittingDeleteRequest}
                placeholder="Contoh: Double input pesanan atas nama Budi, transaksi asli sudah tercatat di struk sebelumnya."
                className="w-full resize-none rounded-xl border border-[#D1D5DB] bg-white px-3 py-2.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
              />
              {requestDeleteError && (
                <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{requestDeleteError}</span>
                </p>
              )}
            </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={submittingDeleteRequest}
                onClick={() => setRequestDeleteTarget(null)}
                className="min-h-[40px] rounded-lg border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  submittingDeleteRequest || requestDeleteReason.trim().length < 5
                }
                onClick={() => void handleSubmitDeleteRequest()}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg bg-[#B91C1C] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#991B1B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submittingDeleteRequest ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>Kirim Pengajuan Hapus</span>
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
