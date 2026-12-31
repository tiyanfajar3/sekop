import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  History,
  Loader2,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  StockItem,
  StockOpnameLog,
  StockUnit,
  UserProfile,
} from '../types';
import { formatDateOnly, formatDateTime, formatTimeOnly } from '../utils/format';
import {
  StockItemPayload,
  StockOpnameSessionPayload,
} from '../lib/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';
import { OwnerAccessDenied } from './OwnerAccessDenied';

interface StockOpnameViewProps {
  stockItems: StockItem[];
  stockOpnameLogs: StockOpnameLog[];
  userProfile: UserProfile | null;
  onCreateStockItem: (payload: StockItemPayload) => Promise<void>;
  onUpdateStockItem: (existing: StockItem, payload: StockItemPayload) => Promise<void>;
  onDeleteStockItem: (itemId: string) => Promise<void>;
  onSubmitStockOpname: (payload: StockOpnameSessionPayload) => Promise<void>;
  onDeleteStockOpnameLog: (logId: string) => Promise<void>;
}

type StockSubTab = 'master' | 'opname' | 'history';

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
  userProfile,
  onCreateStockItem,
  onUpdateStockItem,
  onDeleteStockItem,
  onSubmitStockOpname,
  onDeleteStockOpnameLog,
}: StockOpnameViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  const [subTab, setSubTab] = useState<StockSubTab>('master');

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

  // Delete item / log confirmation
  const [deleteItemTarget, setDeleteItemTarget] = useState<StockItem | null>(null);
  const [deleteLogTarget, setDeleteLogTarget] = useState<StockOpnameLog | null>(null);

  // Opname session form state
  const [opnameDate, setOpnameDate] = useState(() => getLocalDateInput(new Date()));
  const [opnameNote, setOpnameNote] = useState('');
  const [opnameSearch, setOpnameSearch] = useState('');
  const [physicalInputs, setPhysicalInputs] = useState<Record<string, string>>({});
  const [itemNotesInputs, setItemNotesInputs] = useState<Record<string, string>>({});
  const [opnameError, setOpnameError] = useState<string | null>(null);
  const [confirmSaveOpname, setConfirmSaveOpname] = useState(false);
  const [savingOpname, setSavingOpname] = useState(false);

  // History filter state
  const [historySearch, setHistorySearch] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [expandedLogIds, setExpandedLogIds] = useState<Record<string, boolean>>({});

  // Close item modal on Escape
  useEffect(() => {
    if (!itemModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingItem) setItemModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [itemModalOpen, savingItem]);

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

  if (!isOwner) {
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
  };

  const handleClearOpnameInputs = () => {
    setPhysicalInputs({});
    setItemNotesInputs({});
    setOpnameNote('');
    setOpnameError(null);
  };

  const handleTriggerSaveOpname = () => {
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
    setSavingOpname(true);
    setOpnameError(null);
    try {
      await onSubmitStockOpname({
        date: opnameDate,
        note: opnameNote.trim(),
        entries: opnameSummary.entries,
      });
      setPhysicalInputs({});
      setItemNotesInputs({});
      setOpnameNote('');
      setSubTab('history');
    } catch (error) {
      setOpnameError(
        error instanceof Error ? error.message : 'Gagal menyimpan sesi stock opname.'
      );
    } finally {
      setSavingOpname(false);
    }
  };

  const toggleExpandLog = (logId: string) => {
    setExpandedLogIds((prev) => ({ ...prev, [logId]: !prev[logId] }));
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
            Khusus Owner · Kelola stok bahan baku, kemasan, &amp; bumbu tanpa mengubah harga katalog menu.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddItemModal}
          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] sm:text-sm"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Item Stok</span>
        </button>
      </section>

      {/* Summary KPIs */}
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

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-[#6B7280]">
              Sesi Opname Tercatat
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
              <History className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#111827] tabular-nums">
            {stockOpnameLogs.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">
            {stockOpnameLogs[0]
              ? `Terakhir: ${formatDateOnly(stockOpnameLogs[0].date)}`
              : 'Belum ada sesi opname'}
          </p>
        </div>
      </section>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1">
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
        <button
          type="button"
          onClick={() => setSubTab('opname')}
          className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors sm:flex-none sm:px-4 ${
            subTab === 'opname'
              ? 'bg-white text-[#0F766E] shadow-xs'
              : 'text-[#4B5563] hover:text-[#111827]'
          }`}
        >
          <ClipboardCheck className="h-3.5 w-3.5" />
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
          <span>Riwayat Opname</span>
        </button>
      </div>

      {/* ---------- SUB-TAB 1: MASTER ITEM STOK ---------- */}
      {subTab === 'master' && (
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
          {stockItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
              <ClipboardCheck className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
              <p className="text-sm font-semibold text-[#111827]">
                Belum ada item stok untuk dihitung
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Tambahkan master item stok terlebih dahulu sebelum memulai sesi stock opname.
              </p>
              <button
                type="button"
                onClick={openAddItemModal}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Item Stok</span>
              </button>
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
                    onClick={handleFillAllSystem}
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
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>{savingOpname ? 'Menyimpan...' : 'Simpan Stock Opname'}</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {/* ---------- SUB-TAB 3: RIWAYAT OPNAME ---------- */}
      {subTab === 'history' && (
        <section className="space-y-4">
          <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Cari item, catatan opname, atau nama owner..."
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

          {filteredHistoryLogs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
              <History className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
              <p className="text-sm font-semibold text-[#111827]">
                Belum ada riwayat stock opname
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Sesi opname yang disimpan akan tampil di sini lengkap dengan selisih stok sistem vs fisik.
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
                            Oleh <strong className="text-[#374151]">{log.createdByName}</strong> ·{' '}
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
        </section>
      )}

      {/* ---------- ADD / EDIT STOCK ITEM MODAL ---------- */}
      {itemModalOpen && (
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

      {/* Confirm Save Opname */}
      <ConfirmDialog
        open={confirmSaveOpname}
        title="Simpan Sesi Stock Opname?"
        description={`Saldo stok terkini untuk ${opnameSummary.counted} item akan diperbarui mengikuti hitungan fisik (${opnameSummary.shortage} kurang, ${opnameSummary.surplus} lebih, ${opnameSummary.matched} pas) dan dicatat ke riwayat.`}
        confirmLabel="Ya, Simpan Opname"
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
