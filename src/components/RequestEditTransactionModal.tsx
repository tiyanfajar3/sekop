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
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApprovalRequestTransactionState,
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

interface RequestEditTransactionModalProps {
  transaction: Transaction | null;
  menuItems: MenuItem[];
  userProfile: UserProfile | null;
  onSubmit: (
    trx: Transaction,
    proposed: ApprovalRequestTransactionState,
    reason: string
  ) => Promise<void>;
  onClose: () => void;
}

interface RequestEditableItemRow extends TransactionItem {
  rowKey: string;
  inCatalog: boolean;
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

function getLockedPrice(item: TransactionItem): number {
  const p =
    typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
      ? item.unitPrice
      : item.price;
  return Math.max(0, Math.round(Number(p) || 0));
}

export function RequestEditTransactionModal({
  transaction,
  menuItems,
  userProfile,
  onSubmit,
  onClose,
}: RequestEditTransactionModalProps) {
  const isActiveStaff = Boolean(userProfile && userProfile.isActive);

  const [customerName, setCustomerName] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidRaw, setPaidRaw] = useState('');
  const [dateValue, setDateValue] = useState('');
  const [timeValue, setTimeValue] = useState('');
  const [items, setItems] = useState<RequestEditableItemRow[]>([]);
  const [reason, setReason] = useState('');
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
        const lockedPrice = getLockedPrice(item);
        const itemFee = getSafeFee(item.fee) || (master ? getSafeFee(master.fee) : 0);
        return {
          ...item,
          price: lockedPrice,
          unitPrice: lockedPrice,
          subtotal: Math.max(1, Math.floor(item.qty)) * lockedPrice,
          fee: itemFee > 0 ? itemFee : undefined,
          rowKey: `${transaction.id}-${item.menuId}-${idx}`,
          inCatalog: Boolean(master),
        };
      })
    );
    setReason('');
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

  const paidAmount = parseCurrencyDigits(paidRaw);
  const changeAmount = paidAmount - total;

  if (!isActiveStaff || !transaction) return null;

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
    const officialPrice = Math.max(0, Math.round(menu.price));
    if (pickerMode.type === 'replace') {
      const targetKey = pickerMode.rowKey;
      setItems((prev) =>
        prev.map((row) => {
          if (row.rowKey !== targetKey) return row;
          return {
            rowKey: row.rowKey,
            menuId: menu.id,
            name: menu.name,
            category: menu.category,
            price: officialPrice,
            unitPrice: officialPrice,
            originalPrice: officialPrice,
            masterPrice: officialPrice,
            qty: row.qty,
            subtotal: row.qty * officialPrice,
            fee: menuFee > 0 ? menuFee : undefined,
            inCatalog: true,
          };
        })
      );
      setPickerMode({ type: 'closed' });
    } else if (pickerMode.type === 'add') {
      setItems((prev) => {
        const existingIdx = prev.findIndex((row) => row.menuId === menu.id);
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
            price: officialPrice,
            unitPrice: officialPrice,
            originalPrice: officialPrice,
            masterPrice: officialPrice,
            qty: 1,
            subtotal: officialPrice,
            fee: menuFee > 0 ? menuFee : undefined,
            inCatalog: true,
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
    if (saving) return;

    const cleanReason = reason.trim();
    if (cleanReason.length < 5) {
      setError('Alasan perubahan struk wajib diisi minimal 5 karakter.');
      return;
    }

    if (items.length === 0) {
      setError('Minimal harus ada 1 item pada pengajuan edit struk.');
      return;
    }

    const sanitizedItems: TransactionItem[] = [];
    for (const row of items) {
      const qty = Math.max(1, Math.floor(row.qty));
      const lockedPrice = Math.max(0, Math.round(row.price));
      const itemFee = getSafeFee(row.fee);
      sanitizedItems.push({
        menuId: row.menuId,
        name: row.name,
        category: row.category || 'Umum',
        price: lockedPrice,
        unitPrice: lockedPrice,
        ...(typeof row.originalPrice === 'number' && Number.isFinite(row.originalPrice)
          ? { originalPrice: Math.round(row.originalPrice) }
          : {}),
        ...(typeof row.masterPrice === 'number' && Number.isFinite(row.masterPrice)
          ? { masterPrice: Math.round(row.masterPrice) }
          : {}),
        qty,
        subtotal: qty * lockedPrice,
        ...(itemFee > 0 ? { fee: itemFee } : {}),
        ...(row.priceOverride ? { priceOverride: true } : {}),
        ...(row.priceOverridden ? { priceOverridden: true } : {}),
        ...(row.priceOverrideReason ? { priceOverrideReason: row.priceOverrideReason } : {}),
      });
    }

    const nextTotal = sanitizedItems.reduce((sum, i) => sum + i.subtotal, 0);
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

    // Verify at least one field actually changed from original receipt
    const originalDate = new Date(transaction.createdAt);
    const dateChanged =
      !Number.isNaN(originalDate.getTime()) &&
      Math.abs(effectiveDate.getTime() - originalDate.getTime()) >= 60_000;
    const customerChanged =
      (customerName.trim() || 'Umum') !== (transaction.customerName?.trim() || 'Umum');
    const noteChanged = note.trim() !== (transaction.note?.trim() || '');
    const methodChanged = paymentMethod !== transaction.paymentMethod;
    const paidChanged = isCash && paidAmount !== Math.round(transaction.paid || 0);
    const origItemSig = transaction.items
      .map((i) => `${i.menuId}:${Math.floor(i.qty)}:${getLockedPrice(i)}`)
      .sort()
      .join('|');
    const nextItemSig = sanitizedItems
      .map((i) => `${i.menuId}:${i.qty}:${i.price}`)
      .sort()
      .join('|');
    const itemsChanged = origItemSig !== nextItemSig;

    if (
      !dateChanged &&
      !customerChanged &&
      !noteChanged &&
      !methodChanged &&
      !paidChanged &&
      !itemsChanged
    ) {
      setError('Belum ada perubahan yang dilakukan dari struk asli.');
      return;
    }

    const proposed: ApprovalRequestTransactionState = {
      customerName: customerName.trim() || 'Umum',
      note: note.trim(),
      paymentMethod,
      items: sanitizedItems,
      total: nextTotal,
      paid: isCash ? paidAmount : nextTotal,
      change: isCash ? paidAmount - nextTotal : 0,
      createdAt: effectiveDate.toISOString(),
      isBackdated: Boolean(transaction.isBackdated || dateChanged),
      recordedAt: transaction.recordedAt ?? (dateChanged ? new Date().toISOString() : null),
    };

    setSaving(true);
    setError(null);
    try {
      await onSubmit(transaction, proposed, cleanReason);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mengirim pengajuan edit struk.'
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
        aria-labelledby="request-edit-trx-title"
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
                id="request-edit-trx-title"
                className="font-display text-lg font-bold text-[#111827]"
              >
                Ajukan Edit Struk
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Perubahan menunggu persetujuan Owner · Harga satuan terkunci mengikuti katalog/struk asli
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
              aria-label="Tutup modal pengajuan edit struk"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Body + Sticky Footer */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex min-h-0 flex-1 flex-col"
          >
          <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Read-only Receipt Number & Original Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">
                No. Struk (Read-only)
              </span>
              <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                {transaction.receiptNo}
              </span>
            </div>
            <div className="text-right text-[11px] text-[#6B7280] tabular-nums">
              <div>Asli: {formatRupiah(transaction.total)}</div>
              <div>{formatDateTime(transaction.createdAt)}</div>
            </div>
          </div>

          {/* Required Reason */}
          <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="req-edit-reason"
                className="text-xs font-bold text-[#1E3A8A]"
              >
                Alasan Perubahan Struk <span className="text-[#B91C1C]">*</span>
              </label>
              <span
                className={`text-[11px] font-semibold tabular-nums ${
                  reason.trim().length >= 5 ? 'text-[#0F766E]' : 'text-[#6B7280]'
                }`}
              >
                {reason.trim().length}/400 (min. 5)
              </span>
            </div>
            <textarea
              id="req-edit-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError(null);
              }}
              rows={2}
              maxLength={400}
              disabled={saving}
              placeholder="Contoh: Salah pilih metode bayar, seharusnya QRIS bukan Cash."
              className="w-full resize-none rounded-lg border border-[#93C5FD] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 focus:outline-none disabled:bg-[#F3F4F6]"
            />
          </div>

          {/* Customer Name & Note */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="req-edit-customer"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Nama Customer (a.n.)
              </label>
              <input
                id="req-edit-customer"
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={60}
                placeholder="Umum"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="req-edit-note"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Catatan Struk (Opsional)
              </label>
              <input
                id="req-edit-note"
                type="text"
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (error) setError(null);
                }}
                maxLength={200}
                placeholder="Contoh: less ice, take away"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Date & Time */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="req-edit-date"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Tanggal Transaksi
              </label>
              <input
                id="req-edit-date"
                type="date"
                value={dateValue}
                onChange={(e) => {
                  setDateValue(e.target.value);
                  if (error) setError(null);
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="req-edit-time"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Jam Transaksi
              </label>
              <input
                id="req-edit-time"
                type="time"
                value={timeValue}
                onChange={(e) => {
                  setTimeValue(e.target.value);
                  if (error) setError(null);
                }}
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Catalog-Linked Items (Read-only Locked Price) */}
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

            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const isBeingReplaced =
                  pickerMode.type === 'replace' && pickerMode.rowKey === item.rowKey;
                return (
                  <div
                    key={item.rowKey}
                    className={`rounded-xl border p-3 transition-colors ${
                      isBeingReplaced
                        ? 'border-[#0F766E] bg-[#F0FDFA]/40'
                        : 'border-[#E5E7EB] bg-[#F9FAFB]'
                    }`}
                  >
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
                          {(item.priceOverridden || item.priceOverride) && (
                            <span className="rounded border border-[#F59E0B]/50 bg-[#FEF3C7] px-1.5 py-0.5 text-[9.5px] font-bold text-[#92400E]">
                              Harga Struk Asli
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-[#6B7280]">
                          {item.category || 'Umum'}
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
                        <span className="mb-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#6B7280]">
                          <Lock className="h-3 w-3 text-[#6B7280]" />
                          <span>Harga Satuan (Terkunci)</span>
                        </span>
                        <div className="flex min-h-[36px] items-center justify-between rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] px-2.5 font-mono text-xs font-bold text-[#374151] tabular-nums">
                          <span>{formatRupiah(item.price)}</span>
                          <span className="font-sans text-[10px] font-medium text-[#6B7280]">
                            Khusus Owner
                          </span>
                        </div>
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
                  </div>
                );
              })}
            </div>

            <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#4B5563]">
                Total Usulan Baru
              </span>
              <span className="font-mono text-lg font-bold text-[#111827] tabular-nums">
                {formatRupiah(total)}
              </span>
            </div>
          </div>

          {/* Payment Method */}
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
                  htmlFor="req-edit-paid"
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
                  id="req-edit-paid"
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
              disabled={saving || reason.trim().length < 5}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{saving ? 'Mengirim...' : 'Kirim Pengajuan Edit'}</span>
            </button>
          </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
