import { useState } from 'react';
import {
  Banknote,
  Check,
  Copy,
  Landmark,
  Loader2,
  Wallet,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { WalletWithdrawRequest } from '../types';
import { formatDateTime, formatRupiah } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface WithdrawApprovalCardProps {
  request: WalletWithdrawRequest;
  onApprove: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
  onReject: (req: WalletWithdrawRequest, ownerNote: string) => Promise<void>;
}

async function copyText(value: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // fall through
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function WithdrawApprovalCard({
  request,
  onApprove,
  onReject,
}: WithdrawApprovalCardProps) {
  const [ownerNote, setOwnerNote] = useState('');
  const [busyAction, setBusyAction] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedAcc, setCopiedAcc] = useState(false);
  const [confirmApproveOpen, setConfirmApproveOpen] = useState(false);

  const isBusy = busyAction !== null;
  const isTransfer = request.method === 'transfer';

  const handleCopyAccount = async () => {
    const acc = request.bankInfo?.accountNumber?.trim();
    if (!acc) return;
    const ok = await copyText(acc);
    if (ok) {
      setCopiedAcc(true);
      window.setTimeout(() => setCopiedAcc(false), 2000);
    }
  };

  const handleConfirmApprove = async () => {
    setConfirmApproveOpen(false);
    setBusyAction('approve');
    setError(null);
    try {
      await onApprove(request, ownerNote.trim());
      setOwnerNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menyetujui pencairan saldo.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectClick = async () => {
    const cleanReason = ownerNote.trim();
    if (!cleanReason) {
      setError('Tuliskan alasan penolakan pada kolom catatan sebelum menekan Tolak.');
      return;
    }
    setBusyAction('reject');
    setError(null);
    try {
      await onReject(request, cleanReason);
      setOwnerNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal menolak pengajuan tarik saldo.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#FAFAFA] sm:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#0F766E] uppercase">
              <Wallet className="h-3 w-3" />
              Tarik Saldo
            </span>
            <span className="text-sm font-bold text-[#111827]">
              {request.cashierName}
            </span>
            <span className="font-mono text-sm font-bold text-[#0F766E] tabular-nums">
              {formatRupiah(request.amount)}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${
                isTransfer
                  ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-[#E5E7EB] bg-[#F9FAFB] text-[#374151]'
              }`}
            >
              {isTransfer ? (
                <Landmark className="h-3 w-3" />
              ) : (
                <Banknote className="h-3 w-3" />
              )}
              {isTransfer ? 'Transfer' : 'Tunai'}
            </span>
            <span className="text-[11px] text-[#6B7280]">
              {formatDateTime(request.requestedAt)}
            </span>
          </div>

          {isTransfer && request.bankInfo && (
            <div className="flex flex-col gap-2 rounded-xl border border-[#BFDBFE]/80 bg-[#EFF6FF]/60 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 text-xs text-[#1E3A8A]">
                <p className="font-bold">{request.bankInfo.bankName}</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#111827] tabular-nums">
                  {request.bankInfo.accountNumber}
                </p>
                {request.bankInfo.accountHolder && (
                  <p className="mt-0.5 text-[#374151]">
                    a.n. <strong className="font-semibold">{request.bankInfo.accountHolder}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyAccount()}
                className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#93C5FD] bg-white px-3 text-xs font-semibold text-[#1D4ED8] transition-all hover:bg-[#DBEAFE]/50 active:scale-[0.98]"
              >
                {copiedAcc ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#047857]" />
                    <span className="text-[#047857]">No. Rek Disalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Salin No. Rek</span>
                  </>
                )}
              </button>
            </div>
          )}

          {request.note && (
            <p className="text-xs text-[#4B5563]">
              Catatan kasir: <span className="font-medium text-[#111827]">{request.note}</span>
            </p>
          )}

          <input
            type="text"
            maxLength={400}
            value={ownerNote}
            onChange={(e) => {
              setOwnerNote(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Catatan Owner / bukti transfer singkat (wajib diisi jika menolak)..."
            className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
          />

          {error && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-row items-center gap-2 lg:flex-col lg:items-stretch lg:pl-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setConfirmApproveOpen(true)}
            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60 lg:flex-initial"
          >
            {busyAction === 'approve' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span>Setujui &amp; Cairkan</span>
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleRejectClick()}
            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3.5 text-xs font-semibold text-[#B91C1C] transition-all duration-150 hover:bg-[#FEF2F2] active:scale-[0.98] disabled:opacity-60 lg:flex-initial"
          >
            {busyAction === 'reject' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <XCircle className="h-3.5 w-3.5" />
            )}
            <span>Tolak</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmApproveOpen}
        title="Setujui & Cairkan Saldo?"
        description={
          isTransfer && request.bankInfo
            ? `Saldo ${request.cashierName} sebesar ${formatRupiah(request.amount)} akan dipotong untuk pencairan via Transfer ${request.bankInfo.bankName} ${request.bankInfo.accountNumber}${request.bankInfo.accountHolder ? ` (a.n. ${request.bankInfo.accountHolder})` : ''}. Pastikan dana sudah siap/ditransfer.`
            : `Saldo ${request.cashierName} sebesar ${formatRupiah(request.amount)} akan dipotong untuk pencairan Tunai (Cash).`
        }
        confirmLabel="Ya, Setujui & Cairkan"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmApprove()}
        onCancel={() => setConfirmApproveOpen(false)}
      />
    </div>
  );
}
