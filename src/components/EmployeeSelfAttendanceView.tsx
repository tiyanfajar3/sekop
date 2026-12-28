import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  Send,
  Info,
  Video,
  VideoOff,
  Wallet,
  Calendar,
  ZoomIn,
} from 'lucide-react';
import {
  AttendanceSettings,
  AttendanceSubmission,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
  UserProfile,
} from '../types';
import {
  formatDateTime,
  formatFullDateId,
  formatRupiahCompact,
} from '../utils/format';
import {
  buildAttendanceSubmissionId,
  evaluateAttendanceWindow,
  getTodayLocalDateKey,
  resolveEmployeeWageRates,
} from '../utils/attendance';
import {
  captureSelfieFromVideo,
  compressSelfieFileToDataUrl,
  estimateDataUrlSizeBytes,
  formatKilobytes,
} from '../utils/image';
import { MotivationBanner } from './MotivationBanner';
import { ProfilePhotoLightbox } from './ProfilePhotoLightbox';

interface EmployeeSelfAttendanceViewProps {
  userProfile: UserProfile;
  myEmployeeDoc: EmployeeItem | null;
  myAttendanceRecords: EmployeeAttendance[];
  attendanceSettings: AttendanceSettings;
  wageSettings: EmployeeWageSettings;
  mySubmissions: AttendanceSubmission[];
  onSubmitAttendance: (submission: AttendanceSubmission) => Promise<void>;
  onResubmitAttendance: (
    existing: AttendanceSubmission,
    nextSubmission: AttendanceSubmission
  ) => Promise<void>;
}

function getCurrentMonthValue(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthValue: string): string {
  const [yStr, mStr] = monthValue.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return monthValue;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

type DateFilterMode = 'month' | 'range' | 'all';

export function EmployeeSelfAttendanceView({
  userProfile,
  myEmployeeDoc,
  myAttendanceRecords,
  attendanceSettings,
  wageSettings,
  mySubmissions,
  onSubmitAttendance,
  onResubmitAttendance,
}: EmployeeSelfAttendanceViewProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [employeeNote, setEmployeeNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [supportsLiveCamera, setSupportsLiveCamera] = useState(false);
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [profileLightboxOpen, setProfileLightboxOpen] = useState(false);
  const [profileAvatarBroken, setProfileAvatarBroken] = useState(false);

  useEffect(() => {
    setProfileAvatarBroken(false);
    if (!userProfile.photoUrl) {
      setProfileLightboxOpen(false);
    }
  }, [userProfile.photoUrl]);

  // Personal wage recap filter state (NO employee selector — strictly locked to current kasir)
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthValue());
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Tick every 30s so time gate unlocks automatically at startTime
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    setSupportsLiveCamera(
      typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
    );
    return () => window.clearInterval(timer);
  }, []);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setLiveCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const todayKey = useMemo(() => getTodayLocalDateKey(now), [now]);
  const windowEval = useMemo(
    () => evaluateAttendanceWindow(attendanceSettings, now),
    [attendanceSettings, now]
  );

  const todaySubmission = useMemo(
    () => mySubmissions.find((s) => s.date === todayKey) ?? null,
    [mySubmissions, todayKey]
  );

  const effectiveRates = useMemo(
    () => resolveEmployeeWageRates(myEmployeeDoc, wageSettings),
    [myEmployeeDoc, wageSettings]
  );
  const estimatedTotal =
    effectiveRates.dailyWage +
    effectiveRates.mealAllowance +
    effectiveRates.defaultIncentive;

  const displayName = userProfile.name?.trim() || myEmployeeDoc?.name || 'Karyawan';

  // Strictly isolate attendance records to the logged-in kasir (userUid / employeeId / exact name)
  const myWageSummary = useMemo(() => {
    const cleanName = (userProfile.name || '').trim().toLowerCase();
    const ownRows = myAttendanceRecords.filter((rec) => {
      if (rec.userUid && rec.userUid === userProfile.uid) return true;
      if (myEmployeeDoc && rec.employeeId === myEmployeeDoc.id) return true;
      if (!rec.userUid && cleanName && rec.employeeName.trim().toLowerCase() === cleanName) {
        return true;
      }
      return false;
    });

    const filtered = ownRows
      .filter((rec) => {
        if (dateFilterMode === 'month' && selectedMonth) {
          return rec.date.startsWith(selectedMonth);
        }
        if (dateFilterMode === 'range') {
          if (startDate && rec.date < startDate) return false;
          if (endDate && rec.date > endDate) return false;
        }
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    let totalDaily = 0;
    let totalMeal = 0;
    let totalIncentive = 0;
    let totalAll = 0;
    for (const r of filtered) {
      const d = Number(r.dailyWage) || 0;
      const m = Number(r.mealAllowance) || 0;
      const inc = Number(r.incentive) || 0;
      totalDaily += d;
      totalMeal += m;
      totalIncentive += inc;
      totalAll += d + m + inc;
    }

    let periodLabel = 'Semua Tanggal';
    if (dateFilterMode === 'month' && selectedMonth) {
      periodLabel = `Bulan ${formatMonthLabel(selectedMonth)}`;
    } else if (dateFilterMode === 'range') {
      if (startDate && endDate) periodLabel = `${startDate} s/d ${endDate}`;
      else if (startDate) periodLabel = `Mulai ${startDate}`;
      else if (endDate) periodLabel = `Sampai ${endDate}`;
      else periodLabel = 'Rentang Tanggal';
    }

    return { filtered, totalDaily, totalMeal, totalIncentive, totalAll, periodLabel };
  }, [myAttendanceRecords, userProfile.uid, userProfile.name, myEmployeeDoc, dateFilterMode, selectedMonth, startDate, endDate]);

  const handleOpenLiveCamera = async () => {
    setCameraError(null);
    setSubmitError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError(
        'Kamera langsung tidak dapat diakses di perangkat/browser ini. Gunakan tombol "Ambil Foto Selfie".'
      );
      stopLiveCamera();
    }
  };

  const handleCaptureLiveFrame = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = captureSelfieFromVideo(videoRef.current);
      setSelfieDataUrl(dataUrl);
      setCameraError(null);
      setSubmitError(null);
      stopLiveCamera();
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal mengambil foto dari kamera.'
      );
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);
    setSubmitError(null);
    setCompressing(true);
    try {
      const compressed = await compressSelfieFileToDataUrl(file);
      setSelfieDataUrl(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Gagal memproses foto selfie.'
      );
    } finally {
      setCompressing(false);
    }
  };

  const isRejectedToday = todaySubmission?.status === 'rejected';
  const showSubmissionForm = !todaySubmission || (isRejectedToday && isResubmitting);
  const nextAttemptNumber = isRejectedToday
    ? (typeof todaySubmission.attemptCount === 'number' && todaySubmission.attemptCount >= 1
        ? todaySubmission.attemptCount
        : 1) + 1
    : 1;

  const canPressSubmit =
    showSubmissionForm &&
    windowEval.canSubmitNow &&
    Boolean(selfieDataUrl) &&
    !submitting &&
    !compressing;

  const handleStartResubmit = () => {
    setIsResubmitting(true);
    setSelfieDataUrl(null);
    setCameraError(null);
    setSubmitError(null);
    setEmployeeNote('');
    stopLiveCamera();
  };

  const handleCancelResubmit = () => {
    setIsResubmitting(false);
    setSelfieDataUrl(null);
    setCameraError(null);
    setSubmitError(null);
    setEmployeeNote('');
    stopLiveCamera();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (todaySubmission && !(isRejectedToday && isResubmitting)) {
      setSubmitError('Anda sudah mengirim pengajuan absen untuk hari ini.');
      return;
    }
    const freshNow = new Date();
    const freshEval = evaluateAttendanceWindow(attendanceSettings, freshNow);
    if (!freshEval.canSubmitNow) {
      setSubmitError(freshEval.blockReason || 'Belum dapat mengirim absen saat ini.');
      return;
    }
    if (!selfieDataUrl) {
      setSubmitError('Foto selfie wajib diambil sebelum mengirim absen.');
      return;
    }

    const freshDateKey = todaySubmission?.date || getTodayLocalDateKey(freshNow);
    const payload: AttendanceSubmission = {
      id: buildAttendanceSubmissionId(freshDateKey, userProfile.uid),
      date: freshDateKey,
      submittedAt: freshNow.toISOString(),
      userUid: userProfile.uid,
      userEmail: userProfile.email || '',
      employeeId: myEmployeeDoc?.id ?? null,
      employeeName: displayName,
      status: 'pending',
      isLate: freshEval.isLate,
      lateMinutes: freshEval.lateMinutes,
      selfieUrl: selfieDataUrl,
      dailyWage: effectiveRates.dailyWage,
      mealAllowance: effectiveRates.mealAllowance,
      incentive: effectiveRates.defaultIncentive,
      total: estimatedTotal,
      employeeNote: employeeNote.trim().slice(0, 300),
      ownerNote: '',
      reviewedAt: null,
      reviewedBy: null,
      attendanceRecordId: null,
    };

    setSubmitting(true);
    setSubmitError(null);
    try {
      if (isRejectedToday && isResubmitting && todaySubmission) {
        await onResubmitAttendance(todaySubmission, payload);
        setIsResubmitting(false);
      } else {
        await onSubmitAttendance(payload);
      }
      setSelfieDataUrl(null);
      setEmployeeNote('');
      stopLiveCamera();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan absen.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStatusBanner = (sub: AttendanceSubmission) => {
    if (sub.status === 'approved') {
      return (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] p-3.5 text-xs text-[#166534]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">Absen Hari Ini Disetujui</p>
            <p className="mt-0.5">
              Tercatat pukul {formatDateTime(sub.submittedAt)} · Total bayaran disetujui:{' '}
              <span className="font-mono font-bold">
                {formatRupiahCompact(sub.total)}
              </span>
            </p>
            {sub.ownerNote && (
              <p className="mt-1 font-medium">Catatan Owner: {sub.ownerNote}</p>
            )}
          </div>
        </div>
      );
    }
    if (sub.status === 'rejected') {
      const attemptNum =
        typeof sub.attemptCount === 'number' && sub.attemptCount >= 1
          ? sub.attemptCount
          : 1;
      return (
        <div className="flex flex-col gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#B91C1C] sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="font-bold">Pengajuan Absen Ditolak</p>
                {attemptNum > 1 && (
                  <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-[#991B1B]">
                    Percobaan ke-{attemptNum}
                  </span>
                )}
              </div>
              <p className="mt-0.5">
                Dikirim pukul {formatDateTime(sub.submittedAt)}. Silakan perbaiki foto selfie atau catatan lalu ajukan ulang.
              </p>
              {sub.ownerNote && (
                <p className="mt-1.5 rounded-lg border border-[#FCA5A5]/60 bg-white/70 px-2.5 py-1.5 font-semibold text-[#991B1B]">
                  Alasan Owner: {sub.ownerNote}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartResubmit}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#991B1B] active:scale-[0.98]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Ajukan Ulang Absen</span>
          </button>
        </div>
      );
    }
    const pendingAttempt =
      typeof sub.attemptCount === 'number' && sub.attemptCount >= 1
        ? sub.attemptCount
        : 1;
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] p-3.5 text-xs text-[#92400E]">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="font-bold">Menunggu Konfirmasi Owner (Pending)</p>
            {pendingAttempt > 1 && (
              <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                Percobaan ke-{pendingAttempt}
              </span>
            )}
          </div>
          <p className="mt-0.5">
            Absen selfie sudah terkirim pukul {formatDateTime(sub.submittedAt)}. Setelah disetujui Owner, upah harian akan masuk ke rekap.
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 pb-28 sm:px-6 lg:pb-10">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3.5">
          {userProfile.photoUrl && !profileAvatarBroken && (
            <button
              type="button"
              onClick={() => setProfileLightboxOpen(true)}
              className="group relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[#E5E7EB] shadow-xs transition-all hover:ring-4 hover:ring-[#0F766E]/20 focus:ring-4 focus:ring-[#0F766E]/30 focus:outline-none"
              aria-label="Lihat foto profil"
              title="Lihat Foto"
            >
              <img
                src={userProfile.photoUrl}
                alt={displayName}
                onError={() => setProfileAvatarBroken(true)}
                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                <ZoomIn className="h-4 w-4 text-white" />
              </span>
            </button>
          )}
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
              Absen Hari Ini
            </h1>
            <p className="mt-0.5 text-sm text-[#4B5563]">
              Halo, <strong className="text-[#111827]">{displayName}</strong> ·{' '}
              {formatFullDateId(todayKey)}
            </p>
          </div>
        </div>

        <MotivationBanner name={userProfile.name} role={userProfile.role} />
      </div>

      {/* Main Card: Absen Hari Ini */}
      <section className="mt-5 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        {/* Jam Mulai Absen dari Owner */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#6B7280] uppercase">
              <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Jadwal Mulai Absen</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-extrabold text-[#111827] tabular-nums">
                {attendanceSettings.startTime}
              </span>
              <span className="text-xs text-[#6B7280]">
                (toleransi {attendanceSettings.lateToleranceMinutes} mnt → {windowEval.onTimeDeadline})
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#4B5563]">
              Sekarang pukul{' '}
              <span className="font-mono font-bold">{windowEval.currentTimeLabel}</span>
              {!attendanceSettings.enabled ? (
                <span className="ml-1.5 font-bold text-[#B91C1C]">· Nonaktif</span>
              ) : windowEval.usedOverride ? (
                <span className="ml-1.5 font-bold text-[#B45309]">· Override Aktif</span>
              ) : windowEval.isLate ? (
                <span className="ml-1.5 font-bold text-[#B91C1C]">
                  · Terlambat {windowEval.lateMinutes} mnt
                </span>
              ) : windowEval.isBeforeStart ? (
                <span className="ml-1.5 font-bold text-[#B45309]">· Belum Dibuka</span>
              ) : (
                <span className="ml-1.5 font-bold text-[#0F766E]">· Dibuka</span>
              )}
            </p>
          </div>

          {/* Estimasi Bayaran Harian */}
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#166534] uppercase">
              <Wallet className="h-3.5 w-3.5" />
              <span>Estimasi Bayaran Harian</span>
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-[#14532D] tabular-nums">
              {formatRupiahCompact(todaySubmission ? todaySubmission.total : estimatedTotal)}
            </div>
            <p className="mt-1 text-[11px] text-[#166534] tabular-nums">
              Pokok{' '}
              {formatRupiahCompact(
                todaySubmission ? todaySubmission.dailyWage : effectiveRates.dailyWage
              )}{' '}
              · Makan{' '}
              {formatRupiahCompact(
                todaySubmission
                  ? todaySubmission.mealAllowance
                  : effectiveRates.mealAllowance
              )}{' '}
              · Insentif{' '}
              {formatRupiahCompact(
                todaySubmission
                  ? todaySubmission.incentive
                  : effectiveRates.defaultIncentive
              )}
            </p>
          </div>
        </div>

        {/* Optional Owner Override / Announcement Note */}
        {attendanceSettings.overrideNote && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-3.5 py-2.5 text-xs text-[#0F766E]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Info Owner:</strong> {attendanceSettings.overrideNote}
            </span>
          </div>
        )}

        {/* If already submitted today (and not actively resubmitting a rejected entry), display status */}
        {!showSubmissionForm && todaySubmission ? (
          <div className="mt-5 space-y-4">
            {renderStatusBanner(todaySubmission)}

            <div className="flex flex-col gap-4 rounded-xl border border-[#E5E7EB] p-4 sm:flex-row sm:items-center">
              <img
                src={todaySubmission.selfieUrl}
                alt="Selfie absen hari ini"
                className="h-36 w-36 rounded-xl border border-[#D1D5DB] object-cover"
              />
              <div className="space-y-1 text-xs text-[#374151]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-bold text-[#111827]">Bukti Selfie Hari Ini</p>
                  {(todaySubmission.attemptCount ?? 1) > 1 && (
                    <span className="rounded bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-bold text-[#0F766E]">
                      Percobaan ke-{todaySubmission.attemptCount}
                    </span>
                  )}
                </div>
                <p>Tanggal: {formatFullDateId(todaySubmission.date)}</p>
                <p>Waktu kirim: {formatDateTime(todaySubmission.submittedAt)}</p>
                {todaySubmission.isLate && (
                  <p className="font-semibold text-[#B91C1C]">
                    Tercatat terlambat {todaySubmission.lateMinutes} menit
                  </p>
                )}
                {todaySubmission.employeeNote && (
                  <p>Catatan Anda: {todaySubmission.employeeNote}</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
            {isRejectedToday && isResubmitting && todaySubmission && (
              <div className="flex flex-col gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5">
                  <p className="font-bold">
                    Pengajuan Ulang Absen (Percobaan ke-{nextAttemptNumber})
                  </p>
                  {todaySubmission.ownerNote && (
                    <p className="font-medium">
                      Catatan penolakan sebelumnya: &ldquo;{todaySubmission.ownerNote}&rdquo;
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleCancelResubmit}
                  className="inline-flex min-h-[32px] shrink-0 items-center justify-center rounded-lg border border-[#FCD34D] bg-white px-3 text-[11px] font-semibold text-[#92400E] hover:bg-[#FEF3C7]"
                >
                  Batal
                </button>
              </div>
            )}

            {!windowEval.canSubmitNow && windowEval.blockReason && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-3 text-xs font-semibold text-[#92400E]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{windowEval.blockReason}</span>
              </div>
            )}

            {/* Selfie Capture Area */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                Foto Selfie Wajib <span className="text-[#B91C1C]">*</span>
              </span>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />

              {liveCameraOpen ? (
                <div className="overflow-hidden rounded-2xl border border-[#D1D5DB] bg-[#111827]">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="max-h-72 w-full -scale-x-100 object-cover"
                  />
                  <div className="flex items-center justify-center gap-2.5 bg-[#111827] p-3">
                    <button
                      type="button"
                      onClick={handleCaptureLiveFrame}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white hover:bg-[#115E59]"
                    >
                      <Camera className="h-4 w-4" />
                      <span>Jepret Selfie</span>
                    </button>
                    <button
                      type="button"
                      onClick={stopLiveCamera}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25"
                    >
                      <VideoOff className="h-4 w-4" />
                      <span>Tutup</span>
                    </button>
                  </div>
                </div>
              ) : selfieDataUrl ? (
                <div className="flex flex-col gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 sm:flex-row sm:items-center">
                  <img
                    src={selfieDataUrl}
                    alt="Preview selfie absen"
                    className="h-40 w-40 rounded-xl border border-[#86EFAC] object-cover"
                  />
                  <div className="space-y-2 text-xs">
                    <p className="font-bold text-[#166534]">
                      Preview selfie siap dikirim
                    </p>
                    <p className="text-[#166534]/80">
                      Ukuran terkompresi:{' '}
                      <span className="font-mono font-semibold">
                        {formatKilobytes(estimateDataUrlSizeBytes(selfieDataUrl))}
                      </span>
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Foto Ulang</span>
                      </button>
                      {supportsLiveCamera && (
                        <button
                          type="button"
                          onClick={() => void handleOpenLiveCamera()}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                        >
                          <Video className="h-3.5 w-3.5" />
                          <span>Kamera Langsung</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-8 text-center">
                  <Camera className="h-8 w-8 text-[#9CA3AF]" />
                  <p className="mt-2 text-xs font-semibold text-[#111827]">
                    Ambil foto selfie dengan kamera depan sebelum mengirim absen
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6B7280]">
                    Foto otomatis dikompres ringan agar cepat tersimpan.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      disabled={compressing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-4 text-xs font-bold text-white hover:bg-[#1F2937] disabled:opacity-60"
                    >
                      <Camera className="h-4 w-4" />
                      <span>{compressing ? 'Memproses...' : 'Ambil Foto Selfie'}</span>
                    </button>
                    {supportsLiveCamera && (
                      <button
                        type="button"
                        disabled={compressing}
                        onClick={() => void handleOpenLiveCamera()}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-bold text-[#111827] hover:bg-[#F3F4F6] disabled:opacity-60"
                      >
                        <Video className="h-4 w-4" />
                        <span>Buka Kamera Langsung</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {cameraError && (
                <p className="mt-2 text-xs font-semibold text-[#B91C1C]">
                  {cameraError}
                </p>
              )}
            </div>

            {/* Optional employee note */}
            <div>
              <label
                htmlFor="self-att-note"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Catatan Singkat (Opsional)
              </label>
              <input
                id="self-att-note"
                type="text"
                maxLength={300}
                value={employeeNote}
                onChange={(e) => setEmployeeNote(e.target.value)}
                placeholder="Contoh: Masuk shift pagi, macet sedikit di jalan"
                className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            {submitError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={!canPressSubmit}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:bg-[#9CA3AF]"
            >
              <Send className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Mengirim Absen...'
                  : isRejectedToday && isResubmitting
                    ? `Kirim Pengajuan Ulang (ke-${nextAttemptNumber})`
                    : 'Kirim Absen'}
              </span>
            </button>

            {!selfieDataUrl && windowEval.canSubmitNow && (
              <p className="text-center text-[11px] font-medium text-[#6B7280]">
                Tombol &ldquo;Kirim Absen&rdquo; akan aktif setelah preview foto selfie tampil.
              </p>
            )}
          </form>
        )}
      </section>

      {/* Personal Read-Only Wage Report (NO employee selector, NO edit/delete buttons) */}
      <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#111827]">
              Laporan Rekap Upah Saya
            </h2>
            <p className="text-xs text-[#6B7280]">
              {displayName} · {myWageSummary.periodLabel} ({myWageSummary.filtered.length} baris · read-only)
            </p>
          </div>
          <div className="rounded-xl border border-[#86EFAC] bg-[#BBF7D0] px-4 py-2 text-right">
            <span className="block text-[10px] font-bold tracking-wider text-[#166534] uppercase">
              Total Upah Saya
            </span>
            <span className="font-mono text-lg font-extrabold text-[#14532D] tabular-nums">
              {formatRupiahCompact(myWageSummary.totalAll)}
            </span>
          </div>
        </div>

        {/* Summary breakdown cards */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <span className="block text-[10px] font-bold text-[#6B7280] uppercase">
              Upah Harian
            </span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-[#111827] tabular-nums">
              {formatRupiahCompact(myWageSummary.totalDaily)}
            </span>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <span className="block text-[10px] font-bold text-[#6B7280] uppercase">
              Uang Makan
            </span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-[#111827] tabular-nums">
              {formatRupiahCompact(myWageSummary.totalMeal)}
            </span>
          </div>
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <span className="block text-[10px] font-bold text-[#6B7280] uppercase">
              Insentif
            </span>
            <span className="mt-0.5 block font-mono text-sm font-bold text-[#111827] tabular-nums">
              {formatRupiahCompact(myWageSummary.totalIncentive)}
            </span>
          </div>
        </div>

        {/* Period Filter (strictly NO "Pilih Karyawan" dropdown for kasir) */}
        <div className="mt-4 grid gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
          <div>
            <label
              htmlFor="my-wage-month"
              className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#374151]"
            >
              <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Filter Bulan</span>
            </label>
            <input
              id="my-wage-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                setSelectedMonth(e.target.value);
                setDateFilterMode('month');
                setStartDate('');
                setEndDate('');
              }}
              className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="my-wage-start"
                className="mb-1 block text-[11px] font-semibold text-[#374151]"
              >
                Dari Tanggal
              </label>
              <input
                id="my-wage-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setDateFilterMode('range');
                }}
                className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="my-wage-end"
                className="mb-1 block text-[11px] font-semibold text-[#374151]"
              >
                Sampai Tanggal
              </label>
              <input
                id="my-wage-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setDateFilterMode('range');
                }}
                className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setDateFilterMode('all');
              setStartDate('');
              setEndDate('');
            }}
            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Semua</span>
          </button>
        </div>

        {/* Read-only table (no Edit/Delete actions) */}
        <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E7EB]">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#111827] text-white">
                <th className="px-3 py-2.5 font-bold">Tanggal</th>
                <th className="px-3 py-2.5 text-right font-bold">Upah Harian</th>
                <th className="px-3 py-2.5 text-right font-bold">Uang Makan</th>
                <th className="px-3 py-2.5 text-right font-bold">Insentif</th>
                <th className="px-3 py-2.5 text-right font-bold">Total</th>
                <th className="px-3 py-2.5 font-bold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {myWageSummary.filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-xs text-[#6B7280]">
                    Belum ada rekap upah pada periode ini.
                  </td>
                </tr>
              ) : (
                myWageSummary.filtered.map((rec) => {
                  const rowTotal =
                    (Number(rec.dailyWage) || 0) +
                    (Number(rec.mealAllowance) || 0) +
                    (Number(rec.incentive) || 0);
                  const isIzin = rec.status === 'izin';
                  return (
                    <tr
                      key={rec.id}
                      className={isIzin ? 'bg-[#FFFBEB]' : 'bg-white'}
                    >
                      <td className="px-3 py-2.5 font-medium whitespace-nowrap text-[#111827]">
                        {formatFullDateId(rec.date)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                        {formatRupiahCompact(rec.dailyWage)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                        {formatRupiahCompact(rec.mealAllowance)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#111827]">
                        {formatRupiahCompact(rec.incentive)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[#111827]">
                        {formatRupiahCompact(rowTotal)}
                      </td>
                      <td className="px-3 py-2.5 text-[#4B5563]">
                        {rec.note || (isIzin ? 'Izin / Libur' : '-')}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {myWageSummary.filtered.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-[#111827] bg-[#F3F4F6] font-bold">
                  <td className="px-3 py-2.5 uppercase">Total Periode</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatRupiahCompact(myWageSummary.totalDaily)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatRupiahCompact(myWageSummary.totalMeal)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {formatRupiahCompact(myWageSummary.totalIncentive)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-[#14532D] tabular-nums">
                    {formatRupiahCompact(myWageSummary.totalAll)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* Personal Attendance Submission History */}
      <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
        <h2 className="font-display text-base font-bold text-[#111827]">
          Riwayat Pengajuan Absen Saya
        </h2>
        <p className="mt-0.5 text-xs text-[#6B7280]">
          Menampilkan riwayat absen selfie akun Anda sendiri.
        </p>

        {mySubmissions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-6 text-center text-xs text-[#6B7280]">
            Belum ada riwayat pengajuan absen selfie.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB]">
            {mySubmissions.slice(0, 15).map((sub) => (
              <div
                key={sub.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div className="flex items-center gap-3">
                  <img
                    src={sub.selfieUrl}
                    alt={`Selfie ${sub.date}`}
                    className="h-12 w-12 rounded-lg border border-[#D1D5DB] object-cover"
                  />
                  <div className="text-xs">
                    <p className="font-bold text-[#111827]">
                      {formatFullDateId(sub.date)}
                    </p>
                    <p className="text-[#6B7280]">
                      Dikirim {formatDateTime(sub.submittedAt)}
                      {sub.isLate ? ` · Telat ${sub.lateMinutes} mnt` : ''}
                    </p>
                    {sub.ownerNote && (
                      <p className="mt-0.5 text-[11px] font-medium text-[#0F766E]">
                        Catatan Owner: {sub.ownerNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-right text-xs">
                  {sub.status === 'approved' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#166534]">
                      <CheckCircle2 className="h-3 w-3" />
                      Disetujui
                    </span>
                  ) : sub.status === 'rejected' ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                      <XCircle className="h-3 w-3" />
                      Ditolak
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
                      <Clock className="h-3 w-3" />
                      Pending
                    </span>
                  )}
                  <div className="mt-1 font-mono font-bold text-[#111827] tabular-nums">
                    {formatRupiahCompact(sub.total)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <ProfilePhotoLightbox
        open={profileLightboxOpen && Boolean(userProfile.photoUrl && !profileAvatarBroken)}
        photoUrl={userProfile.photoUrl}
        name={displayName}
        statusLabel="Foto Tersimpan"
        statusVariant="saved"
        onClose={() => setProfileLightboxOpen(false)}
      />
    </div>
  );
}
