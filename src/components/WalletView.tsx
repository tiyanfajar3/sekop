import { useMemo, useState, FormEvent, useEffect, useRef, ChangeEvent } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Wallet,
  Banknote,
  Landmark,
  Smartphone,
  PiggyBank,
  CreditCard,
  Plus,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Calculator,
  X,
  Check,
  AlertCircle,
  ImagePlus,
  Image as ImageIcon,
  Download,
  Loader2,
  RotateCcw,
  Search,
  Calendar,
} from 'lucide-react';
import {
  AttendanceSubmission,
  CashierWallet,
  CashierWalletMutation,
  EmployeeAttendance,
  EmployeeItem,
  UserProfile,
  WalletIconKey,
  WalletItem,
  WalletNote,
  WalletTransaction,
  WalletWithdrawRequest,
} from '../types';
import { WALLET_COLOR_PRESETS, WALLET_ICON_OPTIONS } from '../data/seed';
import {
  formatDateOnly,
  formatPlainNumber,
  formatRupiah,
  generateId,
  parseCurrencyDigits,
} from '../utils/format';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { MiniCalculator } from './MiniCalculator';
import { ConfirmDialog } from './ConfirmDialog';
import {
  compressImageFileToDataUrl,
  estimateDataUrlSizeBytes,
  formatKilobytes,
  isSafeImageDataUrl,
} from '../utils/image';
import { TablePagination } from './TablePagination';
import {
  CashierWalletMutationPayload,
  WalletNotePayload,
  WalletToCashierTransferPayload,
  WalletTransferPayload,
} from '../lib/firestoreService';
import { WalletNotesSection } from './WalletNotesSection';
import { OwnerCashierWalletsPanel } from './OwnerCashierWalletsPanel';

type MutationFormMode = 'income' | 'expense' | 'transfer';
type WalletSectionTab = 'business' | 'cashier';

interface WalletViewProps {
  wallets: WalletItem[];
  walletTransactions: WalletTransaction[];
  walletNotes: WalletNote[];
  expenseCategories: string[];
  userProfile: UserProfile | null;
  onAddWallet: (wallet: WalletItem) => void;
  onUpdateWallet: (wallet: WalletItem) => void;
  onDeleteWallet: (walletId: string) => void;
  onAddWalletTransaction: (trx: WalletTransaction) => void;
  onUpdateWalletTransaction: (trx: WalletTransaction) => void;
  onDeleteWalletTransaction: (trxId: string) => void;
  onTransferBetweenWallets: (payload: WalletTransferPayload) => Promise<void>;
  onTransferToCashierWallet: (payload: WalletToCashierTransferPayload) => Promise<void>;
  onAddExpenseCategory: (category: string) => void;
  onCreateWalletNote: (payload: WalletNotePayload) => Promise<void>;
  onUpdateWalletNote: (existing: WalletNote, payload: WalletNotePayload) => Promise<void>;
  onDeleteWalletNote: (noteId: string) => Promise<void>;
  cashierUsers: UserProfile[];
  cashierWallets: CashierWallet[];
  cashierWalletMutations: CashierWalletMutation[];
  withdrawRequests: WalletWithdrawRequest[];
  employees: EmployeeItem[];
  employeeAttendance: EmployeeAttendance[];
  attendanceSubmissions: AttendanceSubmission[];
  onRecordCashierWalletMutation: (payload: CashierWalletMutationPayload) => Promise<void>;
  onApproveWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
  onRejectWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
}

function getOffsetDateInput(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayDateInput(): string {
  return getOffsetDateInput(0);
}

type DateFilterMode = 'all' | 'today' | 'yesterday' | 'single' | 'range';

function renderWalletIcon(icon: WalletIconKey, className = 'h-5 w-5') {
  switch (icon) {
    case 'banknote':
      return <Banknote className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'piggybank':
      return <PiggyBank className={className} />;
    case 'creditcard':
      return <CreditCard className={className} />;
    case 'wallet':
    default:
      return <Wallet className={className} />;
  }
}

interface ComputedWalletStats {
  wallet: WalletItem;
  totalIn: number;
  totalOut: number;
  endingBalance: number;
  mutationCount: number;
}

export function WalletView({
  wallets,
  walletTransactions,
  walletNotes,
  expenseCategories,
  userProfile,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onAddWalletTransaction,
  onUpdateWalletTransaction,
  onDeleteWalletTransaction,
  onTransferBetweenWallets,
  onTransferToCashierWallet,
  onAddExpenseCategory,
  onCreateWalletNote,
  onUpdateWalletNote,
  onDeleteWalletNote,
  cashierUsers,
  cashierWallets,
  cashierWalletMutations,
  withdrawRequests,
  employees,
  employeeAttendance,
  attendanceSubmissions,
  onRecordCashierWalletMutation,
  onApproveWithdrawRequest,
  onRejectWithdrawRequest,
}: WalletViewProps) {
  const [activeSection, setActiveSection] = useState<WalletSectionTab>('business');
  // Active wallet filter ('all' or specific walletId)
  const [selectedWalletFilter, setSelectedWalletFilter] = useState<string>('all');
  // Search, date filter & pagination state for mutation table
  const [mutationSearch, setMutationSearch] = useState<string>('');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [filterDateSingle, setFilterDateSingle] = useState<string>('');
  const [filterDateFrom, setFilterDateFrom] = useState<string>('');
  const [filterDateTo, setFilterDateTo] = useState<string>('');
  const [mutationPage, setMutationPage] = useState<number>(1);
  const [mutationPageSize, setMutationPageSize] = useState<number>(10);

  // Add/Edit Wallet modal state
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [editingWallet, setEditingWallet] = useState<WalletItem | null>(null);
  const [walletName, setWalletName] = useState('');
  const [walletInitialRaw, setWalletInitialRaw] = useState('0');
  const [walletDesc, setWalletDesc] = useState('');
  const [walletColor, setWalletColor] = useState(WALLET_COLOR_PRESETS[0].hex);
  const [walletIcon, setWalletIcon] = useState<WalletIconKey>('wallet');
  const [walletFormError, setWalletFormError] = useState<string | null>(null);

  // Confirm delete dialogs
  const [deleteWalletTarget, setDeleteWalletTarget] = useState<WalletItem | null>(null);
  const [deleteTrxTarget, setDeleteTrxTarget] = useState<WalletTransaction | null>(null);

  // Mutation & Transfer modal/form state
  const [mutationModalOpen, setMutationModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<MutationFormMode>('expense');
  const [trxWalletId, setTrxWalletId] = useState<string>(() => wallets[0]?.id ?? '');
  const [transferFromWalletId, setTransferFromWalletId] = useState<string>(
    () => wallets[0]?.id ?? ''
  );
  const [transferToWalletId, setTransferToWalletId] = useState<string>(
    () => wallets[1]?.id ?? ''
  );
  const [transferTargetType, setTransferTargetType] = useState<'business' | 'cashier'>(
    'business'
  );
  const [transferCashierUid, setTransferCashierUid] = useState<string>('');
  const [transferSubmitting, setTransferSubmitting] = useState<boolean>(false);
  const [trxType, setTrxType] = useState<'income' | 'expense'>('expense');
  const [trxAmountRaw, setTrxAmountRaw] = useState<string>('');
  const [trxExpenseCategory, setTrxExpenseCategory] = useState<string>(
    () => expenseCategories[0] ?? 'Operasional'
  );
  const [trxIncomeSource, setTrxIncomeSource] = useState<string>('');
  const [trxDate, setTrxDate] = useState<string>(() => getTodayDateInput());
  const [trxNote, setTrxNote] = useState<string>('');
  const [trxProofUrl, setTrxProofUrl] = useState<string | null>(null);
  const [trxProofName, setTrxProofName] = useState<string>('');
  const [trxProofLoading, setTrxProofLoading] = useState<boolean>(false);
  const [trxProofError, setTrxProofError] = useState<string | null>(null);
  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const [proofPreviewTrx, setProofPreviewTrx] = useState<WalletTransaction | null>(null);
  const [trxError, setTrxError] = useState<string | null>(null);
  const [calcResetSignal, setCalcResetSignal] = useState<number>(0);
  const [showCalcMobile, setShowCalcMobile] = useState<boolean>(false);

  // Inline new expense category state
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryError, setNewCategoryError] = useState<string | null>(null);

  // Edit mutation modal state
  const [editingTrx, setEditingTrx] = useState<WalletTransaction | null>(null);
  const [editWalletId, setEditWalletId] = useState('');
  const [editType, setEditType] = useState<'income' | 'expense'>('expense');
  const [editDate, setEditDate] = useState('');
  const [editAmountRaw, setEditAmountRaw] = useState('');
  const [editExpenseCategory, setEditExpenseCategory] = useState('');
  const [editIncomeSource, setEditIncomeSource] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editProofUrl, setEditProofUrl] = useState<string | null>(null);
  const [editProofName, setEditProofName] = useState('');
  const [editProofLoading, setEditProofLoading] = useState(false);
  const [editProofError, setEditProofError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const editProofInputRef = useRef<HTMLInputElement | null>(null);

  // Close proof lightbox on Escape
  useEffect(() => {
    if (!proofPreviewTrx) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProofPreviewTrx(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [proofPreviewTrx]);

  // Close edit mutation modal on Escape (when lightbox is not open on top)
  useEffect(() => {
    if (!editingTrx || proofPreviewTrx) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingTrx(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingTrx, proofPreviewTrx]);

  // Close catat mutasi modal on Escape (when proof lightbox is not open & not submitting)
  useEffect(() => {
    if (!mutationModalOpen || proofPreviewTrx || transferSubmitting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMutationModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mutationModalOpen, proofPreviewTrx, transferSubmitting]);

  const openMutationModal = (mode: MutationFormMode) => {
    setFormMode(mode);
    if (mode === 'income' || mode === 'expense') {
      setTrxType(mode);
    }
    setTrxError(null);
    setAddingCategory(false);
    setNewCategoryError(null);
    setShowCalcMobile(false);
    setMutationModalOpen(true);
  };

  // Keep selected wallet filter & form walletIds valid when wallets change
  useEffect(() => {
    if (
      selectedWalletFilter !== 'all' &&
      !wallets.some((w) => w.id === selectedWalletFilter)
    ) {
      setSelectedWalletFilter('all');
    }
    if (wallets.length > 0 && !wallets.some((w) => w.id === trxWalletId)) {
      setTrxWalletId(wallets[0].id);
    } else if (wallets.length === 0 && trxWalletId !== '') {
      setTrxWalletId('');
    }

    if (wallets.length === 0) {
      if (transferFromWalletId !== '') setTransferFromWalletId('');
      if (transferToWalletId !== '') setTransferToWalletId('');
      return;
    }

    const nextFrom = wallets.some((w) => w.id === transferFromWalletId)
      ? transferFromWalletId
      : wallets[0].id;
    if (nextFrom !== transferFromWalletId) {
      setTransferFromWalletId(nextFrom);
    }

    const hasValidTo =
      wallets.some((w) => w.id === transferToWalletId) && transferToWalletId !== nextFrom;
    if (!hasValidTo) {
      const altWallet = wallets.find((w) => w.id !== nextFrom);
      const nextTo = altWallet ? altWallet.id : '';
      if (nextTo !== transferToWalletId) {
        setTransferToWalletId(nextTo);
      }
    }
  }, [wallets, selectedWalletFilter, trxWalletId, transferFromWalletId, transferToWalletId]);

  useEffect(() => {
    if (expenseCategories.length > 0 && !expenseCategories.includes(trxExpenseCategory)) {
      setTrxExpenseCategory(expenseCategories[0]);
    }
  }, [expenseCategories, trxExpenseCategory]);

  const activeCashierUsers = useMemo(
    () =>
      cashierUsers
        .filter((u) => u.isActive && u.role === 'kasir')
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [cashierUsers]
  );

  const cashierWalletBalanceMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const w of cashierWallets) {
      map.set(w.cashierUid, w.balance);
    }
    return map;
  }, [cashierWallets]);

  useEffect(() => {
    if (activeCashierUsers.length === 0) {
      if (transferCashierUid !== '') setTransferCashierUid('');
      return;
    }
    if (!activeCashierUsers.some((u) => u.uid === transferCashierUid)) {
      setTransferCashierUid(activeCashierUsers[0].uid);
    }
  }, [activeCashierUsers, transferCashierUid]);

  // Pre-compute running balance per transaction per wallet (oldest -> newest)
  const { walletStatsList, walletStatsMap, runningBalanceMap, totalsAll } = useMemo(() => {
    const statsMap = new Map<string, ComputedWalletStats>();
    const runningMap = new Map<string, number>();

    for (const w of wallets) {
      statsMap.set(w.id, {
        wallet: w,
        totalIn: 0,
        totalOut: 0,
        endingBalance: w.initialBalance,
        mutationCount: 0,
      });
    }

    // Sort chronologically (oldest first) for exact running balances
    const chronological = [...walletTransactions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

    let externalInAll = 0;
    let externalOutAll = 0;

    for (const trx of chronological) {
      const entry = statsMap.get(trx.walletId);
      if (!entry) continue;
      if (trx.type === 'income' || trx.type === 'transfer_in') {
        entry.totalIn += trx.amount;
        entry.endingBalance += trx.amount;
        if (trx.type === 'income') externalInAll += trx.amount;
      } else {
        entry.totalOut += trx.amount;
        entry.endingBalance -= trx.amount;
        if (trx.type === 'expense') externalOutAll += trx.amount;
      }
      entry.mutationCount += 1;
      runningMap.set(trx.id, entry.endingBalance);
    }

    const list = wallets.map((w) => statsMap.get(w.id)!);
    const totalInitial = list.reduce((acc, s) => acc + s.wallet.initialBalance, 0);
    // Transfer pairs cancel out (-X on source + X on target), so sum of ending balances stays 100% accurate
    const totalEnding = list.reduce((acc, s) => acc + s.endingBalance, 0);

    return {
      walletStatsList: list,
      walletStatsMap: statsMap,
      runningBalanceMap: runningMap,
      totalsAll: {
        initial: totalInitial,
        totalIn: externalInAll,
        totalOut: externalOutAll,
        ending: totalEnding,
        mutationCount: walletTransactions.length,
      },
    };
  }, [wallets, walletTransactions]);

  // All mutations for active wallet filter (newest first, untouched by search/pagination)
  const walletFilteredTransactions = useMemo(() => {
    const filtered =
      selectedWalletFilter === 'all'
        ? walletTransactions
        : walletTransactions.filter((t) => t.walletId === selectedWalletFilter);

    return [...filtered].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [walletTransactions, selectedWalletFilter]);

  // Normalized date filter bounds & active period label
  const dateFilterBounds = useMemo(() => {
    const todayStr = getTodayDateInput();
    const yesterdayStr = getOffsetDateInput(-1);

    if (dateFilterMode === 'today') {
      return {
        start: todayStr,
        end: todayStr,
        isActive: true,
        label: formatDateOnly(`${todayStr}T00:00:00`),
      };
    }
    if (dateFilterMode === 'yesterday') {
      return {
        start: yesterdayStr,
        end: yesterdayStr,
        isActive: true,
        label: formatDateOnly(`${yesterdayStr}T00:00:00`),
      };
    }
    if (dateFilterMode === 'single' && filterDateSingle) {
      return {
        start: filterDateSingle,
        end: filterDateSingle,
        isActive: true,
        label: formatDateOnly(`${filterDateSingle}T00:00:00`),
      };
    }
    if (dateFilterMode === 'range' && (filterDateFrom || filterDateTo)) {
      let start: string | null = filterDateFrom || null;
      let end: string | null = filterDateTo || null;
      if (start && end && start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      const label =
        start && end
          ? start === end
            ? formatDateOnly(`${start}T00:00:00`)
            : `${formatDateOnly(`${start}T00:00:00`)} – ${formatDateOnly(`${end}T00:00:00`)}`
          : start
            ? `Mulai ${formatDateOnly(`${start}T00:00:00`)}`
            : `s.d. ${formatDateOnly(`${end!}T00:00:00`)}`;
      return {
        start,
        end,
        isActive: true,
        label,
      };
    }
    return {
      start: null as string | null,
      end: null as string | null,
      isActive: false,
      label: 'Semua Waktu',
    };
  }, [dateFilterMode, filterDateSingle, filterDateFrom, filterDateTo]);

  const hasMutationFilters = Boolean(mutationSearch.trim() || dateFilterBounds.isActive);

  // Date-filtered + search-filtered mutations (real-time across wallet, date, type, category/source, note, amount)
  const displayedTransactions = useMemo(() => {
    const rawQuery = mutationSearch.trim().toLowerCase();
    const digitsQuery = rawQuery.replace(/[^\d]/g, '');

    return walletFilteredTransactions.filter((trx) => {
      if (dateFilterBounds.isActive) {
        if (!trx.date) return false;
        if (dateFilterBounds.start && trx.date < dateFilterBounds.start) return false;
        if (dateFilterBounds.end && trx.date > dateFilterBounds.end) return false;
      }

      if (!rawQuery) return true;

      const walletName = walletStatsMap.get(trx.walletId)?.wallet?.name ?? '';
      const counterpartName =
        trx.counterpartWalletName ||
        (trx.counterpartWalletId
          ? walletStatsMap.get(trx.counterpartWalletId)?.wallet?.name ?? ''
          : '');
      const typeLabel =
        trx.type === 'income'
          ? 'pemasukan masuk income'
          : trx.type === 'transfer_in'
            ? 'transfer masuk antar dompet'
            : trx.type === 'transfer_out'
              ? 'transfer keluar antar dompet'
              : 'pengeluaran keluar expense';
      const catOrSource =
        trx.type === 'income'
          ? trx.incomeSource || 'umum'
          : trx.type === 'transfer_in'
            ? `transfer dari ${counterpartName}`
            : trx.type === 'transfer_out'
              ? `transfer ke ${counterpartName}`
              : trx.expenseCategory || 'lainnya';
      const noteText = trx.note || '';
      const dateFormatted = trx.date ? formatDateOnly(`${trx.date}T00:00:00`) : '';
      const amountRaw = String(trx.amount);
      const amountPlain = formatPlainNumber(trx.amount);
      const amountRupiah = formatRupiah(trx.amount);

      const haystack = [
        walletName,
        counterpartName,
        typeLabel,
        catOrSource,
        noteText,
        trx.date,
        dateFormatted,
        amountRaw,
        amountPlain,
        amountRupiah,
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(rawQuery)) return true;
      if (digitsQuery.length > 0 && amountRaw.includes(digitsQuery)) return true;
      return false;
    });
  }, [walletFilteredTransactions, dateFilterBounds, mutationSearch, walletStatsMap]);

  // Reset pagination to page 1 when wallet filter, date filter, search query, or page size changes
  useEffect(() => {
    setMutationPage(1);
  }, [
    selectedWalletFilter,
    mutationSearch,
    dateFilterMode,
    filterDateSingle,
    filterDateFrom,
    filterDateTo,
    mutationPageSize,
  ]);

  const totalMutationPages = Math.max(
    1,
    Math.ceil(displayedTransactions.length / mutationPageSize)
  );
  const safeMutationPage = Math.min(Math.max(1, mutationPage), totalMutationPages);

  const paginatedTransactions = useMemo(() => {
    const start = (safeMutationPage - 1) * mutationPageSize;
    return displayedTransactions.slice(start, start + mutationPageSize);
  }, [displayedTransactions, safeMutationPage, mutationPageSize]);

  // Recomputed running balance strictly across displayed rows when any filter is active
  const { displayedRunningBalanceMap, filteredSummaryTotals } = useMemo(() => {
    if (!hasMutationFilters) {
      return {
        displayedRunningBalanceMap: runningBalanceMap,
        filteredSummaryTotals: null as null | { totalIn: number; totalOut: number; net: number },
      };
    }

    const chronological = [...displayedTransactions].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return a.createdAt.localeCompare(b.createdAt);
    });

    const filteredRunningMap = new Map<string, number>();
    let running = 0;
    let totalIn = 0;
    let totalOut = 0;

    for (const trx of chronological) {
      const isInflow = trx.type === 'income' || trx.type === 'transfer_in';
      if (selectedWalletFilter === 'all') {
        if (trx.type === 'income') totalIn += trx.amount;
        else if (trx.type === 'expense') totalOut += trx.amount;
      } else {
        if (isInflow) totalIn += trx.amount;
        else totalOut += trx.amount;
      }

      running += isInflow ? trx.amount : -trx.amount;
      filteredRunningMap.set(trx.id, running);
    }

    return {
      displayedRunningBalanceMap: filteredRunningMap,
      filteredSummaryTotals: {
        totalIn,
        totalOut,
        net: totalIn - totalOut,
      },
    };
  }, [
    hasMutationFilters,
    runningBalanceMap,
    displayedTransactions,
    selectedWalletFilter,
  ]);

  const activeSummary = useMemo(() => {
    const baseLabel =
      selectedWalletFilter === 'all'
        ? 'Semua Dompet'
        : walletStatsMap.get(selectedWalletFilter)?.wallet.name ?? 'Dompet';

    if (filteredSummaryTotals) {
      return {
        label: baseLabel,
        isFiltered: true,
        initial: 0,
        totalIn: filteredSummaryTotals.totalIn,
        totalOut: filteredSummaryTotals.totalOut,
        ending: filteredSummaryTotals.net,
        count: displayedTransactions.length,
      };
    }

    if (selectedWalletFilter === 'all') {
      return {
        label: baseLabel,
        isFiltered: false,
        initial: totalsAll.initial,
        totalIn: totalsAll.totalIn,
        totalOut: totalsAll.totalOut,
        ending: totalsAll.ending,
        count: totalsAll.mutationCount,
      };
    }
    const stat = walletStatsMap.get(selectedWalletFilter);
    if (!stat) {
      return {
        label: baseLabel,
        isFiltered: false,
        initial: 0,
        totalIn: 0,
        totalOut: 0,
        ending: 0,
        count: 0,
      };
    }
    return {
      label: stat.wallet.name,
      isFiltered: false,
      initial: stat.wallet.initialBalance,
      totalIn: stat.totalIn,
      totalOut: stat.totalOut,
      ending: stat.endingBalance,
      count: stat.mutationCount,
    };
  }, [
    selectedWalletFilter,
    totalsAll,
    walletStatsMap,
    filteredSummaryTotals,
    displayedTransactions.length,
  ]);

  const handleSelectDatePreset = (preset: 'all' | 'today' | 'yesterday' | 'range') => {
    if (preset === 'all') {
      setDateFilterMode('all');
      setFilterDateSingle('');
      setFilterDateFrom('');
      setFilterDateTo('');
      return;
    }
    if (preset === 'today') {
      const today = getTodayDateInput();
      setDateFilterMode('today');
      setFilterDateSingle(today);
      setFilterDateFrom(today);
      setFilterDateTo(today);
      return;
    }
    if (preset === 'yesterday') {
      const yesterday = getOffsetDateInput(-1);
      setDateFilterMode('yesterday');
      setFilterDateSingle(yesterday);
      setFilterDateFrom(yesterday);
      setFilterDateTo(yesterday);
      return;
    }
    setDateFilterMode('range');
    if (!filterDateFrom && !filterDateTo) {
      const today = getTodayDateInput();
      setFilterDateFrom(today);
      setFilterDateTo(today);
    }
  };

  const handleResetMutationFilters = () => {
    setMutationSearch('');
    setDateFilterMode('all');
    setFilterDateSingle('');
    setFilterDateFrom('');
    setFilterDateTo('');
  };

  if (!userProfile || userProfile.role !== 'owner' || !userProfile.isActive) {
    return <OwnerAccessDenied featureName="Dompet" userProfile={userProfile} />;
  }

  // Handlers for Wallet Modal
  const openAddWalletModal = () => {
    setEditingWallet(null);
    setWalletName('');
    setWalletInitialRaw('0');
    setWalletDesc('');
    setWalletColor(WALLET_COLOR_PRESETS[wallets.length % WALLET_COLOR_PRESETS.length].hex);
    setWalletIcon('wallet');
    setWalletFormError(null);
    setWalletModalOpen(true);
  };

  const openEditWalletModal = (wallet: WalletItem) => {
    setEditingWallet(wallet);
    setWalletName(wallet.name);
    setWalletInitialRaw(String(wallet.initialBalance));
    setWalletDesc(wallet.description);
    setWalletColor(wallet.color);
    setWalletIcon(wallet.icon);
    setWalletFormError(null);
    setWalletModalOpen(true);
  };

  const handleWalletSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = walletName.trim();
    if (!cleanName) {
      setWalletFormError('Nama dompet wajib diisi.');
      return;
    }
    const isDuplicate = wallets.some(
      (w) =>
        w.name.toLowerCase() === cleanName.toLowerCase() &&
        w.id !== editingWallet?.id
    );
    if (isDuplicate) {
      setWalletFormError('Nama dompet sudah digunakan.');
      return;
    }

    const initialBalance = parseCurrencyDigits(walletInitialRaw);

    if (editingWallet) {
      onUpdateWallet({
        ...editingWallet,
        name: cleanName,
        initialBalance,
        description: walletDesc.trim(),
        color: walletColor,
        icon: walletIcon,
      });
    } else {
      const created: WalletItem = {
        id: generateId('wallet'),
        name: cleanName,
        initialBalance,
        description: walletDesc.trim(),
        color: walletColor,
        icon: walletIcon,
        createdAt: new Date().toISOString(),
      };
      onAddWallet(created);
      setTrxWalletId(created.id);
    }

    setWalletModalOpen(false);
  };

  // Handlers for Mutation Form
  const handleSelectWalletFilter = (filterId: string) => {
    setSelectedWalletFilter(filterId);
    if (filterId !== 'all') {
      setTrxWalletId(filterId);
      if (filterId !== transferFromWalletId) {
        setTransferFromWalletId(filterId);
        if (filterId === transferToWalletId) {
          const alt = wallets.find((w) => w.id !== filterId);
          setTransferToWalletId(alt ? alt.id : '');
        }
      }
    }
  };

  const handleTransferFromChange = (nextFromId: string) => {
    setTransferFromWalletId(nextFromId);
    if (nextFromId === transferToWalletId) {
      const alt = wallets.find((w) => w.id !== nextFromId);
      setTransferToWalletId(alt ? alt.id : '');
    }
    if (trxError) setTrxError(null);
  };

  const handleTransferToChange = (nextToId: string) => {
    setTransferToWalletId(nextToId);
    if (nextToId === transferFromWalletId) {
      const alt = wallets.find((w) => w.id !== nextToId);
      setTransferFromWalletId(alt ? alt.id : '');
    }
    if (trxError) setTrxError(null);
  };

  const handleSwapTransferWallets = () => {
    if (!transferFromWalletId || !transferToWalletId) return;
    setTransferFromWalletId(transferToWalletId);
    setTransferToWalletId(transferFromWalletId);
    if (trxError) setTrxError(null);
  };

  const handleAddCategoryInline = () => {
    const clean = newCategoryName.trim();
    if (!clean) {
      setNewCategoryError('Masukkan nama kategori.');
      return;
    }
    if (expenseCategories.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setNewCategoryError('Kategori sudah ada.');
      return;
    }
    onAddExpenseCategory(clean);
    setTrxExpenseCategory(clean);
    setNewCategoryName('');
    setNewCategoryError(null);
    setAddingCategory(false);
  };

  const handleUseCalcResult = (amount: number) => {
    setTrxAmountRaw(String(amount));
    if (trxError) setTrxError(null);
  };

  const handleProofFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrxProofLoading(true);
    setTrxProofError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setTrxProofUrl(compressed);
      setTrxProofName(file.name);
    } catch (err) {
      setTrxProofError(
        err instanceof Error ? err.message : 'Gagal memproses foto bukti transaksi.'
      );
      if (proofInputRef.current) proofInputRef.current.value = '';
    } finally {
      setTrxProofLoading(false);
    }
  };

  const handleClearProof = () => {
    setTrxProofUrl(null);
    setTrxProofName('');
    setTrxProofError(null);
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  const handleDownloadProof = (trx: WalletTransaction) => {
    if (!isSafeImageDataUrl(trx.proofUrl)) return;
    const kind =
      trx.type === 'income'
        ? 'pemasukan'
        : trx.type === 'transfer_in'
          ? 'transfer-masuk'
          : trx.type === 'transfer_out'
            ? 'transfer-keluar'
            : 'pengeluaran';
    const safeDate = (trx.date || 'transaksi').replace(/[^\d-]/g, '');
    const safeId = trx.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(-6);
    const link = document.createElement('a');
    link.href = trx.proofUrl;
    link.download = `bukti-sekop-${safeDate}-${kind}-${safeId}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleMutationSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (trxProofLoading) {
      setTrxError('Tunggu hingga proses kompresi foto bukti selesai.');
      return;
    }
    if (!trxDate) {
      setTrxError('Tanggal wajib dipilih.');
      return;
    }
    const amount = parseCurrencyDigits(trxAmountRaw);
    if (amount <= 0) {
      setTrxError('Nominal harus lebih dari Rp 0.');
      return;
    }

    if (formMode === 'transfer') {
      if (transferTargetType === 'cashier') {
        if (wallets.length === 0 || !transferFromWalletId) {
          setTrxError('Pilih dompet bisnis asal terlebih dahulu.');
          return;
        }
        const targetCashier = activeCashierUsers.find((u) => u.uid === transferCashierUid);
        if (!targetCashier) {
          setTrxError('Pilih akun kasir aktif tujuan.');
          return;
        }
        const fromStat = walletStatsMap.get(transferFromWalletId);
        const fromBalance = fromStat?.endingBalance ?? 0;
        const fromName = fromStat?.wallet.name ?? 'Dompet Asal';
        if (amount > fromBalance) {
          setTrxError(
            `Saldo dompet asal tidak mencukupi. Sisa saldo ${fromName}: ${formatRupiah(fromBalance)}.`
          );
          return;
        }

        setTransferSubmitting(true);
        setTrxError(null);
        try {
          await onTransferToCashierWallet({
            fromWalletId: transferFromWalletId,
            cashierUid: targetCashier.uid,
            cashierName: targetCashier.name,
            amount,
            date: trxDate,
            note: trxNote.trim(),
            proofUrl: trxProofUrl,
          });
          setTrxAmountRaw('');
          setTrxNote('');
          handleClearProof();
          setCalcResetSignal((n) => n + 1);
          setShowCalcMobile(false);
          setMutationModalOpen(false);
        } catch (err) {
          setTrxError(
            err instanceof Error
              ? err.message
              : 'Gagal memproses transfer ke akun kasir.'
          );
        } finally {
          setTransferSubmitting(false);
        }
        return;
      }

      if (wallets.length < 2) {
        setTrxError('Minimal dibutuhkan 2 dompet untuk melakukan transfer antar dompet.');
        return;
      }
      if (!transferFromWalletId || !transferToWalletId) {
        setTrxError('Pilih dompet asal dan dompet tujuan.');
        return;
      }
      if (transferFromWalletId === transferToWalletId) {
        setTrxError('Dompet asal dan dompet tujuan tidak boleh sama.');
        return;
      }
      const fromStat = walletStatsMap.get(transferFromWalletId);
      const fromBalance = fromStat?.endingBalance ?? 0;
      const fromName = fromStat?.wallet.name ?? 'Dompet Asal';
      if (amount > fromBalance) {
        setTrxError(
          `Saldo dompet asal tidak mencukupi. Sisa saldo ${fromName}: ${formatRupiah(fromBalance)}.`
        );
        return;
      }

      setTransferSubmitting(true);
      setTrxError(null);
      try {
        await onTransferBetweenWallets({
          fromWalletId: transferFromWalletId,
          toWalletId: transferToWalletId,
          amount,
          date: trxDate,
          note: trxNote.trim(),
          proofUrl: trxProofUrl,
        });
        setTrxAmountRaw('');
        setTrxNote('');
        handleClearProof();
        setCalcResetSignal((n) => n + 1);
        setShowCalcMobile(false);
        setMutationModalOpen(false);
      } catch (err) {
        setTrxError(
          err instanceof Error ? err.message : 'Gagal memproses transfer antar dompet.'
        );
      } finally {
        setTransferSubmitting(false);
      }
      return;
    }

    if (wallets.length === 0 || !trxWalletId) {
      setTrxError('Buat dompet terlebih dahulu sebelum mencatat mutasi.');
      return;
    }
    if (trxType === 'expense' && !trxExpenseCategory.trim()) {
      setTrxError('Pilih kategori pengeluaran.');
      return;
    }

    const newTrx: WalletTransaction = {
      id: generateId('wtrx'),
      walletId: trxWalletId,
      type: trxType,
      amount,
      expenseCategory: trxType === 'expense' ? trxExpenseCategory.trim() : '',
      incomeSource: trxType === 'income' ? trxIncomeSource.trim() : '',
      date: trxDate,
      note: trxNote.trim(),
      ...(trxProofUrl ? { proofUrl: trxProofUrl } : {}),
      createdAt: new Date().toISOString(),
    };

    onAddWalletTransaction(newTrx);
    setTrxAmountRaw('');
    setTrxIncomeSource('');
    setTrxNote('');
    handleClearProof();
    setTrxError(null);
    setAddingCategory(false);
    setNewCategoryName('');
    setNewCategoryError(null);
    setCalcResetSignal((n) => n + 1);
    setShowCalcMobile(false);
    setMutationModalOpen(false);
  };

  // Handlers for Edit Mutation Modal
  const openEditMutationModal = (trx: WalletTransaction) => {
    if (trx.type === 'transfer_in' || trx.type === 'transfer_out') return;
    setEditingTrx(trx);
    setEditWalletId(trx.walletId);
    setEditType(trx.type);
    setEditDate(trx.date || getTodayDateInput());
    setEditAmountRaw(String(trx.amount));
    setEditExpenseCategory(
      trx.expenseCategory?.trim() || expenseCategories[0] || 'Operasional'
    );
    setEditIncomeSource(trx.incomeSource || '');
    setEditNote(trx.note || '');
    setEditProofUrl(isSafeImageDataUrl(trx.proofUrl) ? trx.proofUrl : null);
    setEditProofName(isSafeImageDataUrl(trx.proofUrl) ? 'Bukti tersimpan' : '');
    setEditProofLoading(false);
    setEditProofError(null);
    setEditError(null);
    if (editProofInputRef.current) editProofInputRef.current.value = '';
  };

  const handleEditProofFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditProofLoading(true);
    setEditProofError(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      setEditProofUrl(compressed);
      setEditProofName(file.name);
    } catch (err) {
      setEditProofError(
        err instanceof Error ? err.message : 'Gagal memproses foto bukti transaksi.'
      );
      if (editProofInputRef.current) editProofInputRef.current.value = '';
    } finally {
      setEditProofLoading(false);
    }
  };

  const handleClearEditProof = () => {
    setEditProofUrl(null);
    setEditProofName('');
    setEditProofError(null);
    if (editProofInputRef.current) editProofInputRef.current.value = '';
  };

  const handleEditMutationSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTrx) return;
    if (editProofLoading) {
      setEditError('Tunggu hingga proses kompresi foto bukti selesai.');
      return;
    }
    if (!editWalletId || !wallets.some((w) => w.id === editWalletId)) {
      setEditError('Pilih dompet yang valid.');
      return;
    }
    const amount = parseCurrencyDigits(editAmountRaw);
    if (amount <= 0) {
      setEditError('Nominal mutasi harus lebih dari Rp 0.');
      return;
    }
    if (!editDate) {
      setEditError('Tanggal mutasi wajib dipilih.');
      return;
    }
    if (editType === 'expense' && !editExpenseCategory.trim()) {
      setEditError('Pilih kategori pengeluaran.');
      return;
    }

    const updated: WalletTransaction = {
      ...editingTrx,
      walletId: editWalletId,
      type: editType,
      amount,
      expenseCategory: editType === 'expense' ? editExpenseCategory.trim() : '',
      incomeSource: editType === 'income' ? editIncomeSource.trim() : '',
      date: editDate,
      note: editNote.trim(),
      proofUrl: editProofUrl ?? null,
    };

    onUpdateWalletTransaction(updated);
    setEditingTrx(null);
  };

  const parsedTrxAmount = parseCurrencyDigits(trxAmountRaw);
  const transferFromStat = walletStatsMap.get(transferFromWalletId);
  const transferToStat = walletStatsMap.get(transferToWalletId);
  const transferFromBalance = transferFromStat?.endingBalance ?? 0;
  const transferToBalance = transferToStat?.endingBalance ?? 0;
  const transferInsufficient =
    formMode === 'transfer' &&
    parsedTrxAmount > 0 &&
    Boolean(transferFromStat) &&
    parsedTrxAmount > transferFromBalance;
  const deleteWalletMutationCount = deleteWalletTarget
    ? walletStatsMap.get(deleteWalletTarget.id)?.mutationCount ?? 0
    : 0;

  return (
    <div className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-28 sm:px-6 lg:pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
            Dompet
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            {activeSection === 'business'
              ? 'Kelola saldo kas, rekening, pemasukan, dan pengeluaran operasional Sekop Purwakarta.'
              : 'Kelola saldo bayaran harian, bonus, dan pencairan uang untuk setiap akun kasir.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeSection === 'business' && (
            <button
              type="button"
              onClick={openAddWalletModal}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Dompet</span>
            </button>
          )}
        </div>
      </div>

      {/* Section Tab Switcher: Dompet Bisnis vs Dompet Kasir */}
      <div
        className="mt-5 inline-flex w-full rounded-xl border border-[#E5E7EB] bg-white p-1 sm:w-auto"
        role="tablist"
        aria-label="Pilih jenis dompet"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'business'}
          onClick={() => setActiveSection('business')}
          className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-150 sm:flex-initial sm:text-sm ${
            activeSection === 'business'
              ? 'bg-[#0F766E] text-white shadow-xs'
              : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          Dompet Bisnis
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'cashier'}
          onClick={() => setActiveSection('cashier')}
          className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold transition-all duration-150 sm:flex-initial sm:text-sm ${
            activeSection === 'cashier'
              ? 'bg-[#0F766E] text-white shadow-xs'
              : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <span>Dompet Kasir ({cashierUsers.length})</span>
          {(() => {
            const pendingCount = withdrawRequests.filter((r) => r.status === 'pending').length;
            if (pendingCount === 0) return null;
            return (
              <span
                className={`animate-sekop-pulse inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  activeSection === 'cashier'
                    ? 'bg-[#FCD34D] text-[#78350F]'
                    : 'bg-[#FFFBEB] text-[#B45309] ring-1 ring-[#FCD34D]'
                }`}
              >
                {pendingCount}
              </span>
            );
          })()}
        </button>
      </div>

      {activeSection === 'cashier' ? (
        <div className="animate-sekop-page mt-6">
          <OwnerCashierWalletsPanel
            cashierUsers={cashierUsers}
            cashierWallets={cashierWallets}
            cashierWalletMutations={cashierWalletMutations}
            withdrawRequests={withdrawRequests}
            employees={employees}
            employeeAttendance={employeeAttendance}
            attendanceSubmissions={attendanceSubmissions}
            onRecordMutation={onRecordCashierWalletMutation}
            onApproveWithdrawRequest={onApproveWithdrawRequest}
            onRejectWithdrawRequest={onRejectWithdrawRequest}
          />
        </div>
      ) : (
      <>
      {/* Primary Action Trigger: + Input Transaksi */}
      <div className="mt-5 flex">
        <button
          type="button"
          onClick={() => openMutationModal(formMode)}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-xs transition-all hover:bg-[#115E59] active:scale-[0.98] sm:w-auto"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>Input Transaksi</span>
        </button>
      </div>

      {/* Summary & Wallet Cards */}
      <section className="mt-5" aria-label="Ringkasan saldo dompet">
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
          {/* Aggregate Total Card */}
          <button
            type="button"
            onClick={() => handleSelectWalletFilter('all')}
            className={`col-span-2 flex min-w-0 flex-col justify-between rounded-2xl border p-5 text-left transition-colors ${
              selectedWalletFilter === 'all'
                ? 'border-[#0F766E] bg-[#111827] text-white'
                : 'border-[#111827] bg-[#111827] text-white hover:bg-[#1F2937]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
                  Total Saldo Semua Dompet
                </span>
                <Wallet className="h-4 w-4 shrink-0 text-[#5EEAD4]" />
              </div>
              <p className="mt-3 truncate font-mono text-2xl font-bold tracking-tight text-white tabular-nums">
                {formatRupiah(totalsAll.ending)}
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-xs">
              <div className="min-w-0">
                <span className="text-[#9CA3AF]">Total Masuk</span>
                <p className="mt-0.5 truncate font-mono font-semibold text-[#5EEAD4] tabular-nums">
                  +{formatPlainNumber(totalsAll.totalIn)}
                </p>
              </div>
              <div className="min-w-0">
                <span className="text-[#9CA3AF]">Total Keluar</span>
                <p className="mt-0.5 truncate font-mono font-semibold text-[#FCA5A5] tabular-nums">
                  -{formatPlainNumber(totalsAll.totalOut)}
                </p>
              </div>
            </div>
          </button>

          {/* Individual Wallet Cards (Compact) */}
          {walletStatsList.map(({ wallet, totalIn, totalOut, endingBalance, mutationCount }) => {
            const isSelected = selectedWalletFilter === wallet.id;
            return (
              <div
                key={wallet.id}
                className={`flex min-w-0 flex-col justify-between rounded-xl border bg-white p-3 transition-colors ${
                  isSelected
                    ? 'border-[#0F766E] ring-1 ring-[#0F766E]'
                    : 'border-[#E5E7EB] hover:border-[#D1D5DB]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSelectWalletFilter(wallet.id)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white sm:h-8 sm:w-8"
                      style={{ backgroundColor: wallet.color }}
                      aria-label={`Pilih dompet ${wallet.name}`}
                    >
                      {renderWalletIcon(wallet.icon, 'h-3.5 w-3.5 sm:h-4 sm:w-4')}
                    </button>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEditWalletModal(wallet)}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] sm:h-7 sm:w-7"
                        aria-label={`Edit dompet ${wallet.name}`}
                      >
                        <Pencil className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteWalletTarget(wallet)}
                        className="flex h-6 w-6 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] sm:h-7 sm:w-7"
                        aria-label={`Hapus dompet ${wallet.name}`}
                      >
                        <Trash2 className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectWalletFilter(wallet.id)}
                    className="mt-2 block w-full min-w-0 text-left"
                  >
                    <h2 className="truncate font-display text-xs font-bold text-[#111827] sm:text-sm">
                      {wallet.name}
                    </h2>
                    <p className="truncate text-[10px] text-[#6B7280] sm:text-[11px]">
                      {wallet.description || `${mutationCount} mutasi tercatat`}
                    </p>
                    <span className="mt-2 block text-[10px] font-semibold tracking-wide text-[#6B7280] uppercase">
                      Saldo Akhir
                    </span>
                    <p
                      className={`truncate font-mono text-sm font-bold tracking-tight tabular-nums sm:text-base ${
                        endingBalance < 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
                      }`}
                    >
                      {formatRupiah(endingBalance)}
                    </p>
                  </button>
                </div>

                <div className="mt-2.5 flex flex-col gap-0.5 border-t border-[#F3F4F6] pt-2 text-[11px] sm:grid sm:grid-cols-2 sm:gap-2">
                  <div className="flex min-w-0 items-center justify-between gap-1 sm:block">
                    <span className="shrink-0 text-[#6B7280]">Masuk</span>
                    <p className="truncate font-mono font-semibold text-[#0F766E] tabular-nums">
                      +{formatPlainNumber(totalIn)}
                    </p>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-1 sm:block">
                    <span className="shrink-0 text-[#6B7280]">Keluar</span>
                    <p className="truncate font-mono font-semibold text-[#B91C1C] tabular-nums">
                      -{formatPlainNumber(totalOut)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}

          {wallets.length === 0 && (
            <div className="col-span-2 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-6 text-center lg:col-span-2">
              <Wallet className="h-7 w-7 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">
                Belum ada dompet yang dibuat
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Tambahkan dompet kas tunai atau rekening bank untuk mulai mencatat mutasi.
              </p>
              <button
                type="button"
                onClick={openAddWalletModal}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Dompet Pertama</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Catatan Khusus Owner (right below the wallet cards grid) */}
      <WalletNotesSection
        wallets={wallets}
        walletNotes={walletNotes}
        userProfile={userProfile}
        onCreateNote={onCreateWalletNote}
        onUpdateNote={onUpdateWalletNote}
        onDeleteNote={onDeleteWalletNote}
      />

      {/* Catat Mutasi Dompet Modal (Portal) */}
      {mutationModalOpen && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-mutation-modal-title"
            onClick={() => {
              if (!transferSubmitting) setMutationModalOpen(false);
            }}
          >
            <div
              className="animate-sekop-modal flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Header: Title + Close + Tab Switcher */}
              <div className="shrink-0 space-y-3 border-b border-[#E5E7EB] bg-white px-4 py-3.5 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2
                      id="wallet-mutation-modal-title"
                      className="font-display text-base font-bold text-[#111827] sm:text-lg"
                    >
                      Catat Mutasi Dompet
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6B7280]">
                      {formMode === 'transfer'
                        ? 'Pindahkan saldo antar dompet atau ke akun kasir secara atomik.'
                        : 'Saldo dompet otomatis diperbarui setiap kali mutasi disimpan.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={transferSubmitting}
                    onClick={() => setMutationModalOpen(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] disabled:opacity-50"
                    aria-label="Tutup modal catat mutasi"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Segmented Type Selector (Pemasukan | Pengeluaran | Transfer) */}
                <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F3F4F6] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('income');
                      setTrxType('income');
                      if (trxError) setTrxError(null);
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors sm:gap-2 sm:text-sm ${
                      formMode === 'income'
                        ? 'bg-[#0F766E] text-white shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <ArrowDownLeft className="h-4 w-4 shrink-0" />
                    <span>Pemasukan</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('expense');
                      setTrxType('expense');
                      if (trxError) setTrxError(null);
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors sm:gap-2 sm:text-sm ${
                      formMode === 'expense'
                        ? 'bg-[#B91C1C] text-white shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4 shrink-0" />
                    <span>Pengeluaran</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('transfer');
                      if (trxError) setTrxError(null);
                    }}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors sm:gap-2 sm:text-sm ${
                      formMode === 'transfer'
                        ? 'bg-[#1D4ED8] text-white shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    <ArrowLeftRight className="h-4 w-4 shrink-0" />
                    <span>Transfer</span>
                  </button>
                </div>
              </div>

              {/* Scrollable Body: Form (Left) + Calculator (Right on desktop, toggleable on mobile) */}
              <div className="pos-scroll flex-1 overflow-y-auto p-4 sm:p-5">
                {/* Mobile Calculator Toggle */}
                <div className="mb-3 lg:hidden">
                  <button
                    type="button"
                    onClick={() => setShowCalcMobile((prev) => !prev)}
                    className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
                  >
                    <Calculator className="h-4 w-4 text-[#0F766E]" />
                    <span>
                      {showCalcMobile
                        ? 'Sembunyikan Kalkulator Nominal'
                        : 'Buka Kalkulator Nominal Mutasi'}
                    </span>
                  </button>

                  {showCalcMobile && (
                    <div className="mt-3">
                      <MiniCalculator
                        onUseResult={handleUseCalcResult}
                        currentTotal={parsedTrxAmount}
                        resetSignal={calcResetSignal}
                      />
                    </div>
                  )}
                </div>

                <div className="grid gap-5 lg:grid-cols-[1fr_285px]">
                  <form
                    id="wallet-mutation-form"
                    onSubmit={(e) => void handleMutationSubmit(e)}
                    className="space-y-4"
                  >
                    {formMode === 'transfer' ? (
              <>
                {/* Tipe Tujuan Transfer: Dompet Bisnis vs Akun Kasir */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                    Tipe Tujuan Transfer
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferTargetType('business');
                        if (trxError) setTrxError(null);
                      }}
                      className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-all duration-150 ${
                        transferTargetType === 'business'
                          ? 'bg-[#1D4ED8] text-white shadow-xs'
                          : 'text-[#1E3A8A] hover:bg-white/70'
                      }`}
                    >
                      Dompet Bisnis
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferTargetType('cashier');
                        if (trxError) setTrxError(null);
                      }}
                      className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition-all duration-150 ${
                        transferTargetType === 'cashier'
                          ? 'bg-[#0F766E] text-white shadow-xs'
                          : 'text-[#1E3A8A] hover:bg-white/70'
                      }`}
                    >
                      Akun Kasir ({activeCashierUsers.length})
                    </button>
                  </div>
                </div>

                {transferTargetType === 'business' ? (
                  <>
                    {wallets.length < 2 && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs font-medium text-[#92400E]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                        <span>
                          Minimal butuh <strong>2 dompet</strong> untuk melakukan transfer antar dompet bisnis. Tambahkan dompet lain atau pilih tujuan <strong>Akun Kasir</strong>.
                        </span>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                      <div>
                        <label
                          htmlFor="transfer-from-wallet"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Dompet Asal
                        </label>
                        <select
                          id="transfer-from-wallet"
                          value={transferFromWalletId}
                          onChange={(e) => handleTransferFromChange(e.target.value)}
                          disabled={wallets.length < 2 || transferSubmitting}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        >
                          {wallets.length === 0 ? (
                            <option value="">Belum ada dompet</option>
                          ) : (
                            wallets.map((w) => {
                              const bal =
                                walletStatsMap.get(w.id)?.endingBalance ?? w.initialBalance;
                              return (
                                <option
                                  key={w.id}
                                  value={w.id}
                                  disabled={w.id === transferToWalletId}
                                >
                                  {w.name} ({formatRupiah(bal)})
                                  {w.id === transferToWalletId ? ' — dipilih di tujuan' : ''}
                                </option>
                              );
                            })
                          )}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={handleSwapTransferWallets}
                        disabled={wallets.length < 2 || transferSubmitting}
                        className="inline-flex h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] disabled:opacity-50 sm:w-[44px] sm:px-0"
                        title="Tukar dompet asal dan tujuan"
                        aria-label="Tukar dompet asal dan tujuan"
                      >
                        <ArrowLeftRight className="h-4 w-4" />
                        <span className="sm:hidden">Tukar Dompet</span>
                      </button>

                      <div>
                        <label
                          htmlFor="transfer-to-wallet"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Dompet Tujuan
                        </label>
                        <select
                          id="transfer-to-wallet"
                          value={transferToWalletId}
                          onChange={(e) => handleTransferToChange(e.target.value)}
                          disabled={wallets.length < 2 || transferSubmitting}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        >
                          {wallets.length < 2 ? (
                            <option value="">Butuh dompet kedua</option>
                          ) : (
                            wallets.map((w) => {
                              const bal =
                                walletStatsMap.get(w.id)?.endingBalance ?? w.initialBalance;
                              return (
                                <option
                                  key={w.id}
                                  value={w.id}
                                  disabled={w.id === transferFromWalletId}
                                >
                                  {w.name} ({formatRupiah(bal)})
                                  {w.id === transferFromWalletId ? ' — sama dengan asal' : ''}
                                </option>
                              );
                            })
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Live transfer balance preview */}
                    {transferFromStat && transferToStat && (
                      <div className="grid gap-2.5 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 p-3.5 text-xs sm:grid-cols-2">
                        <div>
                          <span className="font-semibold text-[#1E3A8A]">
                            Asal: {transferFromStat.wallet.name}
                          </span>
                          <p className="mt-0.5 font-mono text-[12px] font-bold text-[#111827] tabular-nums">
                            {formatRupiah(transferFromBalance)}
                            {parsedTrxAmount > 0 && (
                              <>
                                {' → '}
                                <span
                                  className={
                                    transferFromBalance - parsedTrxAmount < 0
                                      ? 'text-[#B91C1C]'
                                      : 'text-[#1D4ED8]'
                                  }
                                >
                                  {formatRupiah(transferFromBalance - parsedTrxAmount)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                        <div>
                          <span className="font-semibold text-[#1E3A8A]">
                            Tujuan: {transferToStat.wallet.name}
                          </span>
                          <p className="mt-0.5 font-mono text-[12px] font-bold text-[#111827] tabular-nums">
                            {formatRupiah(transferToBalance)}
                            {parsedTrxAmount > 0 && (
                              <>
                                {' → '}
                                <span className="text-[#0F766E]">
                                  {formatRupiah(transferToBalance + parsedTrxAmount)}
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {activeCashierUsers.length === 0 && (
                      <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs font-medium text-[#92400E]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                        <span>
                          Belum ada akun kasir aktif. Daftarkan akun kasir melalui menu{' '}
                          <strong>Manajemen → Karyawan</strong>.
                        </span>
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="transfer-from-wallet-cashier"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Dompet Bisnis Asal
                        </label>
                        <select
                          id="transfer-from-wallet-cashier"
                          value={transferFromWalletId}
                          onChange={(e) => {
                            setTransferFromWalletId(e.target.value);
                            if (trxError) setTrxError(null);
                          }}
                          disabled={wallets.length === 0 || transferSubmitting}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        >
                          {wallets.length === 0 ? (
                            <option value="">Belum ada dompet</option>
                          ) : (
                            wallets.map((w) => {
                              const bal =
                                walletStatsMap.get(w.id)?.endingBalance ?? w.initialBalance;
                              return (
                                <option key={w.id} value={w.id}>
                                  {w.name} ({formatRupiah(bal)})
                                </option>
                              );
                            })
                          )}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="transfer-to-cashier"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Akun Kasir Tujuan
                        </label>
                        <select
                          id="transfer-to-cashier"
                          value={transferCashierUid}
                          onChange={(e) => {
                            setTransferCashierUid(e.target.value);
                            if (trxError) setTrxError(null);
                          }}
                          disabled={activeCashierUsers.length === 0 || transferSubmitting}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        >
                          {activeCashierUsers.length === 0 ? (
                            <option value="">Belum ada kasir aktif</option>
                          ) : (
                            activeCashierUsers.map((u) => {
                              const bal = cashierWalletBalanceMap.get(u.uid) ?? 0;
                              return (
                                <option key={u.uid} value={u.uid}>
                                  {u.name} ({formatRupiah(bal)})
                                </option>
                              );
                            })
                          )}
                        </select>
                      </div>
                    </div>

                    {/* Live transfer preview: Business Wallet -> Cashier Wallet */}
                    {(() => {
                      const targetCashier = activeCashierUsers.find(
                        (u) => u.uid === transferCashierUid
                      );
                      if (!transferFromStat || !targetCashier) return null;
                      const targetBal = cashierWalletBalanceMap.get(targetCashier.uid) ?? 0;
                      return (
                        <div className="grid gap-2.5 rounded-xl border border-[#99F6E4] bg-[#F0FDFA]/70 p-3.5 text-xs sm:grid-cols-2">
                          <div>
                            <span className="font-semibold text-[#0F766E]">
                              Asal: {transferFromStat.wallet.name}
                            </span>
                            <p className="mt-0.5 font-mono text-[12px] font-bold text-[#111827] tabular-nums">
                              {formatRupiah(transferFromBalance)}
                              {parsedTrxAmount > 0 && (
                                <>
                                  {' → '}
                                  <span
                                    className={
                                      transferFromBalance - parsedTrxAmount < 0
                                        ? 'text-[#B91C1C]'
                                        : 'text-[#1D4ED8]'
                                    }
                                  >
                                    {formatRupiah(transferFromBalance - parsedTrxAmount)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                          <div>
                            <span className="font-semibold text-[#0F766E]">
                              Dompet Kasir: {targetCashier.name}
                            </span>
                            <p className="mt-0.5 font-mono text-[12px] font-bold text-[#111827] tabular-nums">
                              {formatRupiah(targetBal)}
                              {parsedTrxAmount > 0 && (
                                <>
                                  {' → '}
                                  <span className="text-[#047857]">
                                    {formatRupiah(targetBal + parsedTrxAmount)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trx-amount"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Nominal Transfer (Rp)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#6B7280]">
                        Rp
                      </span>
                      <input
                        id="trx-amount"
                        type="text"
                        inputMode="numeric"
                        value={trxAmountRaw ? formatPlainNumber(parsedTrxAmount) : ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, '');
                          setTrxAmountRaw(digits);
                          if (trxError) setTrxError(null);
                        }}
                        placeholder="0"
                        className={`min-h-[44px] w-full rounded-xl border bg-white py-2 pr-3.5 pl-11 font-mono text-base font-bold text-[#111827] tabular-nums focus:ring-2 focus:outline-none ${
                          transferInsufficient
                            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                            : 'border-[#D1D5DB] focus:border-[#1D4ED8] focus:ring-[#1D4ED8]/15'
                        }`}
                      />
                    </div>
                    {transferInsufficient ? (
                      <p className="mt-1 text-[11px] font-semibold text-[#B91C1C]">
                        Melebihi saldo {transferFromStat?.wallet.name} ({formatRupiah(transferFromBalance)}).
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#6B7280]">
                        Ketik nominal atau klik &quot;Gunakan Hasil&quot; di kalkulator.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="trx-date"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Tanggal Transfer
                    </label>
                    <input
                      id="trx-date"
                      type="date"
                      value={trxDate}
                      onChange={(e) => setTrxDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Target Wallet */}
                  <div>
                    <label
                      htmlFor="trx-wallet"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Dompet Tujuan
                    </label>
                    <select
                      id="trx-wallet"
                      value={trxWalletId}
                      onChange={(e) => setTrxWalletId(e.target.value)}
                      disabled={wallets.length === 0}
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                    >
                      {wallets.length === 0 ? (
                        <option value="">Belum ada dompet</option>
                      ) : (
                        wallets.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.name} ({formatRupiah(walletStatsMap.get(w.id)?.endingBalance ?? w.initialBalance)})
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  {/* Date */}
                  <div>
                    <label
                      htmlFor="trx-date"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Tanggal
                    </label>
                    <input
                      id="trx-date"
                      type="date"
                      value={trxDate}
                      onChange={(e) => setTrxDate(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {/* Amount */}
                  <div>
                    <label
                      htmlFor="trx-amount"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Nominal (Rp)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#6B7280]">
                        Rp
                      </span>
                      <input
                        id="trx-amount"
                        type="text"
                        inputMode="numeric"
                        value={trxAmountRaw ? formatPlainNumber(parsedTrxAmount) : ''}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^\d]/g, '');
                          setTrxAmountRaw(digits);
                          if (trxError) setTrxError(null);
                        }}
                        placeholder="0"
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3.5 pl-11 font-mono text-base font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      Ketik nominal langsung atau klik &quot;Gunakan Hasil&quot; di kalkulator.
                    </p>
                  </div>

                  {/* Conditional Category (Expense) or Source (Income) */}
                  {trxType === 'expense' ? (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label
                          htmlFor="trx-expense-cat"
                          className="text-xs font-semibold text-[#374151]"
                        >
                          Kategori Pengeluaran
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingCategory((prev) => !prev);
                            setNewCategoryError(null);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>{addingCategory ? 'Batal' : 'Kategori Baru'}</span>
                        </button>
                      </div>

                      {addingCategory ? (
                        <div className="space-y-1.5">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryName}
                              onChange={(e) => {
                                setNewCategoryName(e.target.value);
                                if (newCategoryError) setNewCategoryError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddCategoryInline();
                                }
                              }}
                              placeholder="Nama kategori baru..."
                              autoFocus
                              className="min-h-[44px] flex-1 rounded-xl border border-[#0F766E] bg-white px-3 text-sm font-medium text-[#111827] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleAddCategoryInline}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#0F766E] px-3.5 text-white hover:bg-[#115E59]"
                              aria-label="Simpan kategori pengeluaran baru"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                          </div>
                          {newCategoryError && (
                            <p className="text-[11px] font-semibold text-[#B91C1C]">
                              {newCategoryError}
                            </p>
                          )}
                        </div>
                      ) : (
                        <select
                          id="trx-expense-cat"
                          value={trxExpenseCategory}
                          onChange={(e) => setTrxExpenseCategory(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                        >
                          {expenseCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="trx-income-source"
                        className="mb-1.5 block text-xs font-semibold text-[#374151]"
                      >
                        Sumber Pemasukan (Opsional)
                      </label>
                      <input
                        id="trx-income-source"
                        type="text"
                        value={trxIncomeSource}
                        onChange={(e) => setTrxIncomeSource(e.target.value)}
                        placeholder="Contoh: Setoran Kasir, Settlement QRIS"
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Note */}
            <div>
              <label
                htmlFor="trx-note"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Catatan Singkat (Opsional)
              </label>
              <input
                id="trx-note"
                type="text"
                value={trxNote}
                onChange={(e) => setTrxNote(e.target.value)}
                placeholder={
                  formMode === 'transfer'
                    ? transferTargetType === 'cashier'
                      ? 'Contoh: Transfer bayaran shift / bonus ke dompet kasir'
                      : 'Contoh: Tarik saldo Dana ke Rekening BCA'
                    : trxType === 'expense'
                      ? 'Contoh: Beli kopi arabika 1 kg & susu'
                      : 'Contoh: Rekap penjualan shift pagi'
                }
                className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>

            {/* Optional Proof of Payment / Transaction Photo */}
            <div>
              <label
                htmlFor="trx-proof-input"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Upload Bukti Pembayaran / Transaksi (Opsional)
              </label>
              <input
                ref={proofInputRef}
                id="trx-proof-input"
                type="file"
                accept="image/*"
                onChange={(e) => void handleProofFileChange(e)}
                className="hidden"
              />

              {trxProofLoading ? (
                <div className="flex min-h-[64px] items-center justify-center gap-2 rounded-xl border border-dashed border-[#0F766E]/50 bg-[#F0FDFA] px-4 py-3 text-xs font-semibold text-[#0F766E]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Mengompres foto bukti...</span>
                </div>
              ) : trxProofUrl ? (
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                  <button
                    type="button"
                    onClick={() =>
                      setProofPreviewTrx({
                        id: 'preview',
                        walletId: formMode === 'transfer' ? transferFromWalletId : trxWalletId,
                        type: formMode === 'transfer' ? 'transfer_out' : trxType,
                        amount: parseCurrencyDigits(trxAmountRaw),
                        expenseCategory:
                          formMode === 'transfer'
                            ? 'Transfer Keluar'
                            : trxType === 'expense'
                              ? trxExpenseCategory
                              : '',
                        incomeSource:
                          formMode === 'income' ? trxIncomeSource : '',
                        date: trxDate,
                        note: trxNote.trim() || trxProofName,
                        proofUrl: trxProofUrl,
                        createdAt: new Date().toISOString(),
                      })
                    }
                    className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#D1D5DB] bg-white focus-visible:outline-2 focus-visible:outline-[#0F766E]"
                    title="Klik untuk memperbesar pratinjau"
                  >
                    <img
                      src={trxProofUrl}
                      alt="Pratinjau bukti transaksi"
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#111827]">
                      {trxProofName || 'Bukti transaksi siap disimpan'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6B7280]">
                      Ukuran terkompres: {formatKilobytes(estimateDataUrlSizeBytes(trxProofUrl))}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => proofInputRef.current?.click()}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Ganti Foto</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearProof}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => proofInputRef.current?.click()}
                  className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-3 text-left transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA]/60"
                >
                  <ImagePlus className="h-4 w-4 shrink-0 text-[#0F766E]" />
                  <span className="text-xs font-semibold text-[#374151]">
                    Pilih Foto / Ambil Kamera{' '}
                    <span className="font-normal text-[#6B7280]">
                      (Nota, struk, atau screenshot transfer)
                    </span>
                  </span>
                </button>
              )}

              {trxProofError && (
                <p className="mt-1.5 text-[11px] font-semibold text-[#B91C1C]">
                  {trxProofError}
                </p>
              )}
            </div>

            {trxError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#B91C1C]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{trxError}</span>
              </div>
            )}

                  </form>

                  {/* Integrated Mini Calculator (Desktop right column) */}
                  <div className="hidden lg:block">
                    <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                      <Calculator className="h-4 w-4 text-[#0F766E]" />
                      <span>Kalkulator Nominal Mutasi</span>
                    </div>
                    <MiniCalculator
                      onUseResult={handleUseCalcResult}
                      currentTotal={parsedTrxAmount}
                      resetSignal={calcResetSignal}
                    />
                  </div>
                </div>
              </div>

              {/* Sticky Footer: Batal + Submit Button */}
              <div className="flex shrink-0 items-center gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
                <button
                  type="button"
                  disabled={transferSubmitting}
                  onClick={() => setMutationModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50 sm:px-6"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="wallet-mutation-form"
                  disabled={
                    trxProofLoading ||
                    transferSubmitting ||
                    (formMode === 'transfer'
                      ? transferTargetType === 'cashier'
                        ? wallets.length === 0 ||
                          activeCashierUsers.length === 0 ||
                          transferInsufficient
                        : wallets.length < 2 || transferInsufficient
                      : wallets.length === 0)
                  }
                  className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${
                    formMode === 'transfer'
                      ? transferTargetType === 'cashier'
                        ? 'bg-[#0F766E] hover:bg-[#115E59]'
                        : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
                      : formMode === 'income'
                        ? 'bg-[#0F766E] hover:bg-[#115E59]'
                        : 'bg-[#B91C1C] hover:bg-[#991B1B]'
                  }`}
                >
                  {formMode === 'transfer' ? (
                    transferSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memproses Transfer...</span>
                      </>
                    ) : (
                      <>
                        <ArrowLeftRight className="h-4 w-4" />
                        <span>
                          {transferTargetType === 'cashier'
                            ? 'Transfer ke Akun Kasir'
                            : 'Proses Transfer'}
                        </span>
                      </>
                    )
                  ) : formMode === 'income' ? (
                    <>
                      <ArrowDownLeft className="h-4 w-4" />
                      <span>Simpan Pemasukan</span>
                    </>
                  ) : (
                    <>
                      <ArrowUpRight className="h-4 w-4" />
                      <span>Simpan Pengeluaran</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Filter & Laporan Tabel per Dompet */}
      <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Laporan Mutasi Dompet
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  dateFilterBounds.isActive
                    ? 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563]'
                }`}
              >
                <Calendar className="h-3 w-3 shrink-0" />
                <span>Periode: {dateFilterBounds.label}</span>
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Pilih dompet, periode tanggal, atau kata kunci untuk memantau masuk/keluar dan arus saldo berjalan.
            </p>
          </div>
          <span className="text-xs font-semibold text-[#6B7280] tabular-nums">
            {hasMutationFilters
              ? `${displayedTransactions.length} dari ${walletFilteredTransactions.length} mutasi`
              : `${walletFilteredTransactions.length} mutasi tercatat`}
          </span>
        </div>

        {/* Wallet Filter Tabs */}
        <div
          className="pos-scroll mt-4 flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter dompet"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedWalletFilter === 'all'}
            onClick={() => handleSelectWalletFilter('all')}
            className={`min-h-[38px] shrink-0 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              selectedWalletFilter === 'all'
                ? 'border-[#111827] bg-[#111827] text-white'
                : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]'
            }`}
          >
            Semua Dompet
          </button>

          {wallets.map((w) => {
            const active = selectedWalletFilter === w.id;
            return (
              <button
                key={w.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectWalletFilter(w.id)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB] hover:text-[#111827]'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? '#FFFFFF' : w.color }}
                  aria-hidden="true"
                />
                <span>{w.name}</span>
              </button>
            );
          })}
        </div>

        {/* Search & Date Filter Toolbar */}
        <div className="mt-4 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              id="wallet-mutation-search"
              type="text"
              value={mutationSearch}
              onChange={(e) => setMutationSearch(e.target.value)}
              placeholder="Cari dompet, kategori, catatan, nominal..."
              aria-label="Cari mutasi dompet"
              className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
            />
            {mutationSearch && (
              <button
                type="button"
                onClick={() => setMutationSearch('')}
                aria-label="Hapus pencarian mutasi"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Preset Buttons */}
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1"
              role="group"
              aria-label="Preset filter tanggal mutasi"
            >
              <button
                type="button"
                onClick={() => handleSelectDatePreset('all')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dateFilterMode === 'all'
                    ? 'bg-[#111827] text-white shadow-xs'
                    : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => handleSelectDatePreset('today')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dateFilterMode === 'today'
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                }`}
              >
                Hari Ini
              </button>
              <button
                type="button"
                onClick={() => handleSelectDatePreset('yesterday')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dateFilterMode === 'yesterday'
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                }`}
              >
                Kemarin
              </button>
              <button
                type="button"
                onClick={() => handleSelectDatePreset('range')}
                className={`min-h-[32px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  dateFilterMode === 'range'
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-[#4B5563] hover:bg-white hover:text-[#111827]'
                }`}
              >
                Rentang
              </button>
            </div>

            {/* Single Date Input or Date Range Inputs */}
            {dateFilterMode === 'range' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280]">
                  <span>Dari</span>
                  <input
                    type="date"
                    aria-label="Dari Tanggal"
                    value={filterDateFrom}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFilterDateFrom(val);
                      if (!val && !filterDateTo) setDateFilterMode('all');
                      else setDateFilterMode('range');
                    }}
                    className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280]">
                  <span>Sampai</span>
                  <input
                    type="date"
                    aria-label="Sampai Tanggal"
                    value={filterDateTo}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFilterDateTo(val);
                      if (!filterDateFrom && !val) setDateFilterMode('all');
                      else setDateFilterMode('range');
                    }}
                    className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </label>
              </div>
            ) : (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#6B7280]">
                <span>Tanggal</span>
                <input
                  type="date"
                  aria-label="Filter 1 Tanggal"
                  value={filterDateSingle}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFilterDateSingle(val);
                    setDateFilterMode(val ? 'single' : 'all');
                  }}
                  className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-white px-2.5 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </label>
            )}

            {hasMutationFilters && (
              <button
                type="button"
                onClick={handleResetMutationFilters}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Synchronized Per-Wallet / Period Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 sm:grid-cols-4">
          <div>
            <span className="text-[11px] font-semibold text-[#6B7280]">
              {activeSummary.isFiltered
                ? 'Baris Ditampilkan'
                : `Saldo Awal (${activeSummary.label})`}
            </span>
            <p className="mt-0.5 font-mono text-sm font-bold text-[#111827] tabular-nums sm:text-base">
              {activeSummary.isFiltered
                ? `${activeSummary.count} mutasi`
                : formatRupiah(activeSummary.initial)}
            </p>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6B7280]">Total Masuk</span>
            <p className="mt-0.5 font-mono text-sm font-bold text-[#0F766E] tabular-nums sm:text-base">
              +{formatRupiah(activeSummary.totalIn)}
            </p>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6B7280]">Total Keluar</span>
            <p className="mt-0.5 font-mono text-sm font-bold text-[#B91C1C] tabular-nums sm:text-base">
              -{formatRupiah(activeSummary.totalOut)}
            </p>
          </div>
          <div>
            <span className="text-[11px] font-semibold text-[#6B7280]">
              {activeSummary.isFiltered ? 'Arus Bersih Periode' : 'Saldo Akhir'}
            </span>
            <p
              className={`mt-0.5 font-mono text-sm font-bold tabular-nums sm:text-base ${
                activeSummary.ending < 0
                  ? 'text-[#B91C1C]'
                  : activeSummary.isFiltered && activeSummary.ending > 0
                    ? 'text-[#0F766E]'
                    : 'text-[#111827]'
              }`}
            >
              {activeSummary.isFiltered && activeSummary.ending > 0 ? '+' : ''}
              {formatRupiah(activeSummary.ending)}
            </p>
          </div>
        </div>

        {/* Desktop Table */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E7EB] text-[11px] font-semibold tracking-wider text-[#6B7280] uppercase">
                <th className="py-3 pr-3">Tanggal</th>
                {selectedWalletFilter === 'all' && <th className="py-3 pr-3">Dompet</th>}
                <th className="py-3 pr-3">Jenis</th>
                <th className="py-3 pr-3">Kategori / Sumber</th>
                <th className="py-3 pr-3">Catatan</th>
                <th className="py-3 pr-3 text-center">Bukti</th>
                <th className="py-3 pr-3 text-right">Nominal</th>
                <th className="py-3 pr-3 text-right">Saldo Berjalan</th>
                <th className="py-3 pl-2 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {paginatedTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={selectedWalletFilter === 'all' ? 9 : 8}
                    className="py-10 text-center text-sm text-[#6B7280]"
                  >
                    {hasMutationFilters ? (
                      <div className="space-y-2.5">
                        <p>
                          Tidak ada mutasi ditemukan
                          {dateFilterBounds.isActive ? (
                            <>
                              {' '}pada periode{' '}
                              <span className="font-semibold text-[#111827]">
                                {dateFilterBounds.label}
                              </span>
                            </>
                          ) : null}
                          {mutationSearch.trim() ? (
                            <>
                              {' '}untuk pencarian{' '}
                              <span className="font-semibold text-[#111827]">
                                &quot;{mutationSearch.trim()}&quot;
                              </span>
                            </>
                          ) : null}
                          .
                        </p>
                        <button
                          type="button"
                          onClick={handleResetMutationFilters}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0F766E] bg-[#F0FDFA] px-3.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Tampilkan Semua</span>
                        </button>
                      </div>
                    ) : (
                      'Belum ada catatan mutasi untuk pilihan dompet ini.'
                    )}
                  </td>
                </tr>
              ) : (
                paginatedTransactions.map((trx) => {
                  const walletObj = walletStatsMap.get(trx.walletId)?.wallet;
                  const runningBal = displayedRunningBalanceMap.get(trx.id) ?? 0;
                  const isTransfer =
                    trx.type === 'transfer_in' || trx.type === 'transfer_out';
                  const isInflow =
                    trx.type === 'income' || trx.type === 'transfer_in';
                  const counterpartName =
                    trx.counterpartWalletName ||
                    (trx.counterpartWalletId
                      ? walletStatsMap.get(trx.counterpartWalletId)?.wallet?.name ?? 'Dompet Lain'
                      : 'Dompet Lain');
                  const hasProof = isSafeImageDataUrl(trx.proofUrl);
                  return (
                    <tr key={trx.id} className="hover:bg-[#F9FAFB]">
                      <td className="py-3 pr-3 text-xs font-medium whitespace-nowrap text-[#374151] tabular-nums">
                        {formatDateOnly(`${trx.date}T00:00:00`)}
                      </td>
                      {selectedWalletFilter === 'all' && (
                        <td className="py-3 pr-3 text-xs font-semibold whitespace-nowrap text-[#111827]">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: walletObj?.color ?? '#6B7280' }}
                            />
                            <span>{walletObj?.name ?? '—'}</span>
                          </span>
                        </td>
                      )}
                      <td className="py-3 pr-3 text-xs font-semibold whitespace-nowrap">
                        {trx.type === 'transfer_in' ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                            <ArrowLeftRight className="h-3 w-3" />
                            <span>Transfer Masuk</span>
                          </span>
                        ) : trx.type === 'transfer_out' ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                            <ArrowLeftRight className="h-3 w-3" />
                            <span>Transfer Keluar</span>
                          </span>
                        ) : (
                          <span
                            className={
                              trx.type === 'income' ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                            }
                          >
                            {trx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-xs font-medium text-[#374151]">
                        {trx.type === 'transfer_in'
                          ? `Dari ${counterpartName}`
                          : trx.type === 'transfer_out'
                            ? `Ke ${counterpartName}`
                            : trx.type === 'income'
                              ? trx.incomeSource || '—'
                              : trx.expenseCategory || 'Lainnya'}
                      </td>
                      <td className="py-3 pr-3 text-xs text-[#4B5563]">
                        {trx.note || '—'}
                      </td>
                      <td className="py-3 pr-3 text-center whitespace-nowrap">
                        {hasProof ? (
                          <button
                            type="button"
                            onClick={() => setProofPreviewTrx(trx)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-2.5 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70"
                            title="Lihat foto bukti transaksi"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Lihat Bukti</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#9CA3AF]">-</span>
                        )}
                      </td>
                      <td
                        className={`py-3 pr-3 text-right font-mono text-xs font-bold whitespace-nowrap tabular-nums ${
                          isInflow ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {isInflow ? '+' : '-'}
                        {formatRupiah(trx.amount)}
                      </td>
                      <td
                        className={`py-3 pr-3 text-right font-mono text-xs font-semibold whitespace-nowrap tabular-nums ${
                          runningBal < 0 ? 'text-[#B91C1C]' : 'text-[#111827]'
                        }`}
                      >
                        {formatRupiah(runningBal)}
                      </td>
                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          {!isTransfer && (
                            <button
                              type="button"
                              onClick={() => openEditMutationModal(trx)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                              aria-label="Edit mutasi"
                              title="Edit mutasi"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteTrxTarget(trx)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            aria-label={isTransfer ? 'Hapus pasangan transfer' : 'Hapus mutasi'}
                            title={isTransfer ? 'Hapus kedua sisi transfer' : 'Hapus mutasi'}
                          >
                            <Trash2 className="h-4 w-4" />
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

        {/* Mobile Cards */}
        <div className="mt-4 space-y-2.5 md:hidden">
          {paginatedTransactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D1D5DB] px-4 py-8 text-center text-xs text-[#6B7280]">
              {hasMutationFilters ? (
                <div className="space-y-2.5">
                  <p>
                    Tidak ada mutasi ditemukan
                    {dateFilterBounds.isActive ? (
                      <>
                        {' '}pada periode{' '}
                        <span className="font-semibold text-[#111827]">
                          {dateFilterBounds.label}
                        </span>
                      </>
                    ) : null}
                    {mutationSearch.trim() ? (
                      <>
                        {' '}untuk pencarian{' '}
                        <span className="font-semibold text-[#111827]">
                          &quot;{mutationSearch.trim()}&quot;
                        </span>
                      </>
                    ) : null}
                    .
                  </p>
                  <button
                    type="button"
                    onClick={handleResetMutationFilters}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#0F766E] bg-[#F0FDFA] px-3.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Tampilkan Semua</span>
                  </button>
                </div>
              ) : (
                'Belum ada catatan mutasi untuk pilihan dompet ini.'
              )}
            </div>
          ) : (
            paginatedTransactions.map((trx) => {
              const walletObj = walletStatsMap.get(trx.walletId)?.wallet;
              const runningBal = displayedRunningBalanceMap.get(trx.id) ?? 0;
              const isTransfer =
                trx.type === 'transfer_in' || trx.type === 'transfer_out';
              const isInflow =
                trx.type === 'income' || trx.type === 'transfer_in';
              const counterpartName =
                trx.counterpartWalletName ||
                (trx.counterpartWalletId
                  ? walletStatsMap.get(trx.counterpartWalletId)?.wallet?.name ?? 'Dompet Lain'
                  : 'Dompet Lain');
              return (
                <div
                  key={trx.id}
                  className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        {trx.type === 'transfer_in' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#1D4ED8]">
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            <span>Transfer Masuk</span>
                          </span>
                        ) : trx.type === 'transfer_out' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#B45309]">
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            <span>Transfer Keluar</span>
                          </span>
                        ) : (
                          <span
                            className={`font-bold ${
                              trx.type === 'income' ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {trx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
                          </span>
                        )}
                        <span className="text-[#9CA3AF]">•</span>
                        <span className="font-medium text-[#4B5563]">
                          {trx.type === 'transfer_in'
                            ? `Dari ${counterpartName}`
                            : trx.type === 'transfer_out'
                              ? `Ke ${counterpartName}`
                              : trx.type === 'income'
                                ? trx.incomeSource || 'Umum'
                                : trx.expenseCategory || 'Lainnya'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#6B7280]">
                        {formatDateOnly(`${trx.date}T00:00:00`)}
                        {walletObj ? ` · ${walletObj.name}` : ''}
                      </p>
                      {trx.note && (
                        <p className="mt-1 text-xs font-medium text-[#111827]">{trx.note}</p>
                      )}
                      {isSafeImageDataUrl(trx.proofUrl) && (
                        <button
                          type="button"
                          onClick={() => setProofPreviewTrx(trx)}
                          className="mt-2 inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-2.5 text-[11px] font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1]/70"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>Lihat Bukti</span>
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      {!isTransfer && (
                        <button
                          type="button"
                          onClick={() => openEditMutationModal(trx)}
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                          aria-label="Edit mutasi"
                          title="Edit mutasi"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTrxTarget(trx)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        aria-label={isTransfer ? 'Hapus pasangan transfer' : 'Hapus mutasi'}
                        title={isTransfer ? 'Hapus kedua sisi transfer' : 'Hapus mutasi'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between border-t border-[#E5E7EB] pt-2 text-xs">
                    <span className="text-[#6B7280]">
                      Saldo:{' '}
                      <span className="font-mono font-semibold text-[#111827] tabular-nums">
                        {formatRupiah(runningBal)}
                      </span>
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        isInflow ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {isInflow ? '+' : '-'}
                      {formatRupiah(trx.amount)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls */}
        <TablePagination
          totalItems={displayedTransactions.length}
          currentPage={safeMutationPage}
          pageSize={mutationPageSize}
          onPageChange={setMutationPage}
          onPageSizeChange={(size) => {
            setMutationPageSize(size);
            setMutationPage(1);
          }}
          itemLabel="mutasi"
          idPrefix="wallet-mutation"
        />
      </section>

      {/* Add / Edit Wallet Modal */}
      {walletModalOpen && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="wallet-modal-title"
            onClick={() => setWalletModalOpen(false)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h2
                    id="wallet-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    {editingWallet ? 'Edit Dompet' : 'Tambah Dompet Baru'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Atur nama dompet, saldo awal, dan keterangan untuk memudahkan pencatatan kas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleWalletSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div>
                <label
                  htmlFor="wallet-name-input"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Nama Dompet
                </label>
                <input
                  id="wallet-name-input"
                  type="text"
                  value={walletName}
                  onChange={(e) => {
                    setWalletName(e.target.value);
                    if (walletFormError) setWalletFormError(null);
                  }}
                  placeholder="Contoh: Kas Tunai, Bank BCA, GoPay"
                  autoFocus
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="wallet-initial-input"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Saldo Awal (Rp)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#6B7280]">
                    Rp
                  </span>
                  <input
                    id="wallet-initial-input"
                    type="text"
                    inputMode="numeric"
                    value={
                      walletInitialRaw
                        ? formatPlainNumber(parseCurrencyDigits(walletInitialRaw))
                        : '0'
                    }
                    onChange={(e) => setWalletInitialRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3.5 pl-11 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="wallet-desc-input"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Deskripsi / Catatan (Opsional)
                </label>
                <input
                  id="wallet-desc-input"
                  type="text"
                  value={walletDesc}
                  onChange={(e) => setWalletDesc(e.target.value)}
                  placeholder="Contoh: Uang operasional harian di laci kasir"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>

              {/* Color Presets */}
              <div>
                <span className="mb-2 block text-xs font-semibold text-[#374151]">
                  Warna Dompet
                </span>
                <div className="flex flex-wrap gap-2">
                  {WALLET_COLOR_PRESETS.map((preset) => {
                    const active = walletColor === preset.hex;
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        onClick={() => setWalletColor(preset.hex)}
                        className={`flex h-9 w-9 items-center justify-center rounded-xl transition-transform active:scale-95 ${
                          active ? 'ring-2 ring-[#111827] ring-offset-2' : ''
                        }`}
                        style={{ backgroundColor: preset.hex }}
                        title={preset.label}
                        aria-label={`Pilih warna ${preset.label}`}
                      >
                        {active && <Check className="h-4 w-4 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Icon Presets */}
              <div>
                <span className="mb-2 block text-xs font-semibold text-[#374151]">
                  Ikon Dompet
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {WALLET_ICON_OPTIONS.map((opt) => {
                    const active = walletIcon === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setWalletIcon(opt.key)}
                        className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                            : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                        }`}
                      >
                        {renderWalletIcon(opt.key, 'h-4 w-4')}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {walletFormError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{walletFormError}</span>
                </div>
              )}

              </div>

              <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setWalletModalOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#115E59]"
                >
                  {editingWallet ? 'Simpan Perubahan' : 'Simpan Dompet'}
                </button>
              </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Wallet */}
      <ConfirmDialog
        open={deleteWalletTarget !== null}
        title="Hapus Dompet?"
        description={
          deleteWalletTarget
            ? deleteWalletMutationCount > 0
              ? `Dompet "${deleteWalletTarget.name}" masih memiliki ${deleteWalletMutationCount} riwayat mutasi. Menghapus dompet ini juga akan menghapus seluruh mutasi di dalamnya secara permanen.`
              : `Dompet "${deleteWalletTarget.name}" akan dihapus dari daftar dompet.`
            : ''
        }
        confirmLabel="Ya, Hapus Dompet"
        onCancel={() => setDeleteWalletTarget(null)}
        onConfirm={() => {
          if (deleteWalletTarget) {
            onDeleteWallet(deleteWalletTarget.id);
          }
          setDeleteWalletTarget(null);
        }}
      />

      {/* Proof Photo Lightbox Modal */}
      {proofPreviewTrx && isSafeImageDataUrl(proofPreviewTrx.proofUrl) && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[1020] flex items-center justify-center bg-black/75 p-2 backdrop-blur-[2px] sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="proof-lightbox-title"
            onClick={() => setProofPreviewTrx(null)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="proof-lightbox-title"
                  className="font-display text-base font-bold text-[#111827]"
                >
                  Bukti{' '}
                  {proofPreviewTrx.type === 'income'
                    ? 'Pemasukan'
                    : proofPreviewTrx.type === 'transfer_in'
                      ? 'Transfer Masuk'
                      : proofPreviewTrx.type === 'transfer_out'
                        ? 'Transfer Keluar'
                        : 'Pengeluaran'}
                  {proofPreviewTrx.amount > 0
                    ? ` · ${formatRupiah(proofPreviewTrx.amount)}`
                    : ''}
                </h2>
                <p className="mt-0.5 truncate text-xs text-[#6B7280]">
                  {proofPreviewTrx.date
                    ? formatDateOnly(`${proofPreviewTrx.date}T00:00:00`)
                    : 'Pratinjau'}
                  {walletStatsMap.get(proofPreviewTrx.walletId)?.wallet?.name
                    ? ` · ${walletStatsMap.get(proofPreviewTrx.walletId)?.wallet?.name}`
                    : ''}
                  {proofPreviewTrx.type === 'expense' && proofPreviewTrx.expenseCategory
                    ? ` · ${proofPreviewTrx.expenseCategory}`
                    : ''}
                  {proofPreviewTrx.type === 'income' && proofPreviewTrx.incomeSource
                    ? ` · ${proofPreviewTrx.incomeSource}`
                    : ''}
                </p>
                {proofPreviewTrx.note && (
                  <p className="mt-1 truncate text-xs font-medium text-[#374151]">
                    {proofPreviewTrx.note}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setProofPreviewTrx(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label="Tutup pratinjau bukti"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto bg-[#111827] p-4">
              <img
                src={proofPreviewTrx.proofUrl}
                alt="Foto bukti pembayaran atau transaksi"
                className="max-h-[68vh] w-auto max-w-full rounded-lg object-contain shadow-lg"
              />
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E5E7EB] bg-[#F9FAFB] px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <span className="text-[11px] font-medium text-[#6B7280]">
                Ukuran file: {formatKilobytes(estimateDataUrlSizeBytes(proofPreviewTrx.proofUrl))}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadProof(proofPreviewTrx)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59]"
                >
                  <Download className="h-4 w-4" />
                  <span>Download Gambar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProofPreviewTrx(null)}
                  className="inline-flex min-h-[38px] items-center rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
                >
                  Tutup
                </button>
              </div>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Edit Mutation Modal */}
      {editingTrx && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-mutation-modal-title"
            onClick={() => setEditingTrx(null)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h2
                    id="edit-mutation-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    Edit Mutasi Dompet
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Saldo dompet dan saldo berjalan otomatis dihitung ulang setelah disimpan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTrx(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup modal edit mutasi"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleEditMutationSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F3F4F6] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditType('income');
                    if (editError) setEditError(null);
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                    editType === 'income'
                      ? 'bg-[#0F766E] text-white shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  <span>Pemasukan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditType('expense');
                    if (editError) setEditError(null);
                  }}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                    editType === 'expense'
                      ? 'bg-[#B91C1C] text-white shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span>Pengeluaran</span>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Wallet */}
                <div>
                  <label
                    htmlFor="edit-trx-wallet"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Dompet
                  </label>
                  <select
                    id="edit-trx-wallet"
                    value={editWalletId}
                    onChange={(e) => setEditWalletId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date */}
                <div>
                  <label
                    htmlFor="edit-trx-date"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Tanggal
                  </label>
                  <input
                    id="edit-trx-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Amount */}
                <div>
                  <label
                    htmlFor="edit-trx-amount"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Nominal (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#6B7280]">
                      Rp
                    </span>
                    <input
                      id="edit-trx-amount"
                      type="text"
                      inputMode="numeric"
                      value={
                        editAmountRaw
                          ? formatPlainNumber(parseCurrencyDigits(editAmountRaw))
                          : ''
                      }
                      onChange={(e) => {
                        setEditAmountRaw(e.target.value.replace(/[^\d]/g, ''));
                        if (editError) setEditError(null);
                      }}
                      placeholder="0"
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3.5 pl-11 font-mono text-base font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Category / Source */}
                {editType === 'expense' ? (
                  <div>
                    <label
                      htmlFor="edit-trx-expense-cat"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Kategori Pengeluaran
                    </label>
                    <select
                      id="edit-trx-expense-cat"
                      value={editExpenseCategory}
                      onChange={(e) => setEditExpenseCategory(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    >
                      {editExpenseCategory &&
                        !expenseCategories.includes(editExpenseCategory) && (
                          <option value={editExpenseCategory}>{editExpenseCategory}</option>
                        )}
                      {expenseCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="edit-trx-income-source"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Sumber Pemasukan (Opsional)
                    </label>
                    <input
                      id="edit-trx-income-source"
                      type="text"
                      value={editIncomeSource}
                      onChange={(e) => setEditIncomeSource(e.target.value)}
                      placeholder="Contoh: QRIS, Tunai, Setoran Kasir"
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Note */}
              <div>
                <label
                  htmlFor="edit-trx-note"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Catatan Singkat (Opsional)
                </label>
                <input
                  id="edit-trx-note"
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Catatan mutasi..."
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>

              {/* Optional Proof Image */}
              <div>
                <label
                  htmlFor="edit-trx-proof-input"
                  className="mb-1.5 block text-xs font-semibold text-[#374151]"
                >
                  Bukti Pembayaran (Opsional)
                </label>
                <input
                  ref={editProofInputRef}
                  id="edit-trx-proof-input"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleEditProofFileChange(e)}
                  className="hidden"
                />

                {editProofLoading ? (
                  <div className="flex min-h-[60px] items-center justify-center gap-2 rounded-xl border border-dashed border-[#0F766E]/50 bg-[#F0FDFA] px-4 py-3 text-xs font-semibold text-[#0F766E]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Mengompres foto bukti...</span>
                  </div>
                ) : editProofUrl ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                    <button
                      type="button"
                      onClick={() =>
                        setProofPreviewTrx({
                          ...editingTrx,
                          walletId: editWalletId,
                          type: editType,
                          amount: parseCurrencyDigits(editAmountRaw),
                          expenseCategory: editType === 'expense' ? editExpenseCategory : '',
                          incomeSource: editType === 'income' ? editIncomeSource : '',
                          date: editDate,
                          note: editNote.trim(),
                          proofUrl: editProofUrl,
                        })
                      }
                      className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#D1D5DB] bg-white"
                      title="Klik untuk memperbesar pratinjau"
                    >
                      <img
                        src={editProofUrl}
                        alt="Pratinjau bukti transaksi"
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    </button>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#111827]">
                        {editProofName || 'Bukti transaksi'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6B7280]">
                        Ukuran: {formatKilobytes(estimateDataUrlSizeBytes(editProofUrl))}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => editProofInputRef.current?.click()}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Ganti Foto</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearEditProof}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEE2E2]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Hapus Foto</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => editProofInputRef.current?.click()}
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-3 text-xs font-semibold text-[#374151] hover:border-[#0F766E] hover:bg-[#F0FDFA]/60"
                  >
                    <ImagePlus className="h-4 w-4 shrink-0 text-[#0F766E]" />
                    <span>Upload Foto Bukti Pembayaran</span>
                  </button>
                )}

                {editProofError && (
                  <p className="mt-1.5 text-[11px] font-semibold text-[#B91C1C]">
                    {editProofError}
                  </p>
                )}
              </div>

              {editError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              </div>

              <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setEditingTrx(null)}
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editProofLoading}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-50"
                >
                  Simpan Perubahan
                </button>
              </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Mutation / Paired Transfer */}
      <ConfirmDialog
        open={deleteTrxTarget !== null}
        title={
          deleteTrxTarget &&
          (deleteTrxTarget.type === 'transfer_in' ||
            deleteTrxTarget.type === 'transfer_out')
            ? 'Hapus Transfer Antar Dompet?'
            : 'Hapus Mutasi?'
        }
        description={
          deleteTrxTarget
            ? deleteTrxTarget.type === 'transfer_in' ||
              deleteTrxTarget.type === 'transfer_out'
              ? `Kedua sisi transfer sebesar ${formatRupiah(
                  deleteTrxTarget.amount
                )} (dompet asal & dompet tujuan) akan dihapus bersamaan secara atomik agar total saldo semua dompet tetap akurat.`
              : `Mutasi ${
                  deleteTrxTarget.type === 'income' ? 'Pemasukan' : 'Pengeluaran'
                } sebesar ${formatRupiah(
                  deleteTrxTarget.amount
                )} akan dihapus dan saldo dompet akan dihitung ulang secara otomatis.`
            : ''
        }
        confirmLabel={
          deleteTrxTarget &&
          (deleteTrxTarget.type === 'transfer_in' ||
            deleteTrxTarget.type === 'transfer_out')
            ? 'Ya, Hapus Transfer'
            : 'Ya, Hapus Mutasi'
        }
        onCancel={() => setDeleteTrxTarget(null)}
        onConfirm={() => {
          if (deleteTrxTarget) {
            onDeleteWalletTransaction(deleteTrxTarget.id);
          }
          setDeleteTrxTarget(null);
        }}
      />
      </>
      )}
    </div>
  );
}
