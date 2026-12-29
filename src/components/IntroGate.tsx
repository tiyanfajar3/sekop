import { useState, FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Mail,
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
      setLoginError(err instanceof Error ? err.message : 'Gagal masuk ke Firebase Auth.');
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
    <div className="flex min-h-screen flex-col justify-center bg-[#F6F7F8] px-4 py-10 sm:px-6 lg:px-10">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 items-stretch gap-8 lg:grid-cols-[1.15fr_440px] lg:gap-12">
        {/* Left: Brand Identity & Concise Description */}
        <section className="flex flex-col justify-center">
          <div className="flex items-center gap-4">
            <div className="inline-flex shrink-0 cursor-pointer rounded-2xl transition-transform duration-200 ease-out hover:scale-105 active:scale-95">
              <SekopLogo className="animate-sekop-hop h-16 w-16 sm:h-20 sm:w-20" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#111827] sm:text-4xl">
                Sekop Purwakarta
              </h1>
              <p className="mt-1 text-base font-medium text-[#C84E0A]">
                Seduhan Tenang di Sela Hari
              </p>
            </div>
          </div>

          <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-[#374151] sm:text-base">
            Aplikasi Kasir (Point of Sale) resmi Sekop Purwakarta yang terhubung langsung ke Cloud
            Firestore secara real-time. Semua menu, transaksi, dompet, dan absensi karyawan
            tersinkronisasi antar perangkat sesuai role akun Anda.
          </p>

          <dl className="mt-8 grid max-w-xl grid-cols-1 gap-x-8 gap-y-4 border-t border-[#E5E7EB] pt-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-[#111827]">Sinkronisasi Real-Time</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">
                Menu, transaksi POS, dan mutasi dompet langsung ter-update di semua perangkat.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-[#111827]">Cash &amp; QRIS</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">
                Kalkulator kembalian otomatis untuk tunai dan tampilan QRIS siap pindai.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-[#111827]">Cetak Struk Termal</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">
                Mendukung kertas termal 58mm / 80mm dan cetak laporan penjualan A4.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-[#111827]">Akses Otomatis per Role</dt>
              <dd className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">
                Login satu kali dengan akun Firebase; hak akses Owner dan Kasir terbuka otomatis.
              </dd>
            </div>
          </dl>
        </section>

        {/* Right: Single-Step Firebase Auth Login / Profile Status Card */}
        <section className="flex flex-col justify-center">
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-sm sm:p-8">
            {authLoading ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#0F766E]" />
                <p className="mt-3 text-sm font-semibold text-[#111827]">
                  Memeriksa sesi Firebase...
                </p>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Menghubungkan ke Cloud Firestore &amp; Authentication.
                </p>
              </div>
            ) : !firebaseUser ? (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F0FDFA] text-[#0F766E]">
                  <Mail className="h-5 w-5" />
                </div>

                <h2 className="mt-4 font-display text-2xl font-bold tracking-tight text-[#111827]">
                  Masuk Akun Sekop
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4B5563]">
                  Login menggunakan email dan password yang terdaftar di Firebase Authentication.
                </p>

                <form onSubmit={handleFirebaseLogin} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="fb-email"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Email Akun
                    </label>
                    <input
                      id="fb-email"
                      type="email"
                      value={emailInput}
                      onChange={(e) => {
                        setEmailInput(e.target.value);
                        if (loginError) setLoginError(null);
                      }}
                      placeholder="owner@sekop.id"
                      autoFocus
                      autoComplete="email"
                      className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="fb-password"
                      className="mb-1.5 block text-xs font-semibold text-[#374151]"
                    >
                      Password Akun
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
                        className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-11 pl-3.5 text-sm font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPw((prev) => !prev)}
                        className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                        aria-label={showLoginPw ? 'Sembunyikan password' : 'Lihat password'}
                      >
                        {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{loginError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={signingIn}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
                  >
                    {signingIn ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memproses Login...</span>
                      </>
                    ) : (
                      <>
                        <span>Masuk</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              </>
            ) : profileMissing || profileError ? (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                  <UserX className="h-5 w-5" />
                </div>

                <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-[#111827]">
                  Profil Role Belum Terdaftar
                </h2>

                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  {profileError ? (
                    profileError
                  ) : (
                    <>
                      Akun Firebase{' '}
                      <span className="font-semibold text-[#111827]">
                        {firebaseUser.email || '(tanpa email)'}
                      </span>{' '}
                      berhasil login, tetapi dokumen profil role belum ditemukan di koleksi{' '}
                      <span className="font-mono font-semibold text-[#111827]">
                        users/{firebaseUser.uid}
                      </span>
                      .
                    </>
                  )}
                </p>

                <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#374151]">UID Akun Anda</span>
                    <button
                      type="button"
                      onClick={handleCopyUid}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-[#0F766E] hover:bg-[#F0FDFA]"
                    >
                      {copiedUid ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedUid ? 'Disalin' : 'Salin UID'}</span>
                    </button>
                  </div>
                  <p className="mt-1 break-all font-mono text-[11px] text-[#111827]">
                    {firebaseUser.uid}
                  </p>
                  <p className="mt-2.5 leading-relaxed text-[#6B7280]">
                    Tambahkan dokumen di Firestore → koleksi{' '}
                    <span className="font-mono font-semibold text-[#111827]">users</span> dengan
                    ID = UID di atas dan field:{' '}
                    <span className="font-mono text-[#111827]">
                      role (&quot;owner&quot;/&quot;kasir&quot;), email, name, isActive (true)
                    </span>
                    .
                  </p>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleRetry}
                    disabled={retrying}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
                    <span>{retrying ? 'Memuat ulang...' : 'Coba Muat Ulang Profil'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Logout</span>
                  </button>
                </div>
              </>
            ) : userProfile && !userProfile.isActive ? (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
                  <UserX className="h-5 w-5" />
                </div>
                <h2 className="mt-4 font-display text-xl font-bold text-[#111827]">
                  Akun Dinonaktifkan
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">
                  Profil <span className="font-semibold text-[#111827]">{userProfile.email}</span>{' '}
                  saat ini berstatus nonaktif (<span className="font-mono">isActive: false</span>).
                  Hubungi Owner Sekop Purwakarta untuk mengaktifkan kembali akun ini.
                </p>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="mt-6 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Logout</span>
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Loader2 className="h-7 w-7 animate-spin text-[#0F766E]" />
                <p className="mt-3 text-sm font-semibold text-[#111827]">
                  Memuat profil akun...
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
