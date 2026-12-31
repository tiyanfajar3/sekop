import { FormEvent, useEffect, useState } from 'react';
import { UserPlus, X, Check, AlertCircle, Info } from 'lucide-react';
import { EmployeeWageSettings } from '../types';
import { CashierRegistrationPayload } from '../lib/firestoreService';
import { formatPlainNumber, parseCurrencyDigits } from '../utils/format';
import { ModalPortal } from './ModalPortal';

interface RegisterCashierModalProps {
  open: boolean;
  defaultWages: EmployeeWageSettings;
  onRegister: (payload: CashierRegistrationPayload) => Promise<void>;
  onClose: () => void;
}

export function RegisterCashierModal({
  open,
  defaultWages,
  onRegister,
  onClose,
}: RegisterCashierModalProps) {
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [dailyWageRaw, setDailyWageRaw] = useState('');
  const [mealAllowanceRaw, setMealAllowanceRaw] = useState('');
  const [incentiveRaw, setIncentiveRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setUid('');
      setEmail('');
      setName('');
      setIsActive(true);
      setDailyWageRaw(String(defaultWages.dailyWage));
      setMealAllowanceRaw(String(defaultWages.mealAllowance));
      setIncentiveRaw(String(defaultWages.defaultIncentive));
      setSubmitting(false);
      setError(null);
    }
  }, [open, defaultWages]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUid = uid.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();

    if (!cleanUid || cleanUid.length < 6 || /\s/.test(cleanUid)) {
      setError('UID Firebase Auth wajib diisi (minimal 6 karakter tanpa spasi).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Masukkan alamat email kasir yang valid.');
      return;
    }
    if (!cleanName) {
      setError('Nama lengkap kasir wajib diisi.');
      return;
    }

    const dailyTrim = dailyWageRaw.trim();
    const mealTrim = mealAllowanceRaw.trim();
    const incTrim = incentiveRaw.trim();

    setSubmitting(true);
    setError(null);
    try {
      await onRegister({
        uid: cleanUid,
        email: cleanEmail,
        name: cleanName,
        isActive,
        dailyWage: dailyTrim ? parseCurrencyDigits(dailyTrim) : null,
        mealAllowance: mealTrim ? parseCurrencyDigits(mealTrim) : null,
        defaultIncentive: incTrim ? parseCurrencyDigits(incTrim) : null,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal mendaftarkan profil kasir.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reg-cashier-title"
        onClick={() => !submitting && onClose()}
      >
        <div
          className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
                <UserPlus className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="reg-cashier-title"
                  className="font-display text-lg font-bold text-[#111827]"
                >
                  Daftarkan Profil Kasir
                </h2>
                <p className="text-xs text-[#6B7280]">
                  Tautkan akun Firebase Auth ke profil <code className="font-mono">users/&#123;uid&#125;</code> &amp; tarif harian.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
              aria-label="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
            <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              {/* Info: Auth credential creation requires Cloud Function / Admin SDK */}
              <div className="flex items-start gap-2.5 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-[11px] leading-relaxed text-[#1E3A8A]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]" />
                <div>
                  <p className="font-bold">Cara aman tanpa memutus sesi Owner:</p>
                  <p className="mt-0.5">
                    Buat akun email/password terlebih dahulu di{' '}
                    <strong>Firebase Console → Authentication → Users → Add user</strong>, lalu salin{' '}
                    <strong>User UID</strong>-nya ke form ini. Pembuatan kredensial Auth otomatis langsung dari dalam aplikasi memerlukan{' '}
                    <strong>Cloud Function / Firebase Admin SDK</strong> agar sesi login Owner tidak tertimpa.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-uid"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
              UID Firebase Auth <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="reg-uid"
              type="text"
              value={uid}
              onChange={(e) => {
                setUid(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Contoh: AbCdEfGh1234567890..."
              className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-email"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Email Kasir <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="kasir@sekop.id"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
            </div>

            <div>
              <label
                htmlFor="reg-name"
                className="mb-1 block text-xs font-semibold text-[#374151]"
              >
                Nama Kasir <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Contoh: Dika"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
            <span className="block text-[11px] font-bold tracking-wider text-[#374151] uppercase">
              Tarif Harian (Kosongkan untuk ikut default)
            </span>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                  Upah Pokok (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={String(defaultWages.dailyWage)}
                  value={
                    dailyWageRaw
                      ? formatPlainNumber(parseCurrencyDigits(dailyWageRaw))
                      : ''
                  }
                  onChange={(e) =>
                    setDailyWageRaw(e.target.value.replace(/[^\d]/g, ''))
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                  Uang Makan (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={String(defaultWages.mealAllowance)}
                  value={
                    mealAllowanceRaw
                      ? formatPlainNumber(parseCurrencyDigits(mealAllowanceRaw))
                      : ''
                  }
                  onChange={(e) =>
                    setMealAllowanceRaw(e.target.value.replace(/[^\d]/g, ''))
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                  Insentif (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={String(defaultWages.defaultIncentive)}
                  value={
                    incentiveRaw
                      ? formatPlainNumber(parseCurrencyDigits(incentiveRaw))
                      : ''
                  }
                  onChange={(e) =>
                    setIncentiveRaw(e.target.value.replace(/[^\d]/g, ''))
                  }
                  className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2.5">
            <div>
              <span className="block text-xs font-semibold text-[#111827]">
                Status Akun Aktif
              </span>
              <span className="block text-[11px] text-[#6B7280]">
                Role otomatis disimpan sebagai <code className="font-mono font-semibold">kasir</code>.
              </span>
            </div>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 rounded accent-[#0F766E]"
            />
          </label>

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
                disabled={submitting}
                onClick={onClose}
                className="min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{submitting ? 'Menyimpan...' : 'Daftarkan Kasir'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
