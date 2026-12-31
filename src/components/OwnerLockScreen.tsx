import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { UserProfile } from '../types';
import { SekopLogo } from './SekopLogo';
import { ModalPortal } from './ModalPortal';

interface OwnerLockScreenProps {
  userProfile: UserProfile;
  autoLockMinutes: number;
  onUnlock: (password: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function OwnerLockScreen({
  userProfile,
  autoLockMinutes,
  onUnlock,
  onLogout,
}: OwnerLockScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAvatarBroken(false);
  }, [userProfile.photoUrl]);

  // Focus password input immediately (scroll lock handled by ModalPortal)
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password) {
      setErrorMessage('Masukkan password Owner terlebih dahulu.');
      inputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await onUnlock(password);
      setPassword('');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Password salah. Silakan coba lagi.'
      );
      setPassword('');
      inputRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogoutClick = async () => {
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="no-print fixed inset-0 z-[1050] flex items-center justify-center bg-[#0F172A]/85 p-2 sm:p-4 backdrop-blur-md print:hidden"
        role="dialog"
        aria-modal="true"
        aria-labelledby="owner-lock-title"
      >
        <div className="pos-scroll max-h-[85dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white px-6 pt-6 pb-[max(20px,env(safe-area-inset-bottom))] shadow-xl sm:p-7">
        {/* Brand + Lock badge */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SekopLogo className="h-7 w-7 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-[#111827]">
              Sekop
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
            <Lock className="h-3 w-3" />
            Terkunci
          </span>
        </div>

        {/* Read-only Owner Identity */}
        <div className="mt-6 flex flex-col items-center text-center">
          {userProfile.photoUrl && !avatarBroken ? (
            <img
              src={userProfile.photoUrl}
              alt={userProfile.name}
              onError={() => setAvatarBroken(true)}
              className="h-16 w-16 rounded-full border-2 border-[#CCFBF1] object-cover shadow-xs"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#CCFBF1] bg-[#F0FDFA] font-display text-xl font-bold text-[#0F766E]">
              {getInitials(userProfile.name)}
            </div>
          )}

          <h1
            id="owner-lock-title"
            className="mt-3 font-display text-lg font-bold text-[#111827]"
          >
            {userProfile.name}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-[#6B7280]">
            {userProfile.email}
          </p>
          <span className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#4B5563]">
            <ShieldCheck className="h-3 w-3 text-[#0F766E]" />
            Sesi Owner Dijeda ({autoLockMinutes} mnt idle)
          </span>
        </div>

        {/* Password-only unlock form */}
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="owner-lock-password"
              className="mb-1.5 block text-xs font-semibold text-[#374151]"
            >
              Password Akun Owner
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                id="owner-lock-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                disabled={submitting || loggingOut}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Masukkan password untuk membuka kunci"
                className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-11 pl-3.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || loggingOut}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            <span>{submitting ? 'Memverifikasi...' : 'Buka Kunci'}</span>
          </button>
        </form>

        <div className="mt-4 border-t border-[#F3F4F6] pt-4 text-center">
          <button
            type="button"
            disabled={submitting || loggingOut}
            onClick={() => void handleLogoutClick()}
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#B91C1C] disabled:opacity-60"
          >
            {loggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            <span>Logout Penuh</span>
          </button>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
}
