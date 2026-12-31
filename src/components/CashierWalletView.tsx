import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Wallet,
  ArrowDownLeft,
  ArrowUpRight,
  Lock,
  ReceiptText,
  Banknote,
  Landmark,
  AlertCircle,
  Clock,
  CheckCircle2,
  XCircle,
  X,
  Loader2,
  ArrowRight,
  Send,
} from 'lucide-react';
import {
  CashierWallet,
  CashierWalletMutation,
  UserProfile,
  WalletWithdrawRequest,
  WithdrawMethod,
} from '../types';
import {
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  parseCurrencyDigits,
} from '../utils/format';
import { CreateWithdrawRequestPayload } from '../lib/firestoreService';

type MutationFilter = 'all' | 'in' | 'out';

interface CashierWalletViewProps {
  userProfile: UserProfile;
  wallet: CashierWallet | null;
  mutations: CashierWalletMutation[];
  withdrawRequests: WalletWithdrawRequest[];
  onSubmitWithdrawRequest: (payload: CreateWithdrawRequestPayload) => Promise<void>;
  onOpenBankSettings: () => void;
}

export function CashierWalletView({
  userProfile,
  wallet,
  mutations,
  withdrawRequests,
  onSubmitWithdrawRequest,
  onOpenBankSettings,
}: CashierWalletViewProps) {
  const [filter, setFilter] = useState<MutationFilter>('all');

  // Withdraw request modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [amountRaw, setAmountRaw] = useState('');
  const [method, setMethod] = useState<WithdrawMethod>('cash');
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Defense-in-depth: strictly restrict displayed records to logged-in cashier UID
  const ownMutations = useMemo(
    () =>
      mutations
        .filter((m) => m.cashierUid === userProfile.uid)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [mutations, userProfile.uid]
  );

  const ownRequests = useMemo(
    () =>
      withdrawRequests
        .filter((r) => r.cashierUid === userProfile.uid)
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [withdrawRequests, userProfile.uid]
  );

  const pendingCount = useMemo(
    () => ownRequests.filter((r) => r.status === 'pending').length,
    [ownRequests]
  );

  const balance =
    wallet && wallet.cashierUid === userProfile.uid ? wallet.balance : 0;
  const totalEarned =
    wallet && wallet.cashierUid === userProfile.uid ? wallet.totalEarned : 0;
  const totalWithdrawn =
    wallet && wallet.cashierUid === userProfile.uid ? wallet.totalWithdrawn : 0;

  const bankInfo = userProfile.bankInfo ?? null;
  const isBankComplete = Boolean(
    bankInfo && bankInfo.bankName?.trim() && bankInfo.accountNumber?.trim()
  );

  const filteredMutations = useMemo(() => {
    if (filter === 'all') return ownMutations;
    return ownMutations.filter((m) => m.type === filter);
  }, [ownMutations, filter]);

  const counts = useMemo(() => {
    let inCount = 0;
    let outCount = 0;
    for (const m of ownMutations) {
      if (m.type === 'in') inCount += 1;
      else outCount += 1;
    }
    return { all: ownMutations.length, in: inCount, out: outCount };
  }, [ownMutations]);

  useEffect(() => {
    if (!modalOpen || submitting) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, submitting]);

  const openModal = () => {
    setAmountRaw('');
    setMethod('cash');
    setNote('');
    setFormError(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setModalOpen(false);
    setFormError(null);
  };

  const parsedAmount = parseCurrencyDigits(amountRaw);
  const exceedsBalance = parsedAmount > 0 && parsedAmount > balance;
  const transferBlocked = method === 'transfer' && !isBankComplete;
  const cannotSubmit =
    submitting || transferBlocked || exceedsBalance || parsedAmount <= 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const amount = parseCurrencyDigits(amountRaw);
    if (amount <= 0) {
      setFormError('Masukkan nominal pengajuan lebih dari Rp 0.');
      return;
    }
    if (amount > balance) {
      setFormError(
        `Nominal pengajuan melebihi saldo tersedia (${formatRupiah(balance)}).`
      );
      return;
    }
    if (method === 'transfer' && !isBankComplete) {
      setFormError(
        'Untuk pencairan via Transfer, silakan lengkapi Nama Bank & Nomor Rekening terlebih dahulu di menu Pengaturan.'
      );
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmitWithdrawRequest({
        amount,
        method,
        note: note.trim(),
      });
      setModalOpen(false);
      setAmountRaw('');
      setNote('');
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal mengirim pengajuan tarik saldo.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6 pb-28 sm:px-6 lg:pb-10">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
            Dompet Saya
          </h1>
          <p className="mt-1 text-sm text-[#4B5563]">
            Ringkasan saldo bayaran harian, riwayat mutasi, dan pengajuan pencairan untuk akun{' '}
            <span className="font-semibold text-[#111827]">{userProfile.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-medium text-[#4B5563]">
            <Lock className="h-3.5 w-3.5 text-[#0F766E]" />
            <span>Saldo dikelola Owner</span>
          </div>
          <button
            type="button"
            onClick={openModal}
            disabled={balance <= 0}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            title={
              balance <= 0
                ? 'Saldo tersedia masih Rp 0'
                : 'Ajukan pencairan saldo ke Owner'
            }
          >
            <Send className="h-4 w-4" />
            <span>Ajukan Ambil Saldo</span>
          </button>
        </div>
      </div>

      {/* 3 Summary Cards */}
      <section className="mt-6 grid gap-4 sm:grid-cols-3" aria-label="Ringkasan dompet pribadi">
        <div className="flex flex-col justify-between rounded-2xl border border-[#111827] bg-[#111827] p-5 text-white shadow-sm transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wider text-[#9CA3AF] uppercase">
              Saldo Tersedia
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-[#5EEAD4]">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-white tabular-nums sm:text-[26px]">
            {formatRupiah(balance)}
          </p>
          <p className="mt-2 text-xs text-[#9CA3AF]">
            {wallet?.updatedAt
              ? `Diperbarui ${formatDateTime(wallet.updatedAt)}`
              : 'Belum ada transaksi masuk'}
          </p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
              Total Pendapatan
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#047857]">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-[#047857] tabular-nums sm:text-[26px]">
            {formatRupiah(totalEarned)}
          </p>
          <p className="mt-2 text-xs text-[#6B7280]">{counts.in} catatan uang masuk</p>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-5 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wider text-[#6B7280] uppercase">
              Total Sudah Diambil
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#B45309]">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-[#111827] tabular-nums sm:text-[26px]">
            {formatRupiah(totalWithdrawn)}
          </p>
          <p className="mt-2 text-xs text-[#6B7280]">
            {counts.out} catatan pengambilan uang
          </p>
        </div>
      </section>

      {/* Bank Account Status Quick Bar */}
      <section className="mt-4 flex flex-col gap-2.5 rounded-2xl border border-[#E5E7EB] bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isBankComplete
                ? 'bg-[#F0FDFA] text-[#0F766E]'
                : 'bg-[#FFFBEB] text-[#B45309]'
            }`}
          >
            <Landmark className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#111827]">
              Rekening Pencairan Transfer
            </p>
            {isBankComplete && bankInfo ? (
              <p className="truncate text-xs text-[#4B5563]">
                <span className="font-semibold text-[#111827]">{bankInfo.bankName}</span> ·{' '}
                <span className="font-mono tabular-nums">{bankInfo.accountNumber}</span>
                {bankInfo.accountHolder ? ` · a.n. ${bankInfo.accountHolder}` : ''}
              </p>
            ) : (
              <p className="text-xs text-[#B45309]">
                Belum lengkap. Lengkapi di Pengaturan jika ingin mencairkan via Transfer.
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenBankSettings}
          className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6]"
        >
          <span>{isBankComplete ? 'Ubah Rekening' : 'Atur Rekening'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Pengajuan Tarik Saldo Saya */}
      {ownRequests.length > 0 && (
        <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="font-display text-base font-bold text-[#111827] sm:text-lg">
                Pengajuan Tarik Saldo Saya
              </h2>
              <p className="text-xs text-[#6B7280]">
                Status persetujuan pencairan yang Anda kirimkan ke Owner.
              </p>
            </div>
            {pendingCount > 0 && (
              <span className="animate-sekop-pulse inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E] tabular-nums">
                <Clock className="h-3 w-3" />
                {pendingCount} Menunggu
              </span>
            )}
          </div>

          <ul className="divide-y divide-[#F3F4F6]">
            {ownRequests.slice(0, 12).map((req) => {
              const statusMeta =
                req.status === 'approved'
                  ? {
                      label: 'Disetujui & Cair',
                      cls: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
                      icon: <CheckCircle2 className="h-3 w-3" />,
                    }
                  : req.status === 'rejected'
                    ? {
                        label: 'Ditolak',
                        cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
                        icon: <XCircle className="h-3 w-3" />,
                      }
                    : {
                        label: 'Menunggu Owner',
                        cls: 'border-[#FCD34D] bg-[#FFFBEB] text-[#92400E]',
                        icon: <Clock className="h-3 w-3" />,
                      };
              return (
                <li
                  key={req.id}
                  className="flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${statusMeta.cls}`}
                      >
                        {statusMeta.icon}
                        {statusMeta.label}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[10px] font-semibold text-[#374151]">
                        {req.method === 'transfer' ? (
                          <Landmark className="h-3 w-3" />
                        ) : (
                          <Banknote className="h-3 w-3" />
                        )}
                        {req.method === 'transfer' ? 'Transfer' : 'Tunai (Cash)'}
                      </span>
                      <span className="text-[11px] text-[#6B7280]">
                        {formatDateTime(req.requestedAt)}
                      </span>
                    </div>
                    {req.method === 'transfer' && req.bankInfo && (
                      <p className="text-xs text-[#374151]">
                        Tujuan: <strong className="text-[#111827]">{req.bankInfo.bankName}</strong>{' '}
                        <span className="font-mono tabular-nums">{req.bankInfo.accountNumber}</span>
                        {req.bankInfo.accountHolder ? ` (a.n. ${req.bankInfo.accountHolder})` : ''}
                      </p>
                    )}
                    {req.note && (
                      <p className="text-xs text-[#4B5563]">Catatan Anda: {req.note}</p>
                    )}
                    {req.ownerNote && (
                      <p
                        className={`text-xs font-medium ${
                          req.status === 'rejected' ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                        }`}
                      >
                        {req.status === 'rejected' ? 'Alasan penolakan: ' : 'Catatan Owner: '}
                        {req.ownerNote}
                      </p>
                    )}
                  </div>
                  <p className="shrink-0 font-mono text-base font-bold text-[#111827] tabular-nums">
                    {formatRupiah(req.amount)}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Riwayat Mutasi Dompet */}
      <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#111827]">
              Riwayat Mutasi Dompet
            </h2>
            <p className="mt-0.5 text-xs text-[#6B7280]">
              Hanya menampilkan catatan keluar-masuk milik akun Anda sendiri.
            </p>
          </div>

          <div
            className="inline-flex w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-1 sm:w-auto"
            role="tablist"
            aria-label="Filter riwayat mutasi dompet"
          >
            {(
              [
                { id: 'all', label: 'Semua', count: counts.all },
                { id: 'in', label: 'Uang Masuk', count: counts.in },
                { id: 'out', label: 'Ambil Uang', count: counts.out },
              ] as { id: MutationFilter; label: string; count: number }[]
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-all duration-150 sm:flex-initial ${
                    active
                      ? 'bg-[#0F766E] text-white shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredMutations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F4F6] text-[#9CA3AF]">
              <ReceiptText className="h-6 w-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#111827]">
              {ownMutations.length === 0
                ? 'Belum ada riwayat mutasi dompet'
                : filter === 'in'
                  ? 'Belum ada catatan uang masuk'
                  : 'Belum ada catatan ambil uang'}
            </p>
            <p className="mt-1 max-w-xs text-xs text-[#6B7280]">
              {ownMutations.length === 0
                ? 'Saat Owner mengisi bayaran harian atau menyetujui pencairan saldo, riwayatnya otomatis muncul di sini.'
                : 'Pilih filter "Semua" untuk melihat catatan lainnya.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#F3F4F6]">
            {filteredMutations.map((mut) => {
              const isIn = mut.type === 'in';
              return (
                <li
                  key={mut.id}
                  className="flex items-start justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#F9FAFB] sm:items-center sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:mt-0 ${
                        isIn
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {isIn ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${
                            isIn
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {isIn ? 'Uang Masuk' : 'Ambil Uang'}
                        </span>
                        <span className="text-[11px] text-[#6B7280]">
                          {formatDateTime(mut.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 break-words text-sm font-medium text-[#111827]">
                        {mut.note || (isIn ? 'Bayaran harian / bonus' : 'Pengambilan uang')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6B7280]">
                        Dicatat oleh:{' '}
                        <span className="font-medium text-[#4B5563]">{mut.createdBy}</span>
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p
                      className={`font-mono text-sm font-bold tabular-nums sm:text-base ${
                        isIn ? 'text-[#047857]' : 'text-[#B45309]'
                      }`}
                    >
                      {isIn ? '+' : '-'}
                      {formatRupiah(mut.amount)}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Modal Ajukan Ambil Saldo */}
      {modalOpen && (
        <ModalPortal>
        <div
          className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-request-modal-title"
          onClick={closeModal}
        >
          <div
            className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h3
                  id="withdraw-request-modal-title"
                  className="font-display text-base font-bold text-[#111827]"
                >
                  Ajukan Ambil Saldo
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Saldo akan dipotong setelah disetujui Owner.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
              <div className="pos-scroll min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                {/* Balance preview */}
                <div className="flex items-center justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[#4B5563]">Saldo Tersedia</span>
                  <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                    {formatRupiah(balance)}
                  </span>
                </div>

                {/* Nominal */}
                <div>
                  <label
                    htmlFor="wr-amount-input"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Nominal Pengajuan (Rp)
                  </label>
                  <input
                    id="wr-amount-input"
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    value={amountRaw ? formatPlainNumber(parseCurrencyDigits(amountRaw)) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setAmountRaw(digits);
                      setFormError(null);
                    }}
                    placeholder="Contoh: 50.000"
                    className={`min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-base font-bold text-[#111827] focus:outline-none ${
                      exceedsBalance
                        ? 'border-[#DC2626] bg-[#FEF2F2]/40 focus:border-[#DC2626]'
                        : 'border-[#D1D5DB] bg-white focus:border-[#0F766E]'
                    }`}
                  />
                  {balance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAmountRaw(String(balance));
                        setFormError(null);
                      }}
                      className="mt-2 rounded-lg border border-[#0F766E]/30 bg-[#F0FDFA] px-2.5 py-1 text-[11px] font-semibold text-[#0F766E] hover:bg-[#CCFBF1]/60"
                    >
                      Tarik Semua ({formatRupiah(balance)})
                    </button>
                  )}
                  {exceedsBalance && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#B91C1C]">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>Melebihi saldo tersedia ({formatRupiah(balance)}).</span>
                    </p>
                  )}
                </div>

                {/* Metode Pencairan */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                    Metode Pencairan
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMethod('cash');
                        setFormError(null);
                      }}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all ${
                        method === 'cash'
                          ? 'border-[#0F766E] bg-[#F0FDFA] ring-1 ring-[#0F766E]'
                          : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                      }`}
                    >
                      <Banknote
                        className={`h-4 w-4 ${
                          method === 'cash' ? 'text-[#0F766E]' : 'text-[#6B7280]'
                        }`}
                      />
                      <span className="text-xs font-bold text-[#111827]">Tunai (Cash)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setMethod('transfer');
                        setFormError(null);
                      }}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left transition-all ${
                        method === 'transfer'
                          ? 'border-[#0F766E] bg-[#F0FDFA] ring-1 ring-[#0F766E]'
                          : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                      }`}
                    >
                      <Landmark
                        className={`h-4 w-4 ${
                          method === 'transfer' ? 'text-[#0F766E]' : 'text-[#6B7280]'
                        }`}
                      />
                      <span className="text-xs font-bold text-[#111827]">
                        Transfer Bank / E-Wallet
                      </span>
                    </button>
                  </div>
                </div>

                {/* Bank Info Preview / Mandatory Transfer Validation */}
                {method === 'transfer' &&
                  (isBankComplete && bankInfo ? (
                    <div className="rounded-xl border border-[#CCFBF1] bg-[#F0FDFA]/70 p-3.5 text-xs">
                      <p className="font-bold text-[#0F766E]">Rekening Tujuan (Read-Only)</p>
                      <div className="mt-1.5 space-y-0.5 text-[#111827]">
                        <p>
                          Bank / E-Wallet:{' '}
                          <strong className="font-semibold">{bankInfo.bankName}</strong>
                        </p>
                        <p>
                          No. Rekening:{' '}
                          <strong className="font-mono tabular-nums">
                            {bankInfo.accountNumber}
                          </strong>
                        </p>
                        {bankInfo.accountHolder && (
                          <p>
                            Atas Nama:{' '}
                            <strong className="font-semibold">{bankInfo.accountHolder}</strong>
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
                      <div className="flex items-start gap-2">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                        <p className="leading-relaxed">
                          Untuk pencairan via Transfer, silakan lengkapi Nama Bank &amp; Nomor
                          Rekening terlebih dahulu di menu Pengaturan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setModalOpen(false);
                          onOpenBankSettings();
                        }}
                        className="inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#D97706] bg-white px-3 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FEF3C7]"
                      >
                        <span>Buka Pengaturan Rekening</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                {/* Catatan */}
                <div>
                  <label
                    htmlFor="wr-note-input"
                    className="mb-1.5 block text-xs font-semibold text-[#374151]"
                  >
                    Catatan (opsional)
                  </label>
                  <textarea
                    id="wr-note-input"
                    rows={2}
                    maxLength={400}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Contoh: Untuk keperluan bulanan / transfer malam ini"
                    className="w-full resize-none rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                {formError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:py-3.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={cannotSubmit}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>Kirim Pengajuan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
