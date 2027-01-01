import { useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Search,
  X,
  Plus,
  Minus,
  Trash2,
  Calculator,
  ChevronDown,
  ChevronUp,
  ShoppingBag,
  ArrowRight,
  AlertCircle,
  Banknote,
  QrCode,
  User,
  Settings2,
  MessageSquareText,
  CalendarClock,
  ClipboardList,
} from 'lucide-react';
import {
  CartItem,
  CategoryItem,
  KasirNote,
  MenuItem,
  PaymentMethod,
  Transaction,
  UserProfile,
} from '../types';
import {
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  generateId,
  generateReceiptNo,
  parseCurrencyDigits,
} from '../utils/format';
import { MiniCalculator } from './MiniCalculator';
import { ConfirmDialog } from './ConfirmDialog';
import { SekopQrPlaceholder } from './SekopQrPlaceholder';
import { KasirNotesBanner } from './KasirNotesBanner';

interface PosViewProps {
  menuItems: MenuItem[];
  categories: CategoryItem[];
  cart: CartItem[];
  qrisImage: string | null;
  userProfile: UserProfile | null;
  kasirNotes?: KasirNote[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (menuId: string, delta: number) => void;
  onRemoveFromCart: (menuId: string) => void;
  onClearCart: () => void;
  onCompleteTransaction: (transaction: Transaction) => void;
  onOpenQrisSettings: () => void;
  mobileCartOpen: boolean;
  setMobileCartOpen: (open: boolean) => void;
  resetSignal: number;
  onOpenOrders?: () => void;
}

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

function buildEffectiveDate(dateStr: string, timeStr: string, fallback: Date): Date | null {
  const dateParts = dateStr.split('-').map(Number);
  if (dateParts.length !== 3 || dateParts.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [y, m, d] = dateParts;
  if (y < 2000 || m < 1 || m > 12 || d < 1 || d > 31) {
    return null;
  }

  let hh = fallback.getHours();
  let mm = fallback.getMinutes();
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

export function PosView({
  menuItems,
  categories,
  cart,
  qrisImage,
  userProfile,
  kasirNotes = [],
  onAddToCart,
  onUpdateQty,
  onRemoveFromCart,
  onClearCart,
  onCompleteTransaction,
  onOpenQrisSettings,
  mobileCartOpen,
  setMobileCartOpen,
  resetSignal,
  onOpenOrders,
}: PosViewProps) {
  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [customerName, setCustomerName] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [paidRaw, setPaidRaw] = useState('');
  const [showCalculator, setShowCalculator] = useState(true);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [localCalcReset, setLocalCalcReset] = useState(0);
  const [backdateEnabled, setBackdateEnabled] = useState(false);
  const [backdateDate, setBackdateDate] = useState(() => getLocalDateInput(new Date()));
  const [backdateTime, setBackdateTime] = useState(() => getLocalTimeInput(new Date()));
  const [backdateError, setBackdateError] = useState<string | null>(null);

  // Sync reset when "Pesanan Baru" is pressed after receipt
  const [prevResetSignal, setPrevResetSignal] = useState(resetSignal);
  if (resetSignal !== prevResetSignal) {
    const freshNow = new Date();
    setPrevResetSignal(resetSignal);
    setCustomerName('');
    setOrderNote('');
    setPaymentMethod('cash');
    setPaidRaw('');
    setBackdateEnabled(false);
    setBackdateDate(getLocalDateInput(freshNow));
    setBackdateTime(getLocalTimeInput(freshNow));
    setBackdateError(null);
    setLocalCalcReset((n) => n + 1);
  }

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.name, c.color || '#0F766E');
    }
    return map;
  }, [categories]);

  const filterCategories = useMemo(() => {
    const ordered = categories.map((c) => c.name);
    const seen = new Set(ordered.map((n) => n.toLowerCase()));
    for (const m of menuItems) {
      const name = m.category?.trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        ordered.push(name);
      }
    }
    return ['Semua', ...ordered];
  }, [categories, menuItems]);

  const activeCategory = filterCategories.includes(selectedCategory) ? selectedCategory : 'Semua';

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchCategory = activeCategory === 'Semua' || item.category === activeCategory;
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.menuId, item.qty);
    }
    return map;
  }, [cart]);

  const totalItems = useMemo(() => cart.reduce((sum, i) => sum + i.qty, 0), [cart]);
  const totalAmount = useMemo(() => cart.reduce((sum, i) => sum + i.price * i.qty, 0), [cart]);

  const paidAmount = parseCurrencyDigits(paidRaw);
  const changeAmount = paidAmount - totalAmount;
  const canCheckout =
    cart.length > 0 &&
    totalAmount > 0 &&
    (paymentMethod === 'qris' || paidAmount >= totalAmount);

  const quickAmounts = useMemo(() => {
    if (totalAmount <= 0) return [];
    const presets = new Set<number>([totalAmount]);
    const candidates = [20000, 50000, 100000, 150000, 200000];
    for (const c of candidates) {
      if (c > totalAmount && presets.size < 4) {
        presets.add(c);
      }
    }
    if (presets.size < 4) {
      const roundedUp50k = Math.ceil(totalAmount / 50000) * 50000;
      if (roundedUp50k > totalAmount) presets.add(roundedUp50k);
      presets.add(roundedUp50k + 50000);
    }
    return Array.from(presets).sort((a, b) => a - b).slice(0, 4);
  }, [totalAmount]);

  const handlePaidInputChange = (value: string) => {
    const digits = value.replace(/[^\d]/g, '');
    if (!digits) {
      setPaidRaw('');
      return;
    }
    const trimmed = digits.slice(0, 11);
    setPaidRaw(formatPlainNumber(Number(trimmed)));
  };

  const handleSetPaidAmount = (amount: number) => {
    setPaidRaw(amount > 0 ? formatPlainNumber(amount) : '');
  };

  const todayStr = getLocalDateInput(new Date());
  const useBackdate = isOwner && backdateEnabled;
  const previewEffectiveDate = useBackdate
    ? buildEffectiveDate(backdateDate, backdateTime, new Date())
    : null;

  const handleToggleBackdate = () => {
    if (!isOwner) return;
    setBackdateError(null);
    setBackdateEnabled((prev) => {
      const next = !prev;
      if (next) {
        const now = new Date();
        if (!backdateDate) setBackdateDate(getLocalDateInput(now));
        if (!backdateTime) setBackdateTime(getLocalTimeInput(now));
      }
      return next;
    });
  };

  const handleCheckout = () => {
    if (!canCheckout) return;
    const now = new Date();
    let effectiveDate = now;
    let isBackdated = false;

    if (useBackdate) {
      const parsed = buildEffectiveDate(backdateDate, backdateTime, now);
      if (!parsed) {
        setBackdateError('Tanggal atau jam transaksi manual tidak valid.');
        return;
      }
      // Prevent accidental future dates (allow 1 minute tolerance for current minute)
      if (parsed.getTime() > now.getTime() + 60_000) {
        setBackdateError('Tanggal & jam transaksi tidak boleh melewati waktu saat ini.');
        return;
      }
      effectiveDate = parsed;
      isBackdated = true;
    }

    setBackdateError(null);
    const finalCustomerName = customerName.trim() || 'Umum';
    const isQris = paymentMethod === 'qris';

    const transaction: Transaction = {
      id: generateId('trx'),
      receiptNo: generateReceiptNo(effectiveDate),
      customerName: finalCustomerName,
      note: orderNote.trim(),
      paymentMethod,
      items: cart.map((item) => ({
        menuId: item.menuId,
        name: item.name,
        category: item.category,
        price: item.price,
        unitPrice: item.price,
        originalPrice: item.price,
        masterPrice: item.price,
        qty: item.qty,
        subtotal: item.price * item.qty,
      })),
      total: totalAmount,
      paid: isQris ? totalAmount : paidAmount,
      change: isQris ? 0 : paidAmount - totalAmount,
      createdAt: effectiveDate.toISOString(),
      ...(isBackdated ? { isBackdated: true, recordedAt: now.toISOString() } : {}),
    };
    onCompleteTransaction(transaction);
    setMobileCartOpen(false);
  };

  const orderPanelContent = (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-white">
      {/* Order Panel Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] px-4 py-3 sm:px-5">
        <div>
          <h2 className="font-display text-base font-bold text-[#111827]">Pesanan Saat Ini</h2>
          <p className="text-xs text-[#6B7280] tabular-nums">
            {totalItems > 0 ? `${totalItems} item dipilih` : 'Belum ada pesanan'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
            >
              Kosongkan
            </button>
          )}
          {mobileCartOpen && (
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] text-[#4B5563] transition-colors hover:bg-[#F3F4F6] active:scale-[0.96] lg:hidden"
              aria-label="Tutup keranjang"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body: Cart Items + Customer + Payment Method + Cash/QRIS */}
      <div className="pos-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:px-5">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-7 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#6B7280]">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-medium text-[#374151]">Keranjang masih kosong</p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Ketuk menu di sebelah kiri untuk mulai mencatat pesanan.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {cart.map((item) => (
              <li key={item.menuId} className="py-3 first:pt-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold text-[#111827]">{item.name}</div>
                    <div className="mt-0.5 font-mono text-xs text-[#6B7280] tabular-nums">
                      {formatRupiah(item.price)}
                    </div>
                  </div>
                  <div className="text-right font-mono text-sm font-semibold text-[#111827] tabular-nums">
                    {formatRupiah(item.price * item.qty)}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.menuId, -1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.95]"
                      aria-label={`Kurangi jumlah ${item.name}`}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[32px] text-center font-mono text-sm font-bold text-[#111827] tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateQty(item.menuId, 1)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.95]"
                      aria-label={`Tambah jumlah ${item.name}`}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveFromCart(item.menuId)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9CA3AF] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    aria-label={`Hapus ${item.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* Total & Customer Name */}
        <div className="mt-4 border-t border-[#E5E7EB] pt-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium text-[#4B5563]">Total Tagihan</span>
            <span className="font-mono text-2xl font-bold tracking-tight text-[#111827] tabular-nums">
              {formatRupiah(totalAmount)}
            </span>
          </div>

          {/* Pesanan a.n. */}
          <div className="mt-4">
            <label
              htmlFor="customer-name-input"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#374151]"
            >
              <span>Pesanan a.n. (Nama Pelanggan)</span>
              <span className="font-normal text-[#9CA3AF]">Default: Umum</span>
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                id="customer-name-input"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Umum"
                maxLength={60}
                className="min-h-[44px] w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-sm font-medium text-[#111827] transition-colors placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
              {customerName && (
                <button
                  type="button"
                  onClick={() => setCustomerName('')}
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Kosongkan nama pelanggan"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Catatan Pesanan (Opsional) */}
          <div className="mt-3">
            <label
              htmlFor="order-note-input"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#374151]"
            >
              <span>Catatan Pesanan (Opsional)</span>
              <span className="font-normal text-[#9CA3AF]">Opsional</span>
            </label>
            <div className="relative">
              <MessageSquareText className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                id="order-note-input"
                type="text"
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="Contoh: pesanan owner bayar sekian, less ice, dll."
                maxLength={200}
                className="min-h-[42px] w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-xs font-medium text-[#111827] transition-colors placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
              {orderNote && (
                <button
                  type="button"
                  onClick={() => setOrderNote('')}
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Kosongkan catatan pesanan"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Input Tanggal Manual / Backdate (Khusus Owner) */}
          {isOwner && (
            <div
              className={`mt-3 rounded-xl border p-3 transition-colors ${
                useBackdate
                  ? 'border-[#FCD34D] bg-[#FFFBEB]'
                  : 'border-[#E5E7EB] bg-[#F9FAFB]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <CalendarClock
                    className={`h-4 w-4 shrink-0 ${
                      useBackdate ? 'text-[#B45309]' : 'text-[#6B7280]'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <label
                        htmlFor="owner-backdate-toggle"
                        className="cursor-pointer text-xs font-semibold text-[#111827]"
                      >
                        Input Tanggal Manual
                      </label>
                      {useBackdate ? (
                        <span className="inline-flex items-center rounded border border-[#F59E0B]/40 bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-[#92400E] uppercase">
                          Backdate
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-[#6B7280]">
                          Khusus Owner
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  id="owner-backdate-toggle"
                  type="button"
                  role="switch"
                  aria-checked={useBackdate}
                  onClick={handleToggleBackdate}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] ${
                    useBackdate ? 'bg-[#D97706]' : 'bg-[#D1D5DB]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      useBackdate ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {useBackdate && (
                <div className="mt-3 space-y-2.5 border-t border-[#FDE68A] pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="backdate-date-input"
                        className="mb-1 block text-[11px] font-semibold text-[#78350F]"
                      >
                        Tanggal Transaksi
                      </label>
                      <input
                        id="backdate-date-input"
                        type="date"
                        value={backdateDate}
                        max={todayStr}
                        onChange={(e) => {
                          setBackdateDate(e.target.value);
                          if (backdateError) setBackdateError(null);
                        }}
                        className="min-h-[40px] w-full rounded-lg border border-[#F59E0B]/60 bg-white px-2.5 font-mono text-xs font-semibold text-[#111827] focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="backdate-time-input"
                        className="mb-1 block text-[11px] font-semibold text-[#78350F]"
                      >
                        Jam (Opsional)
                      </label>
                      <input
                        id="backdate-time-input"
                        type="time"
                        value={backdateTime}
                        onChange={(e) => {
                          setBackdateTime(e.target.value);
                          if (backdateError) setBackdateError(null);
                        }}
                        className="min-h-[40px] w-full rounded-lg border border-[#F59E0B]/60 bg-white px-2.5 font-mono text-xs font-semibold text-[#111827] focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20 focus:outline-none"
                      />
                    </div>
                  </div>

                  {previewEffectiveDate && !backdateError && (
                    <p className="text-[11px] font-medium text-[#92400E]">
                      Dicatat sebagai:{' '}
                      <span className="font-mono font-bold">
                        {formatDateTime(previewEffectiveDate.toISOString())}
                      </span>
                    </p>
                  )}

                  {backdateError && (
                    <p
                      role="alert"
                      className="flex items-center gap-1.5 text-[11px] font-semibold text-[#B91C1C]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{backdateError}</span>
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Metode Pembayaran */}
          <div className="mt-4">
            <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
              Metode Pembayaran
            </span>
            <div
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
              role="radiogroup"
              aria-label="Pilih metode pembayaran"
            >
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'cash'}
                onClick={() => setPaymentMethod('cash')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  paymentMethod === 'cash'
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <Banknote className="h-4 w-4" />
                <span>Cash (Tunai)</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={paymentMethod === 'qris'}
                onClick={() => setPaymentMethod('qris')}
                className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  paymentMethod === 'qris'
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <QrCode className="h-4 w-4" />
                <span>QRIS</span>
              </button>
            </div>
          </div>

          {/* Conditional Payment Panel: Cash vs QRIS */}
          {paymentMethod === 'cash' ? (
            <div className="mt-4">
              <label
                htmlFor="paid-amount-input"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Uang Diterima (Rp)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm font-semibold text-[#6B7280]">
                  Rp
                </span>
                <input
                  id="paid-amount-input"
                  type="text"
                  inputMode="numeric"
                  value={paidRaw}
                  onChange={(e) => handlePaidInputChange(e.target.value)}
                  placeholder="0"
                  className="min-h-[46px] w-full rounded-lg border border-[#D1D5DB] bg-white py-2 pr-10 pl-10 font-mono text-base font-bold text-[#111827] tabular-nums transition-colors placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
                {paidRaw && (
                  <button
                    type="button"
                    onClick={() => setPaidRaw('')}
                    className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    aria-label="Hapus nominal bayar"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Quick cash buttons */}
              {quickAmounts.length > 0 && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  {quickAmounts.map((amt, idx) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => handleSetPaidAmount(amt)}
                      className={`min-h-[34px] truncate rounded-lg border px-2 font-mono text-[11px] font-semibold tabular-nums transition-colors active:scale-[0.97] ${
                        paidAmount === amt
                          ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                          : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151] hover:bg-[#F3F4F6]'
                      }`}
                    >
                      {idx === 0 ? 'Uang Pas' : formatPlainNumber(amt)}
                    </button>
                  ))}
                </div>
              )}

              {/* Change / Shortfall display */}
              <div className="mt-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
                {totalAmount === 0 ? (
                  <div className="flex items-center justify-between text-xs text-[#6B7280]">
                    <span>Kembalian</span>
                    <span className="font-mono font-semibold tabular-nums">Rp 0</span>
                  </div>
                ) : paidAmount === 0 ? (
                  <div className="flex items-center justify-between text-xs text-[#6B7280]">
                    <span>Kembalian</span>
                    <span>Masukkan nominal bayar</span>
                  </div>
                ) : changeAmount >= 0 ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#0F766E]">Kembalian</span>
                    <span className="font-mono text-lg font-bold text-[#0F766E] tabular-nums">
                      {formatRupiah(changeAmount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      Kurang Bayar
                    </span>
                    <span className="font-mono text-sm font-bold text-[#B91C1C] tabular-nums">
                      {formatRupiah(Math.abs(changeAmount))}
                    </span>
                  </div>
                )}
              </div>

              {/* Integrated Mini Calculator */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowCalculator((prev) => !prev)}
                  className="mb-2 flex min-h-[38px] w-full items-center justify-between rounded-lg px-2 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6]"
                  aria-expanded={showCalculator}
                >
                  <span className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-[#0F766E]" />
                    <span>Kalkulator Cepat</span>
                  </span>
                  {showCalculator ? (
                    <ChevronUp className="h-4 w-4 text-[#6B7280]" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                  )}
                </button>

                {showCalculator && (
                  <MiniCalculator
                    onUseResult={handleSetPaidAmount}
                    currentTotal={totalAmount}
                    resetSignal={localCalcReset}
                  />
                )}
              </div>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-center lg:mt-4 lg:p-4">
              <div className="text-xs font-semibold text-[#111827]">Scan QRIS Sekop</div>
              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                Nominal dibayar:{' '}
                <span className="font-mono font-bold text-[#0F766E] tabular-nums">
                  {formatRupiah(totalAmount)}
                </span>
              </p>

              <div className="mt-2.5 flex justify-center lg:mt-3">
                {qrisImage ? (
                  <img
                    src={qrisImage}
                    alt="QRIS Pembayaran Sekop"
                    className="h-40 w-40 max-w-[168px] rounded-xl border border-[#E5E7EB] bg-white object-contain p-1.5 lg:h-48 lg:w-48 lg:max-w-[200px] lg:p-2"
                  />
                ) : (
                  <SekopQrPlaceholder className="h-36 w-36 max-w-[160px] lg:h-44 lg:w-44 lg:max-w-[180px]" />
                )}
              </div>

              <p className="mt-2 text-[11px] leading-snug text-[#6B7280] lg:mt-2.5">
                {qrisImage
                  ? 'Pastikan pembayaran masuk sebelum konfirmasi.'
                  : 'QR placeholder aktif. Owner dapat mengunggah QRIS asli di pengaturan.'}
              </p>

              <button
                type="button"
                onClick={onOpenQrisSettings}
                className="mt-2.5 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] lg:mt-3 lg:min-h-[36px]"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>{qrisImage ? 'Ubah Gambar QRIS' : 'Atur Gambar QRIS'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Fixed Checkout Footer (always visible without scrolling) */}
      <div className="shrink-0 space-y-2 border-t border-[#E5E7EB] bg-white p-3 lg:p-4">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-xs font-medium text-[#4B5563] tabular-nums">
            Total ({totalItems} item)
          </span>
          <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
            {formatRupiah(totalAmount)}
          </span>
        </div>
        {useBackdate && previewEffectiveDate && (
          <div className="flex items-center justify-center gap-1.5 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-1.5 text-[11px] font-semibold text-[#92400E]">
            <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
            <span>
              Mode Backdate: {formatDateTime(previewEffectiveDate.toISOString())}
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={handleCheckout}
          disabled={!canCheckout}
          className={`flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold text-white transition-all duration-150 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-[#E5E7EB] disabled:text-[#9CA3AF] disabled:hover:shadow-none ${
            useBackdate
              ? 'bg-[#B45309] hover:bg-[#92400E]'
              : 'bg-[#0F766E] hover:bg-[#115E59]'
          }`}
        >
          <span>
            {paymentMethod === 'qris'
              ? useBackdate
                ? 'Proses QRIS (Backdate)'
                : 'Konfirmasi & Proses QRIS'
              : useBackdate
                ? 'Proses Transaksi (Backdate)'
                : 'Proses Transaksi'}
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_420px]">
      {/* Left: Catalog Area */}
      <section className="no-print flex min-w-0 flex-col px-4 pt-4 pb-32 sm:px-6 lg:pb-8">
        {!isOwner && kasirNotes.length > 0 && <KasirNotesBanner notes={kasirNotes} />}

        {/* Search & Category toolbar */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
                  Kasir Sekop
                </h1>
                <p className="mt-0.5 text-xs text-[#6B7280] tabular-nums">
                  {filteredMenu.length} menu ditampilkan
                  <span aria-hidden="true"> · </span>
                  {menuItems.filter((m) => m.available).length} tersedia
                </p>
              </div>
              {!isOwner && onOpenOrders && (
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#374151] transition-colors hover:border-[#0F766E]/40 hover:bg-[#F0FDFA] hover:text-[#0F766E] active:scale-[0.98]"
                >
                  <ClipboardList className="h-4 w-4 text-[#0F766E]" />
                  <span>Pesanan</span>
                </button>
              )}
            </div>

            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu atau kategori..."
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pr-9 pl-10 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                aria-label="Cari menu"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive category filter buttons */}
          <div
            className="pos-scroll flex items-center gap-1.5 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Filter kategori menu"
          >
            {filterCategories.map((cat) => {
              const isActive = activeCategory === cat;
              const catColor = categoryColorMap.get(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold transition-colors active:scale-[0.98] ${
                    isActive
                      ? 'text-white'
                      : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                  style={
                    isActive
                      ? { backgroundColor: cat === 'Semua' ? '#111827' : catColor || '#111827' }
                      : undefined
                  }
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-6 py-16 text-center">
            <p className="font-display text-base font-semibold text-[#111827]">
              Menu tidak ditemukan
            </p>
            <p className="mt-1 max-w-xs text-sm text-[#6B7280]">
              Coba kata kunci lain atau pilih kategori &ldquo;Semua&rdquo;.
            </p>
            {(searchQuery || activeCategory !== 'Semua') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('Semua');
                }}
                className="mt-4 min-h-[42px] rounded-lg border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] hover:bg-[#F9FAFB]"
              >
                Reset Filter
              </button>
            )}
          </div>
        ) : (
          <div className="no-print mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {filteredMenu.map((item) => {
              const qtyInCart = cartQtyMap.get(item.id) ?? 0;
              const isSelected = qtyInCart > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.available) onAddToCart(item);
                  }}
                  disabled={!item.available}
                  className={`group flex min-h-[126px] flex-col justify-between rounded-xl border p-3.5 text-left transition-colors active:scale-[0.98] ${
                    !item.available
                      ? 'cursor-not-allowed border-[#E5E7EB] bg-[#F3F4F6] opacity-65'
                      : isSelected
                        ? 'border-[#0F766E] bg-[#F0FDFA]'
                        : 'border-[#E5E7EB] bg-white hover:border-[#9CA3AF]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className="truncate font-semibold"
                        style={{ color: item.available ? categoryColorMap.get(item.category) || '#6B7280' : '#6B7280' }}
                      >
                        {item.category}
                      </span>
                      {!item.available ? (
                        <span className="shrink-0 font-semibold text-[#B91C1C]">Habis</span>
                      ) : isSelected ? (
                        <span className="shrink-0 font-mono font-bold text-[#0F766E] tabular-nums">
                          {qtyInCart}×
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-1.5 line-clamp-2 font-display text-[15px] leading-snug font-semibold text-[#111827]">
                      {item.name}
                    </h3>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#F3F4F6] pt-2.5">
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        !item.available ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                      }`}
                    >
                      {formatRupiah(item.price)}
                    </span>
                    {item.available && (
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                          isSelected
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-[#F3F4F6] text-[#111827] group-hover:bg-[#111827] group-hover:text-white'
                        }`}
                        aria-hidden="true"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Right: Desktop Sticky Order Panel */}
      <aside className="no-print hidden border-l border-[#E5E7EB] bg-white lg:sticky lg:top-[61px] lg:flex lg:h-[calc(100vh-61px)] lg:flex-col">
        {orderPanelContent}
      </aside>

      {/* Mobile Floating Cart Summary Bar (above bottom nav) */}
      {!mobileCartOpen && cart.length > 0 && (
        <div className="no-print fixed right-4 bottom-[72px] left-4 z-30 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="flex min-h-[52px] w-full items-center justify-between rounded-xl bg-[#111827] px-4 text-white shadow-lg transition-all duration-150 active:scale-[0.98]"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-4 w-4 text-[#5EEAD4]" />
              <span className="text-sm font-semibold tabular-nums">{totalItems} item</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
              <span className="text-xs font-medium text-[#D1D5DB]">Bayar →</span>
            </div>
          </button>
        </div>
      )}

      {/* Mobile Centered Pop-Up Checkout Modal */}
      {mobileCartOpen && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] lg:hidden print:hidden"
            onClick={() => setMobileCartOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Pesanan Saat Ini dan Pembayaran"
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              {orderPanelContent}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Clear Cart Confirmation */}
      <ConfirmDialog
        open={confirmClearOpen}
        title="Kosongkan Keranjang?"
        description="Semua item pesanan yang belum diproses akan dihapus dari keranjang saat ini."
        confirmLabel="Kosongkan"
        cancelLabel="Batal"
        destructive
        onConfirm={() => {
          const freshNow = new Date();
          onClearCart();
          setCustomerName('');
          setOrderNote('');
          setPaidRaw('');
          setBackdateEnabled(false);
          setBackdateDate(getLocalDateInput(freshNow));
          setBackdateTime(getLocalTimeInput(freshNow));
          setBackdateError(null);
          setLocalCalcReset((n) => n + 1);
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
