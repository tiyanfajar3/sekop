import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  X,
  RotateCcw,
  Copy,
  Check,
  Share2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { ThermalPaperSize, Transaction } from '../types';
import { formatDateTime, formatPaymentMethodLong, formatRupiah } from '../utils/format';
import { formatReceiptText } from '../utils/receiptText';
import { SekopLogo } from './SekopLogo';
import { ModalPortal } from './ModalPortal';

interface ReceiptModalProps {
  transaction: Transaction | null;
  mode: 'checkout' | 'reprint';
  paperSize: ThermalPaperSize;
  onChangePaperSize: (size: ThermalPaperSize) => void;
  onClose: () => void;
  onNewOrder?: () => void;
}

interface FeedbackState {
  type: 'success' | 'info' | 'error';
  text: string;
}

function detectStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const displayModeStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  return displayModeStandalone || iosStandalone;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for WebViews / restricted contexts
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

interface ReceiptPaperProps {
  transaction: Transaction;
  paperSize: ThermalPaperSize;
  totalItems: number;
  isPrintArea?: boolean;
}

function ReceiptPaper({
  transaction,
  paperSize,
  totalItems,
  isPrintArea = false,
}: ReceiptPaperProps) {
  const isCompact = paperSize === '58mm';

  return (
    <div
      className={
        isPrintArea
          ? `receipt-paper-inner w-full bg-white font-mono text-black ${
              isCompact ? 'text-[9.5px] leading-[1.35]' : 'text-[11px] leading-[1.4]'
            }`
          : `mx-auto w-full rounded-xl border border-[#E5E7EB] bg-white font-mono text-[#111827] shadow-sm transition-all ${
              isCompact ? 'max-w-[248px] p-4 text-[10.5px]' : 'max-w-[320px] p-5 text-[11.5px]'
            }`
      }
    >
      {/* Brand header */}
      <div className="flex flex-col items-center text-center">
        <SekopLogo className={`receipt-logo ${isCompact ? 'h-10 w-10' : 'h-12 w-12'}`} />
        <div
          className={`receipt-brand-title mt-2 font-display font-bold tracking-tight ${
            isPrintArea ? 'text-black' : 'text-[#111827]'
          } ${isCompact ? 'text-base' : 'text-lg'}`}
        >
          SEKOP PURWAKARTA
        </div>
        <div className={`receipt-tagline mt-0.5 text-[10px] ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>
          Seduhan Tenang di Sela Hari
        </div>
      </div>

      <div
        className={`receipt-dashed my-2.5 border-t border-dashed ${
          isPrintArea ? 'border-black' : 'border-[#9CA3AF]'
        }`}
      />

      {/* Meta info */}
      <div className="receipt-meta space-y-1 text-[10.5px]">
        <div className="receipt-meta-row flex justify-between gap-2">
          <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>
            No. Trx
          </span>
          <span className="truncate font-bold tabular-nums">{transaction.receiptNo}</span>
        </div>
        <div className="receipt-meta-row flex justify-between gap-2">
          <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>
            Waktu
          </span>
          <span className="text-right tabular-nums">
            {formatDateTime(transaction.createdAt)}
            {transaction.isBackdated && (
              <span className={`ml-1 font-bold ${isPrintArea ? 'text-black' : 'text-[#92400E]'}`}>
                (Backdate)
              </span>
            )}
          </span>
        </div>
        <div className="receipt-meta-row flex justify-between gap-2">
          <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>a.n.</span>
          <span className="receipt-max-val max-w-[155px] break-words text-right font-bold">
            {transaction.customerName || 'Umum'}
          </span>
        </div>
        <div className="receipt-meta-row flex justify-between gap-2">
          <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>
            Metode
          </span>
          <span className="text-right font-bold">
            {formatPaymentMethodLong(transaction.paymentMethod)}
          </span>
        </div>
        <div className="receipt-meta-row flex justify-between gap-2">
          <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>Item</span>
          <span className="tabular-nums">{totalItems} pcs</span>
        </div>
        {transaction.note && transaction.note.trim() && (
          <div className="receipt-meta-row flex items-start justify-between gap-2 pt-0.5">
            <span className={`shrink-0 ${isPrintArea ? 'text-black' : 'text-[#4B5563]'}`}>
              Catatan
            </span>
            <span className="receipt-max-val max-w-[165px] break-words text-right">
              {transaction.note.trim()}
            </span>
          </div>
        )}
      </div>

      <div
        className={`receipt-dashed my-2.5 border-t border-dashed ${
          isPrintArea ? 'border-black' : 'border-[#9CA3AF]'
        }`}
      />

      {/* Line items */}
      <div className="receipt-items space-y-1.5">
        {transaction.items.map((item, idx) => {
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
            <div key={`${item.menuId}-${item.name}-${idx}`} className="receipt-item-block">
              <div className="receipt-item-name flex flex-wrap items-center gap-1 font-bold">
                <span>{item.name}</span>
                {isOverridden && (
                  <span
                    className={
                      isPrintArea
                        ? 'receipt-override-tag text-[8.5px] font-semibold text-black'
                        : 'rounded border border-[#F59E0B]/50 bg-[#FEF3C7] px-1 py-0.5 font-sans text-[8.5px] font-bold text-[#92400E]'
                    }
                  >
                    {isPrintArea ? '(Harga Disesuaikan/HPP)' : 'Harga Disesuaikan (HPP)'}
                  </span>
                )}
              </div>
              <div
                className={`receipt-item-sub mt-0.5 flex items-center justify-between gap-2 text-[10px] ${
                  isPrintArea ? 'text-black' : 'text-[#374151]'
                }`}
              >
                <span className="tabular-nums">
                  {item.qty} × {formatRupiah(effectiveUnitPrice)}
                  {isOverridden &&
                    !isPrintArea &&
                    masterPrice !== null &&
                    masterPrice !== effectiveUnitPrice && (
                      <span className="ml-1 text-[9px] text-[#6B7280] line-through">
                        {formatRupiah(masterPrice)}
                      </span>
                    )}
                </span>
                <span className="shrink-0 font-bold tabular-nums">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div
        className={`receipt-dashed my-2.5 border-t border-dashed ${
          isPrintArea ? 'border-black' : 'border-[#9CA3AF]'
        }`}
      />

      {/* Totals */}
      <div className="receipt-totals space-y-1">
        <div className="receipt-totals-row flex justify-between gap-2 font-bold">
          <span>TOTAL</span>
          <span className={`receipt-total-amount ${isCompact ? 'text-xs' : 'text-sm'} tabular-nums`}>
            {formatRupiah(transaction.total)}
          </span>
        </div>
        {transaction.paymentMethod === 'qris' ? (
          <div className={`receipt-totals-row flex justify-between gap-2 font-bold ${isPrintArea ? 'text-black' : 'text-[#0F766E]'}`}>
            <span>QRIS</span>
            <span>Lunas</span>
          </div>
        ) : transaction.paymentMethod === 'transfer' ? (
          <div className={`receipt-totals-row flex justify-between gap-2 font-bold ${isPrintArea ? 'text-black' : 'text-[#1D4ED8]'}`}>
            <span>Transfer</span>
            <span>Lunas</span>
          </div>
        ) : (
          <>
            <div
              className={`receipt-totals-row flex justify-between gap-2 ${
                isPrintArea ? 'text-black' : 'text-[#374151]'
              }`}
            >
              <span>Bayar (Cash)</span>
              <span className="tabular-nums">{formatRupiah(transaction.paid)}</span>
            </div>
            <div
              className={`receipt-totals-row flex justify-between gap-2 font-bold ${
                isPrintArea ? 'text-black' : 'text-[#0F766E]'
              }`}
            >
              <span>Kembalian</span>
              <span className="tabular-nums">{formatRupiah(transaction.change)}</span>
            </div>
          </>
        )}
      </div>

      <div
        className={`receipt-dashed my-2.5 border-t border-dashed ${
          isPrintArea ? 'border-black' : 'border-[#9CA3AF]'
        }`}
      />

      <div
        className={`receipt-footer text-center text-[10px] leading-relaxed ${
          isPrintArea ? 'text-black' : 'text-[#4B5563]'
        }`}
      >
        Terima kasih telah berkunjung ke
        <br />
        <strong>Sekop Purwakarta</strong>
        <br />
        Simpan struk sebagai bukti pembayaran.
      </div>
    </div>
  );
}

export function ReceiptModal({
  transaction,
  mode,
  paperSize,
  onChangePaperSize,
  onClose,
  onNewOrder,
}: ReceiptModalProps) {
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [showPwaFallback, setShowPwaFallback] = useState(false);
  const [isIphone56Print, setIsIphone56Print] = useState(false);

  const printRespondedRef = useRef(false);
  const iphone56ActiveRef = useRef(false);
  const cleanupTimerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const printContainerRef = useRef<HTMLDivElement | null>(null);

  const canShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const isStandalonePwa = detectStandalonePwa();

  const clearFeedbackTimer = () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  const showTransientFeedback = (next: FeedbackState, durationMs = 2800) => {
    clearFeedbackTimer();
    setFeedback(next);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
      feedbackTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    setCopied(false);
    setFeedback(null);
    setShowPwaFallback(false);
    clearFeedbackTimer();
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
  }, [transaction?.id]);

  useEffect(() => {
    if (!transaction) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mode === 'checkout' && onNewOrder) onNewOrder();
        else onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [transaction, mode, onClose, onNewOrder]);

  useEffect(() => {
    const clearPrintMode = () => {
      iphone56ActiveRef.current = false;
      setIsIphone56Print(false);
      document.body.classList.remove('print-mode-iphone-56');
      printContainerRef.current?.classList.remove('print-mode-iphone-56');
      const currentMode = document.body.getAttribute('data-print-mode');
      if (currentMode?.startsWith('receipt-') || currentMode === 'iphone-56') {
        document.body.removeAttribute('data-print-mode');
      }
    };
    const handleBeforePrint = () => {
      if (!transaction) return;
      if (iphone56ActiveRef.current || document.body.classList.contains('print-mode-iphone-56')) {
        document.body.classList.add('print-mode-iphone-56');
        printContainerRef.current?.classList.add('print-mode-iphone-56');
        document.body.setAttribute('data-print-mode', 'iphone-56');
        return;
      }
      document.body.setAttribute(
        'data-print-mode',
        paperSize === '80mm' ? 'receipt-80' : 'receipt-58'
      );
    };
    const markPrintResponded = () => {
      printRespondedRef.current = true;
    };
    const handleAfterPrint = () => {
      markPrintResponded();
      clearPrintMode();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        markPrintResponded();
      }
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);
    window.addEventListener('blur', markPrintResponded);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      window.removeEventListener('blur', markPrintResponded);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (cleanupTimerRef.current !== null) {
        window.clearTimeout(cleanupTimerRef.current);
      }
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      clearPrintMode();
    };
  }, [transaction, paperSize]);

  if (!transaction) return null;

  const triggerPrint = (modeVariant: 'thermal' | 'iphone-56') => {
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }

    const isIphoneMode = modeVariant === 'iphone-56';

    const resetMode = () => {
      iphone56ActiveRef.current = false;
      setIsIphone56Print(false);
      document.body.classList.remove('print-mode-iphone-56');
      printContainerRef.current?.classList.remove('print-mode-iphone-56');
      const currentMode = document.body.getAttribute('data-print-mode');
      if (currentMode?.startsWith('receipt-') || currentMode === 'iphone-56') {
        document.body.removeAttribute('data-print-mode');
      }
    };

    if (isIphoneMode) {
      iphone56ActiveRef.current = true;
      setIsIphone56Print(true);
      document.body.classList.add('print-mode-iphone-56');
      printContainerRef.current?.classList.add('print-mode-iphone-56');
      document.body.setAttribute('data-print-mode', 'iphone-56');
    } else {
      iphone56ActiveRef.current = false;
      setIsIphone56Print(false);
      document.body.classList.remove('print-mode-iphone-56');
      printContainerRef.current?.classList.remove('print-mode-iphone-56');
      document.body.setAttribute(
        'data-print-mode',
        paperSize === '80mm' ? 'receipt-80' : 'receipt-58'
      );
    }

    if (typeof window.print !== 'function') {
      resetMode();
      if (isStandalonePwa) {
        setShowPwaFallback(true);
      }
      showTransientFeedback({
        type: 'error',
        text: 'Perangkat tidak mendukung cetak langsung. Gunakan Salin atau Bagikan Struk.',
      }, 4000);
      return;
    }

    printRespondedRef.current = false;

    try {
      // Call synchronously inside click handler so iOS Safari preserves user gesture
      window.print();
    } catch {
      resetMode();
      if (isStandalonePwa) {
        setShowPwaFallback(true);
      }
      showTransientFeedback({
        type: 'error',
        text: 'Cetak tidak dapat dibuka. Gunakan Salin Teks atau Bagikan Struk.',
      }, 4000);
      return;
    }

    cleanupTimerRef.current = window.setTimeout(() => {
      if (!isIphoneMode) {
        if (document.body.getAttribute('data-print-mode')?.startsWith('receipt-')) {
          document.body.removeAttribute('data-print-mode');
        }
      }
      if (isStandalonePwa && !printRespondedRef.current) {
        setShowPwaFallback(true);
      }
      cleanupTimerRef.current = null;
    }, 3000);
  };

  const handlePrint = () => triggerPrint('thermal');
  const handlePrintIphone56 = () => triggerPrint('iphone-56');

  const handleCopyText = async () => {
    const text = formatReceiptText(transaction);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 2000);
      showTransientFeedback({
        type: 'success',
        text: 'Teks struk berhasil disalin.',
      });
    } else {
      showTransientFeedback({
        type: 'error',
        text: 'Gagal menyalin teks struk. Coba gunakan tombol Bagikan.',
      }, 3500);
    }
  };

  const handleShare = async () => {
    if (!canShare) return;
    const text = formatReceiptText(transaction);
    try {
      await navigator.share({
        title: `Struk Sekop ${transaction.receiptNo}`,
        text,
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      showTransientFeedback({
        type: 'error',
        text: 'Gagal membuka menu berbagi. Gunakan tombol Salin Teks Struk.',
      }, 3500);
    }
  };

  const handlePrimaryClose = () => {
    if (mode === 'checkout' && onNewOrder) {
      onNewOrder();
    } else {
      onClose();
    }
  };

  const totalItems = transaction.items.reduce((acc, item) => acc + item.qty, 0);
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <>
      <ModalPortal>
        <div
          id="sekop-receipt-modal-root"
          className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receipt-modal-title"
          onClick={handlePrimaryClose}
        >
        <div
          id="sekop-receipt-modal-panel"
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal header */}
          <div className="no-print flex shrink-0 items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 print:hidden">
          <h2 id="receipt-modal-title" className="font-display text-base font-semibold text-[#111827]">
            {mode === 'checkout' ? 'Transaksi Berhasil' : 'Cetak Ulang Struk'}
          </h2>
          <button
            type="button"
            onClick={handlePrimaryClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            aria-label="Tutup struk"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal Paper Size Selector */}
        <div className="no-print flex shrink-0 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5 print:hidden">
          <span className="text-xs font-semibold text-[#4B5563]">Ukuran Kertas Termal</span>
          <div
            className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white p-0.5"
            role="radiogroup"
            aria-label="Pilih ukuran kertas struk termal"
          >
            {(['58mm', '80mm'] as ThermalPaperSize[]).map((size) => {
              const active = paperSize === size;
              return (
                <button
                  key={size}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangePaperSize(size)}
                  className={`min-h-[30px] rounded-md px-3 font-mono text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#111827] text-white'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  {size}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable receipt preview area */}
        <div
          id="sekop-receipt-scroll-wrap"
          className="pos-scroll flex-1 overflow-y-auto bg-[#F6F7F8] p-5"
        >
          <ReceiptPaper
            transaction={transaction}
            paperSize={paperSize}
            totalItems={totalItems}
          />
        </div>

        {/* Footer actions */}
        <div className="no-print shrink-0 space-y-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] print:hidden">
          {feedback && (
            <div
              role="status"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                feedback.type === 'success'
                  ? 'border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]'
                  : feedback.type === 'error'
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {showPwaFallback && (
            <div className="space-y-2 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] p-3">
              <div className="flex items-start gap-2 text-xs text-[#92400E]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                <span>
                  Cetak tidak merespons di mode aplikasi (PWA). Buka di browser untuk mencetak, atau gunakan Salin / Bagikan Struk.
                </span>
              </div>
              <a
                href={currentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#D97706] bg-white px-3 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FEF3C7] active:scale-[0.98]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Buka di Browser untuk Cetak</span>
              </a>
            </div>
          )}

          {/* Share & Copy fallback row */}
          <div className={`grid gap-2.5 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              type="button"
              onClick={handleCopyText}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#0F766E]" />
                  <span className="text-[#0F766E]">Teks Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#4B5563]" />
                  <span>Salin Teks Struk</span>
                </>
              )}
            </button>
            {canShare && (
              <button
                type="button"
                onClick={handleShare}
                className="flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
              >
                <Share2 className="h-4 w-4 text-[#4B5563]" />
                <span>Bagikan Struk</span>
              </button>
            )}
          </div>

          {/* Print action row */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#111827] bg-[#111827] px-3 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#1F2937] active:scale-[0.98] sm:text-sm"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>Cetak {paperSize}</span>
            </button>
            <button
              type="button"
              onClick={handlePrintIphone56}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#0F766E]/40 bg-[#F0FDFA] px-2.5 text-xs font-semibold text-[#0F766E] transition-all duration-150 hover:border-[#0F766E] hover:bg-[#CCFBF1]/70 active:scale-[0.98] sm:px-3"
              title="Cetak ukuran 56mm di pojok kiri atas halaman A4 untuk dialog print iPhone"
            >
              <Printer className="h-4 w-4 shrink-0" />
              <span>Cetak iPhone (56mm)</span>
            </button>
          </div>

          {/* Primary close action */}
          <button
            type="button"
            onClick={handlePrimaryClose}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98]"
          >
            {mode === 'checkout' ? (
              <>
                <RotateCcw className="h-4 w-4" />
                <span>Pesanan Baru</span>
              </>
            ) : (
              <span>Tutup</span>
            )}
          </button>
        </div>
        </div>
        </div>
      </ModalPortal>

      {/* Dedicated thermal receipt print container mounted directly in document.body */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={printContainerRef}
            className={`receipt-print-only${isIphone56Print ? ' print-mode-iphone-56' : ''}`}
            data-paper-size={paperSize}
            aria-hidden="true"
          >
            <ReceiptPaper
              transaction={transaction}
              paperSize={isIphone56Print ? '58mm' : paperSize}
              totalItems={totalItems}
              isPrintArea
            />
          </div>,
          document.body
        )}
    </>
  );
}
