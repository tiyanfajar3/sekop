import { useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Check,
  X,
  Search,
  ZoomIn,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Camera,
  Trash2,
} from 'lucide-react';
import {
  AttendanceSubmission,
  AttendanceSubmissionStatus,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
} from '../types';
import {
  formatDateTime,
  formatFullDateId,
  formatPlainNumber,
  formatRupiahCompact,
  parseCurrencyDigits,
} from '../utils/format';
import {
  buildAttendanceIdFromSubmission,
  findMatchingEmployeeForUser,
  resolveEmployeeWageRates,
} from '../utils/attendance';
import { ConfirmDialog } from './ConfirmDialog';

interface AttendanceApprovalSectionProps {
  submissions: AttendanceSubmission[];
  employees: EmployeeItem[];
  wageSettings: EmployeeWageSettings;
  onApprove: (
    submission: AttendanceSubmission,
    attendanceRecord: EmployeeAttendance,
    ownerNote: string
  ) => Promise<void>;
  onReject: (submissionId: string, ownerNote: string) => Promise<void>;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
}

type StatusFilter = 'all' | AttendanceSubmissionStatus;

export function AttendanceApprovalSection({
  submissions,
  employees,
  wageSettings,
  onApprove,
  onReject,
  onDeleteSubmission,
}: AttendanceApprovalSectionProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxSub, setLightboxSub] = useState<AttendanceSubmission | null>(null);

  // Approve modal state
  const [approveTarget, setApproveTarget] = useState<AttendanceSubmission | null>(null);
  const [approveEmployeeId, setApproveEmployeeId] = useState('');
  const [approveDailyRaw, setApproveDailyRaw] = useState('0');
  const [approveMealRaw, setApproveMealRaw] = useState('0');
  const [approveIncentiveRaw, setApproveIncentiveRaw] = useState('0');
  const [approveNote, setApproveNote] = useState('');
  const [approveError, setApproveError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<AttendanceSubmission | null>(null);
  const [rejectNote, setRejectNote] = useState('');
  const [rejectError, setRejectError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<AttendanceSubmission | null>(null);

  const pendingCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );

  const approvedCount = useMemo(
    () => submissions.filter((s) => s.status === 'approved').length,
    [submissions]
  );

  const rejectedCount = useMemo(
    () => submissions.filter((s) => s.status === 'rejected').length,
    [submissions]
  );

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((sub) => {
      if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
      if (q) {
        const hay = `${sub.employeeName} ${sub.date} ${sub.userEmail || ''} ${sub.employeeNote || ''} ${sub.ownerNote || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [submissions, statusFilter, searchQuery]);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.isActive),
    [employees]
  );

  const getEstimatedRates = (sub: AttendanceSubmission) => {
    if (sub.status === 'approved') {
      return {
        dailyWage: sub.dailyWage,
        mealAllowance: sub.mealAllowance,
        defaultIncentive: sub.incentive,
        matchedEmp: employees.find((e) => e.id === sub.employeeId) || null,
      };
    }
    const matchedEmp =
      (sub.employeeId ? employees.find((e) => e.id === sub.employeeId) : null) ||
      findMatchingEmployeeForUser(employees, sub.userUid, sub.employeeName);
    const rates = resolveEmployeeWageRates(matchedEmp, wageSettings);
    return { ...rates, matchedEmp };
  };

  const openApproveModal = (sub: AttendanceSubmission) => {
    const { dailyWage, mealAllowance, defaultIncentive, matchedEmp } =
      getEstimatedRates(sub);
    const fallbackEmpId =
      matchedEmp?.id || activeEmployees[0]?.id || employees[0]?.id || '';
    setApproveTarget(sub);
    setApproveEmployeeId(fallbackEmpId);
    setApproveDailyRaw(String(dailyWage));
    setApproveMealRaw(String(mealAllowance));
    setApproveIncentiveRaw(String(defaultIncentive));
    setApproveNote(sub.ownerNote || '');
    setApproveError(null);
  };

  const handleSelectApproveEmployee = (nextEmpId: string) => {
    setApproveEmployeeId(nextEmpId);
    const emp = employees.find((e) => e.id === nextEmpId);
    if (emp) {
      const rates = resolveEmployeeWageRates(emp, wageSettings);
      setApproveDailyRaw(String(rates.dailyWage));
      setApproveMealRaw(String(rates.mealAllowance));
      setApproveIncentiveRaw(String(rates.defaultIncentive));
    }
  };

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    const emp = employees.find((e) => e.id === approveEmployeeId);
    if (!emp) {
      setApproveError(
        'Pilih nama karyawan terdaftar terlebih dahulu agar upah masuk ke Laporan Rekap Upah.'
      );
      return;
    }

    const dailyWage = parseCurrencyDigits(approveDailyRaw);
    const mealAllowance = parseCurrencyDigits(approveMealRaw);
    const incentive = parseCurrencyDigits(approveIncentiveRaw);
    const total = dailyWage + mealAllowance + incentive;
    const cleanOwnerNote = approveNote.trim();
    const submittedTime = new Date(approveTarget.submittedAt);
    const timeStr = Number.isNaN(submittedTime.getTime())
      ? ''
      : `${String(submittedTime.getHours()).padStart(2, '0')}:${String(
          submittedTime.getMinutes()
        ).padStart(2, '0')}`;

    const noteParts = [
      timeStr ? `Absen Selfie ${timeStr}` : 'Absen Selfie',
      approveTarget.isLate ? `(Telat ${approveTarget.lateMinutes} mnt)` : '',
      approveTarget.employeeNote ? `— ${approveTarget.employeeNote}` : '',
      cleanOwnerNote ? `[Owner: ${cleanOwnerNote}]` : '',
    ].filter(Boolean);

    const record: EmployeeAttendance = {
      id: buildAttendanceIdFromSubmission(approveTarget.id),
      employeeId: emp.id,
      employeeName: emp.name,
      date: approveTarget.date,
      status: 'hadir',
      dailyWage,
      mealAllowance,
      incentive,
      total,
      note: noteParts.join(' '),
      createdAt: approveTarget.submittedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      submissionId: approveTarget.id,
    };

    setProcessing(true);
    setApproveError(null);
    try {
      await onApprove(approveTarget, record, cleanOwnerNote);
      setApproveTarget(null);
    } catch (err) {
      setApproveError(
        err instanceof Error ? err.message : 'Gagal menyetujui pengajuan absen.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const openRejectModal = (sub: AttendanceSubmission) => {
    setRejectTarget(sub);
    setRejectNote(sub.ownerNote || '');
    setRejectError(null);
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    setProcessing(true);
    setRejectError(null);
    try {
      await onReject(rejectTarget.id, rejectNote.trim());
      setRejectTarget(null);
    } catch (err) {
      setRejectError(
        err instanceof Error ? err.message : 'Gagal menolak pengajuan absen.'
      );
    } finally {
      setProcessing(false);
    }
  };

  const statusBadge = (status: AttendanceSubmissionStatus) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-bold text-[#166534]">
          <CheckCircle2 className="h-3 w-3" />
          Disetujui
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
          <XCircle className="h-3 w-3" />
          Ditolak
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-bold text-[#B45309]">
        <Clock className="h-3 w-3" />
        Pending
      </span>
    );
  };

  const approveDailyVal = parseCurrencyDigits(approveDailyRaw);
  const approveMealVal = parseCurrencyDigits(approveMealRaw);
  const approveIncentiveVal = parseCurrencyDigits(approveIncentiveRaw);
  const approveTotalVal = approveDailyVal + approveMealVal + approveIncentiveVal;

  return (
    <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-bold text-[#111827]">
              Konfirmasi Pengajuan Absen
            </h2>
            {pendingCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-bold text-[#B45309]">
                {pendingCount} Menunggu
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Klik foto selfie untuk memperbesar. Menyetujui absen otomatis menyinkronkan upah harian ke Laporan Rekap Upah Karyawan.
          </p>
        </div>

        {/* Search input */}
        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, tanggal, catatan..."
            className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-[#F9FAFB] pr-3 pl-9 text-xs font-medium text-[#111827] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            { id: 'pending', label: `Pending (${pendingCount})` },
            { id: 'approved', label: `Disetujui (${approvedCount})` },
            { id: 'rejected', label: `Ditolak (${rejectedCount})` },
            { id: 'all', label: `Semua (${submissions.length})` },
          ] as { id: StatusFilter; label: string }[]
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[34px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                active
                  ? 'border-[#0F766E] bg-[#0F766E] text-white'
                  : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Approval Table */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-[#E5E7EB]">
        <table className="w-full min-w-[880px] border-collapse text-left text-xs">
          <thead>
            <tr className="bg-[#F9FAFB] text-[#374151]">
              <th className="border-b border-[#E5E7EB] px-3 py-3 font-bold">
                Tanggal / Jam
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 font-bold">
                Nama Karyawan
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 font-bold">
                Foto Selfie
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 font-bold">
                Status
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 text-right font-bold">
                Estimasi Bayaran Harian
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 font-bold">
                Catatan
              </th>
              <th className="border-b border-[#E5E7EB] px-3 py-3 text-right font-bold">
                Aksi
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F3F4F6]">
            {filteredSubmissions.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-xs text-[#6B7280]"
                >
                  <div className="flex flex-col items-center gap-1.5">
                    <Camera className="h-6 w-6 text-[#D1D5DB]" />
                    <span>
                      {statusFilter === 'pending'
                        ? 'Tidak ada pengajuan absen selfie yang menunggu konfirmasi.'
                        : 'Tidak ada data pengajuan absen pada filter ini.'}
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredSubmissions.map((sub) => {
                const rates = getEstimatedRates(sub);
                const estTotal =
                  rates.dailyWage + rates.mealAllowance + rates.defaultIncentive;

                return (
                  <tr key={sub.id} className="align-middle hover:bg-[#F9FAFB]/70">
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="font-semibold text-[#111827]">
                        {formatDateTime(sub.submittedAt)}
                      </div>
                      <div className="text-[11px] text-[#6B7280]">
                        {formatFullDateId(sub.date)}
                      </div>
                      {sub.isLate && (
                        <span className="mt-1 inline-flex items-center rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                          Telat {sub.lateMinutes} mnt
                        </span>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <div className="font-semibold text-[#111827]">
                        {rates.matchedEmp?.name || sub.employeeName}
                      </div>
                      {sub.userEmail && (
                        <div className="text-[11px] text-[#6B7280]">{sub.userEmail}</div>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      {sub.selfieUrl ? (
                        <button
                          type="button"
                          onClick={() => setLightboxSub(sub)}
                          className="group relative h-14 w-14 overflow-hidden rounded-xl border border-[#D1D5DB] bg-[#F3F4F6]"
                          title="Klik untuk memperbesar selfie"
                        >
                          <img
                            src={sub.selfieUrl}
                            alt={`Selfie ${sub.employeeName}`}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition-all group-hover:bg-black/40 group-hover:opacity-100">
                            <ZoomIn className="h-4 w-4" />
                          </span>
                        </button>
                      ) : (
                        <span className="text-[11px] text-[#9CA3AF]">Tidak ada</span>
                      )}
                    </td>

                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        {statusBadge(sub.status)}
                        {(sub.attemptCount ?? 1) > 1 && (
                          <span className="inline-flex items-center rounded border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-bold text-[#0F766E]">
                            Percobaan ke-{sub.attemptCount}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                        {formatRupiahCompact(estTotal)}
                      </div>
                      <div className="text-[10px] text-[#6B7280] tabular-nums">
                        Pokok {formatRupiahCompact(rates.dailyWage)} · Makan{' '}
                        {formatRupiahCompact(rates.mealAllowance)} · Ins{' '}
                        {formatRupiahCompact(rates.defaultIncentive)}
                      </div>
                    </td>

                    <td className="max-w-[220px] px-3 py-3">
                      {sub.employeeNote ? (
                        <p className="text-[11px] text-[#374151]">
                          <span className="font-semibold">Staf:</span> {sub.employeeNote}
                        </p>
                      ) : null}
                      {sub.ownerNote ? (
                        <p className="mt-0.5 text-[11px] text-[#0F766E]">
                          <span className="font-semibold">Owner:</span> {sub.ownerNote}
                        </p>
                      ) : null}
                      {Array.isArray(sub.previousRejections) &&
                        sub.previousRejections.length > 0 && (
                          <p className="mt-1 text-[10px] text-[#9CA3AF]">
                            Riwayat tolak ({sub.previousRejections.length}x)
                            {sub.previousRejections[sub.previousRejections.length - 1]?.ownerNote
                              ? `: "${sub.previousRejections[sub.previousRejections.length - 1].ownerNote}"`
                              : ''}
                          </p>
                        )}
                      {!sub.employeeNote &&
                        !sub.ownerNote &&
                        (!Array.isArray(sub.previousRejections) ||
                          sub.previousRejections.length === 0) && (
                          <span className="text-[11px] text-[#9CA3AF]">—</span>
                        )}
                    </td>

                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {sub.status !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => openApproveModal(sub)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-[11px] font-bold text-white transition-colors hover:bg-[#115E59]"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Setujui</span>
                          </button>
                        )}
                        {sub.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => openRejectModal(sub)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-[11px] font-bold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Tolak</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(sub)}
                          className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg text-[#9CA3AF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          title="Hapus pengajuan"
                          aria-label="Hapus pengajuan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Selfie Preview Lightbox */}
      {lightboxSub && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[1020] flex items-center justify-center bg-black/75 p-2 backdrop-blur-[2px] sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            onClick={() => setLightboxSub(null)}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-[#111827]">
                    {lightboxSub.employeeName}
                  </h3>
                  <p className="text-[11px] text-[#6B7280]">
                    {formatDateTime(lightboxSub.submittedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLightboxSub(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-1 items-center justify-center overflow-auto bg-[#111827]">
                <img
                  src={lightboxSub.selfieUrl}
                  alt={`Selfie ${lightboxSub.employeeName}`}
                  className="max-h-[65dvh] w-full object-contain"
                />
              </div>
              {lightboxSub.employeeNote && (
                <div className="shrink-0 border-t border-[#E5E7EB] px-4 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] text-xs text-[#374151]">
                  <span className="font-semibold">Catatan:</span> {lightboxSub.employeeNote}
                </div>
              )}
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Approve Modal */}
      {approveTarget && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="approve-sub-title"
            onClick={() => !processing && setApproveTarget(null)}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h3
                    id="approve-sub-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    Setujui Pengajuan Absen
                  </h3>
                  <p className="text-xs text-[#6B7280]">
                    Otomatis tercatat sebagai Hadir di Laporan Rekap Upah Karyawan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !processing && setApproveTarget(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
              <div className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <img
                src={approveTarget.selfieUrl}
                alt={approveTarget.employeeName}
                className="h-14 w-14 rounded-xl border border-[#D1D5DB] object-cover"
              />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-bold text-[#111827]">{approveTarget.employeeName}</p>
                <p className="text-[#6B7280]">
                  {formatDateTime(approveTarget.submittedAt)} · {approveTarget.date}
                </p>
                {approveTarget.isLate && (
                  <span className="mt-0.5 inline-block rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                    Terlambat {approveTarget.lateMinutes} menit
                  </span>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="approve-emp-select"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
                  Tautkan ke Data Karyawan (Laporan Rekap Upah)
                </label>
                {employees.length === 0 ? (
                  <p className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-xs text-[#92400E]">
                    Belum ada data karyawan. Tambahkan karyawan terlebih dahulu di tombol &ldquo;Kelola Karyawan &amp; Upah&rdquo;.
                  </p>
                ) : (
                  <select
                    id="approve-emp-select"
                    value={approveEmployeeId}
                    onChange={(e) => handleSelectApproveEmployee(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                  >
                    <option value="">-- Pilih Karyawan --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                        {!emp.isActive ? ' (Nonaktif)' : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                    Upah Harian (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={approveDailyRaw ? formatPlainNumber(approveDailyVal) : '0'}
                    onChange={(e) => setApproveDailyRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                    Uang Makan (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={approveMealRaw ? formatPlainNumber(approveMealVal) : '0'}
                    onChange={(e) => setApproveMealRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#374151]">
                    Insentif (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={
                      approveIncentiveRaw ? formatPlainNumber(approveIncentiveVal) : '0'
                    }
                    onChange={(e) =>
                      setApproveIncentiveRaw(e.target.value.replace(/[^\d]/g, ''))
                    }
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] px-3 font-mono text-sm font-bold tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-4 py-2.5">
                <span className="text-xs font-semibold text-[#166534]">
                  Total Masuk Rekap Upah
                </span>
                <span className="font-mono text-base font-extrabold text-[#14532D] tabular-nums">
                  {formatRupiahCompact(approveTotalVal)}
                </span>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#374151]">
                  Catatan Owner (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={approveNote}
                  onChange={(e) => setApproveNote(e.target.value)}
                  placeholder="Contoh: Disetujui, tetap semangat!"
                  className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] px-3 text-xs font-medium focus:border-[#0F766E] focus:outline-none"
                />
              </div>

              {approveError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{approveError}</span>
                </div>
              )}
            </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={processing}
                onClick={() => setApproveTarget(null)}
                className="min-h-[40px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={processing || employees.length === 0}
                onClick={() => void handleConfirmApprove()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{processing ? 'Memproses...' : 'Setujui & Sinkron Upah'}</span>
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Reject Modal */}
      {rejectTarget && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            onClick={() => !processing && setRejectTarget(null)}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="shrink-0 border-b border-[#E5E7EB] px-5 py-4">
                <h3 className="font-display text-lg font-bold text-[#111827]">
                  Tolak Pengajuan Absen?
                </h3>
                <p className="mt-1 text-xs text-[#6B7280]">
                  Pengajuan dari <strong>{rejectTarget.employeeName}</strong> ({rejectTarget.date}) tidak akan dimasukkan ke Laporan Rekap Upah.
                </p>
              </div>

              <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#374151]">
                    Alasan / Catatan Penolakan (Opsional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={300}
                    value={rejectNote}
                    onChange={(e) => setRejectNote(e.target.value)}
                    placeholder="Contoh: Foto selfie kurang jelas atau belum berada di lokasi."
                    className="w-full rounded-xl border border-[#D1D5DB] p-3 text-xs font-medium text-[#111827] focus:border-[#B91C1C] focus:outline-none"
                  />
                </div>

                {rejectError && (
                  <div
                    role="alert"
                    className="mt-3 flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{rejectError}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => setRejectTarget(null)}
                  className="min-h-[40px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleConfirmReject()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B91C1C] px-4 text-xs font-bold text-white hover:bg-[#991B1B] disabled:opacity-60"
                >
                  <X className="h-4 w-4" />
                  <span>{processing ? 'Menolak...' : 'Ya, Tolak Absen'}</span>
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Submission */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title="Hapus Pengajuan Absen?"
        description={
          deleteTarget
            ? `Pengajuan selfie ${deleteTarget.employeeName} tanggal ${deleteTarget.date} akan dihapus. Baris rekap upah yang sudah masuk (bila ada) tidak ikut terhapus otomatis.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void onDeleteSubmission(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </section>
  );
}
