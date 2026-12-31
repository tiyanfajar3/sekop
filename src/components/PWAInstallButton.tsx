import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ModalPortal } from './ModalPortal';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="no-print inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-2.5 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#FFEDD5] active:scale-[0.98]"
        title="Pasang Sekop POS ke layar utama perangkat"
        aria-label="Pasang Aplikasi Sekop POS"
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">Pasang</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="no-print inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-2.5 text-xs font-semibold text-[#C2410C] transition-colors hover:bg-[#FFEDD5] active:scale-[0.98]"
          title="Cara memasang Sekop POS di iPhone/iPad"
          aria-label="Cara Pasang di iOS"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">Pasang</span>
        </button>

        {showIOSGuide && (
          <ModalPortal>
            <div
              className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-guide-title"
              onClick={() => setShowIOSGuide(false)}
            >
              <div
                className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#F3F4F6] px-5 py-4">
                  <h2
                    id="ios-install-guide-title"
                    className="font-display text-base font-bold text-[#111827]"
                  >
                    Pasang Sekop POS di iPhone / iPad
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    aria-label="Tutup panduan pasang"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <ol className="pos-scroll flex-1 space-y-2.5 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-[#374151]">
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF7ED] font-mono text-[11px] font-bold text-[#C2410C]">
                      1
                    </span>
                    <span>
                      Ketuk ikon <strong className="inline-flex items-center gap-0.5 text-[#111827]">Bagikan <Share className="inline h-3.5 w-3.5" /></strong> di bilah Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF7ED] font-mono text-[11px] font-bold text-[#C2410C]">
                      2
                    </span>
                    <span>
                      Gulir ke bawah lalu pilih <strong className="text-[#111827]">Tambah ke Layar Utama</strong> (Add to Home Screen).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFF7ED] font-mono text-[11px] font-bold text-[#C2410C]">
                      3
                    </span>
                    <span>
                      Ketuk <strong className="text-[#111827]">Tambah</strong> untuk membuka Sekop POS seperti aplikasi.
                    </span>
                  </li>
                </ol>
                <div className="shrink-0 border-t border-[#F3F4F6] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:py-4">
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(false)}
                    className="min-h-[42px] w-full rounded-xl bg-[#111827] text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
                  >
                    Mengerti
                  </button>
                </div>
              </div>
            </div>
          </ModalPortal>
        )}
      </>
    );
  }

  return null;
}
