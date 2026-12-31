import { FormEvent, useEffect, useState } from 'react';
import { Clock, X, Check, AlertCircle, ShieldCheck } from 'lucide-react';
import { AttendanceSettings } from '../types';
import { formatDateTime } from '../utils/format';
import { ModalPortal } from './ModalPortal';

interface AttendanceSettingsModalProps {
  open: boolean;
  settings: AttendanceSettings;
  onSave: (next: AttendanceSettings) => Promise<void> | void;
  onClose: () => void;
}

export function AttendanceSettingsModal({
  open,
  settings,
  onSave,
  onClose,
}: AttendanceSettingsModalProps) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [startTime, setStartTime] = useState(settings.startTime);
  const [lateToleranceRaw, setLateToleranceRaw] = useState(
    String(settings.lateToleranceMinutes)
  );
  const [allowEarlyOverride, setAllowEarlyOverride] = useState(settings.allowEarlyOverride);
  const [overrideNote, setOverrideNote] = useState(settings.overrideNote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEnabled(settings.enabled);
      setStartTime(settings.startTime);
      setLateToleranceRaw(String(settings.lateToleranceMinutes));
      setAllowEarlyOverride(settings.allowEarlyOverride);
      setOverrideNote(settings.overrideNote);
      setError(null);
      setSaving(false);
    }
  }, [open, settings]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) {
      setError('Format jam mulai absen tidak valid (gunakan JJ:MM).');
      return;
    }
    const tolNum = Math.max(0, Math.min(240, Math.round(Number(lateToleranceRaw) || 0)));
    setError(null);
    setSaving(true);
    try {
      await onSave({
        enabled,
        startTime,
        lateToleranceMinutes: tolNum,
        allowEarlyOverride,
        overrideNote: overrideNote.trim().slice(0, 240),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan jam absen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="att-settings-title"
        onClick={onClose}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="att-settings-title"
                  className="font-display text-lg font-bold text-[#111827]"
                >
                  Pengaturan Jam Absen
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Disimpan ke Firestore (settings/attendance) untuk seluruh akun staf.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
              aria-label="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {/* Status Aktif/Nonaktif */}
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                <div>
                  <span className="block text-sm font-semibold text-[#111827]">
                    Aktifkan Absen Wajib Selfie
                  </span>
                  <span className="block text-xs text-[#6B7280]">
                    Jika nonaktif, karyawan sementara tidak dapat mengirim pengajuan absen baru.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-5 w-5 shrink-0 rounded accent-[#0F766E]"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="att-cfg-start"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Jam Mulai / Buka Absen
                  </label>
                  <input
                    id="att-cfg-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="att-cfg-tolerance"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Toleransi Telat (Menit)
                  </label>
                  <input
                    id="att-cfg-tolerance"
                    type="number"
                    min={0}
                    max={240}
                    value={lateToleranceRaw}
                    onChange={(e) => setLateToleranceRaw(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-[#6B7280]">
                    Opsional. Lewat batas ini ditandai &ldquo;Terlambat&rdquo;.
                  </p>
                </div>
              </div>

              {/* Override awal opsional */}
              <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-3">
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                    <div>
                      <span className="block text-xs font-bold text-[#92400E]">
                        Izinkan Absen Lebih Awal (Override Owner)
                      </span>
                      <span className="block text-[11px] text-[#B45309]">
                        Aktifkan bila shift dibuka mendadak sebelum jam mulai absen.
                      </span>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={allowEarlyOverride}
                    onChange={(e) => setAllowEarlyOverride(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#B45309]"
                  />
                </label>

                <div>
                  <label
                    htmlFor="att-cfg-note"
                    className="mb-1 block text-[11px] font-semibold text-[#92400E]"
                  >
                    Catatan / Pengumuman Absen untuk Staf (Opsional)
                  </label>
                  <input
                    id="att-cfg-note"
                    type="text"
                    maxLength={240}
                    value={overrideNote}
                    onChange={(e) => setOverrideNote(e.target.value)}
                    placeholder="Contoh: Hari ini shift pagi buka lebih awal jam 07.00"
                    className="min-h-[40px] w-full rounded-lg border border-[#FCD34D] bg-white px-3 text-xs font-medium text-[#111827] focus:border-[#B45309] focus:outline-none"
                  />
                </div>
              </div>

              {settings.updatedAt && (
                <p className="text-[11px] text-[#6B7280]">
                  Terakhir diperbarui: {formatDateTime(settings.updatedAt)}
                  {settings.updatedBy ? ` oleh ${settings.updatedBy}` : ''}
                </p>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
