import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  History,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  StockItem,
  StockOpnameLog,
  StockOpnameSession,
  StockOpnameSubmission,
  StockOpnameSubmissionStatus,
  StockUnit,
  UserProfile,
} from '../types';
import { formatDateOnly, formatDateTime, formatTimeOnly } from '../utils/format';
import {
  StockItemPayload,
  StockOpnameSessionPayload,
  StockOpnameStagePayload,
} from '../lib/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import {
  KasirShiftOpnameWizard,
  ShiftOpnameSessionsQueue,
} from './ShiftStockOpnamePanel';

interface StockOpnameViewProps {
  stockItems: StockItem[];
  stockOpnameLogs: StockOpnameLog[];
  stockOpnameSubmissions: StockOpnameSubmission[];
  userProfile: UserProfile | null;
  onCreateStockItem: (payload: StockItemPayload) => Promise<void>;
  onUpdateStockItem: (existing: StockItem, payload: StockItemPayload) => Promise<void>;
  onDeleteStockItem: (itemId: string) => Promise<void>;
  onSubmitStockOpname: (payload: StockOpnameSessionPayload) => Promise<void>;
  onSubmitStockOpnameSubmission: (payload: StockOpnameSessionPayload) => Promise<void>;
  onApproveStockOpnameSubmission: (submissionId: string, ownerNote: string) => Promise<void>;
  onRejectStockOpnameSubmission: (submissionId: string, ownerNote: string) => Promise<void>;
  onDeleteStockOpnameSubmission: (submissionId: string) => Promise<void>;
  onDeleteStockOpnameLog: (logId: string) => Promise<void>;
  requestedSubTab?: { tab: StockSubTab; nonce: number } | null;
  onSubTabChange?: (tab: StockSubTab) => void;
  cashierUsers?: UserProfile[];
  onToggleCashierStockOpnamePermission?: (
    cashier: UserProfile,
    enabled: boolean
  ) => Promise<void>;
  stockOpnameSessions?: StockOpnameSession[];
  stockItemsError?: string | null;
  onOpenShiftSession?: (date: string) => Promise<StockOpnameSession>;
  onSubmitShiftOpening?: (sessionId: string, payload: StockOpnameStagePayload) => Promise<void>;
  onSubmitShiftClosing?: (sessionId: string, payload: StockOpnameStagePayload) => Promise<void>;
  onApproveShiftSession?: (sessionId: string, ownerNote: string) => Promise<void>;
  onRejectShiftSession?: (sessionId: string, ownerNote: string) => Promise<void>;
  onToggleShiftBypass?: (sessionId: string, enabled: boolean) => Promise<void>;
  onDeleteShiftSession?: (sessionId: string) => Promise<void>;
}

export type StockSubTab = 'master' | 'opname' | 'history';
type SubmissionStatusFilter = 'all' | StockOpnameSubmissionStatus;

const STOCK_UNITS: { id: StockUnit; label: string }[] = [
  { id: 'pcs', label: 'pcs' },
  { id: 'gr', label: 'gr' },
  { id: 'pack', label: 'pack' },
  { id: 'box', label: 'box' },
  { id: 'ml', label: 'ml' },
  { id: 'liter', label: 'liter' },
];

const STOCK_CATEGORIES = [
  'Bahan Baku',
  'Mie & Kemasan',
  'Bumbu & Topping',
  'Minuman',
  'Alat & Lainnya',
];

function getLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value)
    ? value.toLocaleString('id-ID')
    : value.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function parseQtyInput(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

export function StockOpnameView({
  stockItems,
  stockOpnameLogs,
  stockOpnameSubmissions,
  userProfile,
  onCreateStockItem,
  onUpdateStockItem,
  onDeleteStockItem,
  onSubmitStockOpname,
  onSubmitStockOpnameSubmission,
  onApproveStockOpnameSubmission,
  onRejectStockOpnameSubmission,
  onDeleteStockOpnameSubmission,
  onDeleteStockOpnameLog,
  requestedSubTab,
  onSubTabChange,
  cashierUsers = [],
  onToggleCashierStockOpnamePermission,
  stockOpnameSessions = [],
  stockItemsError = null,
  onOpenShiftSession,
  onSubmitShiftOpening,
  onSubmitShiftClosing,
  onApproveShiftSession,
  onRejectShiftSession,
  onToggleShiftBypass,
  onDeleteShiftSession,
}: StockOpnameViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );
  const isKasir = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'kasir'
  );
  const canInputStockOpname = isOwner || (isKasir && userProfile?.canInputStockOpname === true);
  const canAccess = isOwner || isKasir;

  const [subTab, setSubTab] = useState<StockSubTab>(() => {
    if (requestedSubTab) {
      if (!isOwner && requestedSubTab.tab === 'master') return 'opname';
      return requestedSubTab.tab;
    }
    return isOwner ? 'master' : 'opname';
  });

  // Sync externally requested sub-tab (e.g. Kasir navbar dropdown)
  useEffect(() => {
    if (!requestedSubTab) return;
    const nextTab =
      !isOwner && requestedSubTab.tab === 'master' ? 'opname' : requestedSubTab.tab;
    setSubTab(nextTab);
  }, [requestedSubTab, isOwner]);

  // Force Kasir away from 'master' tab defensively
  useEffect(() => {
    if (!isOwner && subTab === 'master') {
      setSubTab('opname');
    }
  }, [isOwner, subTab]);

  // Notify parent when active sub-tab changes
  useEffect(() => {
    onSubTabChange?.(subTab);
  }, [subTab, onSubTabChange]);

  // Master item filter state
  const [masterSearch, setMasterSearch] = useState('');
  const [masterCategory, setMasterCategory] = useState('Semua');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  // Item CRUD modal state
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<StockItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('Bahan Baku');
  const [formUnit, setFormUnit] = useState<StockUnit>('pcs');
  const [formCurrentStock, setFormCurrentStock] = useState('0');
  const [formMinStock, setFormMinStock] = useState('');
  const [formNote, setFormNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingItem, setSavingItem] = useState(false);

  // Delete item / log / submission confirmation
  const [deleteItemTarget, setDeleteItemTarget] = useState<StockItem | null>(null);
  const [deleteLogTarget, setDeleteLogTarget] = useState<StockOpnameLog | null>(null);
  const [deleteSubTarget, setDeleteSubTarget] = useState<StockOpnameSubmission | null>(null);

  // Opname session form state
  const [opnameDate, setOpnameDate] = useState(() => getLocalDateInput(new Date()));
  const [opnameNote, setOpnameNote] = useState('');
  const [opnameSearch, setOpnameSearch] = useState('');
  const [physicalInputs, setPhysicalInputs] = useState<Record<string, string>>({});
  const [itemNotesInputs, setItemNotesInputs] = useState<Record<string, string>>({});
  const [opnameError, setOpnameError] = useState<string | null>(null);
  const [confirmFillSystem, setConfirmFillSystem] = useState(false);
  const [confirmSaveOpname, setConfirmSaveOpname] = useState(false);
  const [savingOpname, setSavingOpname] = useState(false);

  // History & Submission Queue filter state
  const [historySearch, setHistorySearch] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionStatusFilter>('pending');
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});
  const [expandedSubIds, setExpandedSubIds] = useState<Record<string, boolean>>({});

  // Owner Review Modal (Approve / Reject)
  const [reviewAction, setReviewAction] = useState<{
    mode: 'approve' | 'reject';
    submission: StockOpnameSubmission;
  } | null>(null);
  const [reviewOwnerNote, setReviewOwnerNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [processingReview, setProcessingReview] = useState(false);

  // Owner cashier Stock Opname permission toggle panel
  const [permPanelOpen, setPermPanelOpen] = useState(false);
  const [togglingPermUid, setTogglingPermUid] = useState<string | null>(null);
  const [permError, setPermError] = useState<string | null>(null);
  const [requestedShiftDate, setRequestedShiftDate] = useState<string | null>(null);

  // Close modals on Escape
  useEffect(() => {
    if (!itemModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingItem) setItemModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [itemModalOpen, savingItem]);

  useEffect(() => {
    if (!reviewAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !processingReview) {
        setReviewAction(null);
        setReviewError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reviewAction, processingReview]);

  const categories = useMemo(() => {
    const set = new Set<string>(STOCK_CATEGORIES);
    for (const item of stockItems) {
      if (item.category?.trim()) set.add(item.category.trim());
    }
    return ['Semua', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'id'))];
  }, [stockItems]);

  const lowStockCount = useMemo(
    () =>
      stockItems.filter(
        (item) =>
          item.minStock !== null &&
          typeof item.minStock === 'number' &&
          item.currentStock <= item.minStock
      ).length,
    [stockItems]
  );

  const filteredMasterItems = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    return stockItems.filter((item) => {
      const matchCat = masterCategory === 'Semua' || item.category === masterCategory;
      const isLow =
        item.minStock !== null &&
        typeof item.minStock === 'number' &&
        item.currentStock <= item.minStock;
      const matchLow = !onlyLowStock || isLow;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q);
      return matchCat && matchLow && matchQuery;
    });
  }, [stockItems, masterSearch, masterCategory, onlyLowStock]);

  const filteredOpnameItems = useMemo(() => {
    const q = opnameSearch.trim().toLowerCase();
    if (!q) return stockItems;
    return stockItems.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.unit.toLowerCase().includes(q)
    );
  }, [stockItems, opnameSearch]);

  const opnameSummary = useMemo(() => {
    let counted = 0;
    let shortage = 0;
    let surplus = 0;
    let matched = 0;
    const entries: { itemId: string; physicalStock: number; note?: string }[] = [];

    for (const item of stockItems) {
      const raw = physicalInputs[item.id] ?? '';
      if (!raw.trim()) continue;
      const parsed = parseQtyInput(raw);
      if (parsed === null) continue;
      counted += 1;
      const diff = Math.round((parsed - item.currentStock) * 100) / 100;
      if (diff < 0) shortage += 1;
      else if (diff > 0) surplus += 1;
      else matched += 1;
      entries.push({
        itemId: item.id,
        physicalStock: parsed,
        note: (itemNotesInputs[item.id] || '').trim(),
      });
    }
    return { counted, shortage, surplus, matched, entries };
  }, [stockItems, physicalInputs, itemNotesInputs]);

  const stockItemById = useMemo(
    () => new Map(stockItems.map((i) => [i.id, i])),
    [stockItems]
  );

  const visibleSubmissions = useMemo(() => {
    if (isOwner) return stockOpnameSubmissions;
    if (!userProfile?.uid) return [];
    return stockOpnameSubmissions.filter((s) => s.submittedByUid === userProfile.uid);
  }, [isOwner, stockOpnameSubmissions, userProfile?.uid]);

  const submissionCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const s of visibleSubmissions) {
      if (s.status === 'pending') pending += 1;
      else if (s.status === 'approved') approved += 1;
      else rejected += 1;
    }
    return { pending, approved, rejected, total: visibleSubmissions.length };
  }, [visibleSubmissions]);

  const visibleSessions = useMemo(() => {
    if (isOwner) return stockOpnameSessions;
    if (!userProfile?.uid) return [];
    return stockOpnameSessions.filter((s) => s.cashierUid === userProfile.uid);
  }, [isOwner, stockOpnameSessions, userProfile?.uid]);

  const sessionCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const s of visibleSessions) {
      if (s.status === 'pending_approval') pending += 1;
      else if (s.status === 'approved') approved += 1;
      else if (s.status === 'rejected') rejected += 1;
    }
    return { pending, approved, rejected, total: visibleSessions.length };
  }, [visibleSessions]);

  const totalPendingCount = sessionCounts.pending + submissionCounts.pending;
  const totalHistoryCount = sessionCounts.total + submissionCounts.total;
  const totalApprovedCount = sessionCounts.approved + submissionCounts.approved;
  const totalRejectedCount = sessionCounts.rejected + submissionCounts.rejected;

  const filteredSubmissions = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return visibleSubmissions.filter((sub) => {
      if (isOwner && submissionFilter !== 'all' && sub.status !== submissionFilter) {
        return false;
      }
      if (!isOwner && submissionFilter !== 'all' && sub.status !== submissionFilter) {
        return false;
      }
      if (historyDateFilter && sub.date !== historyDateFilter) return false;
      if (!q) return true;
      const inNote = (sub.note || '').toLowerCase().includes(q);
      const inOwnerNote = (sub.ownerNote || '').toLowerCase().includes(q);
      const inActor = (sub.submittedByName || '').toLowerCase().includes(q);
      const inDate = (sub.date || '').toLowerCase().includes(q);
      const inItems = sub.entries.some((e) =>
        e.itemName.toLowerCase().includes(q)
      );
      return inNote || inOwnerNote || inActor || inDate || inItems;
    });
  }, [visibleSubmissions, isOwner, submissionFilter, historySearch, historyDateFilter]);

  const filteredHistoryLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return stockOpnameLogs.filter((log) => {
      if (historyDateFilter && log.date !== historyDateFilter) return false;
      if (!q) return true;
      const inNote = (log.note || '').toLowerCase().includes(q);
      const inActor = (log.createdByName || '').toLowerCase().includes(q);
      const inDate = (log.date || '').toLowerCase().includes(q);
      const inItems = log.entries.some((e) =>
        e.itemName.toLowerCase().includes(q)
      );
      return inNote || inActor || inDate || inItems;
    });
  }, [stockOpnameLogs, historySearch, historyDateFilter]);

  if (!canAccess) {
    return <OwnerAccessDenied featureName="Stock Opname" userProfile={userProfile} />;
  }

  const openAddItemModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormCategory('Bahan Baku');
    setFormUnit('pcs');
    setFormCurrentStock('0');
    setFormMinStock('');
    setFormNote('');
    setFormError(null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: StockItem) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(item.category || 'Bahan Baku');
    setFormUnit(item.unit);
    setFormCurrentStock(String(item.currentStock));
    setFormMinStock(item.minStock !== null ? String(item.minStock) : '');
    setFormNote(item.note || '');
    setFormError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (savingItem) return;

    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Nama item stok wajib diisi.');
      return;
    }

    const parsedCurrent = parseQtyInput(formCurrentStock);
    if (parsedCurrent === null) {
      setFormError('Saldo stok harus berupa angka >= 0.');
      return;
    }

    let parsedMin: number | null = null;
    if (formMinStock.trim()) {
      const m = parseQtyInput(formMinStock);
      if (m === null) {
        setFormError('Batas minimum stok harus berupa angka >= 0.');
        return;
      }
      parsedMin = m;
    }

    const payload: StockItemPayload = {
      name: cleanName,
      category: formCategory.trim() || 'Bahan Baku',
      unit: formUnit,
      currentStock: parsedCurrent,
      minStock: parsedMin,
      note: formNote.trim(),
    };

    setSavingItem(true);
    setFormError(null);
    try {
      if (editingItem) {
        await onUpdateStockItem(editingItem, payload);
      } else {
        await onCreateStockItem(payload);
      }
      setItemModalOpen(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan item stok.'
      );
    } finally {
      setSavingItem(false);
    }
  };

  const handleFillAllSystem = () => {
    const next: Record<string, string> = {};
    for (const item of stockItems) {
      next[item.id] = String(item.currentStock);
    }
    setPhysicalInputs(next);
    setOpnameError(null);
    setConfirmFillSystem(false);
  };

  const handleClearOpnameInputs = () => {
    setPhysicalInputs({});
    setItemNotesInputs({});
    setOpnameNote('');
    setOpnameError(null);
  };

  const handleTriggerSaveOpname = () => {
    if (!canInputStockOpname) {
      setOpnameError('Menunggu izin Stock Opname dari Owner.');
      return;
    }
    if (!opnameDate) {
      setOpnameError('Tanggal stock opname wajib dipilih.');
      return;
    }
    if (opnameSummary.entries.length === 0) {
      setOpnameError('Isi minimal 1 item stok fisik sebelum menyimpan.');
      return;
    }
    setOpnameError(null);
    setConfirmSaveOpname(true);
  };

  const handleConfirmSaveOpname = async () => {
    setConfirmSaveOpname(false);
    if (!canInputStockOpname) {
      setOpnameError('Menunggu izin Stock Opname dari Owner.');
      return;
    }
    setSavingOpname(true);
    setOpnameError(null);
    try {
      const payload: StockOpnameSessionPayload = {
        date: opnameDate,
        note: opnameNote.trim(),
        entries: opnameSummary.entries,
      };
      if (isOwner) {
        await onSubmitStockOpname(payload);
      } else {
        await onSubmitStockOpnameSubmission(payload);
        setSubmissionFilter('pending');
      }
      setPhysicalInputs({});
      setItemNotesInputs({});
      setOpnameNote('');
      setSubTab('history');
    } catch (error) {
      setOpnameError(
        error instanceof Error
          ? error.message
          : isOwner
            ? 'Gagal menyimpan sesi stock opname.'
            : 'Gagal mengirim pengajuan stock opname.'
      );
    } finally {
      setSavingOpname(false);
    }
  };

  const openReviewModal = (mode: 'approve' | 'reject', submission: StockOpnameSubmission) => {
    setReviewAction({ mode, submission });
    setReviewOwnerNote('');
    setReviewError(null);
  };

  const handleConfirmReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewAction || processingReview) return;
    setProcessingReview(true);
    setReviewError(null);
    try {
      if (reviewAction.mode === 'approve') {
        await onApproveStockOpnameSubmission(
          reviewAction.submission.id,
          reviewOwnerNote.trim()
        );
      } else {
        await onRejectStockOpnameSubmission(
          reviewAction.submission.id,
          reviewOwnerNote.trim()
        );
      }
      setReviewAction(null);
      setReviewOwnerNote('');
    } catch (error) {
      setReviewError(
        error instanceof Error
          ? error.message
          : 'Gagal memproses pengajuan stock opname.'
      );
    } finally {
      setProcessingReview(false);
    }
  };

  const toggleExpandLog = (logId: string) => {
    setExpandedLogIds((prev) => ({ ...prev, [logId]: !prev[logId] }));
  };

  const toggleExpandSub = (subId: string) => {
    setExpandedSubIds((prev) => ({ ...prev, [subId]: !prev[subId] }));
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-4 py-5 pb-24 sm:px-6 md:pb-8">
      {/* Header */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
            Stock Opname
          </h1>
          <p className="mt-0.5 text-xs text-[#6B7280] sm:text-sm">
            {isOwner
              ? 'Khusus Owner · Kelola stok bahan baku, kemasan, & review pengajuan opname dari Kasir.'
              : 'Mode Kasir · Input hitungan fisik untuk diajukan ke Owner. Stok sistem baru berubah setelah disetujui.'}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={openAddItemModal}
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Item Stok</span>
          </button>
        )}
      </section>

      {/* Summary KPIs */}
      {isOwner ? (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">Total Item Stok</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDFA] text-[#0F766E]">
                <Package className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
              {stockItems.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              Item bahan baku &amp; perlengkapan terdaftar
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubTab('master');
              setOnlyLowStock((prev) => !prev);
            }}
            className={`rounded-2xl border p-4 text-left shadow-xs transition-colors ${
              lowStockCount > 0
                ? 'border-[#FCD34D] bg-[#FFFBEB]/60 hover:bg-[#FFFBEB]'
                : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">
                Perlu Restok (Menipis)
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  lowStockCount > 0
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#F3F4F6] text-[#6B7280]'
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p
              className={`mt-2 font-display text-2xl font-bold tabular-nums ${
                lowStockCount > 0 ? 'text-[#B45309]' : 'text-[#111827]'
              }`}
            >
              {lowStockCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {lowStockCount > 0
                ? 'Klik untuk filter item di bawah batas min.'
                : 'Semua stok berada di atas batas minimum'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('history');
              if (submissionCounts.pending > 0) setSubmissionFilter('pending');
            }}
            className={`rounded-2xl border p-4 text-left shadow-xs transition-colors ${
              totalPendingCount > 0
                ? 'border-[#F59E0B] bg-[#FFFBEB] hover:bg-[#FEF3C7]/70'
                : 'border-[#E5E7EB] bg-white hover:bg-[#F9FAFB]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">
                {totalPendingCount > 0
                  ? 'Pengajuan Kasir Menunggu'
                  : 'Sesi Opname Tercatat'}
              </span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                  totalPendingCount > 0
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#EFF6FF] text-[#1D4ED8]'
                }`}
              >
                {totalPendingCount > 0 ? (
                  <Clock className="h-4 w-4" />
                ) : (
                  <History className="h-4 w-4" />
                )}
              </span>
            </div>
            <p
              className={`mt-2 font-display text-2xl font-bold tabular-nums ${
                totalPendingCount > 0 ? 'text-[#B45309]' : 'text-[#111827]'
              }`}
            >
              {totalPendingCount > 0 ? totalPendingCount : stockOpnameLogs.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {totalPendingCount > 0
                ? 'Klik untuk meninjau & terapkan stok'
                : stockOpnameLogs[0]
                  ? `Terakhir: ${formatDateOnly(stockOpnameLogs[0].date)}`
                  : 'Belum ada sesi opname'}
            </p>
          </button>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">Item Siap Dihitung</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F0FDFA] text-[#0F766E]">
                <Package className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
              {stockItems.length}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {canInputStockOpname
                ? 'Izin input opname aktif (2 tahap: Datang & Pulang)'
                : 'Menunggu izin Stock Opname dari Owner'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubTab('history');
              setSubmissionFilter('pending');
            }}
            className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB]/60 p-4 text-left shadow-xs transition-colors hover:bg-[#FFFBEB]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">Menunggu Review Owner</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#B45309] tabular-nums">
              {totalPendingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              Pengajuan menunggu persetujuan
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setSubTab('history');
              setSubmissionFilter('all');
            }}
            className="rounded-2xl border border-[#E5E7EB] bg-white p-4 text-left shadow-xs transition-colors hover:bg-[#F9FAFB]"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-xs font-semibold text-[#6B7280]">Riwayat Pengajuan Saya</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                <History className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
              {totalHistoryCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[#6B7280]">
              {totalApprovedCount} disetujui · {totalRejectedCount} ditolak
            </p>
          </button>
        </section>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1">
        {isOwner && (
          <button
            type="button"
            onClick={() => setSubTab('master')}
            className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none sm:px-4 ${
              subTab === 'master'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            <Package className="h-3.5 w-3.5" />
            <span>Master Item Stok</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('opname')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none sm:px-4 ${
            subTab === 'opname'
              ? 'bg-white text-[#0F766E] shadow-xs'
              : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          {canInputStockOpname ? (
            <ClipboardCheck className="h-3.5 w-3.5" />
          ) : (
            <Lock className="h-3.5 w-3.5 text-[#B45309]" />
          )}
          <span>Input Stock Opname</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none sm:px-4 ${
            subTab === 'history'
              ? 'bg-white text-[#1D4ED8] shadow-xs'
              : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          <span>{isOwner ? 'Riwayat Opname' : 'Riwayat Pengajuan'}</span>
          {totalPendingCount > 0 && (
            <span className="rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {totalPendingCount}
            </span>
          )}
        </button>
      </div>

      {/* Owner Quick Toggle Panel: Izin Input Stock Opname Kasir */}
      {isOwner && onToggleCashierStockOpnamePermission && cashierUsers.length > 0 && (
        <section className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
          <button
            type="button"
            onClick={() => setPermPanelOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F9FAFB]"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F0FDFA] text-[#0F766E]">
                <Users className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#111827] sm:text-sm">
                  Izin Input Stock Opname Kasir
                </p>
                <p className="truncate text-[11px] text-[#6B7280] tabular-nums">
                  {cashierUsers.filter((u) => u.canInputStockOpname).length} dari{' '}
                  {cashierUsers.length} akun Kasir diizinkan mengajukan opname
                </p>
              </div>
            </div>
            {permPanelOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#6B7280]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#6B7280]" />
            )}
          </button>

          {permPanelOpen && (
            <div className="border-t border-[#E5E7EB] px-4 py-3">
              {permError && (
                <p className="mb-2 text-xs font-semibold text-[#B91C1C]" role="alert">
                  {permError}
                </p>
              )}
              <div className="divide-y divide-[#F3F4F6]">
                {cashierUsers.map((cashier) => {
                  const enabled = Boolean(cashier.canInputStockOpname);
                  const busy = togglingPermUid === cashier.uid;
                  return (
                    <div
                      key={cashier.uid}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#111827] sm:text-sm">
                            {cashier.name}
                          </span>
                          {!cashier.isActive && (
                            <span className="rounded bg-[#F3F4F6] px-1.5 py-0.5 text-[10px] font-semibold text-[#6B7280]">
                              Nonaktif
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-[#6B7280]">
                          {cashier.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Izinkan Input Stock Opname untuk ${cashier.name}`}
                        disabled={busy}
                        onClick={() => {
                          setTogglingPermUid(cashier.uid);
                          setPermError(null);
                          void onToggleCashierStockOpnamePermission(cashier, !enabled)
                            .catch((err) => {
                              setPermError(
                                err instanceof Error
                                  ? err.message
                                  : 'Gagal memperbarui izin Stock Opname.'
                              );
                            })
                            .finally(() => setTogglingPermUid(null));
                        }}
                        className="inline-flex shrink-0 items-center gap-2 disabled:opacity-60"
                      >
                        {busy && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                        )}
                        <span
                          className={`text-[11px] font-bold ${
                            enabled ? 'text-[#0F766E]' : 'text-[#6B7280]'
                          }`}
                        >
                          {enabled ? 'Diizinkan' : 'Terkunci'}
                        </span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                            enabled ? 'bg-[#0F766E]' : 'bg-[#D1D5DB]'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2.5 text-[11px] text-[#6B7280]">
                Pengaturan ini juga tersedia di menu <strong>Manajemen → Karyawan</strong>. Pengajuan kasir tetap wajib disetujui Owner sebelum stok berubah.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ---------- SUB-TAB 1: MASTER ITEM STOK (Khusus Owner) ---------- */}
      {isOwner && subTab === 'master' && (
        <section className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={masterSearch}
                onChange={(e) => setMasterSearch(e.target.value)}
                placeholder="Cari item stok, satuan, atau catatan..."
                className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-8 pl-9 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
              {masterSearch && (
                <button
                  type="button"
                  onClick={() => setMasterSearch('')}
                  className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={masterCategory}
              onChange={(e) => setMasterCategory(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] focus:border-[#0F766E] focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'Semua' ? 'Semua Kategori' : cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlyLowStock((v) => !v)}
              className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                onlyLowStock
                  ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]'
                  : 'border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Hanya Menipis</span>
            </button>
          </div>

          {filteredMasterItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
              <Package className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
              <p className="text-sm font-semibold text-[#111827]">
                {stockItems.length === 0
                  ? 'Belum ada item stok tercatat'
                  : 'Tidak ada item stok yang cocok dengan filter'}
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {stockItems.length === 0
                  ? 'Tambahkan bahan baku seperti Mie Goreng Indomie (pcs/pack), bumbu (gr), atau minuman (ml/liter).'
                  : 'Coba ubah kata kunci pencarian atau matikan filter stok menipis.'}
              </p>
              {stockItems.length === 0 && (
                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Item Pertama</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-3">Item Stok</th>
                        <th className="px-4 py-3">Kategori</th>
                        <th className="px-4 py-3">Satuan</th>
                        <th className="px-4 py-3 text-right">Stok Terkini</th>
                        <th className="px-4 py-3 text-right">Batas Min.</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Diperbarui</th>
                        <th className="px-4 py-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {filteredMasterItems.map((item) => {
                        const isEmpty = item.currentStock <= 0;
                        const isLow =
                          !isEmpty &&
                          item.minStock !== null &&
                          item.currentStock <= item.minStock;
                        return (
                          <tr key={item.id} className="hover:bg-[#F9FAFB]">
                            <td className="px-4 py-3.5">
                              <div className="font-bold text-[#111827]">{item.name}</div>
                              {item.note && (
                                <p className="mt-0.5 max-w-[260px] truncate text-[11px] text-[#6B7280]">
                                  {item.note}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-[#4B5563]">
                              {item.category}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#374151]">
                                {item.unit}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-bold text-[#111827] tabular-nums">
                              {formatQty(item.currentStock)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-[#6B7280] tabular-nums">
                              {item.minStock !== null ? formatQty(item.minStock) : '—'}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              {isEmpty ? (
                                <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-bold text-[#B91C1C]">
                                  Habis
                                </span>
                              ) : isLow ? (
                                <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-2 py-0.5 text-[10.5px] font-bold text-[#92400E]">
                                  Menipis
                                </span>
                              ) : (
                                <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-bold text-[#047857]">
                                  Aman
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-[11px] text-[#6B7280] tabular-nums">
                              {formatDateTime(item.updatedAt)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditItemModal(item)}
                                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#4B5563] hover:border-[#99F6E4] hover:bg-[#F0FDFA] hover:text-[#0F766E]"
                                  aria-label={`Edit item ${item.name}`}
                                  title="Edit item stok"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteItemTarget(item)}
                                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                  aria-label={`Hapus item ${item.name}`}
                                  title="Hapus item stok"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {filteredMasterItems.map((item) => {
                  const isEmpty = item.currentStock <= 0;
                  const isLow =
                    !isEmpty &&
                    item.minStock !== null &&
                    item.currentStock <= item.minStock;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#E5E7EB] bg-white p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[#111827]">
                              {item.name}
                            </span>
                            {isEmpty ? (
                              <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                                Habis
                              </span>
                            ) : isLow ? (
                              <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                                Menipis
                              </span>
                            ) : (
                              <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-bold text-[#047857]">
                                Aman
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">
                            {item.category}
                            {item.minStock !== null && (
                              <span> · Min. {formatQty(item.minStock)} {item.unit}</span>
                            )}
                          </p>
                          {item.note && (
                            <p className="mt-1 text-[11px] text-[#4B5563]">{item.note}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-base font-bold text-[#111827] tabular-nums">
                            {formatQty(item.currentStock)}
                          </div>
                          <div className="font-mono text-[10.5px] font-semibold text-[#6B7280]">
                            {item.unit}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#F3F4F6] pt-2.5">
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteItemTarget(item)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* ---------- SUB-TAB 2: INPUT STOCK OPNAME ---------- */}
      {subTab === 'opname' && (
        <section className="space-y-4">
          {!canInputStockOpname ? (
            <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-5 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
                <Lock className="h-6 w-6" />
              </div>
              <h2 className="font-display text-base font-bold text-[#92400E] sm:text-lg">
                Menunggu izin Stock Opname dari Owner.
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs text-[#92400E]/90 sm:text-sm">
                Akun Anda saat ini belum diizinkan mengisi atau mengirim pengajuan Stock Opname. Anda tetap bisa memantau status pengajuan sebelumnya di tab Riwayat Pengajuan.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('history')}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#92400E] shadow-xs ring-1 ring-[#FCD34D] transition-colors hover:bg-[#FEF3C7]"
              >
                <History className="h-4 w-4" />
                <span>Lihat Riwayat Pengajuan</span>
              </button>
            </div>
          ) : !isOwner &&
            userProfile &&
            onOpenShiftSession &&
            onSubmitShiftOpening &&
            onSubmitShiftClosing ? (
            <KasirShiftOpnameWizard
              stockItems={stockItems}
              stockItemsError={stockItemsError}
              sessions={visibleSessions}
              userProfile={userProfile}
              requestedDate={requestedShiftDate}
              onOpenSession={onOpenShiftSession}
              onSubmitOpening={onSubmitShiftOpening}
              onSubmitClosing={onSubmitShiftClosing}
              onGoToHistory={() => setSubTab('history')}
            />
          ) : stockItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
              <ClipboardCheck className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
              <p className="text-sm font-semibold text-[#111827]">
                Belum ada item stok untuk dihitung
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                {isOwner
                  ? 'Tambahkan master item stok terlebih dahulu sebelum memulai sesi stock opname.'
                  : 'Minta Owner menambahkan master item stok terlebih dahulu sebelum melakukan stock opname.'}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Item Stok</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Session Header */}
              <div className="grid gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:grid-cols-[200px_1fr]">
                <div>
                  <label
                    htmlFor="opname-date"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Tanggal Opname
                  </label>
                  <input
                    id="opname-date"
                    type="date"
                    value={opnameDate}
                    onChange={(e) => {
                      setOpnameDate(e.target.value);
                      setOpnameError(null);
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="opname-note"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Catatan Sesi (Opsional)
                  </label>
                  <input
                    id="opname-note"
                    type="text"
                    value={opnameNote}
                    onChange={(e) => setOpnameNote(e.target.value)}
                    maxLength={400}
                    placeholder="Contoh: Opname akhir pekan / pengecekan stok malam"
                    className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              {/* Search & Quick Fill Bar */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1 sm:max-w-md">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    type="text"
                    value={opnameSearch}
                    onChange={(e) => setOpnameSearch(e.target.value)}
                    placeholder="Cari item dalam sesi opname..."
                    className="min-h-[38px] w-full rounded-xl border border-[#D1D5DB] bg-white py-1.5 pr-8 pl-9 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmFillSystem(true)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Samakan ke Sistem</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearOpnameInputs}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Kosongkan</span>
                  </button>
                </div>
              </div>

              {/* Count Table */}
              <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                <div className="divide-y divide-[#F3F4F6]">
                  {filteredOpnameItems.map((item) => {
                    const rawVal = physicalInputs[item.id] ?? '';
                    const parsedVal = rawVal.trim() ? parseQtyInput(rawVal) : null;
                    const diff =
                      parsedVal !== null
                        ? Math.round((parsedVal - item.currentStock) * 100) / 100
                        : null;

                    return (
                      <div
                        key={item.id}
                        className={`grid grid-cols-1 gap-3 p-4 lg:grid-cols-[1.4fr_110px_140px_150px_1fr] lg:items-center ${
                          diff !== null && diff < 0
                            ? 'bg-[#FEF2F2]/40'
                            : diff !== null && diff > 0
                              ? 'bg-[#ECFDF5]/40'
                              : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-[#111827]">
                              {item.name}
                            </span>
                            <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#374151]">
                              {item.unit}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#6B7280]">{item.category}</p>
                        </div>

                        <div className="flex items-center justify-between lg:block lg:text-right">
                          <span className="text-[11px] font-semibold text-[#6B7280] lg:block">
                            Stok Sistem
                          </span>
                          <span className="font-mono text-sm font-bold text-[#374151] tabular-nums">
                            {formatQty(item.currentStock)} {item.unit}
                          </span>
                        </div>

                        <div>
                          <label
                            htmlFor={`phys-${item.id}`}
                            className="mb-1 block text-[11px] font-semibold text-[#374151] lg:sr-only"
                          >
                            Stok Fisik ({item.unit})
                          </label>
                          <div className="relative">
                            <input
                              id={`phys-${item.id}`}
                              type="number"
                              min={0}
                              step="any"
                              inputMode="decimal"
                              value={rawVal}
                              onChange={(e) => {
                                setPhysicalInputs((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }));
                                if (opnameError) setOpnameError(null);
                              }}
                              placeholder={`Fisik (${item.unit})`}
                              className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-bold text-[#111827] tabular-nums placeholder:font-sans placeholder:font-normal placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between lg:justify-center">
                          <span className="text-[11px] font-semibold text-[#6B7280] lg:sr-only">
                            Selisih
                          </span>
                          {diff === null ? (
                            <span className="text-[11px] text-[#9CA3AF]">Belum dihitung</span>
                          ) : diff === 0 ? (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#047857] tabular-nums">
                              Pas (0)
                            </span>
                          ) : diff < 0 ? (
                            <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-mono text-[11px] font-bold text-[#B91C1C] tabular-nums">
                              Kurang {formatQty(diff)} {item.unit}
                            </span>
                          ) : (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[11px] font-bold text-[#047857] tabular-nums">
                              Lebih +{formatQty(diff)} {item.unit}
                            </span>
                          )}
                        </div>

                        <div>
                          <input
                            type="text"
                            value={itemNotesInputs[item.id] ?? ''}
                            onChange={(e) =>
                              setItemNotesInputs((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            maxLength={200}
                            placeholder="Catatan item (opsional)"
                            className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {opnameError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{opnameError}</span>
                </div>
              )}

              {/* Summary & Submit Bar */}
              <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-[#111827] tabular-nums">
                    {opnameSummary.counted} dari {stockItems.length} item dihitung
                  </span>
                  {opnameSummary.shortage > 0 && (
                    <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-bold text-[#B91C1C] tabular-nums">
                      {opnameSummary.shortage} kurang
                    </span>
                  )}
                  {opnameSummary.surplus > 0 && (
                    <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857] tabular-nums">
                      {opnameSummary.surplus} lebih
                    </span>
                  )}
                  {opnameSummary.matched > 0 && (
                    <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 font-semibold text-[#374151] tabular-nums">
                      {opnameSummary.matched} pas
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={savingOpname || opnameSummary.counted === 0}
                  onClick={handleTriggerSaveOpname}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                >
                  {savingOpname ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isOwner ? (
                    <Save className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    {savingOpname
                      ? isOwner
                        ? 'Menyimpan...'
                        : 'Mengirim...'
                      : isOwner
                        ? 'Simpan Stock Opname'
                        : 'Kirim Opname'}
                  </span>
                </button>
              </div>
              {!isOwner && (
                <p className="text-center text-[11px] font-medium text-[#6B7280] sm:text-right">
                  Pengajuan akan masuk ke antrean <strong>Menunggu Persetujuan Owner</strong>. Stok sistem tidak berubah sampai disetujui.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {/* ---------- SUB-TAB 3: RIWAYAT OPNAME & ANTREAN PENGAJUAN KASIR ---------- */}
      {subTab === 'history' && (
        <section className="space-y-5">
          {/* Shared Search & Date Filter */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={
                  isOwner
                    ? 'Cari item, catatan, atau nama kasir/owner...'
                    : 'Cari item atau catatan pengajuan...'
                }
                className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-8 pl-9 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <input
              type="date"
              value={historyDateFilter}
              onChange={(e) => setHistoryDateFilter(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
            />
            {historyDateFilter && (
              <button
                type="button"
                onClick={() => setHistoryDateFilter('')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Sesi Shift Opname 2 Tahap (Datang & Pulang) */}
          {onApproveShiftSession &&
            onRejectShiftSession &&
            onToggleShiftBypass &&
            onDeleteShiftSession && (
              <ShiftOpnameSessionsQueue
                sessions={visibleSessions}
                stockItems={stockItems}
                isOwner={isOwner}
                searchQuery={historySearch}
                dateFilter={historyDateFilter}
                onApproveSession={onApproveShiftSession}
                onRejectSession={onRejectShiftSession}
                onToggleBypassOpening={onToggleShiftBypass}
                onDeleteSession={onDeleteShiftSession}
                onResumeKasirSession={
                  !isOwner
                    ? (date) => {
                        setRequestedShiftDate(date);
                        setSubTab('opname');
                      }
                    : undefined
                }
              />
            )}

          {/* Pengajuan Opname Kasir Lama (Legacy 1-tahap, tampil hanya jika ada data) */}
          {visibleSubmissions.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                  {isOwner ? 'Pengajuan Opname Lama (1 Tahap)' : 'Riwayat Pengajuan Lama'}
                </h2>
                {submissionCounts.pending > 0 && (
                  <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#B45309] tabular-nums">
                    {submissionCounts.pending} pending
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] p-0.5 text-[11px] font-semibold">
                {(
                  [
                    { id: 'pending', label: `Pending (${submissionCounts.pending})` },
                    { id: 'approved', label: `Disetujui (${submissionCounts.approved})` },
                    { id: 'rejected', label: `Ditolak (${submissionCounts.rejected})` },
                    { id: 'all', label: `Semua (${submissionCounts.total})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSubmissionFilter(opt.id)}
                    className={`rounded-md px-2.5 py-1.5 transition-colors tabular-nums ${
                      submissionFilter === opt.id
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-8 text-center">
                <Clock className="mx-auto mb-2 h-7 w-7 text-[#9CA3AF]" />
                <p className="text-sm font-semibold text-[#111827]">
                  {isOwner
                    ? submissionFilter === 'pending'
                      ? 'Tidak ada pengajuan opname menunggu persetujuan'
                      : 'Tidak ada pengajuan opname pada filter ini'
                    : 'Belum ada pengajuan stock opname'}
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  {isOwner
                    ? 'Pengajuan baru dari Kasir akan muncul di sini untuk ditinjau dan diterapkan ke master stok.'
                    : 'Kirim hasil hitungan fisik di tab Input Stock Opname agar ditinjau Owner.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredSubmissions.map((sub) => {
                  const isExpanded =
                    Boolean(expandedSubIds[sub.id]) || (isOwner && sub.status === 'pending');
                  const statusMeta =
                    sub.status === 'pending'
                      ? {
                          label: 'Menunggu Review',
                          badge: 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]',
                          iconBg: 'bg-[#FEF3C7] text-[#B45309]',
                          icon: <Clock className="h-4 w-4" />,
                        }
                      : sub.status === 'approved'
                        ? {
                            label: 'Disetujui',
                            badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
                            iconBg: 'bg-[#ECFDF5] text-[#047857]',
                            icon: <CheckCircle2 className="h-4 w-4" />,
                          }
                        : {
                            label: 'Ditolak',
                            badge: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
                            iconBg: 'bg-[#FEF2F2] text-[#B91C1C]',
                            icon: <XCircle className="h-4 w-4" />,
                          };

                  return (
                    <div
                      key={sub.id}
                      className={`overflow-hidden rounded-2xl border bg-white shadow-xs ${
                        sub.status === 'pending'
                          ? 'border-[#FCD34D]'
                          : 'border-[#E5E7EB]'
                      }`}
                    >
                      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                        <button
                          type="button"
                          onClick={() => toggleExpandSub(sub.id)}
                          className="flex min-w-0 flex-1 items-start gap-3 text-left"
                        >
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${statusMeta.iconBg}`}
                          >
                            {statusMeta.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-[#111827]">
                                Opname {formatDateOnly(sub.date)}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${statusMeta.badge}`}
                              >
                                {statusMeta.label}
                              </span>
                              <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B5563] tabular-nums">
                                {sub.itemCount} item
                              </span>
                              {sub.shortageCount > 0 && (
                                <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10.5px] font-bold text-[#B91C1C] tabular-nums">
                                  {sub.shortageCount} kurang
                                </span>
                              )}
                              {sub.surplusCount > 0 && (
                                <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10.5px] font-bold text-[#047857] tabular-nums">
                                  {sub.surplusCount} lebih
                                </span>
                              )}
                              {sub.matchedCount > 0 && (
                                <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#374151] tabular-nums">
                                  {sub.matchedCount} pas
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                              Diajukan oleh <strong className="text-[#374151]">{sub.submittedByName}</strong> ·{' '}
                              {formatDateTime(sub.submittedAt)}
                            </p>
                            {sub.note && (
                              <p className="mt-1 text-xs text-[#374151]">
                                <span className="font-semibold text-[#6B7280]">Catatan sesi:</span> {sub.note}
                              </p>
                            )}
                            {sub.reviewedAt && (
                              <p className="mt-1 text-[11px] text-[#4B5563] tabular-nums">
                                Ditinjau oleh <strong>{sub.reviewedByName || 'Owner'}</strong> ·{' '}
                                {formatDateTime(sub.reviewedAt)}
                                {sub.ownerNote ? ` — "${sub.ownerNote}"` : ''}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {isOwner && sub.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openReviewModal('approve', sub)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-xs font-bold text-white transition-colors hover:bg-[#115E59]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Setujui &amp; Terapkan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openReviewModal('reject', sub)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                              >
                                <X className="h-3.5 w-3.5" />
                                <span>Tolak</span>
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleExpandSub(sub.id)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" />
                                <span>Tutup</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" />
                                <span>Rincian</span>
                              </>
                            )}
                          </button>
                          {isOwner && sub.status !== 'pending' && (
                            <button
                              type="button"
                              onClick={() => setDeleteSubTarget(sub)}
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                              aria-label={`Hapus pengajuan opname ${sub.date}`}
                              title="Hapus arsip pengajuan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="overflow-x-auto border-t border-[#E5E7EB] bg-[#F9FAFB]/60">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-[#E5E7EB] text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                              <tr>
                                <th className="px-4 py-2.5">Item</th>
                                <th className="px-4 py-2.5 text-right">
                                  {sub.status === 'pending' && isOwner ? 'Sistem (Saat Ini)' : 'Sistem'}
                                </th>
                                <th className="px-4 py-2.5 text-right">Fisik</th>
                                <th className="px-4 py-2.5 text-right">Selisih (Fisik - Sistem)</th>
                                <th className="px-4 py-2.5">Catatan Item</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E5E7EB]/60 bg-white">
                              {sub.entries.map((entry) => {
                                const liveItem = stockItemById.get(entry.itemId);
                                const useLive = sub.status === 'pending' && isOwner && liveItem;
                                const displaySys = useLive
                                  ? liveItem.currentStock
                                  : entry.systemStock;
                                const displayDiff =
                                  Math.round((entry.physicalStock - displaySys) * 100) / 100;
                                const sysChanged = useLive
                                  ? liveItem.currentStock !== entry.systemStock
                                  : false;

                                return (
                                  <tr key={`${sub.id}-${entry.itemId}`}>
                                    <td className="px-4 py-2.5 font-semibold text-[#111827]">
                                      {liveItem?.name || entry.itemName}{' '}
                                      <span className="font-mono text-[10.5px] font-normal text-[#6B7280]">
                                        ({liveItem?.unit || entry.unit})
                                      </span>
                                      {sub.status === 'pending' && isOwner && !liveItem && (
                                        <span className="ml-1.5 rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C]">
                                          Item dihapus
                                        </span>
                                      )}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[#4B5563] tabular-nums">
                                      <div>{formatQty(displaySys)}</div>
                                      {sysChanged && (
                                        <div className="text-[10px] text-[#B45309]">
                                          Saat ajuan: {formatQty(entry.systemStock)}
                                        </div>
                                      )}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                                      {formatQty(entry.physicalStock)}
                                    </td>
                                    <td
                                      className={`whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                                        displayDiff < 0
                                          ? 'text-[#B91C1C]'
                                          : displayDiff > 0
                                            ? 'text-[#047857]'
                                            : 'text-[#6B7280]'
                                      }`}
                                    >
                                      {displayDiff > 0
                                        ? `+${formatQty(displayDiff)}`
                                        : formatQty(displayDiff)}
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px] text-[#4B5563]">
                                      {entry.note || '—'}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}

          {/* Applied Opname Logs (Owner only) */}
          {isOwner && (
            <div className="space-y-3 border-t border-[#E5E7EB] pt-5">
              <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                Riwayat Sesi Opname Diterapkan ({filteredHistoryLogs.length})
              </h2>

              {filteredHistoryLogs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-10 text-center">
                  <History className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
                  <p className="text-sm font-semibold text-[#111827]">
                    Belum ada riwayat stock opname
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280]">
                    Sesi opname yang disimpan atau pengajuan kasir yang disetujui akan tampil di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHistoryLogs.map((log) => {
                    const isExpanded = Boolean(expandedLogIds[log.id]);
                    return (
                      <div
                        key={log.id}
                        className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs"
                      >
                        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <button
                            type="button"
                            onClick={() => toggleExpandLog(log.id)}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left"
                          >
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                              <ClipboardCheck className="h-4.5 w-4.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm font-bold text-[#111827]">
                                  Opname {formatDateOnly(log.date)}
                                </span>
                                <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B5563] tabular-nums">
                                  {log.itemCount} item
                                </span>
                                {log.shortageCount > 0 && (
                                  <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10.5px] font-bold text-[#B91C1C] tabular-nums">
                                    {log.shortageCount} kurang
                                  </span>
                                )}
                                {log.surplusCount > 0 && (
                                  <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[10.5px] font-bold text-[#047857] tabular-nums">
                                    {log.surplusCount} lebih
                                  </span>
                                )}
                                {log.matchedCount > 0 && (
                                  <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#374151] tabular-nums">
                                    {log.matchedCount} pas
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                                Diterapkan oleh <strong className="text-[#374151]">{log.createdByName}</strong> ·{' '}
                                {formatTimeOnly(log.createdAt)}
                              </p>
                              {log.note && (
                                <p className="mt-1 text-xs text-[#374151]">{log.note}</p>
                              )}
                            </div>
                          </button>

                          <div className="flex shrink-0 items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleExpandLog(log.id)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp className="h-3.5 w-3.5" />
                                  <span>Tutup</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="h-3.5 w-3.5" />
                                  <span>Rincian</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteLogTarget(log)}
                              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                              aria-label={`Hapus riwayat opname ${log.date}`}
                              title="Hapus riwayat"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="overflow-x-auto border-t border-[#E5E7EB] bg-[#F9FAFB]/60">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-[#E5E7EB] text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                                <tr>
                                  <th className="px-4 py-2.5">Item</th>
                                  <th className="px-4 py-2.5 text-right">Sistem</th>
                                  <th className="px-4 py-2.5 text-right">Fisik</th>
                                  <th className="px-4 py-2.5 text-right">Selisih</th>
                                  <th className="px-4 py-2.5">Catatan</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E5E7EB]/60 bg-white">
                                {log.entries.map((entry) => (
                                  <tr key={`${log.id}-${entry.itemId}`}>
                                    <td className="px-4 py-2.5 font-semibold text-[#111827]">
                                      {entry.itemName}{' '}
                                      <span className="font-mono text-[10.5px] font-normal text-[#6B7280]">
                                        ({entry.unit})
                                      </span>
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[#4B5563] tabular-nums">
                                      {formatQty(entry.systemStock)}
                                    </td>
                                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                                      {formatQty(entry.physicalStock)}
                                    </td>
                                    <td
                                      className={`whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                                        entry.diff < 0
                                          ? 'text-[#B91C1C]'
                                          : entry.diff > 0
                                            ? 'text-[#047857]'
                                            : 'text-[#6B7280]'
                                      }`}
                                    >
                                      {entry.diff > 0 ? `+${formatQty(entry.diff)}` : formatQty(entry.diff)}
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px] text-[#4B5563]">
                                      {entry.note || '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ---------- ADD / EDIT STOCK ITEM MODAL (Owner only) ---------- */}
      {isOwner && itemModalOpen && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stock-item-modal-title"
            onClick={() => {
              if (!savingItem) setItemModalOpen(false);
            }}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2
                    id="stock-item-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    {editingItem ? 'Edit Item Stok' : 'Tambah Item Stok'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Tidak mengubah harga katalog menu di tab Menu.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={() => setItemModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup modal item stok"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSaveItem(e)} className="flex min-h-0 flex-1 flex-col">
                <div className="pos-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-6">
                <div>
                  <label
                    htmlFor="stock-name"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                  Nama Item Stok <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="stock-name"
                  type="text"
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  maxLength={120}
                  placeholder="Contoh: Mie Goreng Indomie"
                  className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="stock-category"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Kategori
                  </label>
                  <select
                    id="stock-category"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  >
                    {STOCK_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="stock-unit"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Satuan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="stock-unit"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value as StockUnit)}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-bold text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  >
                    {STOCK_UNITS.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="stock-current"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    {editingItem ? 'Saldo Stok Terkini' : 'Saldo Stok Awal'} ({formUnit})
                  </label>
                  <input
                    id="stock-current"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={formCurrentStock}
                    onChange={(e) => {
                      setFormCurrentStock(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="stock-min"
                    className="mb-1 block text-xs font-semibold text-[#374151]"
                  >
                    Batas Minimum (Opsional)
                  </label>
                  <input
                    id="stock-min"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={formMinStock}
                    onChange={(e) => {
                      setFormMinStock(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="Contoh: 10"
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-semibold text-[#111827] tabular-nums placeholder:font-sans placeholder:text-xs placeholder:font-normal placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="stock-note"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
                  Catatan (Opsional)
                </label>
                <input
                  id="stock-note"
                  type="text"
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  maxLength={300}
                  placeholder="Contoh: 1 dus isi 40 bungkus, rak belakang"
                  className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
                </div>

              <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                <button
                  type="button"
                  disabled={savingItem}
                  onClick={() => setItemModalOpen(false)}
                  className="min-h-[42px] flex-1 rounded-xl border border-[#D1D5DB] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingItem}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] text-xs font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
                >
                  {savingItem && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{editingItem ? 'Simpan Perubahan' : 'Tambah Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Modal: Review Pengajuan Stock Opname Kasir (Owner Approve / Reject) */}
      {isOwner && reviewAction && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-opname-modal-title"
            onClick={() => {
              if (!processingReview) {
                setReviewAction(null);
                setReviewError(null);
              }
            }}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2
                    id="review-opname-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    {reviewAction.mode === 'approve'
                      ? 'Setujui & Terapkan Stock Opname?'
                      : 'Tolak Pengajuan Stock Opname?'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {reviewAction.submission.submittedByName} · {formatDateOnly(reviewAction.submission.date)} ({reviewAction.submission.itemCount} item)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={processingReview}
                  onClick={() => {
                    setReviewAction(null);
                    setReviewError(null);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
                  aria-label="Tutup modal review"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleConfirmReview(e)}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="pos-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-6">
                  {reviewAction.mode === 'approve' ? (
                    <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
                      Saldo stok terkini pada master item akan langsung diperbarui menggunakan transaksi atomik (<strong>runTransaction</strong>), dicatat ke riwayat opname, dan ditulis ke <strong>auditLogs</strong>.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                      Pengajuan akan ditandai <strong>Ditolak</strong>. Saldo stok terkini pada master item <strong>tidak akan berubah</strong>.
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 font-semibold text-[#374151] tabular-nums">
                      {reviewAction.submission.itemCount} item
                    </span>
                    {reviewAction.submission.shortageCount > 0 && (
                      <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-bold text-[#B91C1C] tabular-nums">
                        {reviewAction.submission.shortageCount} kurang
                      </span>
                    )}
                    {reviewAction.submission.surplusCount > 0 && (
                      <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857] tabular-nums">
                        {reviewAction.submission.surplusCount} lebih
                      </span>
                    )}
                    {reviewAction.submission.matchedCount > 0 && (
                      <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 font-semibold text-[#374151] tabular-nums">
                        {reviewAction.submission.matchedCount} pas
                      </span>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="review-owner-note"
                      className="mb-1 block text-xs font-semibold text-[#374151]"
                    >
                      {reviewAction.mode === 'approve'
                        ? 'Catatan Owner (Opsional)'
                        : 'Alasan Penolakan (Opsional)'}
                    </label>
                    <textarea
                      id="review-owner-note"
                      rows={3}
                      maxLength={300}
                      disabled={processingReview}
                      value={reviewOwnerNote}
                      onChange={(e) => setReviewOwnerNote(e.target.value)}
                      placeholder={
                        reviewAction.mode === 'approve'
                          ? 'Contoh: Hitungan sudah diverifikasi ulang'
                          : 'Contoh: Hitung ulang stok mie & gelas cup terlebih dahulu'
                      }
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB]"
                    />
                  </div>

                  {reviewError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{reviewError}</span>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                  <button
                    type="button"
                    disabled={processingReview}
                    onClick={() => {
                      setReviewAction(null);
                      setReviewError(null);
                    }}
                    className="min-h-[42px] flex-1 rounded-xl border border-[#D1D5DB] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={processingReview}
                    className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white disabled:opacity-60 ${
                      reviewAction.mode === 'approve'
                        ? 'bg-[#0F766E] hover:bg-[#115E59]'
                        : 'bg-[#B91C1C] hover:bg-[#991B1B]'
                    }`}
                  >
                    {processingReview ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : reviewAction.mode === 'approve' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    <span>
                      {processingReview
                        ? 'Memproses...'
                        : reviewAction.mode === 'approve'
                          ? 'Setujui & Terapkan'
                          : 'Tolak Pengajuan'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Samakan ke Sistem */}
      <ConfirmDialog
        open={confirmFillSystem}
        title="Samakan Semua ke Stok Sistem?"
        description={`Seluruh ${stockItems.length} kolom "Fisik" akan diisi sama dengan angka stok sistem saat ini. Pastikan Anda tetap memeriksa barang fisik yang berbeda.`}
        confirmLabel="Ya, Samakan"
        cancelLabel="Batal"
        onConfirm={handleFillAllSystem}
        onCancel={() => setConfirmFillSystem(false)}
      />

      {/* Confirm Save / Submit Opname */}
      <ConfirmDialog
        open={confirmSaveOpname}
        title={isOwner ? 'Simpan Sesi Stock Opname?' : 'Kirim Pengajuan Stock Opname?'}
        description={
          isOwner
            ? `Saldo stok terkini untuk ${opnameSummary.counted} item akan diperbarui mengikuti hitungan fisik (${opnameSummary.shortage} kurang, ${opnameSummary.surplus} lebih, ${opnameSummary.matched} pas) dan dicatat ke riwayat.`
            : `Pengajuan opname untuk ${opnameSummary.counted} item (${opnameSummary.shortage} kurang, ${opnameSummary.surplus} lebih, ${opnameSummary.matched} pas) akan dikirim dengan status Pending. Stok master tidak berubah sampai disetujui Owner.`
        }
        confirmLabel={isOwner ? 'Ya, Simpan Opname' : 'Ya, Kirim Opname'}
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmSaveOpname()}
        onCancel={() => setConfirmSaveOpname(false)}
      />

      {/* Confirm Delete Stock Item */}
      <ConfirmDialog
        open={Boolean(deleteItemTarget)}
        title="Hapus Item Stok?"
        description={
          deleteItemTarget
            ? `Item "${deleteItemTarget.name}" (${formatQty(deleteItemTarget.currentStock)} ${deleteItemTarget.unit}) akan dihapus dari master stok. Riwayat opname lama tetap tersimpan.`
            : ''
        }
        confirmLabel="Hapus Item"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          if (deleteItemTarget) void onDeleteStockItem(deleteItemTarget.id);
          setDeleteItemTarget(null);
        }}
        onCancel={() => setDeleteItemTarget(null)}
      />

      {/* Confirm Delete Submission */}
      <ConfirmDialog
        open={Boolean(deleteSubTarget)}
        title="Hapus Arsip Pengajuan?"
        description={
          deleteSubTarget
            ? `Pengajuan opname dari ${deleteSubTarget.submittedByName} tanggal ${formatDateOnly(deleteSubTarget.date)} akan dihapus. Saldo stok terkini tidak berubah.`
            : ''
        }
        confirmLabel="Hapus Pengajuan"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          if (deleteSubTarget) void onDeleteStockOpnameSubmission(deleteSubTarget.id);
          setDeleteSubTarget(null);
        }}
        onCancel={() => setDeleteSubTarget(null)}
      />

      {/* Confirm Delete Opname Log */}
      <ConfirmDialog
        open={Boolean(deleteLogTarget)}
        title="Hapus Riwayat Opname?"
        description={
          deleteLogTarget
            ? `Catatan opname tanggal ${formatDateOnly(deleteLogTarget.date)} (${deleteLogTarget.itemCount} item) akan dihapus dari riwayat. Saldo stok terkini pada master item tidak berubah.`
            : ''
        }
        confirmLabel="Hapus Riwayat"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          if (deleteLogTarget) void onDeleteStockOpnameLog(deleteLogTarget.id);
          setDeleteLogTarget(null);
        }}
        onCancel={() => setDeleteLogTarget(null)}
      />
    </div>
  );
}
