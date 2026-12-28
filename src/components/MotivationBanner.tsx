import { useMemo, useState } from 'react';
import { Coffee, RefreshCw } from 'lucide-react';

const MOTIVATION_QUOTES: string[] = [
  'Pelayanan ramah hari ini, rezeki berkah menanti. Gas!',
  'Satu gelas, satu senyum, satu langkah lebih dekat ke target.',
  'Disiplin absen dan teliti di kasir—tim solid bikin Sekop makin kuat.',
  'Kerja rapi hari ini, tenangnya terasa saat tutup buku.',
  'Energi positif di balik bar selalu terasa sampai ke gelas pelanggan.',
  'Fokus pada hal kecil, hasil besar datang sendiri. Semangat kerja!',
];

function getDailyQuoteIndex(now = new Date()): number {
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diffDays = Math.floor(
    (now.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24)
  );
  return Math.abs(diffDays) % MOTIVATION_QUOTES.length;
}

interface MotivationBannerProps {
  name: string;
  role?: 'owner' | 'kasir';
  className?: string;
}

export function MotivationBanner({
  name,
  role,
  className = '',
}: MotivationBannerProps) {
  const dailyIndex = useMemo(() => getDailyQuoteIndex(), []);
  const [quoteOffset, setQuoteOffset] = useState(0);

  const cleanName = name.trim() || (role === 'owner' ? 'Owner' : 'Tim Sekop');
  const activeQuote =
    MOTIVATION_QUOTES[(dailyIndex + quoteOffset) % MOTIVATION_QUOTES.length];

  const handleNextQuote = () => {
    setQuoteOffset((prev) => (prev + 1) % MOTIVATION_QUOTES.length);
  };

  return (
    <aside
      aria-label="Motivasi harian"
      className={`no-print flex flex-col gap-3 rounded-2xl border border-[#FDE68A] bg-gradient-to-r from-[#FFFBEB] via-[#FEF9E7] to-[#F0FDFA] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 print:hidden ${className}`}
    >
      <div className="flex min-w-0 items-start gap-3 sm:items-center">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
          <Coffee className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#92400E] sm:text-sm">
            Semangat, {cleanName}!
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#4B5563] sm:text-[13px]">
            &ldquo;{activeQuote}&rdquo;
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={handleNextQuote}
        className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-[#FCD34D] bg-white/90 px-3 text-[11px] font-semibold text-[#92400E] transition-colors hover:bg-white hover:text-[#78350F] active:scale-[0.98] sm:self-center"
        title="Ganti kutipan motivasi"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>Ganti Quote</span>
      </button>
    </aside>
  );
}
