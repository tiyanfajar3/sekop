import { useEffect } from 'react';
import { X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[1010] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={onCancel}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 px-5 pt-5 pb-2">
            <h3 id="confirm-dialog-title" className="font-display text-lg font-semibold text-[#111827]">
              {title}
            </h3>
            <button
              type="button"
              onClick={onCancel}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              aria-label="Tutup dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="pos-scroll flex-1 overflow-y-auto px-5 pb-4">
            <p className="text-sm leading-relaxed text-[#4B5563]">{description}</p>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#F3F4F6] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:py-4">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] transition-all duration-150 hover:bg-[#F9FAFB] active:scale-[0.98]"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`min-h-[42px] rounded-lg px-4 text-sm font-semibold text-white transition-all duration-150 active:scale-[0.98] ${
                destructive
                  ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                  : 'bg-[#0F766E] hover:bg-[#115E59]'
              }`}
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
