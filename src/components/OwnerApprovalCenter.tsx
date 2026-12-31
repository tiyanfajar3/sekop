import { useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppTab,
  ApprovalRequest,
  AttendanceSubmission,
  UserProfile,
  WalletWithdrawRequest,
} from '../types';
import {
  formatDateOnly,
  formatDateTime,
  formatPaymentMethodLabel,
  formatRupiah,
  formatTimeOnly,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { WithdrawApprovalCard } from './WithdrawApprovalCard';

interface OwnerApprovalCenterProps {
  userProfile: UserProfile | null;
  attendanceSubmissions: AttendanceSubmission[];
  approvalRequests: ApprovalRequest[];
  withdrawRequests: WalletWithdrawRequest[];
  onNavigate: (tab: AppTab) => void;
  onApproveDeleteRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onRejectDeleteRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onApproveEditRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onRejectEditRequest: (req: ApprovalRequest, ownerNote: string) => Promise<void>;
  onApproveWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
  onRejectWithdrawRequest: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
}

type ApprovalFilter =
  | 'all'
  | 'wallet_withdraw'
  | 'edit_transaction'
  | 'delete_transaction'
  | 'attendance';

function formatItemsSummary(
  items: { qty: number; name: string }[] | undefined
): string {
  if (!items || items.length === 0) return '-';
  return items.map((i) => `${i.qty}× ${i.name}`).join(', ');
}

export function OwnerApprovalCenter({
  userProfile,
  attendanceSubmissions,
  approvalRequests,
  withdrawRequests,
  onNavigate,
  onApproveDeleteRequest,
  onRejectDeleteRequest,
  onApproveEditRequest,
  onRejectEditRequest,
  onApproveWithdrawRequest,
  onRejectWithdrawRequest,
}: OwnerApprovalCenterProps) {
  const [filter, setFilter] = useState<ApprovalFilter>('all');
  const [ownerNotesMap, setOwnerNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [approveDeleteTarget, setApproveDeleteTarget] = useState<ApprovalRequest | null>(null);
  const [approveEditTarget, setApproveEditTarget] = useState<ApprovalRequest | null>(null);
  const [previewSelfie, setPreviewSelfie] = useState<AttendanceSubmission | null>(null);

  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  useEffect(() => {
    if (!previewSelfie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewSelfie(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewSelfie]);

  const pendingSubmissions = useMemo(
    () =>
      attendanceSubmissions
        .filter((s) => s.status === 'pending')
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || '')),
    [attendanceSubmissions]
  );

  const pendingEditRequests = useMemo(
    () =>
      approvalRequests
        .filter((r) => r.type === 'edit_transaction' && r.status === 'pending')
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [approvalRequests]
  );

  const pendingDeleteRequests = useMemo(
    () =>
      approvalRequests
        .filter((r) => r.type === 'delete_transaction' && r.status === 'pending')
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [approvalRequests]
  );

  const pendingWithdrawRequests = useMemo(
    () =>
      withdrawRequests
        .filter((r) => r.status === 'pending')
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [withdrawRequests]
  );

  // Strict UI isolation: never render for non-owner roles
  if (!isOwner) return null;

  const totalPending =
    pendingSubmissions.length +
    pendingEditRequests.length +
    pendingDeleteRequests.length +
    pendingWithdrawRequests.length;
  const showWithdrawRequests = filter === 'all' || filter === 'wallet_withdraw';
  const showEditRequests = filter === 'all' || filter === 'edit_transaction';
  const showDeleteRequests = filter === 'all' || filter === 'delete_transaction';
  const showAttendance = filter === 'all' || filter === 'attendance';

  const getOwnerNote = (reqId: string) => ownerNotesMap[reqId] ?? '';

  const setOwnerNote = (reqId: string, value: string) => {
    setOwnerNotesMap((prev) => ({ ...prev, [reqId]: value }));
  };

  const clearOwnerNote = (reqId: string) => {
    setOwnerNotesMap((prev) => {
      const next = { ...prev };
      delete next[reqId];
      return next;
    });
  };

  const handleConfirmApproveDelete = async () => {
    if (!approveDeleteTarget) return;
    const target = approveDeleteTarget;
    setApproveDeleteTarget(null);
    setBusyId(target.id);
    setActionError(null);
    try {
      await onApproveDeleteRequest(target, getOwnerNote(target.id));
      clearOwnerNote(target.id);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Gagal menyetujui penghapusan struk.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectDelete = async (req: ApprovalRequest) => {
    setBusyId(req.id);
    setActionError(null);
    try {
      await onRejectDeleteRequest(req, getOwnerNote(req.id));
      clearOwnerNote(req.id);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Gagal menolak pengajuan hapus struk.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmApproveEdit = async () => {
    if (!approveEditTarget) return;
    const target = approveEditTarget;
    setApproveEditTarget(null);
    setBusyId(target.id);
    setActionError(null);
    try {
      await onApproveEditRequest(target, getOwnerNote(target.id));
      clearOwnerNote(target.id);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Gagal menyetujui perubahan struk.'
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectEdit = async (req: ApprovalRequest) => {
    setBusyId(req.id);
    setActionError(null);
    try {
      await onRejectEditRequest(req, getOwnerNote(req.id));
      clearOwnerNote(req.id);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Gagal menolak pengajuan edit struk.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section
      className={`rounded-2xl border bg-white shadow-xs ${
        totalPending > 0 ? 'border-[#FCD34D]' : 'border-[#E5E7EB]'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              totalPending > 0
                ? 'animate-sekop-pulse bg-[#FFFBEB] text-[#D97706]'
                : 'bg-[#F0FDFA] text-[#0F766E]'
            }`}
          >
            {totalPending > 0 ? (
              <Bell className="h-4.5 w-4.5" />
            ) : (
              <CheckCircle2 className="h-4.5 w-4.5" />
            )}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
                Notifikasi &amp; Persetujuan Pending
              </h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  totalPending > 0
                    ? 'animate-sekop-pulse border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]'
                    : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#6B7280]'
                }`}
              >
                {totalPending} antrean pending
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              {totalPending > 0
                ? 'Tinjau pengajuan tarik saldo dompet, edit struk, hapus struk, dan absen selfie dari kasir.'
                : 'Semua pengajuan sudah ditinjau.'}
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-[#111827] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
            }`}
          >
            <span>Semua</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                filter === 'all'
                  ? 'bg-white/20 text-white'
                  : 'bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {totalPending}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter('edit_transaction')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              filter === 'edit_transaction'
                ? 'bg-[#1D4ED8] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]'
            }`}
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit Struk</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                filter === 'edit_transaction'
                  ? 'bg-white/20 text-white'
                  : pendingEditRequests.length > 0
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {pendingEditRequests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter('delete_transaction')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              filter === 'delete_transaction'
                ? 'bg-[#B91C1C] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#FEF2F2] hover:text-[#B91C1C]'
            }`}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Struk</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                filter === 'delete_transaction'
                  ? 'bg-white/20 text-white'
                  : pendingDeleteRequests.length > 0
                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                    : 'bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {pendingDeleteRequests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter('wallet_withdraw')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              filter === 'wallet_withdraw'
                ? 'bg-[#0F766E] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F0FDFA] hover:text-[#0F766E]'
            }`}
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>Tarik Saldo</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                filter === 'wallet_withdraw'
                  ? 'bg-white/20 text-white'
                  : pendingWithdrawRequests.length > 0
                    ? 'bg-[#F0FDFA] text-[#0F766E]'
                    : 'bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {pendingWithdrawRequests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setFilter('attendance')}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              filter === 'attendance'
                ? 'bg-[#0F766E] text-white'
                : 'border border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F0FDFA] hover:text-[#0F766E]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Absen Selfie</span>
            <span
              className={`rounded px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                filter === 'attendance'
                  ? 'bg-white/20 text-white'
                  : pendingSubmissions.length > 0
                    ? 'bg-[#FFFBEB] text-[#92400E]'
                    : 'bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {pendingSubmissions.length}
            </span>
          </button>
        </div>
      </div>

      {/* Inline error feedback */}
      {actionError && (
        <div className="mx-4 mt-4 flex items-start justify-between gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] sm:mx-5">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="shrink-0 rounded p-0.5 hover:bg-[#FEE2E2]"
            aria-label="Tutup pesan error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Content */}
      {totalPending === 0 ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-[#6B7280] sm:px-5">
          <span>Tidak ada pengajuan tarik saldo, edit struk, hapus struk, atau absen selfie yang menunggu persetujuan.</span>
          <span className="hidden shrink-0 font-semibold text-[#0F766E] sm:inline">
            Semua aman
          </span>
        </div>
      ) : (
        <div className="divide-y divide-[#F3F4F6]">
          {/* Empty filtered states */}
          {filter === 'wallet_withdraw' && pendingWithdrawRequests.length === 0 && (
            <div className="px-5 py-6 text-center text-xs text-[#6B7280]">
              Tidak ada pengajuan tarik saldo pending saat ini.
            </div>
          )}
          {filter === 'edit_transaction' && pendingEditRequests.length === 0 && (
            <div className="px-5 py-6 text-center text-xs text-[#6B7280]">
              Tidak ada pengajuan edit struk pending saat ini.
            </div>
          )}
          {filter === 'delete_transaction' && pendingDeleteRequests.length === 0 && (
            <div className="px-5 py-6 text-center text-xs text-[#6B7280]">
              Tidak ada pengajuan hapus struk pending saat ini.
            </div>
          )}
          {filter === 'attendance' && pendingSubmissions.length === 0 && (
            <div className="px-5 py-6 text-center text-xs text-[#6B7280]">
              Tidak ada pengajuan absen selfie pending saat ini.
            </div>
          )}

          {/* Pending Cashier Wallet Withdraw Requests */}
          {showWithdrawRequests &&
            pendingWithdrawRequests.map((req) => (
              <WithdrawApprovalCard
                key={req.id}
                request={req}
                onApprove={onApproveWithdrawRequest}
                onReject={onRejectWithdrawRequest}
              />
            ))}

          {/* Edit Transaction Approval Requests */}
          {showEditRequests &&
            pendingEditRequests.map((req) => {
              const isBusy = busyId === req.id;
              const before = req.beforeSnapshot;
              const after = req.proposedChanges;
              const totalDiff = (after?.total ?? 0) - (before?.total ?? 0);
              const customerChanged =
                before && after && before.customerName !== after.customerName;
              const methodChanged =
                before && after && before.paymentMethod !== after.paymentMethod;
              const noteChanged = before && after && before.note !== after.note;
              const dateChanged =
                before &&
                after &&
                Math.abs(
                  new Date(after.createdAt).getTime() -
                    new Date(before.createdAt).getTime()
                ) >= 60_000;
              const totalChanged = totalDiff !== 0;

              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#FAFAFA] sm:p-5"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#1D4ED8]">
                          <Pencil className="h-3 w-3" />
                          Edit Struk
                        </span>
                        <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                          {req.receiptNo}
                        </span>
                        <span className="text-xs text-[#4B5563]">
                          Pemohon:{' '}
                          <strong className="text-[#111827]">{req.requestedByName}</strong>
                        </span>
                        {totalChanged && (
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10.5px] font-bold tabular-nums ${
                              totalDiff > 0
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            {totalDiff > 0 ? '+' : '-'}
                            {formatRupiah(Math.abs(totalDiff))}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Diajukan: {formatDateTime(req.requestedAt)}
                        </span>
                      </div>

                      {/* Before -> After Diff Card */}
                      {before && after && (
                        <div className="grid gap-2 md:grid-cols-2">
                          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3 text-xs">
                            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#6B7280]">
                              Sebelum
                            </div>
                            <div className="space-y-1 text-[#374151]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6B7280]">Total</span>
                                <span className="font-mono font-bold tabular-nums">
                                  {formatRupiah(before.total)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6B7280]">Metode</span>
                                <span className="font-semibold">
                                  {formatPaymentMethodLabel(before.paymentMethod)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#6B7280]">Customer</span>
                                <span className="truncate font-semibold">
                                  {before.customerName}
                                </span>
                              </div>
                              {dateChanged && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#6B7280]">Waktu</span>
                                  <span className="font-mono text-[11px] tabular-nums">
                                    {formatDateTime(before.createdAt)}
                                  </span>
                                </div>
                              )}
                              {noteChanged && (
                                <div className="flex items-start justify-between gap-2">
                                  <span className="shrink-0 text-[#6B7280]">Catatan</span>
                                  <span className="break-words text-right italic">
                                    {before.note || '(kosong)'}
                                  </span>
                                </div>
                              )}
                              <div className="border-t border-[#E5E7EB] pt-1.5 text-[11px] text-[#4B5563]">
                                <span className="font-semibold text-[#6B7280]">Item:</span>{' '}
                                {formatItemsSummary(before.items)}
                              </div>
                            </div>
                          </div>

                          <div className="rounded-xl border border-[#93C5FD] bg-[#EFF6FF]/60 p-3 text-xs">
                            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-[#1D4ED8]">
                              Sesudah (Usulan Kasir)
                            </div>
                            <div className="space-y-1 text-[#1E3A8A]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#1D4ED8]/80">Total</span>
                                <span
                                  className={`font-mono font-bold tabular-nums ${
                                    totalChanged ? 'text-[#1D4ED8] underline' : ''
                                  }`}
                                >
                                  {formatRupiah(after.total)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#1D4ED8]/80">Metode</span>
                                <span
                                  className={`font-semibold ${
                                    methodChanged ? 'text-[#1D4ED8] underline' : ''
                                  }`}
                                >
                                  {formatPaymentMethodLabel(after.paymentMethod)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#1D4ED8]/80">Customer</span>
                                <span
                                  className={`truncate font-semibold ${
                                    customerChanged ? 'text-[#1D4ED8] underline' : ''
                                  }`}
                                >
                                  {after.customerName}
                                </span>
                              </div>
                              {dateChanged && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#1D4ED8]/80">Waktu</span>
                                  <span className="font-mono text-[11px] font-bold text-[#1D4ED8] tabular-nums underline">
                                    {formatDateTime(after.createdAt)}
                                  </span>
                                </div>
                              )}
                              {noteChanged && (
                                <div className="flex items-start justify-between gap-2">
                                  <span className="shrink-0 text-[#1D4ED8]/80">Catatan</span>
                                  <span className="break-words text-right font-semibold text-[#1D4ED8]">
                                    {after.note || '(kosong)'}
                                  </span>
                                </div>
                              )}
                              <div className="border-t border-[#BFDBFE] pt-1.5 text-[11px] text-[#1E3A8A]">
                                <span className="font-semibold text-[#1D4ED8]/80">Item:</span>{' '}
                                {formatItemsSummary(after.items)}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/40 px-3 py-2 text-xs text-[#1E3A8A]">
                        <span className="font-bold">Alasan Perubahan Kasir:</span>{' '}
                        <span className="break-words">{req.reason}</span>
                      </div>
                    </div>

                    {/* Owner Note & Actions */}
                    <div className="flex w-full flex-col gap-2 lg:w-[300px] lg:shrink-0">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                          Catatan Review Owner (opsional)
                        </span>
                        <input
                          type="text"
                          value={getOwnerNote(req.id)}
                          onChange={(e) => setOwnerNote(req.id, e.target.value)}
                          placeholder="Contoh: Disetujui cek mutasi QRIS"
                          maxLength={300}
                          disabled={isBusy}
                          className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        />
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setApproveEditTarget(req)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Setujui Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRejectEdit(req)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#374151] transition-all duration-150 hover:bg-[#F3F4F6] hover:text-[#111827] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

          {/* Delete Transaction Approval Requests */}
          {showDeleteRequests &&
            pendingDeleteRequests.map((req) => {
              const isBusy = busyId === req.id;
              return (
                <div
                  key={req.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#FAFAFA] sm:p-5"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#B91C1C]">
                          <Trash2 className="h-3 w-3" />
                          Hapus Struk
                        </span>
                        <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                          {req.receiptNo}
                        </span>
                        <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-semibold text-[#374151]">
                          {formatPaymentMethodLabel(req.snapshot.paymentMethod)}
                        </span>
                        <span className="font-mono text-sm font-bold text-[#B91C1C] tabular-nums">
                          {formatRupiah(req.snapshot.total)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4B5563]">
                        <span>
                          Pemohon:{' '}
                          <strong className="text-[#111827]">{req.requestedByName}</strong>
                        </span>
                        <span aria-hidden="true" className="text-[#D1D5DB]">
                          •
                        </span>
                        <span>
                          Customer:{' '}
                          <strong className="text-[#111827]">
                            {req.snapshot.customerName || 'Umum'}
                          </strong>
                        </span>
                        {typeof req.snapshot.itemCount === 'number' &&
                          req.snapshot.itemCount > 0 && (
                            <>
                              <span aria-hidden="true" className="text-[#D1D5DB]">
                                •
                              </span>
                              <span className="tabular-nums">
                                {req.snapshot.itemCount} item
                              </span>
                            </>
                          )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B7280] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Waktu transaksi: {formatDateTime(req.snapshot.createdAt)}
                        </span>
                        <span>Diajukan: {formatDateTime(req.requestedAt)}</span>
                      </div>

                      <div className="rounded-xl border border-[#FEE2E2] bg-[#FEF2F2]/60 px-3 py-2 text-xs text-[#7F1D1D]">
                        <span className="font-bold">Alasan Penghapusan:</span>{' '}
                        <span className="break-words">{req.reason}</span>
                      </div>
                    </div>

                    {/* Owner Note & Action Buttons */}
                    <div className="flex w-full flex-col gap-2 lg:w-[300px] lg:shrink-0">
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-[#4B5563]">
                          Catatan / Alasan Penolakan Owner (opsional)
                        </span>
                        <input
                          type="text"
                          value={getOwnerNote(req.id)}
                          onChange={(e) => setOwnerNote(req.id, e.target.value)}
                          placeholder="Contoh: Disetujui salah input / Ditolak sudah dibayar"
                          maxLength={300}
                          disabled={isBusy}
                          className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F3F4F6]"
                        />
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setApproveDeleteTarget(req)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#B91C1C] px-3 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#991B1B] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                          <span>Setujui &amp; Hapus</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRejectDelete(req)}
                          disabled={isBusy}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#374151] transition-all duration-150 hover:bg-[#F3F4F6] hover:text-[#111827] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Tolak</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

          {/* Pending Selfie Attendance Submissions */}
          {showAttendance &&
            pendingSubmissions.map((sub) => {
              const attempt = Math.max(1, sub.attemptCount || 1);
              return (
                <div
                  key={sub.id}
                  className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#FAFAFA] sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {sub.selfieUrl ? (
                      <button
                        type="button"
                        onClick={() => setPreviewSelfie(sub)}
                        className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] transition-all hover:ring-2 hover:ring-[#0F766E]/40"
                        title="Lihat foto selfie"
                      >
                        <img
                          src={sub.selfieUrl}
                          alt={`Selfie absen ${sub.employeeName}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="sr-only">Lihat foto selfie {sub.employeeName}</span>
                      </button>
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] text-[#9CA3AF]">
                        <Camera className="h-5 w-5" />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded border border-[#99F6E4] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0F766E]">
                          <Camera className="h-3 w-3" />
                          Absen Selfie
                        </span>
                        <span className="text-sm font-bold text-[#111827]">
                          {sub.employeeName}
                        </span>
                        {attempt > 1 && (
                          <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-bold text-[#92400E]">
                            Percobaan ke-{attempt}
                          </span>
                        )}
                        {sub.isLate && (
                          <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-bold text-[#B91C1C]">
                            Telat {sub.lateMinutes} mnt
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#6B7280] tabular-nums">
                        {formatDateOnly(sub.date)} · Kirim {formatTimeOnly(sub.submittedAt)}
                      </p>
                      {sub.employeeNote && sub.employeeNote.trim() && (
                        <p className="max-w-xl break-words rounded bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-medium text-[#374151]">
                          Catatan: {sub.employeeNote.trim()}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 sm:pl-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('karyawan')}
                      className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#0F766E] bg-[#F0FDFA] px-3.5 text-xs font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1] sm:w-auto"
                    >
                      <span>Tinjau di Karyawan</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Confirmation dialog before atomic approve edit */}
      <ConfirmDialog
        open={Boolean(approveEditTarget)}
        title="Setujui Edit Struk?"
        description={
          approveEditTarget
            ? `Struk ${approveEditTarget.receiptNo} akan diperbarui sesuai usulan ${approveEditTarget.requestedByName} (${formatRupiah(approveEditTarget.beforeSnapshot?.total ?? approveEditTarget.snapshot.total)} → ${formatRupiah(approveEditTarget.proposedChanges?.total ?? approveEditTarget.snapshot.total)}).`
            : ''
        }
        confirmLabel="Ya, Setujui Edit"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmApproveEdit()}
        onCancel={() => setApproveEditTarget(null)}
      />

      {/* Confirmation dialog before atomic approve & delete */}
      <ConfirmDialog
        open={Boolean(approveDeleteTarget)}
        title="Setujui & Hapus Struk?"
        description={
          approveDeleteTarget
            ? `Struk ${approveDeleteTarget.receiptNo} (a.n. ${approveDeleteTarget.snapshot.customerName || 'Umum'}) senilai ${formatRupiah(approveDeleteTarget.snapshot.total)} atas permohonan ${approveDeleteTarget.requestedByName} akan dihapus permanen dari transaksi dan laporan.`
            : ''
        }
        confirmLabel="Ya, Setujui & Hapus"
        cancelLabel="Batal"
        destructive
        onConfirm={() => void handleConfirmApproveDelete()}
        onCancel={() => setApproveDeleteTarget(null)}
      />

      {/* Quick Selfie Lightbox */}
      {previewSelfie && (
        <ModalPortal>
        <div
          className="animate-sekop-backdrop no-print fixed inset-0 z-[1020] flex items-end sm:items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Foto selfie absen ${previewSelfie.employeeName}`}
          onClick={() => setPreviewSelfie(null)}
        >
          <div
            className="animate-sekop-modal relative flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-[#111827] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold">{previewSelfie.employeeName}</p>
                <p className="text-[11px] text-white/70 tabular-nums">
                  {formatDateOnly(previewSelfie.date)} ·{' '}
                  {formatTimeOnly(previewSelfie.submittedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSelfie(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white"
                aria-label="Tutup pratinjau selfie"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-y-auto bg-black p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:p-3">
              <img
                src={previewSelfie.selfieUrl}
                alt={`Selfie absen ${previewSelfie.employeeName}`}
                className="max-h-[70dvh] w-full rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </section>
  );
}
