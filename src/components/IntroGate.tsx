import { useState, FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  LogOut,
  RefreshCw,
  Copy,
  Check,
  UserX,
  Loader2,
} from 'lucide-react';
import { UserProfile } from '../types';
import { SekopLogo } from './SekopLogo';

interface IntroGateProps {
  authLoading: boolean;
  firebaseUser: { uid: string; email: string | null } | null;
  profileMissing: boolean;
  profileError: string | null;
  userProfile: UserProfile | null;
  onSignInEmail: (email: string, password: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onRetryProfile: () => Promise<void>;
}

export function IntroGate({
  authLoading,
  firebaseUser,
  profileMissing,
  profileError,
  userProfile,
  onSignInEmail,
  onSignOut,
  onRetryProfile,
}: IntroGateProps) {
  const [emailInput, setEmailInput] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [copiedUid, setCopiedUid] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const handleFirebaseLogin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !loginPassword) {
      setLoginError('Email dan password wajib diisi.');
      return;
    }
    setLoginError(null);
    setSigningIn(true);
    try {
      await onSignInEmail(cleanEmail, loginPassword);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleCopyUid = async () => {
    if (!firebaseUser?.uid) return;
    try {
      await navigator.clipboard.writeText(firebaseUser.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // Ignore clipboard API restrictions
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetryProfile();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#F7F6F3] p-4 sm:p-6">
      {/* Repeating geometric Sekop spade watermark */}
      <div
        className="sekop-login-watermark pointer-events-none fixed inset-0"
        aria-hidden="true"
      />
      {/* Subtle warm white & emerald radial glow behind the login card for sharp contrast */}
      <div
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.76)_0%,rgba(240,253,250,0.32)_28%,transparent_58%),radial-gradient(circle_at_12%_18%,rgba(15,118,110,0.065),transparent_44%),radial-gradient(circle_at_88%_84%,rgba(200,78,10,0.075),transparent_44%)]"
        aria-hidden="true"
      />

      <div className="animate-sekop-page relative z-10 w-full max-w-[400px] rounded-2xl border border-[#E5E7EB]/90 bg-white/95 p-7 shadow-[0_24px_60px_-24px_rgba(15,118,110,0.2)] backdrop-blur-xs sm:p-9">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="inline-flex shrink-0 cursor-pointer rounded-2xl transition-transform duration-200 ease-out hover:scale-105 active:scale-95">
            <SekopLogo className="animate-sekop-hop h-16 w-16 sm:h-[72px] sm:w-[72px]" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-[26px]">
            Sekop Purwakarta
          </h1>
          <p className="mt-1 text-sm font-medium text-[#C84E0A]">
            Seduhan Tenang di Sela Hari
          </p>
        </div>

        <div className="my-6 border-t border-[#F1F3F5]" aria-hidden="true" />

        {authLoading ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" />
            <p className="mt-3 text-sm font-medium text-[#4B5563]">
              Memeriksa sesi...
            </p>
          </div>
        ) : !firebaseUser ? (
          <form onSubmit={handleFirebaseLogin} className="space-y-4">
            <div>
              <label
                htmlFor="fb-email"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Email
              </label>
              <input
                id="fb-email"
                type="email"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  if (loginError) setLoginError(null);
                }}
                placeholder="nama@email.com"
                autoFocus
                autoComplete="email"
                className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] transition-all duration-150 placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="fb-password"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="fb-password"
                  type={showLoginPw ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (loginError) setLoginError(null);
                  }}
                  placeholder="Masukkan password"
                  autoComplete="current-password"
                  className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-11 pl-3.5 text-sm font-medium text-[#111827] transition-all duration-150 placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPw((prev) => !prev)}
                  className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                  aria-label={showLoginPw ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#B91C1C]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{loginError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={signingIn}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white shadow-xs transition-all duration-150 hover:bg-[#115E59] hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {signingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        ) : profileMissing || profileError ? (
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                <UserX className="h-4.5 w-4.5" />
              </span>
              <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
                Profil Belum Terdaftar
              </h2>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-[#4B5563]">
              {profileError ? (
                profileError
              ) : (
                <>
                  Akun{' '}
                  <span className="font-semibold text-[#111827]">
                    {firebaseUser.email || '(tanpa email)'}
                  </span>{' '}
                  belum memiliki dokumen role di koleksi{' '}
                  <span className="font-mono font-semibold text-[#111827]">
                    users/{firebaseUser.uid}
                  </span>
                  .
                </>
              )}
            </p>

            <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#374151]">UID Akun</span>
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
                >
                  {copiedUid ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedUid ? 'Disalin' : 'Salin UID'}</span>
                </button>
              </div>
              <p className="mt-1 break-all font-mono text-[11px] text-[#111827]">
                {firebaseUser.uid}
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleRetry}
                disabled={retrying}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
              >
                <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
                <span>{retrying ? 'Memuat ulang...' : 'Muat Ulang Profil'}</span>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#374151] transition-all duration-150 hover:bg-[#F3F4F6] active:scale-[0.98]"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        ) : userProfile && !userProfile.isActive ? (
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
              <UserX className="h-5 w-5" />
            </div>
            <h2 className="mt-3 font-display text-lg font-bold text-[#111827]">
              Akun Dinonaktifkan
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#4B5563]">
              Akun <span className="font-semibold text-[#111827]">{userProfile.email}</span> sedang
              nonaktif. Hubungi Owner Sekop Purwakarta untuk mengaktifkannya kembali.
            </p>
            <button
              type="button"
              onClick={onSignOut}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#374151] transition-all duration-150 hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Loader2 className="h-6 w-6 animate-spin text-[#0F766E]" />
            <p className="mt-3 text-sm font-medium text-[#4B5563]">
              Memuat profil...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

