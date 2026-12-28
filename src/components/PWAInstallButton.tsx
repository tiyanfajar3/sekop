import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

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
          <div
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-guide-title"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h2
                  id="ios-install-guide-title"
                  className="font-display text-base font-bold text-[#111827]"
                >
                  Pasang Sekop POS di iPhone / iPad
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                  aria-label="Tutup panduan pasang"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#374151]">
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
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[42px] w-full rounded-xl bg-[#111827] text-xs font-semibold text-white transition-colors hover:bg-[#1F2937]"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
