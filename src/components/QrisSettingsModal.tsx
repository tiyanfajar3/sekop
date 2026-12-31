import { useRef, useState, ChangeEvent } from 'react';
import { Upload, X, RotateCcw, AlertCircle, Check } from 'lucide-react';
import { SekopQrPlaceholder } from './SekopQrPlaceholder';
import { ModalPortal } from './ModalPortal';

interface QrisSettingsModalProps {
  open: boolean;
  qrisImage: string | null;
  onSaveQris: (dataUrl: string | null) => void;
  onClose: () => void;
}

const MAX_FILE_SIZE_BYTES = 600 * 1024; // ~600 KB raw limit to fit Firestore 1 MB doc cap safely
const MAX_UPLOAD_SOURCE_BYTES = 5 * 1024 * 1024; // 5 MB source allowed before automatic resize

function resizeImageToDataUrl(dataUrl: string, maxDim = 760): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas tidak tersedia'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => reject(new Error('Gagal memproses gambar'));
    img.src = dataUrl;
  });
}

export function QrisSettingsModal({
  open,
  qrisImage,
  onSaveQris,
  onClose,
}: QrisSettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<string | null>(qrisImage);
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setPreview(qrisImage);
      setError(null);
      setSavedFeedback(false);
    }
  }

  if (!open) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('File harus berupa gambar (PNG, JPG, WebP).');
      return;
    }

    if (file.size > MAX_UPLOAD_SOURCE_BYTES) {
      setError('Ukuran gambar terlalu besar (maksimal 5 MB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      try {
        let finalUrl = reader.result;
        if (file.size > MAX_FILE_SIZE_BYTES || finalUrl.length > 650000) {
          finalUrl = await resizeImageToDataUrl(finalUrl, 760);
        }
        if (finalUrl.length > 850000) {
          finalUrl = await resizeImageToDataUrl(finalUrl, 520);
        }
        setPreview(finalUrl);
        setError(null);
        setSavedFeedback(false);
      } catch {
        setError('Gagal memproses gambar QRIS. Gunakan gambar PNG/JPG berukuran kecil.');
      }
    };
    reader.onerror = () => {
      setError('Gagal membaca file gambar. Coba pilih file lain.');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    onSaveQris(preview);
    setSavedFeedback(true);
    window.setTimeout(() => {
      setSavedFeedback(false);
      onClose();
    }, 650);
  };

  const handleResetDefault = () => {
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setError(null);
    setSavedFeedback(false);
  };

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qris-settings-title"
        onClick={onClose}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
            <div>
              <h2 id="qris-settings-title" className="font-display text-lg font-bold text-[#111827]">
                Atur Gambar QRIS
              </h2>
              <p className="mt-1 text-xs text-[#6B7280]">
                Gambar ini tampil di halaman Kasir saat pelanggan memilih metode QRIS.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
              aria-label="Tutup pengaturan QRIS"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="pos-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-6">
            {/* Preview area */}
            <div className="flex flex-col items-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-5">
              {preview ? (
                <img
                  src={preview}
                  alt="Preview QRIS Sekop"
                  className="h-52 w-52 rounded-lg border border-[#E5E7EB] bg-white object-contain p-2"
                />
              ) : (
                <>
                  <SekopQrPlaceholder className="h-48 w-48" />
                  <p className="mt-2.5 text-center text-xs font-medium text-[#6B7280]">
                    Menggunakan QR placeholder default Sekop
                  </p>
                </>
              )}
            </div>

            {/* Upload input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              id="qris-file-upload"
            />

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
              >
                <Upload className="h-4 w-4" />
                <span>{preview ? 'Ganti Gambar QRIS' : 'Upload Gambar QRIS'}</span>
              </button>

              {preview && (
                <button
                  type="button"
                  onClick={handleResetDefault}
                  className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                  title="Kembalikan ke placeholder default"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {error && (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {savedFeedback && (
              <div className="mt-3 flex items-center gap-1.5 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-3 py-2 text-xs font-semibold text-[#0F766E]">
                <Check className="h-4 w-4" />
                <span>Pengaturan QRIS berhasil disimpan!</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-lg border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#374151] hover:bg-[#F9FAFB]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[42px] rounded-lg bg-[#0F766E] px-5 text-sm font-semibold text-white hover:bg-[#115E59] active:scale-[0.98]"
            >
              Simpan QRIS
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
