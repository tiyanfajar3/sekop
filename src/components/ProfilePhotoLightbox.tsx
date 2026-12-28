import { useEffect } from 'react';
import { Download, ExternalLink, X } from 'lucide-react';
import { estimateDataUrlSizeBytes, formatKilobytes } from '../utils/image';

export interface ProfilePhotoLightboxProps {
  open: boolean;
  photoUrl: string | null | undefined;
  name: string;
  statusLabel?: string;
  statusVariant?: 'saved' | 'draft';
  onClose: () => void;
}

function getSafePreviewUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function buildDownloadFilename(name: string, url: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'profil';
  let ext = 'jpg';
  const mimeMatch = /^data:image\/([a-z0-9+.-]+);/i.exec(url);
  if (mimeMatch?.[1]) {
    const rawExt = mimeMatch[1].toLowerCase();
    ext = rawExt === 'jpeg' ? 'jpg' : rawExt.replace(/[^a-z0-9]/g, '') || 'jpg';
  }
  return `foto-profil-${slug}.${ext}`;
}

export function ProfilePhotoLightbox({
  open,
  photoUrl,
  name,
  statusLabel = 'Foto Tersimpan',
  statusVariant = 'saved',
  onClose,
}: ProfilePhotoLightboxProps) {
  const safeUrl = getSafePreviewUrl(photoUrl);
  const isDataUrl = Boolean(safeUrl?.startsWith('data:image/'));
  const sizeLabel = safeUrl && isDataUrl
    ? formatKilobytes(estimateDataUrlSizeBytes(safeUrl))
    : null;

  useEffect(() => {
    if (!open || !safeUrl) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, safeUrl, onClose]);

  if (!open || !safeUrl) {
    return null;
  }

  const displayName = name.trim() || 'Profil Pengguna';
  const badgeClasses =
    statusVariant === 'draft'
      ? 'border-[#FDE68A]/50 bg-[#F59E0B]/20 text-[#FDE68A]'
      : 'border-[#5EEAD4]/40 bg-[#0F766E]/35 text-[#CCFBF1]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-photo-lightbox-title"
      className="no-print fixed inset-0 z-[70] flex flex-col bg-black/90 p-4 backdrop-blur-xs sm:p-6 print:hidden"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/10 px-4 py-3 text-white backdrop-blur-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="profile-photo-lightbox-title"
              className="truncate font-display text-sm font-bold text-white sm:text-base"
            >
              {displayName}
            </h2>
            <span
              className={`inline-flex shrink-0 items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${badgeClasses}`}
            >
              {statusLabel}
            </span>
          </div>
          {sizeLabel && (
            <p className="mt-0.5 text-[11px] text-white/70">
              Ukuran foto: {sizeLabel}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isDataUrl ? (
            <a
              href={safeUrl}
              download={buildDownloadFilename(displayName, safeUrl)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              title="Download foto profil"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
          ) : (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              title="Buka foto di tab baru"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Buka Tab Baru</span>
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
            aria-label="Tutup pratinjau foto"
            title="Tutup (ESC)"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
      </div>

      {/* Image Stage */}
      <div className="flex min-h-0 flex-1 items-center justify-center py-5">
        <img
          src={safeUrl}
          alt={`Foto profil ${displayName}`}
          onClick={(e) => e.stopPropagation()}
          className="max-h-full max-w-full rounded-2xl border border-white/15 bg-black/40 object-contain shadow-2xl"
        />
      </div>

      {/* Footer Hint */}
      <p className="text-center text-[11px] font-medium text-white/60">
        Tekan <span className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-white/85">ESC</span> atau klik area gelap untuk menutup
      </p>
    </div>
  );
}
