import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  Banknote,
  Check,
  Landmark,
  Loader2,
  Lock,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  MenuItem,
  PaymentMethod,
  Transaction,
  TransactionItem,
  UserProfile,
} from '../types';
import {
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  parseCurrencyDigits,
} from '../utils/format';

interface EditTransactionModalProps {
  transaction: Transaction | null;
  menuItems: MenuItem[];
  userProfile: UserProfile | null;
  onSave: (updated: Transaction) => Promise<void> | void;
  onClose: () => void;
}

interface EditableItemRow extends TransactionItem {
  rowKey: string;
  basePrice: number;
  originalSnapshotPrice: number;
  inCatalog: boolean;
  priceOverride: boolean;
  priceOverrideReason: string;
}

type PickerMode =
  | { type: 'closed' }
  | { type: 'add' }
  | { type: 'replace'; rowKey: string };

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

function getSafeFee(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 0;
}

export function EditTransactionModal({
  transaction,
  menuItems,
  userProfile,
  onSave,
  onClose,
}: EditTransactionModalProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  const [customerName, setCustomerName] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidRaw, setPaidRaw] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [timeValue, setTimeValue] = useState('');
  const [items, setItems] = useState<EditableItemRow[]>([]);
  const [pickerMode, setPickerMode] = useState<PickerMode>({ type: 'closed' });
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerCategory, setPickerCategory] = useState('Semua');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const catalogById = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const m of menuItems) {
      map.set(m.id, m);
    }
    return map;
  }, [menuItems]);

  const activeCatalog = useMemo(
    () =>
      menuItems
        .filter((m) => m.available)
        .sort((a, b) => a.name.localeCompare(b.name, 'id')),
    [menuItems]
  );

  const pickerCategories = useMemo(() => {
    const set = new Set<string>();
    for (const m of activeCatalog) {
      if (m.category?.trim()) set.add(m.category.trim());
    }
    return ['Semua', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'id'))];
  }, [activeCatalog]);

  const filteredPickerMenus = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return activeCatalog.filter((m) => {
      const matchCat = pickerCategory === 'Semua' || m.category === pickerCategory;
      const matchQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [activeCatalog, pickerCategory, pickerSearch]);

  useEffect(() => {
    if (!transaction) return;
    const d = new Date(transaction.createdAt);
    const validDate = Number.isNaN(d.getTime()) ? new Date() : d;
    setCustomerName(transaction.customerName || 'Umum');
    setNote(transaction.note || '');
    setPaymentMethod(transaction.paymentMethod);
    setPaidRaw(formatPlainNumber(transaction.paid));
    setDateValue(getLocalDateInput(validDate));
    setTimeValue(getLocalTimeInput(validDate));
    setItems(
      transaction.items.map((item, idx) => {
        const master = catalogById.get(item.menuId);
        const masterFee = master ? getSafeFee(master.fee) : 0;
        const itemFee = getSafeFee(item.fee) || masterFee;
        const itemUnitPrice =
          typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
            ? item.unitPrice
            : item.price;
        const officialPrice = master
          ? master.price
          : typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
            ? item.masterPrice
            : typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
              ? item.originalPrice
              : itemUnitPrice;
        const originalSnapshotPrice =
          typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
            ? item.originalPrice
            : typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
              ? item.masterPrice
              : officialPrice;
        const hadOverride = Boolean(item.priceOverridden || item.priceOverride);
        return {
          ...item,
          price: itemUnitPrice,
          unitPrice: itemUnitPrice,
          fee: itemFee > 0 ? itemFee : undefined,
          rowKey: `${transaction.id}-${item.menuId}-${idx}`,
          basePrice: officialPrice,
          originalSnapshotPrice,
          inCatalog: Boolean(master),
          priceOverride: hadOverride,
          priceOverridden: hadOverride,
          priceOverrideReason:
            typeof item.priceOverrideReason === 'string'
              ? item.priceOverrideReason
              : '',
        };
      })
    );
    setPickerMode({ type: 'closed' });
    setPickerSearch('');
    setPickerCategory('Semua');
    setError(null);
    setSaving(false);
  }, [transaction, catalogById]);

  useEffect(() => {
    if (!transaction || saving) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickerMode.type !== 'closed') {
          setPickerMode({ type: 'closed' });
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [transaction, saving, pickerMode.type, onClose]);

  const itemQtyInReceipt = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of items) {
      map.set(row.menuId, (map.get(row.menuId) ?? 0) + row.qty);
    }
    return map;
  }, [items]);

  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.qty * item.price, 0),
    [items]
  );

  const totalFee = useMemo(
    () => items.reduce((sum, item) => sum + item.qty * getSafeFee(item.fee), 0),
    [items]
  );

  const paidAmount = parseCurrencyDigits(paidRaw);
  const changeAmount = paidAmount - total;

  if (!isOwner || !transaction) return null;

  const openAddPicker = () => {
    setPickerSearch('');
    setPickerCategory('Semua');
    setPickerMode((curr) => (curr.type === 'add' ? { type: 'closed' } : { type: 'add' }));
    if (error) setError(null);
  };

  const openReplacePicker = (rowKey: string) => {
    setPickerSearch('');
    setPickerCategory('Semua');
    setPickerMode((curr) =>
      curr.type === 'replace' && curr.rowKey === rowKey
        ? { type: 'closed' }
        : { type: 'replace', rowKey }
    );
    if (error) setError(null);
  };

  const handleSelectCatalogMenu = (menu: MenuItem) => {
    const menuFee = getSafeFee(menu.fee);
    if (pickerMode.type === 'replace') {
      const targetKey = pickerMode.rowKey;
      setItems((prev) =>
        prev.map((row) => {
          if (row.rowKey !== targetKey) return row;
          return {
            ...row,
            menuId: menu.id,
            name: menu.name,
            category: menu.category,
            price: menu.price,
            unitPrice: menu.price,
            basePrice: menu.price,
            originalSnapshotPrice: menu.price,
            originalPrice: menu.price,
            masterPrice: menu.price,
            subtotal: row.qty * menu.price,
            fee: menuFee > 0 ? menuFee : undefined,
            inCatalog: true,
            priceOverride: false,
            priceOverridden: false,
            priceOverrideReason: '',
          };
        })
      );
      setPickerMode({ type: 'closed' });
    } else if (pickerMode.type === 'add') {
      setItems((prev) => {
        const existingIdx = prev.findIndex(
          (row) => row.menuId === menu.id && !row.priceOverride
        );
        if (existingIdx >= 0) {
          return prev.map((row, idx) => {
            if (idx !== existingIdx) return row;
            const nextQty = row.qty + 1;
            return {
              ...row,
              qty: nextQty,
              subtotal: nextQty * row.price,
            };
          });
        }
        return [
          ...prev,
          {
            rowKey: `add_${menu.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            menuId: menu.id,
            name: menu.name,
            category: menu.category,
            price: menu.price,
            unitPrice: menu.price,
            basePrice: menu.price,
            originalSnapshotPrice: menu.price,
            originalPrice: menu.price,
            masterPrice: menu.price,
            qty: 1,
            subtotal: menu.price,
            fee: menuFee > 0 ? menuFee : undefined,
            inCatalog: true,
            priceOverride: false,
            priceOverridden: false,
            priceOverrideReason: '',
          },
        ];
      });
      setPickerMode({ type: 'closed' });
    }
    if (error) setError(null);
  };

  const handleUpdateQty = (rowKey: string, nextQtyRaw: number) => {
    const nextQty = Math.max(1, Math.floor(nextQtyRaw));
    setItems((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? { ...row, qty: nextQty, subtotal: nextQty * row.price }
          : row
      )
    );
    if (error) setError(null);
  };

  const handleTogglePriceOverride = (rowKey: string) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.rowKey !== rowKey) return row;
        if (row.priceOverride) {
          // Turning OFF snaps back to official catalog price (or original basePrice)
          return {
            ...row,
            price: row.basePrice,
            unitPrice: row.basePrice,
            subtotal: row.qty * row.basePrice,
            priceOverride: false,
            priceOverridden: false,
            priceOverrideReason: '',
          };
        }
        return {
          ...row,
          priceOverride: true,
          priceOverridden: true,
        };
      })
    );
    if (error) setError(null);
  };

  const handleUpdateOverridePrice = (rowKey: string, newPrice: number) => {
    const safePrice = Math.max(0, Math.round(newPrice));
    setItems((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? {
              ...row,
              price: safePrice,
              unitPrice: safePrice,
              subtotal: row.qty * safePrice,
            }
          : row
      )
    );
    if (error) setError(null);
  };

  const handleUpdateOverrideReason = (rowKey: string, reason: string) => {
    setItems((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey ? { ...row, priceOverrideReason: reason } : row
      )
    );
    if (error) setError(null);
  };

  const handleResetToCatalogPrice = (rowKey: string) => {
    setItems((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? {
              ...row,
              price: row.basePrice,
              unitPrice: row.basePrice,
              subtotal: row.qty * row.basePrice,
              priceOverride: false,
              priceOverridden: false,
              priceOverrideReason: '',
            }
          : row
      )
    );
    if (error) setError(null);
  };

  const handleRemoveItem = (rowKey: string) => {
    setItems((prev) =>
      prev.length <= 1 ? prev : prev.filter((row) => row.rowKey !== rowKey)
    );
    if (pickerMode.type === 'replace' && pickerMode.rowKey === rowKey) {
      setPickerMode({ type: 'closed' });
    }
    if (error) setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isOwner || saving) return;

    if (items.length === 0) {
      setError('Minimal harus ada 1 item pada struk.');
      return;
    }

    const sanitizedItems: TransactionItem[] = [];
    for (const row of items) {
      const trimmedName = row.name.trim();
      if (!trimmedName) {
        setError('Semua item harus dipilih dari katalog menu resmi.');
        return;
      }
      if (!Number.isFinite(row.qty) || row.qty < 1) {
        setError(`Jumlah item "${trimmedName}" minimal 1.`);
        return;
      }
      if (!Number.isFinite(row.price) || row.price < 0) {
        setError(`Harga satuan item "${trimmedName}" tidak valid.`);
        return;
      }
      if (row.priceOverride && !row.priceOverrideReason.trim()) {
        setError(
          `Isi alasan singkat untuk perubahan harga manual pada "${trimmedName}".`
        );
        return;
      }

      const itemFee = getSafeFee(row.fee);
      const roundedPrice = Math.round(row.price);
      const roundedQty = Math.floor(row.qty);
      const masterSnapshot = Math.round(row.basePrice);
      const originalSnapshot = Math.round(row.originalSnapshotPrice);
      const isOverridden = Boolean(row.priceOverride);
      const cleanItem: TransactionItem = {
        menuId: row.menuId,
        name: trimmedName,
        category: row.category || 'Umum',
        price: roundedPrice,
        unitPrice: roundedPrice,
        originalPrice: originalSnapshot,
        masterPrice: masterSnapshot,
        qty: roundedQty,
        subtotal: roundedPrice * roundedQty,
        ...(itemFee > 0 ? { fee: itemFee } : {}),
        ...(isOverridden
          ? {
              priceOverride: true,
              priceOverridden: true,
              priceOverrideReason: row.priceOverrideReason.trim(),
            }
          : {
              priceOverride: false,
              priceOverridden: false,
            }),
      };
      sanitizedItems.push(cleanItem);
    }

    const nextTotal = sanitizedItems.reduce((sum, item) => sum + item.subtotal, 0);
    if (nextTotal <= 0) {
      setError('Total transaksi harus lebih dari Rp 0.');
      return;
    }

    const effectiveDate = buildEffectiveDate(dateValue, timeValue);
    if (!effectiveDate) {
      setError('Tanggal atau jam transaksi tidak valid.');
      return;
    }

    const isCash = paymentMethod === 'cash';
    if (isCash && paidAmount < nextTotal) {
      setError('Uang diterima kurang dari total tagihan baru.');
      return;
    }

    const originalDate = new Date(transaction.createdAt);
    const dateChanged =
      !Number.isNaN(originalDate.getTime()) &&
      Math.abs(effectiveDate.getTime() - originalDate.getTime()) >= 60_000;

    const nowIso = new Date().toISOString();
    const updated: Transaction = {
      ...transaction,
      customerName: customerName.trim() || 'Umum',
      note: note.trim(),
      paymentMethod,
      items: sanitizedItems,
      total: nextTotal,
      paid: isCash ? paidAmount : nextTotal,
      change: isCash ? paidAmount - nextTotal : 0,
      createdAt: effectiveDate.toISOString(),
      isBackdated: Boolean(transaction.isBackdated || dateChanged),
      recordedAt: transaction.recordedAt ?? (dateChanged ? nowIso : null),
      updatedAt: nowIso,
      updatedBy:
        userProfile?.email || userProfile?.name || userProfile?.uid || 'owner',
    };

    setSaving(true);
    setError(null);
    try {
      await onSave(updated);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal menyimpan perubahan transaksi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const replaceTargetName =
    pickerMode.type === 'replace'
      ? items.find((r) => r.rowKey === pickerMode.rowKey)?.name || 'item'
      : null;

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-transaction-modal-title"
        onClick={() => {
          if (!saving) onClose();
        }}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
            <div className="min-w-0">
              <h2
                id="edit-transaction-modal-title"
                className="font-display text-lg font-bold text-[#111827]"
              >
                Edit Struk / Transaksi
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Khusus Owner · Perubahan harga manual hanya berlaku di struk ini &amp; tidak mengubah master menu katalog
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
              aria-label="Tutup modal edit transaksi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Form Body + Sticky Footer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex min-h-0 flex-1 flex-col"
          >
          <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Read-only Receipt Number & Audit info */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                No. Struk (Read-only)
              </span>
              <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                {transaction.receiptNo}
              </span>
            </div>
            {transaction.updatedAt && (
              <div className="text-right text-[10.5px] text-[#6B7280]">
                <div>Terakhir diedit: {formatDateTime(transaction.updatedAt)}</div>
                {transaction.updatedBy && (
                  <div className="truncate font-medium text-[#4B5563]">
                    oleh {transaction.updatedBy}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Customer Name & Note */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-trx-customer"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Nama Customer (a.n.)
              </label>
              <input
                id="edit-trx-customer"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                maxLength={60}
                placeholder="Umum"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-trx-note"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Catatan (Opsional)
              </label>
              <input
                id="edit-trx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                placeholder="Contoh: less ice, pesanan owner"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-trx-date"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Tanggal Transaksi
              </label>
              <input
                id="edit-trx-date"
                type="date"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="edit-trx-time"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Jam Transaksi
              </label>
              <input
                id="edit-trx-time"
                type="time"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Catalog-Linked Line Items */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#374151]">
                Daftar Item ({items.length})
              </span>
              <button
                type="button"
                onClick={openAddPicker}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  pickerMode.type === 'add'
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/60'
                }`}
              >
                {pickerMode.type === 'add' ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {pickerMode.type === 'add' ? 'Tutup Katalog' : 'Tambah Item'}
                </span>
              </button>
            </div>

            {/* Inline Searchable Official Catalog Picker */}
            {pickerMode.type !== 'closed' && (
              <div className="mb-3 rounded-xl border border-[#0F766E]/40 bg-[#F0FDFA]/50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F766E]">
                    {pickerMode.type === 'add'
                      ? 'Pilih Menu Aktif dari Katalog'
                      : `Ganti Menu "${replaceTargetName}"`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerMode({ type: 'closed' })}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#4B5563] hover:bg-white"
                    aria-label="Tutup pemilih menu"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6B7280]" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Cari nama menu atau kategori..."
                    autoFocus
                    className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white py-1.5 pr-8 pl-8 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                  {pickerSearch && (
                    <button
                      type="button"
                      onClick={() => setPickerSearch('')}
                      className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-[#6B7280] hover:bg-[#F3F4F6]"
                      aria-label="Hapus pencarian menu"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {pickerCategories.length > 2 && (
                  <div className="pos-scroll mt-2 flex gap-1.5 overflow-x-auto pb-1">
                    {pickerCategories.map((cat) => {
                      const active = pickerCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPickerCategory(cat)}
                          className={`min-h-[28px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'bg-[#0F766E] text-white'
                              : 'border border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="pos-scroll mt-2 max-h-52 space-y-1 overflow-y-auto pr-0.5">
                  {filteredPickerMenus.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[#D1D5DB] bg-white px-3 py-5 text-center text-xs text-[#6B7280]">
                      {activeCatalog.length === 0
                        ? 'Belum ada menu aktif di katalog.'
                        : 'Menu tidak ditemukan untuk kata kunci tersebut.'}
                    </div>
                  ) : (
                    filteredPickerMenus.map((menu) => {
                      const existingQty = itemQtyInReceipt.get(menu.id) ?? 0;
                      const menuFee = getSafeFee(menu.fee);
                      return (
                        <button
                          key={menu.id}
                          type="button"
                          onClick={() => handleSelectCatalogMenu(menu)}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-left transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-semibold text-[#111827]">
                                {menu.name}
                              </span>
                              {existingQty > 0 && pickerMode.type === 'add' && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#CCFBF1] px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                                  <Check className="h-2.5 w-2.5" />
                                  {existingQty}× di struk
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 text-[10.5px] text-[#6B7280]">
                              {menu.category}
                              {menuFee > 0 && (
                                <span className="ml-1.5 font-mono text-[#4B5563]">
                                  · Fee {formatRupiah(menuFee)}
                                </span>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-xs font-bold text-[#0F766E] tabular-nums">
                            {formatRupiah(menu.price)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Existing Line Items (Read-only Official Name + Locked Unit Price) */}
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const isBeingReplaced =
                  pickerMode.type === 'replace' && pickerMode.rowKey === item.rowKey;
                const itemFee = getSafeFee(item.fee);
                return (
                  <div
                    key={item.rowKey}
                    className={`rounded-xl border p-3 transition-colors ${
                      isBeingReplaced
                        ? 'border-[#0F766E] bg-[#F0FDFA]/40'
                        : item.priceOverride
                          ? 'border-[#FCD34D] bg-[#FFFBEB]/60'
                          : 'border-[#E5E7EB] bg-[#F9FAFB]'
                    }`}
                  >
                    {/* Read-only Official Menu Name & Actions */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-[#111827]">
                            {item.name}
                          </span>
                          {!item.inCatalog && (
                            <span className="rounded border border-[#D1D5DB] bg-[#F3F4F6] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#4B5563]">
                              Arsip
                            </span>
                          )}
                          {item.priceOverride && (
                            <span className="rounded border border-[#F59E0B]/50 bg-[#FEF3C7] px-1.5 py-0.5 text-[9.5px] font-bold text-[#92400E]">
                              Harga Disesuaikan (HPP)
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-[#6B7280]">
                          {item.category || 'Umum'}
                          {itemFee > 0 && (
                            <span className="ml-1.5 font-mono text-[#4B5563] tabular-nums">
                              · Fee {formatRupiah(itemFee)}/pcs
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openReplacePicker(item.rowKey)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2 text-[10.5px] font-semibold text-[#374151] hover:border-[#0F766E] hover:text-[#0F766E]"
                          title="Ganti dengan menu resmi lain dari katalog"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Ganti</span>
                        </button>
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.rowKey)}
                            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#9CA3AF] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            aria-label={`Hapus item ${item.name || idx + 1}`}
                            title="Hapus item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Qty, Locked/Override Unit Price, Subtotal */}
                    <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_110px] sm:items-end">
                      <div>
                        <span className="mb-1 block text-[10.5px] font-semibold text-[#6B7280]">
                          Qty
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.rowKey, item.qty - 1)}
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6]"
                            aria-label={`Kurangi qty ${item.name}`}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={item.qty}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              handleUpdateQty(
                                item.rowKey,
                                Number.isFinite(val) && val >= 1 ? val : 1
                              );
                            }}
                            aria-label={`Jumlah ${item.name}`}
                            className="min-h-[36px] w-full min-w-0 rounded-lg border border-[#D1D5DB] bg-white px-1.5 text-center font-mono text-xs font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleUpdateQty(item.rowKey, item.qty + 1)}
                            className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6]"
                            aria-label={`Tambah qty ${item.name}`}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#6B7280]">
                            {item.priceOverride ? (
                              <Unlock className="h-3 w-3 text-[#B45309]" />
                            ) : (
                              <Lock className="h-3 w-3 text-[#6B7280]" />
                            )}
                            <span>Harga Satuan</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTogglePriceOverride(item.rowKey)}
                            className={`text-[10.5px] font-semibold transition-colors ${
                              item.priceOverride
                                ? 'text-[#B45309] hover:underline'
                                : 'text-[#0F766E] hover:underline'
                            }`}
                          >
                            {item.priceOverride ? 'Kunci Harga' : 'Ubah Harga Manual'}
                          </button>
                        </div>

                        {item.priceOverride ? (
                          <div className="relative">
                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 font-mono text-[11px] font-semibold text-[#92400E]">
                              Rp
                            </span>
                            <input
                              id={`edit-item-price-${idx}`}
                              type="text"
                              inputMode="numeric"
                              value={item.price > 0 ? formatPlainNumber(item.price) : '0'}
                              onChange={(e) => {
                                const digits = e.target.value
                                  .replace(/[^\d]/g, '')
                                  .slice(0, 10);
                                handleUpdateOverridePrice(
                                  item.rowKey,
                                  digits ? Number(digits) : 0
                                );
                              }}
                              aria-label={`Harga manual ${item.name}`}
                              className="min-h-[36px] w-full rounded-lg border border-[#F59E0B] bg-white py-1.5 pr-2.5 pl-8 font-mono text-xs font-bold text-[#111827] tabular-nums focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20 focus:outline-none"
                            />
                          </div>
                        ) : (
                          <div className="flex min-h-[36px] items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 font-mono text-xs font-bold text-[#374151] tabular-nums">
                            <span>{formatRupiah(item.price)}</span>
                            <span className="font-sans text-[10px] font-medium text-[#6B7280]">
                              Terkunci
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <span className="mb-1 block text-[10.5px] font-semibold text-[#6B7280]">
                          Subtotal
                        </span>
                        <div className="flex min-h-[36px] items-center justify-end font-mono text-xs font-bold text-[#111827] tabular-nums">
                          {formatRupiah(item.qty * item.price)}
                        </div>
                      </div>
                    </div>

                    {/* Explicit Reason Input when Manual Price Override is Active */}
                    {item.priceOverride && (
                      <div className="mt-2.5 border-t border-[#FDE68A] pt-2.5">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <label
                            htmlFor={`edit-item-reason-${idx}`}
                            className="text-[10.5px] font-semibold text-[#92400E]"
                          >
                            Alasan Ubah Harga (Wajib)
                          </label>
                          {item.price !== item.basePrice && (
                            <button
                              type="button"
                              onClick={() => handleResetToCatalogPrice(item.rowKey)}
                              className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0F766E] hover:underline"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Reset ({formatRupiah(item.basePrice)})</span>
                            </button>
                          )}
                        </div>
                        <input
                          id={`edit-item-reason-${idx}`}
                          type="text"
                          value={item.priceOverrideReason}
                          onChange={(e) =>
                            handleUpdateOverrideReason(item.rowKey, e.target.value)
                          }
                          maxLength={150}
                          placeholder="Contoh: diskon owner, promo khusus, koreksi nota"
                          className="min-h-[36px] w-full rounded-lg border border-[#F59E0B]/70 bg-white px-2.5 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20 focus:outline-none"
                        />
                        <p className="mt-1 text-[10.5px] text-[#92400E]">
                          Harga master katalog tetap{' '}
                          <strong className="font-mono">{formatRupiah(item.basePrice)}</strong>{' '}
                          (hanya struk ini yang berubah).
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Live Totals & Optional Fee Summary */}
            <div className="mt-2.5 space-y-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
              {totalFee > 0 && (
                <div className="flex items-center justify-between text-xs text-[#4B5563]">
                  <span>Total Fee / Komisi Menu</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatRupiah(totalFee)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#4B5563]">
                  Total Baru (Otomatis)
                </span>
                <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                  {formatRupiah(total)}
                </span>
              </div>
            </div>
          </div>

          {/* Payment Method (Cash / QRIS / Transfer) */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
              Metode Pembayaran
            </span>
            <div
              className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
              role="radiogroup"
              aria-label="Pilih metode pembayaran"
            >
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'cash'}
                onClick={() => {
                  setPaymentMethod('cash');
                  if (error) setError(null);
                }}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  paymentMethod === 'cash'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <Banknote className="h-3.5 w-3.5" />
                <span>Cash</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'qris'}
                onClick={() => {
                  setPaymentMethod('qris');
                  if (error) setError(null);
                }}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  paymentMethod === 'qris'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>QRIS</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'transfer'}
                onClick={() => {
                  setPaymentMethod('transfer');
                  if (error) setError(null);
                }}
                className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  paymentMethod === 'transfer'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <Landmark className="h-3.5 w-3.5" />
                <span>Transfer</span>
              </button>
            </div>
          </div>

          {paymentMethod === 'cash' ? (
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="edit-trx-paid"
                  className="text-xs font-semibold text-[#374151]"
                >
                  Uang Diterima (Rp)
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setPaidRaw(formatPlainNumber(total));
                    if (error) setError(null);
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
                  id="edit-trx-paid"
                  type="text"
                  inputMode="numeric"
                  value={paidRaw}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 11);
                    setPaidRaw(digits ? formatPlainNumber(Number(digits)) : '');
                    if (error) setError(null);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3 pl-10 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs">
                <span className="text-[#6B7280]">Kembalian</span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    changeAmount < 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                  }`}
                >
                  {changeAmount < 0
                    ? `Kurang ${formatRupiah(Math.abs(changeAmount))}`
                    : formatRupiah(changeAmount)}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs">
              <span className="font-medium text-[#4B5563]">
                Status Pembayaran ({paymentMethod === 'qris' ? 'QRIS' : 'Transfer'})
              </span>
              <span
                className={`font-bold ${
                  paymentMethod === 'qris' ? 'text-[#0F766E]' : 'text-[#1D4ED8]'
                }`}
              >
                Lunas · {formatRupiah(total)}
              </span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          </div>

          <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="min-h-[44px] flex-1 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-bold text-white hover:bg-[#115E59] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
