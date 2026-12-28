import { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  Pencil,
  Trash2,
  QrCode,
  Banknote,
  Landmark,
  Calendar,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { DateRangeFilter, MenuItem, Transaction, UserProfile } from '../types';
import {
  formatDateOnly,
  formatDateTime,
  formatPaymentMethodLabel,
  formatPlainNumber,
  formatRupiah,
  isSameDay,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { EditTransactionModal } from './EditTransactionModal';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { SekopLogo } from './SekopLogo';
import { TablePagination } from './TablePagination';

interface ReportViewProps {
  transactions: Transaction[];
  menuItems: MenuItem[];
  userProfile: UserProfile | null;
  onOpenQrisSettings: () => void;
  onReprintTransaction: (transaction: Transaction) => void;
  onUpdateTransaction: (transaction: Transaction) => Promise<void> | void;
  onDeleteTransaction: (id: string) => void;
}

const QUICK_RANGE_OPTIONS: { value: DateRangeFilter; label: string }[] = [
  { value: 'today', label: 'Hari Ini' },
  { value: '7d', label: '7 Hari' },
  { value: '30d', label: '30 Hari' },
  { value: 'this_month', label: 'Bulan Ini' },
  { value: 'all', label: 'Semua' },
];

function getCurrentMonthValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthValue: string): string {
  const [yStr, mStr] = monthValue.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return monthValue;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
}

export function ReportView({
  transactions,
  menuItems,
  userProfile,
  onOpenQrisSettings,
  onReprintTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
}: ReportViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('this_month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthValue());
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [editingTrx, setEditingTrx] = useState<Transaction | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [printedAt, setPrintedAt] = useState<string>(() => new Date().toISOString());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  useEffect(() => {
    const cleanup = () => {
      if (document.body.getAttribute('data-print-mode') === 'report') {
        document.body.removeAttribute('data-print-mode');
      }
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  const handleQuickFilter = (value: DateRangeFilter) => {
    setDateFilter(value);
    if (value !== 'custom_month') {
      // Keep selectedMonth value handy, just switch active mode
    }
    if (value !== 'custom_range') {
      // Keep inputs cleared when switching back to quick filter for clarity
      if (startDate || endDate) {
        setStartDate('');
        setEndDate('');
      }
    }
  };

  const handleMonthChange = (val: string) => {
    setSelectedMonth(val);
    if (val) {
      setDateFilter('custom_month');
      setStartDate('');
      setEndDate('');
    }
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    setDateFilter('custom_range');
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    setDateFilter('custom_range');
  };

  const handleResetFilters = () => {
    setDateFilter('all');
    setSelectedMonth(getCurrentMonthValue());
    setStartDate('');
    setEndDate('');
  };

  const handlePrintReport = () => {
    setPrintedAt(new Date().toISOString());
    document.body.setAttribute('data-print-mode', 'report');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        if (document.body.getAttribute('data-print-mode') === 'report') {
          document.body.removeAttribute('data-print-mode');
        }
      }, 1500);
    }, 60);
  };

  // Summary metrics + period label synced strictly with active filter
  const {
    periodLabel,
    todayRevenue,
    todayCount,
    overallRevenue,
    filteredTransactions,
    filteredRevenue,
    topMenus,
    cashTotal,
    cashCount,
    qrisTotal,
    qrisCount,
    transferTotal,
    transferCount,
  } = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = startOfToday - 29 * 24 * 60 * 60 * 1000;

    let label = 'Semua Transaksi';
    if (dateFilter === 'today') {
      label = `Hari Ini (${formatDateOnly(now.toISOString())})`;
    } else if (dateFilter === '7d') {
      const start = new Date(sevenDaysAgo);
      label = `7 Hari Terakhir (${formatDateOnly(start.toISOString())} – ${formatDateOnly(now.toISOString())})`;
    } else if (dateFilter === '30d') {
      const start = new Date(thirtyDaysAgo);
      label = `30 Hari Terakhir (${formatDateOnly(start.toISOString())} – ${formatDateOnly(now.toISOString())})`;
    } else if (dateFilter === 'this_month') {
      label = `Bulan Ini (${now.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })})`;
    } else if (dateFilter === 'custom_month' && selectedMonth) {
      label = `Bulan ${formatMonthLabel(selectedMonth)}`;
    } else if (dateFilter === 'custom_range') {
      if (startDate && endDate) {
        label = `${formatDateOnly(startDate + 'T00:00:00')} – ${formatDateOnly(endDate + 'T00:00:00')}`;
      } else if (startDate) {
        label = `Mulai ${formatDateOnly(startDate + 'T00:00:00')}`;
      } else if (endDate) {
        label = `Sampai ${formatDateOnly(endDate + 'T00:00:00')}`;
      } else {
        label = 'Rentang Tanggal Kustom (Semua)';
      }
    }

    let tRev = 0;
    let tCnt = 0;
    let oRev = 0;

    for (const trx of transactions) {
      oRev += trx.total;
      if (isSameDay(new Date(trx.createdAt), now)) {
        tRev += trx.total;
        tCnt += 1;
      }
    }

    const sorted = [...transactions].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const startBound = startDate ? new Date(`${startDate}T00:00:00`).getTime() : null;
    const endBound = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : null;

    const filtered = sorted.filter((trx) => {
      const d = new Date(trx.createdAt);
      const ts = d.getTime();

      if (dateFilter === 'all') return true;
      if (dateFilter === 'today') return isSameDay(d, now);
      if (dateFilter === '7d') return ts >= sevenDaysAgo;
      if (dateFilter === '30d') return ts >= thirtyDaysAgo;
      if (dateFilter === 'this_month') {
        return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
      }
      if (dateFilter === 'custom_month' && selectedMonth) {
        const [yStr, mStr] = selectedMonth.split('-');
        return d.getFullYear() === Number(yStr) && d.getMonth() === Number(mStr) - 1;
      }
      if (dateFilter === 'custom_range') {
        if (startBound !== null && ts < startBound) return false;
        if (endBound !== null && ts > endBound) return false;
        return true;
      }
      return true;
    });

    let cTotal = 0;
    let cCount = 0;
    let qTotal = 0;
    let qCount = 0;
    let trTotal = 0;
    let trCount = 0;
    let fRev = 0;

    const menuStats = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const trx of filtered) {
      fRev += trx.total;
      if (trx.paymentMethod === 'qris') {
        qTotal += trx.total;
        qCount += 1;
      } else if (trx.paymentMethod === 'transfer') {
        trTotal += trx.total;
        trCount += 1;
      } else {
        cTotal += trx.total;
        cCount += 1;
      }

      for (const item of trx.items) {
        const key = item.name.trim();
        const prev = menuStats.get(key) ?? { name: key, qty: 0, revenue: 0 };
        prev.qty += item.qty;
        prev.revenue += item.subtotal;
        menuStats.set(key, prev);
      }
    }

    const top = Array.from(menuStats.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);

    return {
      periodLabel: label,
      todayRevenue: tRev,
      todayCount: tCnt,
      overallRevenue: oRev,
      filteredTransactions: filtered,
      filteredRevenue: fRev,
      topMenus: top,
      cashTotal: cTotal,
      cashCount: cCount,
      qrisTotal: qTotal,
      qrisCount: qCount,
      transferTotal: trTotal,
      transferCount: trCount,
    };
  }, [transactions, dateFilter, selectedMonth, startDate, endDate]);

  const cashSharePct = filteredRevenue > 0 ? Math.round((cashTotal / filteredRevenue) * 100) : 0;
  const qrisSharePct = filteredRevenue > 0 ? Math.round((qrisTotal / filteredRevenue) * 100) : 0;
  const transferSharePct =
    filteredRevenue > 0
      ? transferCount > 0
        ? Math.max(0, 100 - cashSharePct - qrisSharePct)
        : 0
      : 0;
  const hasTransfer = transferCount > 0;
  const maxTopQty = topMenus[0]?.qty ?? 1;
  const bestSeller = topMenus[0] ?? null;

  // Real-time search inside the active period (keeps KPI summary & A4 print untouched)
  const searchedTransactions = useMemo(() => {
    const rawQuery = searchQuery.trim().toLowerCase();
    if (!rawQuery) return filteredTransactions;
    const digitsQuery = rawQuery.replace(/[^\d]/g, '');

    return filteredTransactions.filter((trx) => {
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
      const dateStr = formatDateTime(trx.createdAt);

      const haystack = [
        trx.receiptNo,
        trx.customerName || 'umum',
        trx.note || '',
        trx.isBackdated ? 'backdate susulan manual' : '',
        paymentLabel,
        itemNames,
        dateStr,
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
  }, [filteredTransactions, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter, selectedMonth, startDate, endDate, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(searchedTransactions.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedTransactions = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchedTransactions.slice(start, start + pageSize);
  }, [searchedTransactions, safePage, pageSize]);

  if (!isOwner) {
    return <OwnerAccessDenied featureName="Laporan Penjualan" userProfile={userProfile} />;
  }

  return (
    <>
      {/* Screen Report UI (hidden when printing report) */}
      <div
        id="sekop-report-screen"
        className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:pb-12"
      >
        {/* Top header + Owner controls */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
              Laporan Penjualan
            </h1>
            <p className="mt-1 text-xs text-[#6B7280]">
              Periode aktif: <span className="font-semibold text-[#111827]">{periodLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.98]"
            >
              <Printer className="h-4 w-4" />
              <span>Print Laporan Sekop Penjualan</span>
            </button>
            <button
              type="button"
              onClick={onOpenQrisSettings}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F9FAFB]"
            >
              <QrCode className="h-4 w-4 text-[#0F766E]" />
              <span>Atur QRIS</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Card */}
        <div className="mt-5 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex flex-col gap-4">
            {/* Quick mode buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="pos-scroll inline-flex items-center gap-1 overflow-x-auto rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
                role="tablist"
                aria-label="Filter cepat rentang tanggal"
              >
                {QUICK_RANGE_OPTIONS.map((opt) => {
                  const isActive = dateFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleQuickFilter(opt.value)}
                      className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                        isActive
                          ? 'bg-white text-[#111827] shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {(dateFilter === 'custom_month' || dateFilter === 'custom_range') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filter</span>
                </button>
              )}
            </div>

            {/* Custom Month & Date Range Inputs */}
            <div className="grid grid-cols-1 gap-3 border-t border-[#F3F4F6] pt-3.5 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="report-month-picker"
                  className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold text-[#4B5563]"
                >
                  <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Pilih Bulan</span>
                </label>
                <input
                  id="report-month-picker"
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className={`min-h-[42px] w-full rounded-lg border px-3 font-mono text-sm text-[#111827] transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none ${
                    dateFilter === 'custom_month'
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                />
              </div>

              <div>
                <label
                  htmlFor="report-start-date"
                  className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                >
                  Dari Tanggal
                </label>
                <input
                  id="report-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className={`min-h-[42px] w-full rounded-lg border px-3 font-mono text-sm text-[#111827] transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none ${
                    dateFilter === 'custom_range' && startDate
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                />
              </div>

              <div>
                <label
                  htmlFor="report-end-date"
                  className="mb-1 block text-[11px] font-semibold text-[#4B5563]"
                >
                  Sampai Tanggal
                </label>
                <input
                  id="report-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                  className={`min-h-[42px] w-full rounded-lg border px-3 font-mono text-sm text-[#111827] transition-colors focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none ${
                    dateFilter === 'custom_range' && endDate
                      ? 'border-[#0F766E] bg-[#F0FDFA]'
                      : 'border-[#D1D5DB] bg-white'
                  }`}
                />
              </div>
            </div>
          </div>
        </div>

        {/* KPI Summary Strip (Synced with active filter!) */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-[#6B7280]">Omzet Periode Terpilih</div>
            <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[#0F766E] tabular-nums">
              {formatRupiah(filteredRevenue)}
            </div>
            <div className="mt-1 text-xs text-[#6B7280] tabular-nums">
              {filteredTransactions.length} transaksi sesuai filter
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-[#6B7280]">Menu Terlaris (Periode)</div>
            <div className="mt-1.5 truncate font-display text-lg font-bold text-[#111827]">
              {bestSeller ? bestSeller.name : 'Belum ada data'}
            </div>
            <div className="mt-1 text-xs text-[#6B7280] tabular-nums">
              {bestSeller
                ? `${bestSeller.qty} terjual · ${formatRupiah(bestSeller.revenue)}`
                : 'Tidak ada penjualan'}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-[#6B7280]">Omzet Hari Ini</div>
            <div className="mt-1.5 font-mono text-xl font-bold tracking-tight text-[#111827] tabular-nums">
              {formatRupiah(todayRevenue)}
            </div>
            <div className="mt-1 text-xs text-[#6B7280] tabular-nums">
              {todayCount} transaksi hari ini
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
            <div className="text-xs font-medium text-[#6B7280]">Omzet Keseluruhan</div>
            <div className="mt-1.5 font-mono text-xl font-bold tracking-tight text-[#111827] tabular-nums">
              {formatRupiah(overallRevenue)}
            </div>
            <div className="mt-1 text-xs text-[#6B7280] tabular-nums">
              {transactions.length} total semua waktu
            </div>
          </div>
        </div>

        {/* Breakdown row: Cash vs QRIS + Top 5 Menus */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Cash vs QRIS Breakdown */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#111827]">Metode Pembayaran</h3>
              <span className="truncate text-xs text-[#6B7280]">{periodLabel}</span>
            </div>

            <div className={`mt-4 grid gap-3 ${hasTransfer ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                  <Banknote className="h-4 w-4 text-[#111827]" />
                  <span>Cash (Tunai)</span>
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-[#111827] tabular-nums">
                  {formatRupiah(cashTotal)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                  {cashCount} transaksi · {cashSharePct}%
                </div>
              </div>

              <div className="rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
                  <QrCode className="h-4 w-4 text-[#0F766E]" />
                  <span>QRIS</span>
                </div>
                <div className="mt-2 font-mono text-lg font-bold text-[#0F766E] tabular-nums">
                  {formatRupiah(qrisTotal)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#115E59] tabular-nums">
                  {qrisCount} transaksi · {qrisSharePct}%
                </div>
              </div>

              {hasTransfer && (
                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                    <Landmark className="h-4 w-4 text-[#1D4ED8]" />
                    <span>Transfer</span>
                  </div>
                  <div className="mt-2 font-mono text-lg font-bold text-[#1D4ED8] tabular-nums">
                    {formatRupiah(transferTotal)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#1E40AF] tabular-nums">
                    {transferCount} transaksi · {transferSharePct}%
                  </div>
                </div>
              )}
            </div>

            <div className="mt-4">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                {filteredRevenue > 0 ? (
                  <>
                    <div
                      className="h-full bg-[#111827] transition-all duration-300"
                      style={{ width: `${cashSharePct}%` }}
                    />
                    <div
                      className="h-full bg-[#0F766E] transition-all duration-300"
                      style={{ width: `${qrisSharePct}%` }}
                    />
                    {hasTransfer && (
                      <div
                        className="h-full bg-[#1D4ED8] transition-all duration-300"
                        style={{ width: `${transferSharePct}%` }}
                      />
                    )}
                  </>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7280]">
                <span className="tabular-nums">Cash {cashSharePct}%</span>
                <span className="tabular-nums">QRIS {qrisSharePct}%</span>
                {hasTransfer && (
                  <span className="tabular-nums">Transfer {transferSharePct}%</span>
                )}
              </div>
            </div>
          </div>

          {/* Top Selling Breakdown */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-5">
            <h3 className="text-sm font-semibold text-[#111827]">Menu Terlaris (Top 5)</h3>
            {topMenus.length === 0 ? (
              <p className="mt-4 text-xs text-[#6B7280]">
                Belum ada penjualan pada periode ini.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {topMenus.map((item, index) => {
                  const pct = Math.max(6, Math.round((item.qty / maxTopQty) * 100));
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#111827]">
                          {index + 1}. {item.name}
                        </span>
                        <span className="shrink-0 font-mono text-[#4B5563] tabular-nums">
                          {item.qty} pcs · {formatRupiah(item.revenue)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
                        <div
                          className="h-full rounded-full bg-[#0F766E] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Transaction History Header & Search Toolbar */}
        <div className="mt-5 flex flex-col gap-3 rounded-xl border border-[#E5E7EB] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#111827]">Riwayat Transaksi</h3>
            <p className="text-xs text-[#6B7280] tabular-nums">
              {searchQuery.trim()
                ? `${searchedTransactions.length} dari ${filteredTransactions.length} transaksi cocok`
                : `${filteredTransactions.length} transaksi pada periode ini`}
            </p>
          </div>
          <div className="relative w-full sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              id="report-transaction-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. struk, nama, menu, catatan, nominal..."
              aria-label="Cari riwayat transaksi"
              className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian transaksi"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Desktop Transaction Table */}
        <div className="mt-3 hidden overflow-hidden rounded-xl border border-[#E5E7EB] bg-white md:block">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#4B5563]">
                  <th className="px-4 py-3.5">No. Struk &amp; Waktu</th>
                  <th className="px-4 py-3.5">Pesanan a.n.</th>
                  <th className="px-4 py-3.5">Metode</th>
                  <th className="px-4 py-3.5">Detail Pesanan</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  <th className="px-4 py-3.5 text-right">Bayar / Kembali</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {paginatedTransactions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-12 text-center text-sm text-[#6B7280]">
                      {searchQuery.trim() ? (
                        <div className="space-y-2">
                          <p>
                            Tidak ada transaksi yang cocok dengan pencarian{' '}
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
                        `Belum ada transaksi pada periode ${periodLabel}.`
                      )}
                    </td>
                  </tr>
                ) : (
                  paginatedTransactions.map((trx) => (
                    <tr key={trx.id} className="align-top transition-colors hover:bg-[#F9FAFB]">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
                          <span>{trx.receiptNo}</span>
                          {trx.isBackdated && (
                            <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                              Backdate
                            </span>
                          )}
                          {trx.updatedAt && (
                            <span
                              title={`Diedit ${formatDateTime(trx.updatedAt)}${trx.updatedBy ? ` oleh ${trx.updatedBy}` : ''}`}
                              className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#1D4ED8]"
                            >
                              Diedit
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
                          <p className="mt-1 max-w-[200px] break-words rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-medium text-[#4B5563]">
                            Catatan: {trx.note.trim()}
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
                      <td className="max-w-xs px-4 py-3.5">
                        <ul className="space-y-0.5 text-xs text-[#374151]">
                          {trx.items.map((item, idx) => (
                            <li
                              key={`${trx.id}-${item.menuId}-${idx}`}
                              className="tabular-nums"
                            >
                              <span className="font-mono font-semibold text-[#111827]">
                                {item.qty}×
                              </span>{' '}
                              {item.name}
                              {(item.priceOverridden || item.priceOverride) && (
                                <span
                                  title={(() => {
                                    const master = item.masterPrice ?? item.originalPrice;
                                    const unit = item.unitPrice ?? item.price;
                                    const priceNote =
                                      typeof master === 'number'
                                        ? `Master Rp ${master.toLocaleString('id-ID')} → Struk Rp ${unit.toLocaleString('id-ID')}`
                                        : 'Harga disesuaikan di struk';
                                    return item.priceOverrideReason
                                      ? `${priceNote} · ${item.priceOverrideReason}`
                                      : priceNote;
                                  })()}
                                  className="ml-1 inline-block rounded border border-[#F59E0B]/40 bg-[#FEF3C7] px-1.5 py-0.5 text-[9.5px] font-bold text-[#92400E]"
                                >
                                  Harga Disesuaikan (HPP)
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                        {formatRupiah(trx.total)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs tabular-nums">
                        {trx.paymentMethod === 'qris' ? (
                          <span className="font-semibold text-[#0F766E]">Lunas (QRIS)</span>
                        ) : trx.paymentMethod === 'transfer' ? (
                          <span className="font-semibold text-[#1D4ED8]">Lunas (Transfer)</span>
                        ) : (
                          <div className="space-y-0.5">
                            <div className="text-[#4B5563]">{formatRupiah(trx.paid)}</div>
                            <div className="font-semibold text-[#0F766E]">
                              Kembali {formatRupiah(trx.change)}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onReprintTransaction(trx)}
                            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            <span>Struk</span>
                          </button>
                          {isOwner && (
                            <>
                              <button
                                type="button"
                                onClick={() => setEditingTrx(trx)}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#99F6E4] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                                aria-label={`Edit transaksi ${trx.receiptNo}`}
                                title="Edit struk / transaksi (Owner)"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(trx)}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                aria-label={`Hapus transaksi ${trx.receiptNo}`}
                                title="Hapus transaksi (Owner)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Mobile Transaction Cards */}
        <div className="mt-3 space-y-3 md:hidden">
          {paginatedTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-white px-4 py-10 text-center text-sm text-[#6B7280]">
              {searchQuery.trim() ? (
                <div className="space-y-2">
                  <p>
                    Tidak ada transaksi yang cocok dengan pencarian{' '}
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
                `Belum ada transaksi pada periode ${periodLabel}.`
              )}
            </div>
          ) : (
            paginatedTransactions.map((trx) => (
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
                      {trx.updatedAt && (
                        <span
                          title={`Diedit ${formatDateTime(trx.updatedAt)}${trx.updatedBy ? ` oleh ${trx.updatedBy}` : ''}`}
                          className="rounded border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0.5 font-sans text-[10px] font-semibold text-[#1D4ED8]"
                        >
                          Diedit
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
                  {trx.items.map((item, idx) => (
                    <li
                      key={`${trx.id}-${item.menuId}-${idx}`}
                      className="flex justify-between gap-2"
                    >
                      <span className="truncate">
                        <span className="font-mono font-semibold text-[#111827]">{item.qty}×</span>{' '}
                        {item.name}
                        {(item.priceOverridden || item.priceOverride) && (
                          <span className="ml-1 rounded border border-[#F59E0B]/40 bg-[#FEF3C7] px-1.5 py-0.5 text-[9.5px] font-bold text-[#92400E]">
                            Harga Disesuaikan (HPP)
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-[#6B7280] tabular-nums">
                        {formatRupiah(item.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-2.5 flex items-center justify-between border-t border-[#F3F4F6] pt-2.5 text-xs">
                  {trx.paymentMethod === 'qris' ? (
                    <span className="font-semibold text-[#0F766E]">Pembayaran Lunas via QRIS</span>
                  ) : trx.paymentMethod === 'transfer' ? (
                    <span className="font-semibold text-[#1D4ED8]">
                      Pembayaran Lunas via Transfer
                    </span>
                  ) : (
                    <>
                      <span className="text-[#6B7280] tabular-nums">
                        Bayar: {formatRupiah(trx.paid)}
                      </span>
                      <span className="font-mono font-semibold text-[#0F766E] tabular-nums">
                        Kembali: {formatRupiah(trx.change)}
                      </span>
                    </>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onReprintTransaction(trx)}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#111827]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Cetak Ulang Struk</span>
                  </button>
                  {isOwner && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingTrx(trx)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]"
                        aria-label={`Edit transaksi ${trx.receiptNo}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(trx)}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
                        aria-label={`Hapus transaksi ${trx.receiptNo}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Pagination Controls */}
        <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <TablePagination
            totalItems={searchedTransactions.length}
            currentPage={safePage}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="transaksi"
            idPrefix="report-transaction"
            showTopBorder={false}
          />
        </div>

        {/* Owner-Only Edit Struk / Transaksi Modal */}
        {isOwner && (
          <EditTransactionModal
            transaction={editingTrx}
            menuItems={menuItems}
            userProfile={userProfile}
            onSave={onUpdateTransaction}
            onClose={() => setEditingTrx(null)}
          />
        )}

        {/* Owner-Only Delete Transaction Confirmation */}
        {isOwner && (
          <ConfirmDialog
            open={Boolean(deleteTarget)}
            title="Hapus Transaksi?"
            description={
              deleteTarget
                ? `Transaksi ${deleteTarget.receiptNo} (a.n. ${deleteTarget.customerName || 'Umum'}) senilai ${formatRupiah(deleteTarget.total)} akan dihapus permanen dari riwayat dan laporan.`
                : ''
            }
            confirmLabel="Hapus Transaksi"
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

      {/* Dedicated A4 Print View — visible ONLY during report printing */}
      <section id="sekop-print-report" aria-hidden="true">
        <div className="avoid-break flex items-center justify-between border-b-2 border-[#111827] pb-4">
          <div className="flex items-center gap-3">
            <SekopLogo className="h-12 w-12" />
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight text-black">
                LAPORAN PENJUALAN SEKOP PURWAKARTA
              </h1>
              <p className="text-xs text-[#374151]">Seduhan Tenang di Sela Hari</p>
            </div>
          </div>
          <div className="text-right text-[11px] text-[#374151]">
            <div>
              Periode: <strong className="text-black">{periodLabel}</strong>
            </div>
            <div>Dicetak: {formatDateTime(printedAt)}</div>
          </div>
        </div>

        {/* Summary Grid */}
        <div className={`avoid-break mt-4 grid gap-3 ${hasTransfer ? 'grid-cols-5' : 'grid-cols-4'}`}>
          <div className="rounded border border-[#D1D5DB] p-3">
            <div className="text-[10px] font-semibold uppercase text-[#4B5563]">Total Omzet</div>
            <div className="mt-1 font-mono text-base font-bold text-black tabular-nums">
              {formatRupiah(filteredRevenue)}
            </div>
          </div>
          <div className="rounded border border-[#D1D5DB] p-3">
            <div className="text-[10px] font-semibold uppercase text-[#4B5563]">
              Total Transaksi
            </div>
            <div className="mt-1 font-mono text-base font-bold text-black tabular-nums">
              {filteredTransactions.length} trx
            </div>
          </div>
          <div className="rounded border border-[#D1D5DB] p-3">
            <div className="text-[10px] font-semibold uppercase text-[#4B5563]">
              Cash ({cashCount} trx)
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-black tabular-nums">
              {formatRupiah(cashTotal)}
            </div>
          </div>
          <div className="rounded border border-[#D1D5DB] p-3">
            <div className="text-[10px] font-semibold uppercase text-[#4B5563]">
              QRIS ({qrisCount} trx)
            </div>
            <div className="mt-1 font-mono text-sm font-bold text-black tabular-nums">
              {formatRupiah(qrisTotal)}
            </div>
          </div>
          {hasTransfer && (
            <div className="rounded border border-[#D1D5DB] p-3">
              <div className="text-[10px] font-semibold uppercase text-[#4B5563]">
                Transfer ({transferCount} trx)
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-black tabular-nums">
                {formatRupiah(transferTotal)}
              </div>
            </div>
          )}
        </div>

        {/* Top 5 Menu Summary */}
        {topMenus.length > 0 && (
          <div className="avoid-break mt-5">
            <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-black">
              Menu Terlaris (Top 5)
            </h2>
            <table className="w-full border-collapse border border-[#D1D5DB] text-xs">
              <thead>
                <tr className="bg-[#F3F4F6] text-left">
                  <th className="border border-[#D1D5DB] px-2.5 py-1.5 w-10">No</th>
                  <th className="border border-[#D1D5DB] px-2.5 py-1.5">Nama Menu</th>
                  <th className="border border-[#D1D5DB] px-2.5 py-1.5 text-right w-24">Terjual</th>
                  <th className="border border-[#D1D5DB] px-2.5 py-1.5 text-right w-36">Omzet</th>
                </tr>
              </thead>
              <tbody>
                {topMenus.map((item, idx) => (
                  <tr key={item.name}>
                    <td className="border border-[#D1D5DB] px-2.5 py-1.5 font-mono">{idx + 1}</td>
                    <td className="border border-[#D1D5DB] px-2.5 py-1.5 font-semibold">
                      {item.name}
                    </td>
                    <td className="border border-[#D1D5DB] px-2.5 py-1.5 text-right font-mono tabular-nums">
                      {item.qty} pcs
                    </td>
                    <td className="border border-[#D1D5DB] px-2.5 py-1.5 text-right font-mono tabular-nums">
                      {formatRupiah(item.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Full Transaction Table */}
        <div className="mt-5">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-black">
            Rincian Transaksi ({filteredTransactions.length})
          </h2>
          <table className="w-full border-collapse border border-[#D1D5DB] text-[10.5px]">
            <thead>
              <tr className="bg-[#F3F4F6] text-left">
                <th className="border border-[#D1D5DB] px-2 py-1.5">No. Struk &amp; Waktu</th>
                <th className="border border-[#D1D5DB] px-2 py-1.5">a.n.</th>
                <th className="border border-[#D1D5DB] px-2 py-1.5">Metode</th>
                <th className="border border-[#D1D5DB] px-2 py-1.5">Pesanan</th>
                <th className="border border-[#D1D5DB] px-2 py-1.5 text-right">Total</th>
                <th className="border border-[#D1D5DB] px-2 py-1.5 text-right">Bayar / Kembali</th>
              </tr>
            </thead>
            <tbody>
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="border border-[#D1D5DB] px-3 py-6 text-center text-[#4B5563]"
                  >
                    Tidak ada transaksi pada periode {periodLabel}.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((trx) => (
                  <tr key={trx.id} className="align-top">
                    <td className="border border-[#D1D5DB] px-2 py-1.5 whitespace-nowrap font-mono">
                      <div className="font-bold">
                        {trx.receiptNo}
                        {trx.isBackdated && (
                          <span className="ml-1 font-sans text-[9px] font-bold text-[#92400E]">
                            (Backdate)
                          </span>
                        )}
                      </div>
                      <div className="text-[9.5px] text-[#4B5563]">
                        {formatDateTime(trx.createdAt)}
                      </div>
                    </td>
                    <td className="border border-[#D1D5DB] px-2 py-1.5 font-semibold">
                      <div>{trx.customerName || 'Umum'}</div>
                      {trx.note && trx.note.trim() && (
                        <div className="mt-0.5 break-words text-[9.5px] font-normal italic text-[#374151]">
                          Catatan: {trx.note.trim()}
                        </div>
                      )}
                    </td>
                    <td className="border border-[#D1D5DB] px-2 py-1.5 font-semibold whitespace-nowrap">
                      {formatPaymentMethodLabel(trx.paymentMethod)}
                    </td>
                    <td className="border border-[#D1D5DB] px-2 py-1.5">
                      {trx.items.map((item, idx) => (
                        <div key={`${trx.id}-p-${item.menuId}-${idx}`}>
                          {item.qty}× {item.name}
                        </div>
                      ))}
                    </td>
                    <td className="border border-[#D1D5DB] px-2 py-1.5 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                      {formatRupiah(trx.total)}
                    </td>
                    <td className="border border-[#D1D5DB] px-2 py-1.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {trx.paymentMethod === 'qris' ? (
                        <span>Lunas (QRIS)</span>
                      ) : trx.paymentMethod === 'transfer' ? (
                        <span>Lunas (Transfer)</span>
                      ) : (
                        <>
                          <div>{formatRupiah(trx.paid)}</div>
                          <div className="text-[9.5px]">Kembali {formatRupiah(trx.change)}</div>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[#F3F4F6] font-bold">
                <td colSpan={4} className="border border-[#D1D5DB] px-2 py-2 text-right">
                  TOTAL OMZET PERIODE
                </td>
                <td className="border border-[#D1D5DB] px-2 py-2 text-right font-mono tabular-nums">
                  {formatRupiah(filteredRevenue)}
                </td>
                <td className="border border-[#D1D5DB] px-2 py-2 text-right text-[10px]">
                  {filteredTransactions.length} Transaksi
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="avoid-break mt-6 border-t border-dashed border-[#9CA3AF] pt-3 text-center text-[10px] text-[#4B5563]">
          Dokumen dicetak otomatis dari Aplikasi Kasir Sekop Purwakarta
        </div>
      </section>
    </>
  );
}
