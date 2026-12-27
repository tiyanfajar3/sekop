import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Search,
  X,
  Printer,
  Eye,
  Pencil,
  Trash2,
  Plus,
  Minus,
  Calendar,
  AlertCircle,
  Banknote,
  QrCode,
  ClipboardList,
  Lock,
} from 'lucide-react';
import {
  PaymentMethod,
  Transaction,
  TransactionItem,
  UserProfile,
} from '../types';
import {
  formatDateOnly,
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  parseCurrencyDigits,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { TablePagination } from './TablePagination';

interface OrdersViewProps {
  transactions: Transaction[];
  userProfile: UserProfile | null;
  onReprintTransaction: (transaction: Transaction) => void;
  onUpdateTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
}

type OrderDateMode = 'today' | 'date' | 'all';

function getLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalTimeInput(d: Date): string {
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function toLocalDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return getLocalDateInput(d);
}

function buildEffectiveDate(dateStr: string, timeStr: string): Date | null {
  const dateParts = dateStr.split('-').map(Number);
  if (dateParts.length !== 3 || dateParts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [y, m, d] = dateParts;
  if (y < 2000 || m < 1 || m > 12 || d < 1 || d > 31) return null;

  let hh = 0;
  let mm = 0;
  if (timeStr) {
    const timeParts = timeStr.split(':').map(Number);
    if (
      timeParts.length !== 2 ||
      !Number.isFinite(timeParts[0]) ||
      !Number.isFinite(timeParts[1]) ||
      timeParts[0] < 0 ||
      timeParts[0] > 23 ||
      timeParts[1] < 0 ||
      timeParts[1] > 59
    ) {
      return null;
    }
    hh = timeParts[0];
    mm = timeParts[1];
  }

  const candidate = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (
    candidate.getFullYear() !== y ||
    candidate.getMonth() !== m - 1 ||
    candidate.getDate() !== d
  ) {
    return null;
  }
  return candidate;
}

export function OrdersView({
  transactions,
  userProfile,
  onReprintTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: OrdersViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  const [dateMode, setDateMode] = useState<OrderDateMode>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLocalDateInput(new Date())
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  // Detail modal
  const [detailTarget, setDetailTarget] = useState<Transaction | null>(null);

  // Owner-only delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  // Owner-only edit modal state
  const [editingTrx, setEditingTrx] = useState<Transaction | null>(null);
  const [editCustomerName, setEditCustomerName] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editPaymentMethod, setEditPaymentMethod] = useState<PaymentMethod>('cash');
  const [editPaidRaw, setEditPaidRaw] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editItems, setEditItems] = useState<TransactionItem[]>([]);
  const [editError, setEditError] = useState<string | null>(null);

  // Close modals on Escape
  useEffect(() => {
    if (!detailTarget && !editingTrx) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (detailTarget) setDetailTarget(null);
        else if (editingTrx) setEditingTrx(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [detailTarget, editingTrx]);

  const todayKey = getLocalDateInput(new Date());

  // 1. Date-filtered orders (newest first) — feeds summary strip
  const { dateFilteredOrders, dateLabel, summaryStats } = useMemo(() => {
    const sorted = [...transactions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    let label = `Hari Ini (${formatDateOnly(`${todayKey}T00:00:00`)})`;
    const filtered = sorted.filter((trx) => {
      if (dateMode === 'all') return true;
      const key = toLocalDateKey(trx.createdAt);
      if (dateMode === 'today') return key === todayKey;
      return selectedDate ? key === selectedDate : true;
    });

    if (dateMode === 'all') {
      label = 'Semua Tanggal';
    } else if (dateMode === 'date') {
      label = selectedDate
        ? formatDateOnly(`${selectedDate}T00:00:00`)
        : 'Semua Tanggal';
    }

    let totalRevenue = 0;
    let cashCount = 0;
    let qrisCount = 0;
    for (const trx of filtered) {
      totalRevenue += trx.total;
      if (trx.paymentMethod === 'qris') qrisCount += 1;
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
      },
    };
  }, [transactions, dateMode, selectedDate, todayKey]);

  // 2. Real-time search inside date-filtered orders
  const searchedOrders = useMemo(() => {
    const rawQuery = searchQuery.trim().toLowerCase();
    if (!rawQuery) return dateFilteredOrders;
    const digitsQuery = rawQuery.replace(/[^\d]/g, '');

    return dateFilteredOrders.filter((trx) => {
      const paymentLabel =
        trx.paymentMethod === 'qris' ? 'qris lunas' : 'cash tunai';
      const itemNames = trx.items.map((item) => item.name).join(' ');
      const totalRaw = String(trx.total);
      const totalPlain = formatPlainNumber(trx.total);
      const totalRupiah = formatRupiah(trx.total);
      const timeStr = formatDateTime(trx.createdAt);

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
  }, [dateMode, selectedDate, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(searchedOrders.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchedOrders.slice(start, start + pageSize);
  }, [searchedOrders, safePage, pageSize]);

  // Edit modal helpers (Owner only)
  const openEditModal = (trx: Transaction) => {
    if (!isOwner) return;
    const d = new Date(trx.createdAt);
    const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
    setEditingTrx(trx);
    setEditCustomerName(trx.customerName || 'Umum');
    setEditNote(trx.note || '');
    setEditPaymentMethod(trx.paymentMethod);
    setEditPaidRaw(formatPlainNumber(trx.paid));
    setEditDate(getLocalDateInput(validDate));
    setEditTime(getLocalTimeInput(validDate));
    setEditItems(trx.items.map((item) => ({ ...item })));
    setEditError(null);
  };

  const handleUpdateEditItemQty = (index: number, delta: number) => {
    setEditItems((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const nextQty = Math.max(1, item.qty + delta);
        return {
          ...item,
          qty: nextQty,
          subtotal: item.price * nextQty,
        };
      })
    );
    if (editError) setEditError(null);
  };

  const handleRemoveEditItem = (index: number) => {
    setEditItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)));
    if (editError) setEditError(null);
  };

  const editTotal = useMemo(
    () => editItems.reduce((sum, item) => sum + item.subtotal, 0),
    [editItems]
  );
  const editPaidAmount = parseCurrencyDigits(editPaidRaw);
  const editChangeAmount = editPaidAmount - editTotal;

  const handleEditSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner || !editingTrx) return;

    if (editItems.length === 0 || editTotal <= 0) {
      setEditError('Minimal harus ada 1 item pesanan dengan nominal lebih dari Rp 0.');
      return;
    }

    const effectiveDate = buildEffectiveDate(editDate, editTime);
    if (!effectiveDate) {
      setEditError('Tanggal atau jam transaksi tidak valid.');
      return;
    }

    const isQris = editPaymentMethod === 'qris';
    if (!isQris && editPaidAmount < editTotal) {
      setEditError('Uang diterima kurang dari total tagihan.');
      return;
    }

    const originalDate = new Date(editingTrx.createdAt);
    const dateChanged =
      !Number.isNaN(originalDate.getTime()) &&
      Math.abs(effectiveDate.getTime() - originalDate.getTime()) >= 60_000;

    const updated: Transaction = {
      ...editingTrx,
      customerName: editCustomerName.trim() || 'Umum',
      note: editNote.trim(),
      paymentMethod: editPaymentMethod,
      items: editItems,
      total: editTotal,
      paid: isQris ? editTotal : editPaidAmount,
      change: isQris ? 0 : editPaidAmount - editTotal,
      createdAt: effectiveDate.toISOString(),
      isBackdated: Boolean(editingTrx.isBackdated || dateChanged),
      recordedAt:
        editingTrx.recordedAt ??
        (dateChanged ? new Date().toISOString() : null),
    };

    onUpdateTransaction(updated);
    setEditingTrx(null);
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
          <div className="mt-2 flex items-center gap-4 text-sm font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[#111827]">
              <Banknote className="h-4 w-4 text-[#4B5563]" />
              {summaryStats.cashCount} Cash
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0F766E]">
              <QrCode className="h-4 w-4 text-[#0F766E]" />
              {summaryStats.qrisCount} QRIS
            </span>
          </div>
        </div>
      </div>

      {/* Filter Date & Search Bar */}
      <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Date mode tabs + date picker */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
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
                onClick={() => setDateMode('date')}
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
                aria-selected={dateMode === 'all'}
                onClick={() => setDateMode('all')}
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
                  return (
                    <tr key={trx.id} className="align-top transition-colors hover:bg-[#F9FAFB]">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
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
                            trx.paymentMethod === 'qris' ? 'text-[#0F766E]' : 'text-[#374151]'
                          }
                        >
                          {trx.paymentMethod === 'qris' ? 'QRIS' : 'Cash'}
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
                          {isOwner && (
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
                            : 'font-semibold text-[#374151]'
                        }
                      >
                        {trx.paymentMethod === 'qris' ? 'QRIS' : 'Cash'}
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

                <div className="mt-3 flex items-center gap-2">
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
                  {isOwner && (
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
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-detail-title"
          onClick={() => setDetailTarget(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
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
                        : 'text-[#111827]'
                    }`}
                  >
                    {detailTarget.paymentMethod === 'qris' ? 'QRIS' : 'Cash (Tunai)'}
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
                  {detailTarget.items.map((item) => (
                    <li
                      key={`${detailTarget.id}-d-${item.menuId}-${item.name}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[#111827]">{item.name}</div>
                        <div className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                          {item.qty} × {formatRupiah(item.price)}
                        </div>
                      </div>
                      <div className="shrink-0 font-mono font-bold text-[#111827] tabular-nums">
                        {formatRupiah(item.subtotal)}
                      </div>
                    </li>
                  ))}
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

            <div className="flex gap-2.5 border-t border-[#E5E7EB] bg-white p-4">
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
      )}

      {/* Owner-Only Edit Transaction Modal */}
      {isOwner && editingTrx && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-order-modal-title"
          onClick={() => setEditingTrx(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2
                  id="edit-order-modal-title"
                  className="font-display text-lg font-bold text-[#111827]"
                >
                  Edit Transaksi
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[#6B7280] tabular-nums">
                  {editingTrx.receiptNo} · Laporan otomatis dihitung ulang
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTrx(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label="Tutup modal edit transaksi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleEditSubmit}
              className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-order-customer"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Pesanan a.n.
                  </label>
                  <input
                    id="edit-order-customer"
                    type="text"
                    value={editCustomerName}
                    onChange={(e) => setEditCustomerName(e.target.value)}
                    maxLength={60}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-order-note"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Catatan Pesanan (Opsional)
                  </label>
                  <input
                    id="edit-order-note"
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    maxLength={200}
                    placeholder="Contoh: less ice, pesanan owner"
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-order-date"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Tanggal Transaksi
                  </label>
                  <input
                    id="edit-order-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-order-time"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Jam Transaksi
                  </label>
                  <input
                    id="edit-order-time"
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              {/* Editable line item quantities */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                  Item Pesanan
                </span>
                <ul className="divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]">
                  {editItems.map((item, idx) => (
                    <li
                      key={`${editingTrx.id}-e-${item.menuId}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold text-[#111827]">
                          {item.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#6B7280] tabular-nums">
                          {formatRupiah(item.price)} / pcs
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleUpdateEditItemQty(idx, -1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6]"
                          aria-label={`Kurangi ${item.name}`}
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="min-w-[24px] text-center font-mono text-xs font-bold tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateEditItemQty(idx, 1)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6]"
                          aria-label={`Tambah ${item.name}`}
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        {editItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEditItem(idx)}
                            className="ml-1 flex h-7 w-7 items-center justify-center rounded-lg text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            aria-label={`Hapus ${item.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="min-w-[72px] shrink-0 text-right font-mono text-xs font-bold text-[#111827] tabular-nums">
                        {formatRupiah(item.subtotal)}
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="mt-2 flex items-center justify-between px-1 text-xs">
                  <span className="font-semibold text-[#4B5563]">Total Baru</span>
                  <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                    {formatRupiah(editTotal)}
                  </span>
                </div>
              </div>

              {/* Payment method */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                  Metode Pembayaran
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditPaymentMethod('cash');
                      if (editError) setEditError(null);
                    }}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      editPaymentMethod === 'cash'
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <Banknote className="h-4 w-4" />
                    <span>Cash (Tunai)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditPaymentMethod('qris');
                      if (editError) setEditError(null);
                    }}
                    className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      editPaymentMethod === 'qris'
                        ? 'bg-white text-[#0F766E] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>QRIS</span>
                  </button>
                </div>
              </div>

              {editPaymentMethod === 'cash' && (
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label
                      htmlFor="edit-order-paid"
                      className="text-xs font-semibold text-[#374151]"
                    >
                      Uang Diterima (Rp)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditPaidRaw(formatPlainNumber(editTotal));
                        if (editError) setEditError(null);
                      }}
                      className="text-[11px] font-semibold text-[#0F766E] hover:underline"
                    >
                      Set Uang Pas
                    </button>
                  </div>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-xs font-semibold text-[#6B7280]">
                      Rp
                    </span>
                    <input
                      id="edit-order-paid"
                      type="text"
                      inputMode="numeric"
                      value={editPaidRaw}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 11);
                        setEditPaidRaw(digits ? formatPlainNumber(Number(digits)) : '');
                        if (editError) setEditError(null);
                      }}
                      className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3 pl-10 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-[#6B7280]">Kembalian</span>
                    <span
                      className={`font-mono font-bold tabular-nums ${
                        editChangeAmount < 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                      }`}
                    >
                      {editChangeAmount < 0
                        ? `Kurang ${formatRupiah(Math.abs(editChangeAmount))}`
                        : formatRupiah(editChangeAmount)}
                    </span>
                  </div>
                </div>
              )}

              {editError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTrx(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#115E59]"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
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
    </div>
  );
}
