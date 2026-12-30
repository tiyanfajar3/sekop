import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  Link2,
  Loader2,
  Plus,
  Save,
  Trash2,
  User,
  ZoomIn,
} from 'lucide-react';
import { BankInfo, SocialLinkItem, SocialPlatform, UserProfile } from '../types';
import {
  compressAvatarFileToDataUrl,
  estimateDataUrlSizeBytes,
  formatKilobytes,
} from '../utils/image';
import { SelfProfileUpdatePayload } from '../lib/firestoreService';
import { ProfilePhotoLightbox } from './ProfilePhotoLightbox';

interface KasirSettingsViewProps {
  userProfile: UserProfile | null;
  onUpdateProfile: (payload: SelfProfileUpdatePayload) => Promise<void>;
  onUpdateBankInfo?: (bankInfo: BankInfo) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  expectedRole?: 'kasir' | 'owner';
  embedded?: boolean;
}

const BANK_OPTIONS = [
  'BCA',
  'BRI',
  'BNI',
  'Mandiri',
  'SeaBank',
  'DANA',
  'OVO',
  'GoPay',
  'Lainnya',
] as const;

const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'Instagram',
  'TikTok',
  'WhatsApp',
  'X',
  'Facebook',
  'LinkedIn',
  'Lainnya',
];

const PLATFORM_PLACEHOLDERS: Record<SocialPlatform, string> = {
  Instagram: '@username atau https://instagram.com/...',
  TikTok: '@username atau https://tiktok.com/@...',
  WhatsApp: '0812xxxx atau https://wa.me/628...',
  X: '@username atau https://x.com/...',
  Facebook: 'https://facebook.com/... atau username',
  LinkedIn: 'https://linkedin.com/in/...',
  Lainnya: 'https://... atau username',
};

function buildSafeExternalUrl(platform: SocialPlatform, rawValue: string): string | null {
  const val = rawValue.trim();
  if (!val) return null;
  if (/^(javascript|data|vbscript):/i.test(val)) return null;

  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  const handle = val.replace(/^@/, '');
  if (platform === 'Instagram' && /^[a-zA-Z0-9._]+$/.test(handle)) {
    return `https://instagram.com/${handle}`;
  }
  if (platform === 'TikTok' && /^[a-zA-Z0-9._]+$/.test(handle)) {
    return `https://tiktok.com/@${handle}`;
  }
  if (platform === 'X' && /^[a-zA-Z0-9_]+$/.test(handle)) {
    return `https://x.com/${handle}`;
  }
  if (platform === 'WhatsApp') {
    const digits = val.replace(/[^\d]/g, '');
    if (digits.length >= 9) {
      const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
      return `https://wa.me/${normalized}`;
    }
  }
  return null;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function KasirSettingsView({
  userProfile,
  onUpdateProfile,
  onUpdateBankInfo,
  onChangePassword,
  expectedRole = 'kasir',
  embedded = false,
}: KasirSettingsViewProps) {
  const isOwnerMode = expectedRole === 'owner';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const savedPhotoUrl = userProfile?.photoUrl ?? null;
  const savedLinksKey = JSON.stringify(userProfile?.socialLinks ?? []);

  // Profile form state (strictly bound to current signed-in userProfile)
  const [name, setName] = useState(userProfile?.name ?? '');
  const [photoUrl, setPhotoUrl] = useState<string | null>(savedPhotoUrl);
  const [socialLinks, setSocialLinks] = useState<SocialLinkItem[]>(
    userProfile?.socialLinks ?? []
  );
  const [compressingPhoto, setCompressingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [headerAvatarBroken, setHeaderAvatarBroken] = useState(false);
  const [previewAvatarBroken, setPreviewAvatarBroken] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [lightboxMode, setLightboxMode] = useState<'header' | 'preview' | null>(null);

  const hasUnsavedPhotoChange = photoUrl !== savedPhotoUrl;

  // Sync saved remote profile changes (real-time onSnapshot across tabs)
  useEffect(() => {
    if (!userProfile) return;
    setName(userProfile.name ?? '');
    setPhotoUrl(userProfile.photoUrl ?? null);
    setSocialLinks(Array.isArray(userProfile.socialLinks) ? userProfile.socialLinks : []);
    setHeaderAvatarBroken(false);
    setPreviewAvatarBroken(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid, userProfile?.name, savedPhotoUrl, savedLinksKey]);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Bank info form state (Kasir only)
  const savedBankKey = JSON.stringify(userProfile?.bankInfo ?? null);
  const initialBankName = userProfile?.bankInfo?.bankName ?? '';
  const isPresetBank = (nameVal: string) =>
    BANK_OPTIONS.includes(nameVal as (typeof BANK_OPTIONS)[number]) &&
    nameVal !== 'Lainnya';

  const [bankSelect, setBankSelect] = useState<string>(() =>
    !initialBankName ? '' : isPresetBank(initialBankName) ? initialBankName : 'Lainnya'
  );
  const [customBankName, setCustomBankName] = useState<string>(() =>
    !initialBankName || isPresetBank(initialBankName) ? '' : initialBankName
  );
  const [accountNumber, setAccountNumber] = useState<string>(
    userProfile?.bankInfo?.accountNumber ?? ''
  );
  const [accountHolder, setAccountHolder] = useState<string>(
    userProfile?.bankInfo?.accountHolder ?? ''
  );
  const [savingBank, setSavingBank] = useState(false);
  const [bankSuccess, setBankSuccess] = useState<string | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);

  useEffect(() => {
    if (!userProfile) return;
    const bName = userProfile.bankInfo?.bankName ?? '';
    setBankSelect(!bName ? '' : isPresetBank(bName) ? bName : 'Lainnya');
    setCustomBankName(!bName || isPresetBank(bName) ? '' : bName);
    setAccountNumber(userProfile.bankInfo?.accountNumber ?? '');
    setAccountHolder(userProfile.bankInfo?.accountHolder ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid, savedBankKey]);

  if (!userProfile || !userProfile.isActive || userProfile.role !== expectedRole) {
    return (
      <div className="mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4 py-12">
        <div className="w-full rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center shadow-xs">
          <p className="font-display text-base font-bold text-[#111827]">
            Akses tidak tersedia
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {isOwnerMode
              ? 'Bagian ini khusus untuk pengaturan profil akun owner yang sedang login.'
              : 'Halaman ini khusus untuk pengaturan profil akun kasir yang sedang login.'}
          </p>
        </div>
      </div>
    );
  }

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setProfileSuccess(null);
    setCompressingPhoto(true);
    try {
      const compressed = await compressAvatarFileToDataUrl(file);
      setPreviewAvatarBroken(false);
      setPhotoUrl(compressed);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : 'Gagal memproses foto profil.'
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleAddSocialLink = () => {
    if (socialLinks.length >= 10) return;
    setSocialLinks((prev) => [
      ...prev,
      {
        id: `soc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        platform: 'Instagram',
        value: '',
      },
    ]);
  };

  const handleUpdateSocialLink = (
    id: string,
    patch: Partial<Pick<SocialLinkItem, 'platform' | 'value'>>
  ) => {
    setSocialLinks((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveSocialLink = (id: string) => {
    setSocialLinks((prev) => prev.filter((row) => row.id !== id));
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setProfileError('Nama lengkap wajib diisi.');
      return;
    }

    setSavingProfile(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      await onUpdateProfile({
        name: cleanName,
        photoUrl,
        socialLinks: socialLinks.filter((s) => s.value.trim().length > 0),
      });
      setHeaderAvatarBroken(false);
      setPreviewAvatarBroken(false);
      setProfileSuccess('Profil, foto, dan sosial media berhasil disimpan.');
    } catch (error) {
      // Revert unsaved local preview so failed writes never look saved
      setPhotoUrl(savedPhotoUrl);
      setPreviewAvatarBroken(false);
      setProfileError(
        error instanceof Error ? error.message : 'Gagal menyimpan perubahan profil.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSubmitPassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Masukkan password saat ini terlebih dahulu.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi password baru tidak cocok.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('Password baru harus berbeda dari password saat ini.');
      return;
    }

    setSavingPassword(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Password berhasil diperbarui dan dicatat pada riwayat keamanan.');
    } catch (error) {
      setPasswordError(
        error instanceof Error ? error.message : 'Gagal mengganti password.'
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSaveBankInfo = async (e: FormEvent) => {
    e.preventDefault();
    if (!onUpdateBankInfo) return;
    setBankError(null);
    setBankSuccess(null);

    const resolvedBankName =
      bankSelect === 'Lainnya' ? customBankName.trim() : bankSelect.trim();
    const cleanAccountNumber = accountNumber.trim();
    const cleanAccountHolder = accountHolder.trim();

    if (!resolvedBankName) {
      setBankError('Pilih Nama Bank / E-Wallet terlebih dahulu.');
      return;
    }
    if (!cleanAccountNumber) {
      setBankError('Nomor Rekening / No. HP wajib diisi.');
      return;
    }
    if (!cleanAccountHolder) {
      setBankError('Atas Nama Pemilik Rekening wajib diisi.');
      return;
    }

    setSavingBank(true);
    try {
      await onUpdateBankInfo({
        bankName: resolvedBankName,
        accountNumber: cleanAccountNumber,
        accountHolder: cleanAccountHolder,
      });
      setBankSuccess('Rekening pencairan berhasil disimpan dan siap dipakai untuk pengajuan Transfer.');
    } catch (error) {
      setBankError(
        error instanceof Error ? error.message : 'Gagal menyimpan data rekening.'
      );
    } finally {
      setSavingBank(false);
    }
  };

  const avatarSizeLabel = photoUrl
    ? formatKilobytes(estimateDataUrlSizeBytes(photoUrl))
    : null;

  return (
    <div
      className={
        embedded
          ? 'space-y-6'
          : 'no-print mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-5 pb-24 sm:px-6 sm:py-6 md:pb-10 print:hidden'
      }
    >
      {/* Header */}
      <section className="flex flex-col gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          {savedPhotoUrl && !headerAvatarBroken ? (
            <button
              type="button"
              onClick={() => setLightboxMode('header')}
              className="group relative h-14 w-14 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[#E5E7EB] transition-all hover:ring-4 hover:ring-[#0F766E]/20 focus:ring-4 focus:ring-[#0F766E]/30 focus:outline-none"
              aria-label="Lihat foto profil"
              title="Lihat Foto"
            >
              <img
                src={savedPhotoUrl}
                alt={userProfile.name}
                onError={() => setHeaderAvatarBroken(true)}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                <ZoomIn className="h-4 w-4 text-white" />
              </span>
            </button>
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#CCFBF1] bg-[#F0FDFA] font-display text-lg font-bold text-[#0F766E]">
              {getInitials(userProfile.name)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {embedded ? (
                <h2 className="font-display text-xl font-bold tracking-tight text-[#111827]">
                  Profil Saya
                </h2>
              ) : (
                <h1 className="font-display text-xl font-bold tracking-tight text-[#111827] sm:text-2xl">
                  Pengaturan Profil
                </h1>
              )}
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase ${
                  isOwnerMode
                    ? 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E]'
                    : 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                }`}
              >
                {isOwnerMode ? 'Owner' : 'Kasir'}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#6B7280] sm:text-sm">
              {userProfile.email}
            </p>
          </div>
        </div>
      </section>

      {/* Form 1: Profil, Foto & Sosial Media */}
      <form onSubmit={handleSaveProfile} className="space-y-6">
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-center gap-2">
            <User className="h-4.5 w-4.5 text-[#0F766E]" />
            <h2 className="font-display text-lg font-bold text-[#111827]">
              Identitas & Foto Profil
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {isOwnerMode
              ? 'Perubahan nama dan foto langsung tampil di header, absensi/rekap, dan layar kunci Owner.'
              : 'Perubahan nama langsung tampil di header, absensi, dan rekap upah Anda.'}
          </p>

          {/* Avatar Upload */}
          <div className="mt-5 flex flex-col gap-4 rounded-xl border border-[#F3F4F6] bg-[#F9FAFB] p-4 sm:flex-row sm:items-center">
            {photoUrl && !previewAvatarBroken ? (
              <button
                type="button"
                disabled={compressingPhoto}
                onClick={() => setLightboxMode('preview')}
                className="group relative flex h-20 w-20 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#F0FDFA] shadow-xs transition-all hover:ring-4 hover:ring-[#0F766E]/25 focus:ring-4 focus:ring-[#0F766E]/35 focus:outline-none disabled:cursor-wait"
                aria-label={hasUnsavedPhotoChange ? 'Lihat preview draft foto profil' : 'Lihat foto profil'}
                title="Lihat Foto"
              >
                <img
                  src={photoUrl}
                  alt="Preview foto profil"
                  onError={() => setPreviewAvatarBroken(true)}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                />
                {!compressingPhoto && (
                  <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/50 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                    <ZoomIn className="h-4 w-4" />
                    <span className="text-[9px] font-bold tracking-wide uppercase">
                      Lihat Foto
                    </span>
                  </span>
                )}
                {compressingPhoto && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
                  </div>
                )}
              </button>
            ) : (
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-[#F0FDFA] shadow-xs">
                <span className="font-display text-2xl font-bold text-[#0F766E]">
                  {getInitials(name || userProfile.name)}
                </span>
                {compressingPhoto && (
                  <div className="absolute inset-0 flex items-center justify-center bg-white/80">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={compressingPhoto}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] disabled:opacity-60"
                >
                  <Camera className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>{photoUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoUrl(null);
                      setPreviewAvatarBroken(false);
                      setPhotoError(null);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#FECACA] bg-white px-3 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus Foto</span>
                  </button>
                )}
                {hasUnsavedPhotoChange && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoUrl(savedPhotoUrl);
                        setPreviewAvatarBroken(false);
                        setPhotoError(null);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#4B5563] transition-colors hover:bg-[#F3F4F6]"
                    >
                      <span>Batal</span>
                    </button>
                    <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-2 py-1 text-[11px] font-semibold text-[#B45309]">
                      Belum disimpan — klik Simpan Profil
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[#6B7280]">
                Format JPG/PNG/WebP. Foto otomatis dipotong persegi & dikompres ringan
                {avatarSizeLabel ? ` (ukuran saat ini: ${avatarSizeLabel})` : ''}.
              </p>
              {photoError && (
                <p className="text-xs font-medium text-[#B91C1C]">{photoError}</p>
              )}
            </div>
          </div>

          {/* Identity Fields */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold text-[#374151]">
                Nama Lengkap
              </span>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setProfileSuccess(null);
                }}
                placeholder="Nama tampilan Anda di Sekop POS"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
            </label>

            <div>
              <span className="mb-1 block text-xs font-semibold text-[#6B7280]">
                Email Akun
              </span>
              <div className="flex min-h-[42px] items-center rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 text-xs font-medium text-[#4B5563]">
                {userProfile.email || '-'}
              </div>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-[#6B7280]">
                UID Akun
              </span>
              <div className="flex min-h-[42px] items-center truncate rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 font-mono text-[11px] text-[#6B7280]">
                {userProfile.uid}
              </div>
            </div>
          </div>
        </section>

        {/* Social Media Links */}
        <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Link2 className="h-4.5 w-4.5 text-[#0F766E]" />
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Sosial Media
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Tambahkan username atau tautan profil sosial media Anda (maks. 10 baris).
              </p>
            </div>
            <button
              type="button"
              disabled={socialLinks.length >= 10}
              onClick={handleAddSocialLink}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-3 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Sosmed</span>
            </button>
          </div>

          {socialLinks.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#E5E7EB] bg-[#F9FAFB] px-4 py-6 text-center text-xs text-[#6B7280]">
              Belum ada sosial media ditambahkan. Klik &ldquo;Tambah Sosmed&rdquo; untuk menambahkan Instagram, TikTok, WhatsApp, atau X.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {socialLinks.map((row) => {
                const previewUrl = buildSafeExternalUrl(row.platform, row.value);
                return (
                  <div
                    key={row.id}
                    className="flex flex-col gap-2 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 sm:flex-row sm:items-center"
                  >
                    <select
                      value={row.platform}
                      onChange={(e) =>
                        handleUpdateSocialLink(row.id, {
                          platform: e.target.value as SocialPlatform,
                        })
                      }
                      aria-label="Platform sosial media"
                      className="min-h-[40px] rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none sm:w-36"
                    >
                      {SOCIAL_PLATFORMS.map((plat) => (
                        <option key={plat} value={plat}>
                          {plat}
                        </option>
                      ))}
                    </select>

                    <input
                      type="text"
                      maxLength={200}
                      value={row.value}
                      onChange={(e) =>
                        handleUpdateSocialLink(row.id, { value: e.target.value })
                      }
                      placeholder={PLATFORM_PLACEHOLDERS[row.platform]}
                      aria-label={`Username atau URL ${row.platform}`}
                      className="min-h-[40px] flex-1 rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-[#111827] focus:border-[#0F766E] focus:outline-none"
                    />

                    <div className="flex items-center justify-end gap-1.5">
                      {previewUrl && (
                        <a
                          href={previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#0F766E] hover:bg-[#F0FDFA]"
                          title={`Buka ${row.platform}`}
                          aria-label={`Buka tautan ${row.platform}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveSocialLink(row.id)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] hover:bg-[#FEF2F2]"
                        title="Hapus baris"
                        aria-label="Hapus baris sosial media"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {profileError && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileError}</span>
            </div>
          )}
          {profileSuccess && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingProfile || compressingPhoto}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Simpan Profil</span>
            </button>
          </div>
        </section>
      </form>

      {/* Form 1b: Rekening Pencairan Gaji / Dompet (Khusus Kasir) */}
      {!isOwnerMode && onUpdateBankInfo && (
        <form
          id="rekening-pencairan"
          onSubmit={handleSaveBankInfo}
          className="scroll-mt-20 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Landmark className="h-4.5 w-4.5 text-[#0F766E]" />
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  Rekening Pencairan Gaji / Dompet
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Dipakai sebagai rekening tujuan saat Anda mengajukan tarik saldo dengan metode Transfer.
              </p>
            </div>
            {userProfile.bankInfo?.bankName && userProfile.bankInfo?.accountNumber && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                <CheckCircle2 className="h-3 w-3" />
                Tersimpan
              </span>
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-[#374151]">
                Nama Bank / E-Wallet
              </span>
              <select
                value={bankSelect}
                onChange={(e) => {
                  setBankSelect(e.target.value);
                  setBankSuccess(null);
                  setBankError(null);
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
              >
                <option value="">-- Pilih Bank / E-Wallet --</option>
                {BANK_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

            {bankSelect === 'Lainnya' ? (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#374151]">
                  Nama Bank / E-Wallet Lainnya
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={customBankName}
                  onChange={(e) => {
                    setCustomBankName(e.target.value);
                    setBankSuccess(null);
                    setBankError(null);
                  }}
                  placeholder="Contoh: Bank Jago / ShopeePay"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            ) : (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#374151]">
                  Nomor Rekening / No. HP
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={60}
                  value={accountNumber}
                  onChange={(e) => {
                    setAccountNumber(e.target.value);
                    setBankSuccess(null);
                    setBankError(null);
                  }}
                  placeholder="Contoh: 1234567890 atau 0812xxxx"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 font-mono text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            )}

            {bankSelect === 'Lainnya' && (
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-[#374151]">
                  Nomor Rekening / No. HP
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={60}
                  value={accountNumber}
                  onChange={(e) => {
                    setAccountNumber(e.target.value);
                    setBankSuccess(null);
                    setBankError(null);
                  }}
                  placeholder="Contoh: 1234567890 atau 0812xxxx"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 font-mono text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
              </label>
            )}

            <label className={`block ${bankSelect === 'Lainnya' ? '' : 'sm:col-span-2'}`}>
              <span className="mb-1 block text-xs font-semibold text-[#374151]">
                Atas Nama Pemilik Rekening
              </span>
              <input
                type="text"
                maxLength={100}
                value={accountHolder}
                onChange={(e) => {
                  setAccountHolder(e.target.value);
                  setBankSuccess(null);
                  setBankError(null);
                }}
                placeholder="Nama sesuai buku rekening / e-wallet"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </label>
          </div>

          {bankError && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{bankError}</span>
            </div>
          )}
          {bankSuccess && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{bankSuccess}</span>
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={savingBank}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
            >
              {savingBank ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Simpan Rekening</span>
            </button>
          </div>
        </form>
      )}

      {/* Form 2: Ganti Password Sendiri */}
      <form
        onSubmit={handleSubmitPassword}
        className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4.5 w-4.5 text-[#0F766E]" />
          <h2 className="font-display text-lg font-bold text-[#111827]">
            Ganti Password
          </h2>
        </div>
        <p className="mt-0.5 text-xs text-[#6B7280]">
          Untuk keamanan akun, masukkan password saat ini sebelum menetapkan password baru.
        </p>

        {userProfile.mustChangePassword && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
            <p>
              {isOwnerMode
                ? 'Akun Anda ditandai wajib ganti password. Silakan buat password baru yang mudah Anda ingat dan minimal 6 karakter.'
                : 'Akun Anda ditandai wajib ganti password setelah permintaan reset dari Owner. Silakan buat password baru yang mudah Anda ingat dan minimal 6 karakter.'}
            </p>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold text-[#374151]">
              Password Saat Ini
            </span>
            <div className="relative">
              <input
                type={showCurrentPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan password saat ini"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pr-10 pl-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label={showCurrentPw ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showCurrentPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#374151]">
              Password Baru
            </span>
            <div className="relative">
              <input
                type={showNewPw ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pr-10 pl-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label={showNewPw ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showNewPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#374151]">
              Konfirmasi Password Baru
            </span>
            <div className="relative">
              <input
                type={showConfirmPw ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi password baru"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E7EB] bg-white py-2 pr-10 pl-3.5 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label={showConfirmPw ? 'Sembunyikan password' : 'Lihat password'}
              >
                {showConfirmPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
        </div>

        {passwordError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{passwordError}</span>
          </div>
        )}
        {passwordSuccess && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-medium text-[#065F46]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{passwordSuccess}</span>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.98] disabled:opacity-60"
          >
            {savingPassword ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" />
            )}
            <span>Perbarui Password</span>
          </button>
        </div>
      </form>

      <ProfilePhotoLightbox
        open={
          (lightboxMode === 'header' && Boolean(savedPhotoUrl && !headerAvatarBroken)) ||
          (lightboxMode === 'preview' && Boolean(photoUrl && !previewAvatarBroken))
        }
        photoUrl={lightboxMode === 'header' ? savedPhotoUrl : photoUrl}
        name={lightboxMode === 'header' ? userProfile.name : name.trim() || userProfile.name}
        statusLabel={
          lightboxMode === 'preview' && hasUnsavedPhotoChange
            ? 'Draft Baru'
            : 'Foto Tersimpan'
        }
        statusVariant={
          lightboxMode === 'preview' && hasUnsavedPhotoChange ? 'draft' : 'saved'
        }
        onClose={() => setLightboxMode(null)}
      />
    </div>
  );
}
