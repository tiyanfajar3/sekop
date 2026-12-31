import { useEffect } from 'react';
import { Loader2, LogOut, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface LogoutConfirmModalProps {
  open: boolean;
  userName?: string | null;
  userRole?: 'owner' | 'kasir' | string | null;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LogoutConfirmModal({
  open,
  userName,
  userRole,
  loading = false,
  onCancel,
  onConfirm,
}: LogoutConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  const roleLabel =
    userRole === 'owner' ? 'Owner' : userRole === 'kasir' ? 'Kasir' : userRole || null;

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[1010] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="logout-confirm-title"
        aria-describedby="logout-confirm-desc"
        onClick={() => {
          if (!loading) onCancel();
        }}
      >
        <div
          className="animate-sekop-modal relative flex max-h-[85dvh] w-full max-w-[380px] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white px-6 pt-6 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl sm:pb-6"
          onClick={(e) => e.stopPropagation()}
        >
        {/* Subtle close button */}
        <button
          type="button"
          disabled={loading}
          onClick={onCancel}
          className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition-all duration-150 hover:bg-[#F3F4F6] hover:text-[#111827] active:scale-[0.95] disabled:opacity-50"
          aria-label="Tutup dialog"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Warm icon medallion */}
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] shadow-xs">
          <LogOut className="h-5 w-5 text-[#B45309]" />
        </div>

        {/* Copy */}
        <div className="mt-4 text-center">
          <h2
            id="logout-confirm-title"
            className="font-display text-lg font-bold tracking-tight text-[#111827] sm:text-xl"
          >
            Beneran dah beres nih? 🍵
          </h2>
          <p
            id="logout-confirm-desc"
            className="mt-2 text-sm leading-relaxed text-[#4B5563]"
          >
            Pastikan semua struk dan catatan hari ini udah aman ya sebelum pamit.
          </p>
          {userName && (
            <p className="mt-3 text-xs font-medium text-[#6B7280]">
              Sesi aktif: <span className="font-semibold text-[#111827]">{userName}</span>
              {roleLabel ? ` · ${roleLabel}` : ''}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] transition-all duration-150 hover:bg-[#F9FAFB] hover:text-[#111827] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          >
            Masih Kerja / Batal
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white shadow-xs transition-all duration-150 hover:bg-[#115E59] hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 sm:text-sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Pamit...</span>
              </>
            ) : (
              <>
                <LogOut className="h-4 w-4" />
                <span>Ya, Udah Beres</span>
              </>
            )}
          </button>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
}
