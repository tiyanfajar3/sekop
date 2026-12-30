import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Camera,
  Clock,
  Pencil,
  Plus,
  Receipt,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import {
  AppTab,
  ApprovalRequest,
  AttendanceSubmission,
  EmployeeAttendance,
  EmployeeItem,
  MenuItem,
  OwnerNote,
  Transaction,
  UserProfile,
  WalletItem,
  WalletTransaction,
  WalletWithdrawRequest,
} from '../types';
import {
  formatDateOnly,
  formatFullDateId,
  formatPaymentMethodLabel,
  formatRupiah,
  formatRupiahCompact,
  formatTimeOnly,
  isSameDay,
} from '../utils/format';
import { OwnerNotePayload } from '../lib/firestoreService';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { EditTransactionModal } from './EditTransactionModal';
import { OwnerNotesSection } from './OwnerNotesSection';
import { OwnerApprovalCenter } from './OwnerApprovalCenter';

type DashboardPeriod =
  | 'all'
  | 'today'
  | '7d'
  | '30d'
  | 'this_month'
  | 'custom_range';

interface OwnerDashboardViewProps {
  userProfile: UserProfile | null;
  transactions: Transaction[];
  menuItems: MenuItem[];
  wallets: WalletItem[];
  walletTransactions: WalletTransaction[];
  employees: EmployeeItem[];
  employeeAttendance: EmployeeAttendance[];
  attendanceSubmissions: AttendanceSubmission[];
  onNavigate: (tab: AppTab) => void;
  onReprintTransaction: (trx: Transaction) => void;
  onUpdateTransaction: (updated: Transaction) => Promise<void>;
  ownerNotes: OwnerNote[];
  onCreateOwnerNote: (payload: OwnerNotePayload) => Promise<void>;
  onUpdateOwnerNote: (existing: OwnerNote, payload: OwnerNotePayload) => Promise<void>;
  onDeleteOwnerNote: (noteId: string) => Promise<void>;
  approvalRequests: ApprovalRequest[];
  onApproveDeleteRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onRejectDeleteRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onApproveEditRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onRejectEditRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  withdrawRequests: WalletWithdrawRequest[];
  onApproveWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
  onRejectWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
}

const PERIOD_OPTIONS: { id: DashboardPeriod; label: string }[] = [
  { id: 'all', label: 'Semua Transaksi' },
  { id: 'today', label: 'Hari Ini' },
  { id: '7d', label: '7 Hari Terakhir' },
  { id: '30d', label: '30 Hari Terakhir' },
  { id: 'this_month', label: 'Bulan Ini' },
  { id: 'custom_range', label: 'Rentang Tanggal' },
];

const BAR_COLORS = ['#0F766E', '#14B8A6', '#0D9488', '#2DD4BF', '#5EEAD4'];

function getWalletDotClass(color: string): string {
  const normalized = color.trim().toLowerCase();
  const map: Record<string, string> = {
    '#0f766e': 'bg-[#0F766E]',
    '#0d9488': 'bg-[#0D9488]',
    '#14b8a6': 'bg-[#14B8A6]',
    '#1d4ed8': 'bg-[#1D4ED8]',
    '#2563eb': 'bg-[#2563EB]',
    '#3b82f6': 'bg-[#3B82F6]',
    '#059669': 'bg-[#059669]',
    '#10b981': 'bg-[#10B981]',
    '#d97706': 'bg-[#D97706]',
    '#f59e0b': 'bg-[#F59E0B]',
    '#dc2626': 'bg-[#DC2626]',
    '#ef4444': 'bg-[#EF4444]',
    '#7c3aed': 'bg-[#7C3AED]',
    '#6366f1': 'bg-[#6366F1]',
    '#334155': 'bg-[#334155]',
    '#111827': 'bg-[#111827]',
  };
  return map[normalized] ?? 'bg-[#0F766E]';
}

function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatAxisRupiah(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '0';
  if (value >= 1_000_000) {
    const jt = value / 1_000_000;
    return `${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1)}jt`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}rb`;
  }
  return String(Math.round(value));
}

function formatShortDayLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function formatShortMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'short',
    year: 'numeric',
  });
}

function getLocalMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function parseDateKeyLocal(dateKey: string, endOfDay: boolean): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return null;
  const [y, m, d] = dateKey.split('-').map(Number);
  const parsed = endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999)
    : new Date(y, m - 1, d, 0, 0, 0, 0);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Returns the effective sale date for filtering & chart grouping.
 * In Sekop POS, backdated transactions store the actual chosen sale date in `createdAt`
 * (while `recordedAt` stores when the manual entry was typed in), matching ReportView & OrdersView.
 * Also supports an explicit `effectiveDate` field if present on future/external documents.
 */
function getTransactionEffectiveDate(trx: Transaction): Date | null {
  const explicit = (trx as Transaction & { effectiveDate?: string | null }).effectiveDate;
  if (typeof explicit === 'string' && explicit.trim()) {
    const parsedExplicit = new Date(explicit);
    if (!Number.isNaN(parsedExplicit.getTime())) return parsedExplicit;
  }
  const parsedCreated = new Date(trx.createdAt);
  if (!Number.isNaN(parsedCreated.getTime())) return parsedCreated;
  if (trx.recordedAt) {
    const parsedRecorded = new Date(trx.recordedAt);
    if (!Number.isNaN(parsedRecorded.getTime())) return parsedRecorded;
  }
  return null;
}

interface PeriodBounds {
  isAll: boolean;
  start: Date | null;
  end: Date | null;
  prevStart: Date | null;
  prevEnd: Date | null;
  startKey: string | null;
  endKey: string | null;
  label: string;
  comparisonLabel: string;
}

function getPeriodBounds(
  period: DashboardPeriod,
  now: Date,
  customStart: string,
  customEnd: string
): PeriodBounds {
  if (period === 'all') {
    return {
      isAll: true,
      start: null,
      end: null,
      prevStart: null,
      prevEnd: null,
      startKey: null,
      endKey: null,
      label: 'Semua Transaksi',
      comparisonLabel: 'seluruh riwayat',
    };
  }

  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === 'custom_range') {
    const rawStart = parseDateKeyLocal(customStart, false) ?? todayStart;
    const rawEnd = parseDateKeyLocal(customEnd, true) ?? end;
    const [startDate, endDate] =
      rawStart.getTime() <= rawEnd.getTime()
        ? [rawStart, rawEnd]
        : [
            new Date(rawEnd.getFullYear(), rawEnd.getMonth(), rawEnd.getDate(), 0, 0, 0, 0),
            new Date(rawStart.getFullYear(), rawStart.getMonth(), rawStart.getDate(), 23, 59, 59, 999),
          ];

    const startKey = getLocalDateKey(startDate);
    const endKey = getLocalDateKey(endDate);
    const spanMs = endDate.getTime() - startDate.getTime() + 1;
    const prevEnd = new Date(startDate.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs + 1);

    const sameYear = startDate.getFullYear() === endDate.getFullYear();
    const startLabel = startDate.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
    const endLabel = endDate.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    return {
      isAll: false,
      start: startDate,
      end: endDate,
      prevStart,
      prevEnd,
      startKey,
      endKey,
      label: startKey === endKey ? endLabel : `${startLabel} – ${endLabel}`,
      comparisonLabel: 'vs periode sebelumnya',
    };
  }

  if (period === 'today') {
    const prevStart = new Date(todayStart);
    prevStart.setDate(prevStart.getDate() - 1);
    const prevEnd = new Date(prevStart);
    prevEnd.setHours(23, 59, 59, 999);
    return {
      isAll: false,
      start: todayStart,
      end,
      prevStart,
      prevEnd,
      startKey: getLocalDateKey(todayStart),
      endKey: getLocalDateKey(end),
      label: 'Hari Ini',
      comparisonLabel: 'vs kemarin',
    };
  }

  if (period === '7d') {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - 6);
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getFullYear(), prevEnd.getMonth(), prevEnd.getDate() - 6, 0, 0, 0, 0);
    return {
      isAll: false,
      start,
      end,
      prevStart,
      prevEnd,
      startKey: getLocalDateKey(start),
      endKey: getLocalDateKey(end),
      label: '7 Hari Terakhir',
      comparisonLabel: 'vs 7 hari sebelumnya',
    };
  }

  if (period === '30d') {
    const start = new Date(todayStart);
    start.setDate(start.getDate() - 29);
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getFullYear(), prevEnd.getMonth(), prevEnd.getDate() - 29, 0, 0, 0, 0);
    return {
      isAll: false,
      start,
      end,
      prevStart,
      prevEnd,
      startKey: getLocalDateKey(start),
      endKey: getLocalDateKey(end),
      label: '30 Hari Terakhir',
      comparisonLabel: 'vs 30 hari sebelumnya',
    };
  }

  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
  const prevEnd = new Date(start.getTime() - 1);
  return {
    isAll: false,
    start,
    end,
    prevStart,
    prevEnd,
    startKey: getLocalDateKey(start),
    endKey: getLocalDateKey(end),
    label: 'Bulan Ini',
    comparisonLabel: 'vs bulan lalu',
  };
}

export function OwnerDashboardView({
  userProfile,
  transactions,
  menuItems,
  wallets,
  walletTransactions,
  employees,
  employeeAttendance,
  attendanceSubmissions,
  onNavigate,
  onReprintTransaction,
  onUpdateTransaction,
  ownerNotes,
  onCreateOwnerNote,
  onUpdateOwnerNote,
  onDeleteOwnerNote,
  approvalRequests,
  onApproveDeleteRequest,
  onRejectDeleteRequest,
  onApproveEditRequest,
  onRejectEditRequest,
  withdrawRequests,
  onApproveWithdrawRequest,
  onRejectWithdrawRequest,
}: OwnerDashboardViewProps) {
  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getLocalDateKey(now), [now]);
  const defaultRangeStart = useMemo(() => {
    const d = new Date(now);
    d.setDate(d.getDate() - 29);
    return getLocalDateKey(d);
  }, [now]);

  const [period, setPeriod] = useState<DashboardPeriod>('all');
  const [customStart, setCustomStart] = useState<string>(defaultRangeStart);
  const [customEnd, setCustomEnd] = useState<string>(todayKey);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);

  const isOwner = Boolean(userProfile && userProfile.isActive && userProfile.role === 'owner');
  const bounds = useMemo(
    () => getPeriodBounds(period, now, customStart, customEnd),
    [period, now, customStart, customEnd]
  );

  const {
    periodTransactions,
    previousTransactions,
    todayTransactions,
    totalSales,
    prevSales,
    salesDeltaPct,
    avgTicket,
    cashSales,
    nonCashSales,
  } = useMemo(() => {
    const curr: Transaction[] = [];
    const prev: Transaction[] = [];
    const today: Transaction[] = [];
    let cash = 0;
    let nonCash = 0;

    for (const trx of transactions) {
      const dt = getTransactionEffectiveDate(trx);
      if (!dt) continue;

      if (isSameDay(dt, now)) {
        today.push(trx);
      }

      if (bounds.isAll) {
        curr.push(trx);
        if (trx.paymentMethod === 'cash') {
          cash += trx.total;
        } else {
          nonCash += trx.total;
        }
      } else if (bounds.start && bounds.end && dt >= bounds.start && dt <= bounds.end) {
        curr.push(trx);
        if (trx.paymentMethod === 'cash') {
          cash += trx.total;
        } else {
          nonCash += trx.total;
        }
      } else if (
        bounds.prevStart &&
        bounds.prevEnd &&
        dt >= bounds.prevStart &&
        dt <= bounds.prevEnd
      ) {
        prev.push(trx);
      }
    }

    today.sort((a, b) => {
      const ta = getTransactionEffectiveDate(a)?.getTime() ?? 0;
      const tb = getTransactionEffectiveDate(b)?.getTime() ?? 0;
      return tb - ta;
    });

    const currSum = curr.reduce((sum, t) => sum + (Number(t.total) || 0), 0);
    const prevSum = prev.reduce((sum, t) => sum + (Number(t.total) || 0), 0);
    const delta = bounds.isAll
      ? null
      : prevSum > 0
        ? ((currSum - prevSum) / prevSum) * 100
        : currSum > 0
          ? 100
          : null;

    return {
      periodTransactions: curr,
      previousTransactions: prev,
      todayTransactions: today,
      totalSales: currSum,
      prevSales: prevSum,
      salesDeltaPct: delta,
      avgTicket: curr.length > 0 ? Math.round(currSum / curr.length) : 0,
      cashSales: cash,
      nonCashSales: nonCash,
    };
  }, [transactions, bounds, now]);

  // Wallet summary & latest mutations
  const { walletSummaries, totalWalletBalance, recentMutations } = useMemo(() => {
    const incomeByWallet = new Map<string, number>();
    const expenseByWallet = new Map<string, number>();

    for (const mut of walletTransactions) {
      if (mut.type === 'income' || mut.type === 'transfer_in') {
        incomeByWallet.set(mut.walletId, (incomeByWallet.get(mut.walletId) ?? 0) + (mut.amount || 0));
      } else {
        expenseByWallet.set(mut.walletId, (expenseByWallet.get(mut.walletId) ?? 0) + (mut.amount || 0));
      }
    }

    const summaries = wallets.map((w) => {
      const income = incomeByWallet.get(w.id) ?? 0;
      const expense = expenseByWallet.get(w.id) ?? 0;
      return {
        ...w,
        income,
        expense,
        endingBalance: (w.initialBalance || 0) + income - expense,
      };
    });

    const total = summaries.reduce((sum, w) => sum + w.endingBalance, 0);
    const latest = [...walletTransactions]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 6);

    return {
      walletSummaries: summaries,
      totalWalletBalance: total,
      recentMutations: latest,
    };
  }, [wallets, walletTransactions]);

  const walletNameMap = useMemo(() => {
    const map = new Map<string, WalletItem>();
    for (const w of wallets) map.set(w.id, w);
    return map;
  }, [wallets]);

  // Attendance & approved wage summary in selected period
  const {
    periodWageTotal,
    periodWageBase,
    periodMealTotal,
    periodIncentiveTotal,
    periodAttendanceCount,
    pendingSubmissions,
    wageByEmployee,
  } = useMemo(() => {
    let base = 0;
    let meal = 0;
    let incentive = 0;
    let total = 0;
    let count = 0;
    const byEmp = new Map<string, { name: string; days: number; total: number }>();

    for (const rec of employeeAttendance) {
      if (!rec.date) continue;
      if (
        !bounds.isAll &&
        bounds.startKey &&
        bounds.endKey &&
        (rec.date < bounds.startKey || rec.date > bounds.endKey)
      ) {
        continue;
      }
      count += 1;
      base += rec.dailyWage || 0;
      meal += rec.mealAllowance || 0;
      incentive += rec.incentive || 0;
      const rowTotal = rec.total || (rec.dailyWage || 0) + (rec.mealAllowance || 0) + (rec.incentive || 0);
      total += rowTotal;

      const key = rec.employeeId || rec.employeeName || 'unknown';
      const existing = byEmp.get(key) ?? { name: rec.employeeName || 'Karyawan', days: 0, total: 0 };
      if (rec.status === 'hadir') existing.days += 1;
      existing.total += rowTotal;
      byEmp.set(key, existing);
    }

    const pending = attendanceSubmissions
      .filter((s) => s.status === 'pending')
      .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));

    return {
      periodWageTotal: total,
      periodWageBase: base,
      periodMealTotal: meal,
      periodIncentiveTotal: incentive,
      periodAttendanceCount: count,
      pendingSubmissions: pending,
      wageByEmployee: Array.from(byEmp.values()).sort((a, b) => b.total - a.total),
    };
  }, [employeeAttendance, attendanceSubmissions, bounds.isAll, bounds.startKey, bounds.endKey]);

  // Sales trend chart data (hourly for today, daily for short ranges, monthly for long spans)
  const { trendData, trendGroupedMonthly } = useMemo(() => {
    if (period === 'today') {
      const buckets = new Map<number, { cash: number; nonCash: number; total: number }>();
      let minHour = 8;
      let maxHour = Math.max(now.getHours(), 18);

      for (const trx of periodTransactions) {
        const dt = getTransactionEffectiveDate(trx);
        if (!dt) continue;
        const h = dt.getHours();
        if (h < minHour) minHour = h;
        if (h > maxHour) maxHour = h;
        const entry = buckets.get(h) ?? { cash: 0, nonCash: 0, total: 0 };
        if (trx.paymentMethod === 'cash') {
          entry.cash += trx.total;
        } else {
          entry.nonCash += trx.total;
        }
        entry.total += trx.total;
        buckets.set(h, entry);
      }

      const rows: { label: string; cash: number; nonCash: number; total: number }[] = [];
      for (let h = minHour; h <= maxHour; h += 1) {
        const b = buckets.get(h) ?? { cash: 0, nonCash: 0, total: 0 };
        rows.push({
          label: `${String(h).padStart(2, '0')}:00`,
          cash: b.cash,
          nonCash: b.nonCash,
          total: b.total,
        });
      }
      return { trendData: rows, trendGroupedMonthly: false };
    }

    let rangeStart = bounds.start;
    let rangeEnd = bounds.end;

    if (bounds.isAll) {
      let minMs = Infinity;
      let maxMs = -Infinity;
      for (const trx of periodTransactions) {
        const dt = getTransactionEffectiveDate(trx);
        if (!dt) continue;
        const ms = dt.getTime();
        if (ms < minMs) minMs = ms;
        if (ms > maxMs) maxMs = ms;
      }
      if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) {
        return { trendData: [], trendGroupedMonthly: false };
      }
      rangeStart = new Date(minMs);
      rangeEnd = new Date(maxMs);
    }

    if (!rangeStart || !rangeEnd) {
      return { trendData: [], trendGroupedMonthly: false };
    }

    const startDay = new Date(
      rangeStart.getFullYear(),
      rangeStart.getMonth(),
      rangeStart.getDate()
    );
    const endDay = new Date(
      rangeEnd.getFullYear(),
      rangeEnd.getMonth(),
      rangeEnd.getDate()
    );
    const spanDays = Math.round((endDay.getTime() - startDay.getTime()) / 86_400_000) + 1;
    const groupByMonth = spanDays > 62;

    const buckets = new Map<string, { cash: number; nonCash: number; total: number }>();

    if (groupByMonth) {
      const cursor = new Date(startDay.getFullYear(), startDay.getMonth(), 1);
      const lastMonth = new Date(endDay.getFullYear(), endDay.getMonth(), 1);
      while (cursor <= lastMonth) {
        buckets.set(getLocalMonthKey(cursor), { cash: 0, nonCash: 0, total: 0 });
        cursor.setMonth(cursor.getMonth() + 1);
      }
    } else {
      const cursor = new Date(startDay);
      while (cursor <= endDay) {
        buckets.set(getLocalDateKey(cursor), { cash: 0, nonCash: 0, total: 0 });
        cursor.setDate(cursor.getDate() + 1);
      }
    }

    for (const trx of periodTransactions) {
      const dt = getTransactionEffectiveDate(trx);
      if (!dt) continue;
      const key = groupByMonth ? getLocalMonthKey(dt) : getLocalDateKey(dt);
      const entry = buckets.get(key) ?? { cash: 0, nonCash: 0, total: 0 };
      if (trx.paymentMethod === 'cash') {
        entry.cash += trx.total;
      } else {
        entry.nonCash += trx.total;
      }
      entry.total += trx.total;
      buckets.set(key, entry);
    }

    const rows = Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => ({
        label: groupByMonth ? formatShortMonthLabel(key) : formatShortDayLabel(key),
        cash: val.cash,
        nonCash: val.nonCash,
        total: val.total,
      }));

    return { trendData: rows, trendGroupedMonthly: groupByMonth };
  }, [period, periodTransactions, bounds.isAll, bounds.start, bounds.end, now]);

  // Top 5 best-selling menu items
  const topMenus = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const trx of periodTransactions) {
      for (const item of trx.items) {
        const key = (item.name || item.menuId || 'Menu').trim();
        const existing = map.get(key) ?? { name: key, qty: 0, revenue: 0 };
        existing.qty += Number(item.qty) || 0;
        existing.revenue += Number(item.subtotal) || (Number(item.price) || 0) * (Number(item.qty) || 0);
        map.set(key, existing);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5)
      .map((item) => ({
        ...item,
        shortName: item.name.length > 20 ? `${item.name.slice(0, 19)}…` : item.name,
      }));
  }, [periodTransactions]);

  // Cashier contribution chart data
  const cashierStats = useMemo(() => {
    const map = new Map<string, { name: string; revenue: number; count: number }>();
    for (const trx of periodTransactions) {
      const label = trx.cashierName?.trim() || 'Belum tercatat';
      const existing = map.get(label) ?? { name: label, revenue: 0, count: 0 };
      existing.revenue += Number(trx.total) || 0;
      existing.count += 1;
      map.set(label, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue || b.count - a.count)
      .slice(0, 6);
  }, [periodTransactions]);

  if (!isOwner) {
    return <OwnerAccessDenied featureName="Dashboard Owner" userProfile={userProfile} />;
  }

  const hasTrendSales = periodTransactions.length > 0;
  const activeEmployeesCount = employees.filter((e) => e.isActive).length;
  const greetingName = userProfile?.name?.trim() || 'Owner';

  return (
    <div className="no-print mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-5 pb-24 sm:px-6 sm:py-6 md:pb-10 print:hidden">
      {/* Header Greeting, Filter & Quick Actions */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-[26px]">
                Halo, {greetingName}
              </h1>
              <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                <ShieldCheck className="h-3 w-3" />
                Owner
              </span>
            </div>
            <p className="mt-1 text-xs font-medium text-[#6B7280] sm:text-sm">
              {formatFullDateId(todayKey)} · Ringkasan performa Sekop Purwakarta ({bounds.label})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('kasir')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Kasir</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <UtensilsCrossed className="h-3.5 w-3.5 text-[#4B5563]" />
              <span>Kelola Menu</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <BarChart3 className="h-3.5 w-3.5 text-[#4B5563]" />
              <span>Laporan</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('karyawan')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <Users className="h-3.5 w-3.5 text-[#4B5563]" />
              <span>Karyawan</span>
              {pendingSubmissions.length > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#FEF3C7] px-1.5 text-[10px] font-bold text-[#B45309] tabular-nums">
                  {pendingSubmissions.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Period Filter */}
        <div className="space-y-3 border-t border-[#F3F4F6] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1"
              role="group"
              aria-label="Filter rentang waktu Dashboard Owner"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = period === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriod(opt.id)}
                    aria-pressed={active}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                    }`}
                  >
                    {opt.id === 'custom_range' && <Calendar className="h-3.5 w-3.5" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#6B7280] tabular-nums">
              <span>
                Cash: <strong className="font-semibold text-[#111827]">{formatRupiahCompact(cashSales)}</strong>
              </span>
              <span>
                QRIS / Transfer:{' '}
                <strong className="font-semibold text-[#111827]">{formatRupiahCompact(nonCashSales)}</strong>
              </span>
            </div>
          </div>

          {period === 'custom_range' && (
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                  Dari Tanggal
                </span>
                <input
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                  Sampai Tanggal
                </span>
                <input
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="min-h-[38px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </label>
              <span className="pb-2 text-[11px] font-medium text-[#6B7280]">
                Menampilkan: <strong className="text-[#111827]">{bounds.label}</strong>
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Pusat Notifikasi & Persetujuan Pending (Tarik Saldo, Edit/Hapus Struk & Absen Selfie) */}
      <OwnerApprovalCenter
        userProfile={userProfile}
        attendanceSubmissions={attendanceSubmissions}
        approvalRequests={approvalRequests}
        withdrawRequests={withdrawRequests}
        onNavigate={onNavigate}
        onApproveDeleteRequest={onApproveDeleteRequest}
        onRejectDeleteRequest={onRejectDeleteRequest}
        onApproveEditRequest={onApproveEditRequest}
        onRejectEditRequest={onRejectEditRequest}
        onApproveWithdrawRequest={onApproveWithdrawRequest}
        onRejectWithdrawRequest={onRejectWithdrawRequest}
      />

      {/* 4 Main KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Saldo Dompet */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280]">Saldo Dompet / Kas</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
              <Wallet className="h-4.5 w-4.5" />
            </span>
          </div>
          <p
            className={`mt-3 font-display text-2xl font-bold tracking-tight tabular-nums ${
              totalWalletBalance < 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
            }`}
          >
            {formatRupiah(totalWalletBalance)}
          </p>
          <p className="mt-2 text-xs text-[#6B7280]">
            {wallets.length} dompet aktif ·{' '}
            <button
              type="button"
              onClick={() => onNavigate('dompet')}
              className="font-semibold text-[#0F766E] hover:underline"
            >
              Kelola saldo
            </button>
          </p>
        </div>

        {/* KPI 2: Total Penjualan */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280]">Total Penjualan</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
            {formatRupiah(totalSales)}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {bounds.isAll ? (
              <span className="text-[#6B7280]">Akumulasi seluruh riwayat transaksi</span>
            ) : salesDeltaPct === null ? (
              <span className="text-[#6B7280]">Belum ada pembanding {bounds.comparisonLabel}</span>
            ) : (
              <>
                <span
                  className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-semibold tabular-nums ${
                    salesDeltaPct >= 0
                      ? 'bg-[#ECFDF5] text-[#047857]'
                      : 'bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {salesDeltaPct >= 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {salesDeltaPct >= 0 ? '+' : ''}
                  {salesDeltaPct.toFixed(1)}%
                </span>
                <span className="text-[#6B7280]">
                  {bounds.comparisonLabel} ({formatRupiahCompact(prevSales)})
                </span>
              </>
            )}
          </div>
        </div>

        {/* KPI 3: Transaksi & Rata-rata Struk */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280]">Transaksi & Rata-rata</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
              <Receipt className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
            {periodTransactions.length}{' '}
            <span className="font-sans text-sm font-semibold text-[#6B7280]">struk</span>
          </p>
          <p className="mt-2 text-xs text-[#6B7280] tabular-nums">
            Rata-rata <strong className="font-semibold text-[#111827]">{formatRupiah(avgTicket)}</strong>
            {bounds.isAll
              ? ' · termasuk seluruh riwayat'
              : previousTransactions.length > 0
                ? ` · sebelumnya ${previousTransactions.length} struk`
                : ''}
          </p>
        </div>

        {/* KPI 4: Rekap Upah Karyawan */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280]">Rekap Upah Karyawan</span>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#B45309]">
              <Users className="h-4.5 w-4.5" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
            {formatRupiah(periodWageTotal)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 text-xs">
            <span className="text-[#6B7280] tabular-nums">
              {periodAttendanceCount} absen disetujui · {bounds.label}
            </span>
            {pendingSubmissions.length > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('karyawan')}
                className="animate-sekop-pulse inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E] transition-all duration-150 hover:bg-[#FDE68A] active:scale-[0.98]"
              >
                <Clock className="h-3 w-3" />
                {pendingSubmissions.length} pending
              </button>
            ) : (
              <span className="text-[#059669] font-medium">Semua terkonfirmasi</span>
            )}
          </div>
        </div>
      </section>

      {/* Owner-only Private Dashboard Notes (isolated ownerNotes collection) */}
      <OwnerNotesSection
        ownerNotes={ownerNotes}
        userProfile={userProfile}
        onCreateNote={onCreateOwnerNote}
        onUpdateNote={onUpdateOwnerNote}
        onDeleteNote={onDeleteOwnerNote}
      />

      {/* Sales Trend Area Chart */}
      <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
              Tren Penjualan
            </h2>
            <p className="text-xs text-[#6B7280]">
              Perbandingan omzet Cash dan QRIS/Transfer ({bounds.label}
              {trendGroupedMonthly ? ' · per bulan' : ''})
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-[#4B5563]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0F766E]" />
              Cash
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#2563EB]" />
              QRIS / Transfer
            </span>
          </div>
        </div>

        <div className="mt-5 h-[280px] w-full">
          {!hasTrendSales ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 text-center">
              <BarChart3 className="h-8 w-8 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#374151]">
                Belum ada transaksi di periode ini
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Pilih rentang waktu lain atau catat penjualan baru melalui menu Kasir.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="sekopCashGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="sekopNonCashGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E5E7EB' }}
                  minTickGap={16}
                />
                <YAxis
                  tickFormatter={formatAxisRupiah}
                  tick={{ fontSize: 11, fill: '#6B7280' }}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #E5E7EB',
                    boxShadow: '0 8px 24px -8px rgba(15,23,42,0.16)',
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    formatRupiah(Number(value) || 0),
                    name === 'cash' ? 'Cash' : 'QRIS / Transfer',
                  ]}
                  labelStyle={{ fontWeight: 700, color: '#111827', marginBottom: 4 }}
                />
                <Area
                  type="monotone"
                  dataKey="cash"
                  stroke="#0F766E"
                  strokeWidth={2.25}
                  fill="url(#sekopCashGrad)"
                  activeDot={{ r: 5 }}
                />
                <Area
                  type="monotone"
                  dataKey="nonCash"
                  stroke="#2563EB"
                  strokeWidth={2.25}
                  fill="url(#sekopNonCashGrad)"
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Top 5 Menu & Cashier Performance */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Top 5 Menu Terlaris */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
                Top 5 Menu Terlaris
              </h2>
              <p className="text-xs text-[#6B7280]">Berdasarkan porsi terjual ({bounds.label})</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('laporan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Detail
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 h-[250px] w-full">
            {topMenus.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 text-center">
                <UtensilsCrossed className="h-7 w-7 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#374151]">Belum ada data menu terjual</p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Menu terlaris akan tampil otomatis saat ada transaksi.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={topMenus}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={126}
                    tick={{ fontSize: 11, fill: '#374151' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #E5E7EB',
                      boxShadow: '0 8px 24px -8px rgba(15,23,42,0.16)',
                      fontSize: 12,
                    }}
                    formatter={(value: unknown, _name: unknown, item: { payload?: { revenue?: number; name?: string } }) => [
                      `${Number(value) || 0} porsi · ${formatRupiah(item?.payload?.revenue ?? 0)}`,
                      item?.payload?.name ?? 'Menu',
                    ]}
                  />
                  <Bar dataKey="qty" radius={[0, 8, 8, 0]} maxBarSize={28}>
                    {topMenus.map((entry, idx) => (
                      <Cell key={entry.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Kontribusi Kasir & Performa Karyawan */}
        <div className="flex flex-col rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
                Kontribusi Kasir & Kehadiran
              </h2>
              <p className="text-xs text-[#6B7280]">
                Omzet per kasir dan ringkasan upah disetujui ({bounds.label})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('karyawan')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Karyawan
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 h-[210px] w-full">
            {cashierStats.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 text-center">
                <Users className="h-7 w-7 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#374151]">
                  Belum ada kontribusi kasir
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Transaksi baru otomatis mencatat nama kasir yang melayani.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cashierStats} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: '#4B5563' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                  />
                  <YAxis
                    tickFormatter={formatAxisRupiah}
                    tick={{ fontSize: 11, fill: '#6B7280' }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid #E5E7EB',
                      boxShadow: '0 8px 24px -8px rgba(15,23,42,0.16)',
                      fontSize: 12,
                    }}
                    formatter={(value: unknown, _name: unknown, item: { payload?: { count?: number } }) => [
                      `${formatRupiah(Number(value) || 0)} (${item?.payload?.count ?? 0} struk)`,
                      'Omzet Kasir',
                    ]}
                  />
                  <Bar dataKey="revenue" fill="#0F766E" radius={[8, 8, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Wage & Attendance Compact Breakdown */}
          <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#F3F4F6] bg-[#F9FAFB] p-3 text-xs">
            <div>
              <span className="block text-[11px] text-[#6B7280]">Upah Pokok</span>
              <strong className="mt-0.5 block font-semibold text-[#111827] tabular-nums">
                {formatRupiahCompact(periodWageBase)}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-[#6B7280]">Uang Makan</span>
              <strong className="mt-0.5 block font-semibold text-[#111827] tabular-nums">
                {formatRupiahCompact(periodMealTotal)}
              </strong>
            </div>
            <div>
              <span className="block text-[11px] text-[#6B7280]">Insentif</span>
              <strong className="mt-0.5 block font-semibold text-[#111827] tabular-nums">
                {formatRupiahCompact(periodIncentiveTotal)}
              </strong>
            </div>
          </div>

          {wageByEmployee.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {wageByEmployee.slice(0, 4).map((emp) => (
                <span
                  key={emp.name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] text-[#374151] tabular-nums"
                >
                  <strong className="font-semibold text-[#111827]">{emp.name}</strong>
                  <span className="text-[#6B7280]">
                    {emp.days}h · {formatRupiahCompact(emp.total)}
                  </span>
                </span>
              ))}
            </div>
          )}
          {wageByEmployee.length === 0 && activeEmployeesCount > 0 && (
            <p className="mt-3 text-[11px] text-[#6B7280]">
              {activeEmployeesCount} karyawan aktif terdaftar · belum ada rekap upah disetujui ({bounds.label}).
            </p>
          )}
        </div>
      </section>

      {/* Bottom Grid: Wallet Summary + Today's Transactions & Pending Attendance */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Wallet Balances & Recent Mutations */}
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6 xl:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
                Dompet & Mutasi Terbaru
              </h2>
              <p className="text-xs text-[#6B7280]">Saldo saat ini per akun dompet</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('dompet')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Semua
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {walletSummaries.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] p-5 text-center">
              <Wallet className="mx-auto h-7 w-7 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#374151]">Belum ada dompet</p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Tambahkan dompet kas atau rekening melalui menu Dompet.
              </p>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {walletSummaries.map((w) => (
                <div
                  key={w.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5"
                >
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${getWalletDotClass(w.color)}`} />
                    <span className="truncate text-xs font-semibold text-[#374151]">{w.name}</span>
                  </div>
                  <p
                    className={`mt-1.5 font-display text-lg font-bold tracking-tight tabular-nums ${
                      w.endingBalance < 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
                    }`}
                  >
                    {formatRupiah(w.endingBalance)}
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#6B7280]">
              Mutasi Terakhir
            </h3>
            {recentMutations.length === 0 ? (
              <p className="mt-2 text-xs text-[#6B7280]">Belum ada mutasi kas masuk/keluar.</p>
            ) : (
              <div className="mt-2 divide-y divide-[#F3F4F6]">
                {recentMutations.map((mut) => {
                  const isTransfer =
                    mut.type === 'transfer_in' || mut.type === 'transfer_out';
                  const isInflow =
                    mut.type === 'income' || mut.type === 'transfer_in';
                  const walletName = walletNameMap.get(mut.walletId)?.name || 'Dompet';
                  const counterpartName =
                    mut.counterpartWalletName ||
                    (mut.counterpartWalletId
                      ? walletNameMap.get(mut.counterpartWalletId)?.name || 'Dompet Lain'
                      : 'Dompet Lain');
                  return (
                    <div key={mut.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            mut.type === 'transfer_in'
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : mut.type === 'transfer_out'
                                ? 'bg-[#FFFBEB] text-[#B45309]'
                                : isInflow
                                  ? 'bg-[#ECFDF5] text-[#059669]'
                                  : 'bg-[#FEF2F2] text-[#DC2626]'
                          }`}
                        >
                          {isTransfer ? (
                            <ArrowLeftRight className="h-4 w-4" />
                          ) : isInflow ? (
                            <ArrowDownLeft className="h-4 w-4" />
                          ) : (
                            <ArrowUpRight className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#111827]">
                            {mut.type === 'transfer_in'
                              ? `Transfer dari ${counterpartName}`
                              : mut.type === 'transfer_out'
                                ? `Transfer ke ${counterpartName}`
                                : mut.type === 'income'
                                  ? mut.incomeSource || 'Pemasukan'
                                  : mut.expenseCategory || 'Pengeluaran'}
                          </p>
                          <p className="truncate text-[11px] text-[#6B7280]">
                            {walletName} · {formatDateOnly(mut.date || mut.createdAt)}
                            {mut.note ? ` · ${mut.note}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold tabular-nums ${
                          isInflow ? 'text-[#059669]' : 'text-[#DC2626]'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatRupiahCompact(mut.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Today's Transactions & Pending Selfie Confirmations */}
        <div className="flex flex-col gap-5 xl:col-span-7">
          {/* Pending Attendance Card */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    pendingSubmissions.length > 0
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-[#ECFDF5] text-[#059669]'
                  }`}
                >
                  <Camera className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-[#111827]">
                    Konfirmasi Absen Selfie
                  </h2>
                  <p className="text-xs text-[#6B7280]">
                    {pendingSubmissions.length > 0
                      ? `${pendingSubmissions.length} pengajuan menunggu persetujuan Owner.`
                      : 'Tidak ada pengajuan absen pending saat ini.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('karyawan')}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
              >
                <span>{pendingSubmissions.length > 0 ? 'Tinjau Sekarang' : 'Buka Absensi'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {pendingSubmissions.length > 0 && (
              <div className="mt-3.5 flex flex-wrap gap-2">
                {pendingSubmissions.slice(0, 4).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onNavigate('karyawan')}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-1.5 text-left text-xs transition-colors hover:bg-[#FEF3C7]"
                  >
                    <span className="font-semibold text-[#92400E]">{sub.employeeName}</span>
                    <span className="text-[11px] text-[#B45309] tabular-nums">
                      {formatTimeOnly(sub.submittedAt)}
                    </span>
                    {sub.isLate && (
                      <span className="rounded bg-[#FEE2E2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                        Telat {sub.lateMinutes}m
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Today's Transactions Table */}
          <div className="flex-1 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
                  Transaksi Hari Ini
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Klik struk untuk cetak ulang atau edit (khusus Owner)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
              >
                Lihat Semua
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {todayTransactions.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-8 text-center">
                <Receipt className="mx-auto h-7 w-7 text-[#9CA3AF]" />
                <p className="mt-2 text-sm font-semibold text-[#374151]">
                  Belum ada transaksi hari ini
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Transaksi dari kasir akan langsung muncul di sini.
                </p>
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                      <th className="py-2.5 pr-3">Struk / Waktu</th>
                      <th className="py-2.5 pr-3">Customer / Kasir</th>
                      <th className="py-2.5 pr-3">Metode</th>
                      <th className="py-2.5 pr-3 text-right">Total</th>
                      <th className="py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {todayTransactions.slice(0, 8).map((trx) => (
                      <tr
                        key={trx.id}
                        className="transition-colors hover:bg-[#F9FAFB]"
                      >
                        <td className="py-2.5 pr-3">
                          <button
                            type="button"
                            onClick={() => onReprintTransaction(trx)}
                            className="text-left focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                          >
                            <span className="block font-mono text-[11px] font-semibold text-[#0F766E]">
                              {trx.receiptNo}
                            </span>
                            <span className="text-[11px] text-[#6B7280] tabular-nums">
                              {formatTimeOnly(
                                getTransactionEffectiveDate(trx)?.toISOString() ?? trx.createdAt
                              )}
                              {trx.isBackdated && (
                                <span className="ml-1.5 rounded border border-[#FCD34D] bg-[#FFFBEB] px-1 py-0.2 text-[9px] font-bold text-[#92400E]">
                                  Backdate
                                </span>
                              )}
                            </span>
                          </button>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="block font-semibold text-[#111827]">
                            {trx.customerName || 'Umum'}
                          </span>
                          <span className="text-[11px] text-[#6B7280]">
                            Kasir: {trx.cashierName?.trim() || 'Belum tercatat'}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              trx.paymentMethod === 'cash'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : trx.paymentMethod === 'qris'
                                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                  : 'bg-[#F5F3FF] text-[#6D28D9]'
                            }`}
                          >
                            {formatPaymentMethodLabel(trx.paymentMethod)}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-bold text-[#111827] tabular-nums">
                          {formatRupiahCompact(trx.total)}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onReprintTransaction(trx)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2 text-[11px] font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                              title="Lihat / cetak ulang struk"
                            >
                              Struk
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTransaction(trx)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-2 text-[11px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]"
                              title="Edit transaksi (Owner)"
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {todayTransactions.length > 8 && (
                  <p className="mt-3 text-center text-[11px] text-[#6B7280]">
                    Menampilkan 8 dari {todayTransactions.length} transaksi hari ini.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Owner Edit Transaction Modal */}
      <EditTransactionModal
        transaction={editingTransaction}
        menuItems={menuItems}
        userProfile={userProfile}
        onSave={onUpdateTransaction}
        onClose={() => setEditingTransaction(null)}
      />
    </div>
  );
}
