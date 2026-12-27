import { useEffect } from 'react';
import { Printer, X, RotateCcw } from 'lucide-react';
import { ThermalPaperSize, Transaction } from '../types';
import { formatDateTime, formatRupiah } from '../utils/format';
import { SekopLogo } from './SekopLogo';

interface ReceiptModalProps {
  transaction: Transaction | null;
  mode: 'checkout' | 'reprint';
  paperSize: ThermalPaperSize;
  onChangePaperSize: (size: ThermalPaperSize) => void;
  onClose: () => void;
  onNewOrder?: () => void;
}

export function ReceiptModal({
  transaction,
  mode,
  paperSize,
  onChangePaperSize,
  onClose,
  onNewOrder,
}: ReceiptModalProps) {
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
    const cleanup = () => {
      if (document.body.getAttribute('data-print-mode')?.startsWith('receipt-')) {
        document.body.removeAttribute('data-print-mode');
      }
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!transaction) return null;

  const handlePrint = () => {
    document.body.setAttribute(
      'data-print-mode',
      paperSize === '80mm' ? 'receipt-80' : 'receipt-58'
    );
    // Allow browser layout pass before invoking print dialog
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        if (document.body.getAttribute('data-print-mode')?.startsWith('receipt-')) {
          document.body.removeAttribute('data-print-mode');
        }
      }, 1500);
    }, 60);
  };

  const handlePrimaryClose = () => {
    if (mode === 'checkout' && onNewOrder) {
      onNewOrder();
    } else {
      onClose();
    }
  };

  const totalItems = transaction.items.reduce((acc, item) => acc + item.qty, 0);
  const isCompact = paperSize === '58mm';

  return (
    <div
      id="sekop-receipt-modal-root"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
      onClick={handlePrimaryClose}
    >
      <div
        id="sekop-receipt-modal-panel"
        className="flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5 print:hidden">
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
        <div className="flex items-center justify-between gap-3 border-b border-[#E5E7EB] bg-[#F9FAFB] px-5 py-2.5 print:hidden">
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
          className="pos-scroll overflow-y-auto bg-[#F6F7F8] p-5"
        >
          <div
            id="sekop-print-receipt"
            className={`mx-auto w-full rounded-xl border border-[#E5E7EB] bg-white font-mono text-[#111827] shadow-sm transition-all ${
              isCompact ? 'max-w-[248px] p-4 text-[10.5px]' : 'max-w-[320px] p-5 text-[11.5px]'
            }`}
          >
            {/* Brand header */}
            <div className="flex flex-col items-center text-center">
              <SekopLogo className={isCompact ? 'h-10 w-10' : 'h-12 w-12'} />
              <div
                className={`mt-2 font-display font-bold tracking-tight text-[#111827] ${
                  isCompact ? 'text-base' : 'text-lg'
                }`}
              >
                SEKOP PURWAKARTA
              </div>
              <div className="mt-0.5 text-[10px] text-[#4B5563]">
                Seduhan Tenang di Sela Hari
              </div>
            </div>

            <div className="receipt-dashed my-3 border-t border-dashed border-[#9CA3AF]" />

            {/* Meta info */}
            <div className="space-y-1 text-[10.5px]">
              <div className="flex justify-between gap-2">
                <span className="shrink-0 text-[#4B5563]">No. Trx</span>
                <span className="truncate font-bold text-[#111827] tabular-nums">
                  {transaction.receiptNo}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="shrink-0 text-[#4B5563]">Waktu</span>
                <span className="text-right tabular-nums">
                  {formatDateTime(transaction.createdAt)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="shrink-0 text-[#4B5563]">a.n.</span>
                <span className="max-w-[155px] truncate text-right font-bold text-[#111827]">
                  {transaction.customerName || 'Umum'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="shrink-0 text-[#4B5563]">Metode</span>
                <span className="font-bold text-[#111827]">
                  {transaction.paymentMethod === 'qris' ? 'QRIS' : 'Cash (Tunai)'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="shrink-0 text-[#4B5563]">Item</span>
                <span className="tabular-nums">{totalItems} pcs</span>
              </div>
              {transaction.note && transaction.note.trim() && (
                <div className="flex items-start justify-between gap-2 pt-0.5">
                  <span className="shrink-0 text-[#4B5563]">Catatan</span>
                  <span className="max-w-[165px] break-words text-right text-[#111827]">
                    {transaction.note.trim()}
                  </span>
                </div>
              )}
            </div>

            <div className="receipt-dashed my-3 border-t border-dashed border-[#9CA3AF]" />

            {/* Line items */}
            <div className="space-y-2">
              {transaction.items.map((item) => (
                <div key={`${item.menuId}-${item.name}`}>
                  <div className="font-bold text-[#111827]">{item.name}</div>
                  <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[#374151]">
                    <span className="tabular-nums">
                      {item.qty} × {formatRupiah(item.price)}
                    </span>
                    <span className="shrink-0 font-bold text-[#111827] tabular-nums">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="receipt-dashed my-3 border-t border-dashed border-[#9CA3AF]" />

            {/* Totals */}
            <div className="space-y-1.5">
              <div className="flex justify-between gap-2 font-bold text-[#111827]">
                <span>TOTAL</span>
                <span className={`${isCompact ? 'text-xs' : 'text-sm'} tabular-nums`}>
                  {formatRupiah(transaction.total)}
                </span>
              </div>
              {transaction.paymentMethod === 'qris' ? (
                <div className="flex justify-between gap-2 font-bold text-[#0F766E]">
                  <span>QRIS</span>
                  <span>Lunas</span>
                </div>
              ) : (
                <>
                  <div className="flex justify-between gap-2 text-[#374151]">
                    <span>Bayar (Cash)</span>
                    <span className="tabular-nums">{formatRupiah(transaction.paid)}</span>
                  </div>
                  <div className="flex justify-between gap-2 font-bold text-[#0F766E]">
                    <span>Kembalian</span>
                    <span className="tabular-nums">{formatRupiah(transaction.change)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="receipt-dashed my-3 border-t border-dashed border-[#9CA3AF]" />

            <div className="text-center text-[10px] leading-relaxed text-[#4B5563]">
              Terima kasih telah berkunjung ke
              <br />
              <strong className="text-[#111827]">Sekop Purwakarta</strong>
              <br />
              Simpan struk sebagai bukti pembayaran.
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-[#E5E7EB] bg-white p-4 print:hidden">
          <button
            type="button"
            onClick={handlePrint}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-lg border border-[#111827] bg-[#111827] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.98]"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak {paperSize}</span>
          </button>
          <button
            type="button"
            onClick={handlePrimaryClose}
            className="flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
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
  );
}
