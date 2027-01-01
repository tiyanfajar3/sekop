import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  Lock,
  Loader2,
  Pencil,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { UserProfile, WalletItem, WalletNote } from '../types';
import {
  formatDateTime,
  formatPlainNumber,
  formatRupiah,
  parseCurrencyDigits,
} from '../utils/format';
import { WalletNotePayload } from '../lib/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';

function formatShortNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

interface WalletNotesSectionProps {
  wallets: WalletItem[];
  walletNotes: WalletNote[];
  userProfile: UserProfile | null;
  onCreateNote: (payload: WalletNotePayload) => Promise<void>;
  onUpdateNote: (existing: WalletNote, payload: WalletNotePayload) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export function WalletNotesSection({
  wallets,
  walletNotes,
  userProfile,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: WalletNotesSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [walletFilter, setWalletFilter] = useState<string>('all');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<WalletNote | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteWalletId, setNoteWalletId] = useState('');
  const [noteAmountRaw, setNoteAmountRaw] = useState('');
  const [deductFromWallet, setDeductFromWallet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Read detail modal state
  const [detailNote, setDetailNote] = useState<WalletNote | null>(null);

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<WalletNote | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  // Close add/edit modal on Escape
  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, saving]);

  // Close detail modal on Escape (when no other dialog is stacked on top)
  useEffect(() => {
    if (!detailNote || modalOpen || deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailNote(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailNote, modalOpen, deleteTarget]);

  const walletMap = useMemo(() => {
    const map = new Map<string, WalletItem>();
    for (const w of wallets) map.set(w.id, w);
    return map;
  }, [wallets]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digits = q.replace(/[^\d]/g, '');

    return walletNotes.filter((item) => {
      if (walletFilter === 'none' && item.walletId) return false;
      if (walletFilter !== 'all' && walletFilter !== 'none' && item.walletId !== walletFilter) {
        return false;
      }

      if (!q) return true;
      const liveWalletName = item.walletId ? walletMap.get(item.walletId)?.name : null;
      const haystack = [
        item.note,
        liveWalletName ?? item.walletName ?? '',
        item.createdByName,
        item.updatedByName,
        item.amount !== null ? String(item.amount) : '',
        item.amount !== null ? formatRupiah(item.amount) : '',
      ]
        .join(' ')
        .toLowerCase();

      if (haystack.includes(q)) return true;
      if (digits && item.amount !== null && String(item.amount).includes(digits)) {
        return true;
      }
      return false;
    });
  }, [walletNotes, searchQuery, walletFilter, walletMap]);

  // Strict UI isolation: never render for non-owner roles
  if (!isOwner) return null;

  const openAddModal = () => {
    setEditingNote(null);
    setNoteText('');
    setNoteWalletId('');
    setNoteAmountRaw('');
    setDeductFromWallet(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (note: WalletNote) => {
    setEditingNote(note);
    setNoteText(note.note);
    setNoteWalletId(note.walletId ?? '');
    setNoteAmountRaw(note.amount !== null ? String(note.amount) : '');
    setDeductFromWallet(false);
    setFormError(null);
    setModalOpen(true);
  };

  const parsedAmount = parseCurrencyDigits(noteAmountRaw);
  const canDeduct = Boolean(!editingNote && noteWalletId && parsedAmount > 0);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanNote = noteText.trim();
    if (!cleanNote) {
      setFormError('Isi catatan wajib diisi.');
      return;
    }

    const selectedWallet = noteWalletId ? walletMap.get(noteWalletId) ?? null : null;
    const payload: WalletNotePayload = {
      note: cleanNote,
      walletId: selectedWallet ? selectedWallet.id : noteWalletId || null,
      walletName: selectedWallet
        ? selectedWallet.name
        : editingNote?.walletName ?? null,
      amount: parsedAmount > 0 ? parsedAmount : null,
      deductFromWallet: canDeduct && deductFromWallet,
    };

    setSaving(true);
    setFormError(null);
    try {
      if (editingNote) {
        await onUpdateNote(editingNote, payload);
      } else {
        await onCreateNote(payload);
      }
      setModalOpen(false);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : 'Gagal menyimpan catatan khusus owner.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeletingId(deleteTarget.id);
    try {
      await onDeleteNote(deleteTarget.id);
      if (detailNote?.id === deleteTarget.id) {
        setDetailNote(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      className="mt-5 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5"
      aria-label="Catatan Khusus Owner"
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StickyNote className="h-4.5 w-4.5 shrink-0 text-[#0F766E]" />
          <h2 className="font-display text-base font-bold text-[#111827] sm:text-lg">
            Catatan Khusus Owner
          </h2>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
            <Lock className="h-2.5 w-2.5" />
            Privat
          </span>
          <span className="rounded-md bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-bold text-[#374151] tabular-nums">
            {walletNotes.length}
          </span>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Tambah Catatan</span>
        </button>
      </div>

      {/* Compact Single-Row Search & Wallet Filter */}
      <div className="mt-3 flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari catatan, dompet, atau nominal..."
            className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] py-1.5 pr-3 pl-8 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={walletFilter}
          onChange={(e) => setWalletFilter(e.target.value)}
          aria-label="Filter dompet catatan"
          className="min-h-[36px] w-full rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 text-xs font-medium text-[#374151] focus:border-[#0F766E] focus:bg-white focus:outline-none sm:w-[170px] sm:shrink-0"
        >
          <option value="all">Semua Dompet</option>
          <option value="none">Umum / Tanpa Dompet</option>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      {/* Compact Notes List */}
      {filteredNotes.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-5 text-center">
          <p className="text-xs font-semibold text-[#374151]">
            {walletNotes.length === 0
              ? 'Belum ada catatan khusus owner'
              : 'Tidak ada catatan yang cocok dengan filter'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">
            {walletNotes.length === 0
              ? 'Contoh: "uang diambil pakdicki 100.000" atau pengingat selisih kas.'
              : 'Ubah kata kunci pencarian atau pilih "Semua Dompet".'}
          </p>
        </div>
      ) : (
        <div className="pos-scroll mt-3 max-h-[320px] divide-y divide-[#F3F4F6] overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
          {filteredNotes.map((item) => {
            const matchedWallet = item.walletId ? walletMap.get(item.walletId) : null;
            const displayWalletName = matchedWallet?.name || item.walletName;
            const singleLineSummary = item.note.replace(/\s+/g, ' ').trim();
            const wasEdited =
              item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt;

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setDetailNote(item)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDetailNote(item);
                  }
                }}
                className="group flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-[#F9FAFB] focus-visible:bg-[#F0FDFA] focus-visible:outline-none sm:gap-3 sm:px-3.5"
                title="Klik untuk melihat detail lengkap catatan"
              >
                {/* Badge Dompet / Sumber */}
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10px] font-semibold text-[#374151] sm:px-2 sm:text-[11px]">
                  {displayWalletName ? (
                    <>
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: matchedWallet?.color ?? '#0F766E' }}
                      />
                      <span className="max-w-[74px] truncate sm:max-w-[96px]">
                        {displayWalletName}
                      </span>
                    </>
                  ) : (
                    <>
                      <Wallet className="h-2.5 w-2.5 shrink-0 text-[#6B7280]" />
                      <span>Umum</span>
                    </>
                  )}
                </span>

                {/* Ringkasan 1 Baris + Meta di HP */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="line-clamp-1 min-w-0 flex-1 text-xs font-medium text-[#111827] sm:text-[13px]">
                      {singleLineSummary}
                    </p>
                    {item.deductedFromWallet && (
                      <span className="hidden shrink-0 rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309] ring-1 ring-[#FDE68A] sm:inline-flex">
                        Potong
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#6B7280] sm:hidden">
                    {item.amount !== null && item.amount > 0 && (
                      <span className="rounded bg-[#F0FDFA] px-1.5 py-0.5 font-mono font-bold text-[#0F766E] tabular-nums">
                        {formatRupiah(item.amount)}
                      </span>
                    )}
                    <span className="truncate">
                      {item.createdByName} · {formatShortNoteDate(item.createdAt)}
                      {wasEdited ? ' (diedit)' : ''}
                    </span>
                  </div>
                </div>

                {/* Chip Nominal (Desktop) */}
                {item.amount !== null && item.amount > 0 && (
                  <span className="hidden shrink-0 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 font-mono text-[11px] font-bold text-[#115E59] tabular-nums sm:inline-flex">
                    {formatRupiah(item.amount)}
                  </span>
                )}

                {/* Meta Pembuat / Tanggal Singkat (Desktop) */}
                <span className="hidden shrink-0 text-[11px] text-[#6B7280] tabular-nums md:inline-flex">
                  {item.createdByName} · {formatShortNoteDate(item.createdAt)}
                  {wasEdited ? '*' : ''}
                </span>

                {/* Aksi Cepat Edit + Hapus */}
                <div
                  className="flex shrink-0 items-center gap-0.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#E5E7EB]/70 hover:text-[#111827]"
                    aria-label="Edit catatan owner"
                    title="Edit catatan"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    disabled={deletingId === item.id}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-50"
                    aria-label="Hapus catatan owner"
                    title="Hapus catatan"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Catatan Modal (Read Full Content + Quick Edit/Delete) */}
      {detailNote && (() => {
        const matchedWallet = detailNote.walletId ? walletMap.get(detailNote.walletId) : null;
        const displayWalletName = matchedWallet?.name || detailNote.walletName;
        const wasEdited =
          detailNote.updatedAt &&
          detailNote.createdAt &&
          detailNote.updatedAt !== detailNote.createdAt;

        return (
          <ModalPortal>
            <div
              className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
              role="dialog"
              aria-modal="true"
              aria-labelledby="wallet-note-detail-title"
              onClick={() => setDetailNote(null)}
            >
              <div
                className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3
                        id="wallet-note-detail-title"
                        className="font-display text-base font-bold text-[#111827] sm:text-lg"
                      >
                        Detail Catatan Owner
                      </h3>
                      {displayWalletName ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-semibold text-[#374151]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: matchedWallet?.color ?? '#0F766E' }}
                          />
                          <span>{displayWalletName}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                          <Wallet className="h-3 w-3" />
                          <span>Umum</span>
                        </span>
                      )}
                      {detailNote.deductedFromWallet && (
                        <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          Potong Saldo
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailNote(null)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    aria-label="Tutup detail catatan"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                  {detailNote.amount !== null && detailNote.amount > 0 && (
                    <div className="flex items-center justify-between rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-3.5 py-2.5">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-[#0F766E]">
                        Nominal Referensi
                      </span>
                      <span className="font-mono text-base font-bold text-[#115E59] tabular-nums">
                        {formatRupiah(detailNote.amount)}
                      </span>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                    <p className="whitespace-pre-line break-words text-sm leading-relaxed text-[#111827]">
                      {detailNote.note}
                    </p>
                  </div>

                  {detailNote.deductedFromWallet && (
                    <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                      Catatan ini memotong saldo dompet melalui mutasi pengeluaran saat pertama kali dibuat.
                    </div>
                  )}

                  <div className="space-y-1 rounded-xl border border-[#F3F4F6] bg-white px-3.5 py-2.5 text-[11px] text-[#6B7280]">
                    <p>
                      Dibuat oleh{' '}
                      <span className="font-semibold text-[#374151]">
                        {detailNote.createdByName}
                      </span>{' '}
                      · {formatDateTime(detailNote.createdAt)}
                    </p>
                    {wasEdited && (
                      <p>
                        Terakhir diedit oleh{' '}
                        <span className="font-semibold text-[#374151]">
                          {detailNote.updatedByName}
                        </span>{' '}
                        · {formatDateTime(detailNote.updatedAt)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="flex shrink-0 items-center justify-between gap-2 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
                  <button
                    type="button"
                    disabled={deletingId === detailNote.id}
                    onClick={() => setDeleteTarget(detailNote)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailNote(null)}
                      className="min-h-[40px] rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailNote;
                        setDetailNote(null);
                        openEditModal(target);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit Catatan</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </ModalPortal>
        );
      })()}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <ModalPortal>
        <div
          className="animate-sekop-backdrop no-print fixed inset-0 z-[999] flex items-end sm:items-center justify-center bg-black/50 p-2 sm:p-4 backdrop-blur-[2px] print:hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-note-modal-title"
          onClick={() => {
            if (!saving) setModalOpen(false);
          }}
        >
          <div
            className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
              <div>
                <h3
                  id="wallet-note-modal-title"
                  className="font-display text-lg font-bold text-[#111827]"
                >
                  {editingNote ? 'Edit Catatan Owner' : 'Tambah Catatan Owner'}
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Hanya terlihat oleh akun Owner dan tercatat di Audit Log.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label="Tutup modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="flex min-h-0 flex-1 flex-col">
              <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label
                    htmlFor="wallet-note-text"
                    className="text-xs font-semibold text-[#374151]"
                  >
                    Isi Catatan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                    {noteText.length}/500
                  </span>
                </div>
                <textarea
                  id="wallet-note-text"
                  rows={3}
                  maxLength={500}
                  value={noteText}
                  onChange={(e) => {
                    setNoteText(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder='Contoh: uang diambil pakdicki 100.000'
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="wallet-note-wallet"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
                  Dompet Terkait (Opsional)
                </label>
                <select
                  id="wallet-note-wallet"
                  value={noteWalletId}
                  onChange={(e) => {
                    setNoteWalletId(e.target.value);
                    if (!e.target.value) setDeductFromWallet(false);
                  }}
                  className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-sm text-[#111827] focus:border-[#0F766E] focus:outline-none"
                >
                  <option value="">Tanpa dompet tertentu</option>
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                  {editingNote?.walletId && !walletMap.has(editingNote.walletId) && (
                    <option value={editingNote.walletId}>
                      {editingNote.walletName || 'Dompet lama'} (terhapus)
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="wallet-note-amount"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
                  Nominal Referensi (Opsional)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-sm font-semibold text-[#6B7280]">
                    Rp
                  </span>
                  <input
                    id="wallet-note-amount"
                    type="text"
                    inputMode="numeric"
                    value={noteAmountRaw ? formatPlainNumber(parsedAmount) : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/[^\d]/g, '');
                      setNoteAmountRaw(digits);
                      if (!digits || parseCurrencyDigits(digits) <= 0) {
                        setDeductFromWallet(false);
                      }
                    }}
                    placeholder="0"
                    className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-3.5 pl-11 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  Defaultnya hanya catatan referensi (tidak otomatis memotong saldo dompet).
                </p>
              </div>

              {!editingNote && (
                <label
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                    canDeduct
                      ? 'cursor-pointer border-[#CCFBF1] bg-[#F0FDFA]/60 text-[#115E59]'
                      : 'cursor-not-allowed border-[#E5E7EB] bg-[#F9FAFB] text-[#9CA3AF]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={canDeduct && deductFromWallet}
                    disabled={!canDeduct}
                    onChange={(e) => setDeductFromWallet(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] accent-[#0F766E]"
                  />
                  <span>
                    <strong className="block font-semibold">
                      Catat sebagai pengeluaran & potong saldo dompet
                    </strong>
                    <span className="mt-0.5 block text-[11px] opacity-90">
                      {canDeduct
                        ? `Otomatis membuat mutasi keluar Rp ${formatPlainNumber(parsedAmount)} pada dompet ${walletMap.get(noteWalletId)?.name ?? ''}.`
                        : 'Pilih dompet terkait & isi nominal lebih dari Rp 0 untuk mengaktifkan opsi ini.'}
                    </span>
                  </span>
                </label>
              )}

              {editingNote?.deductedFromWallet && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[11px] text-[#92400E]">
                  Catatan ini sebelumnya sudah memotong saldo melalui mutasi pengeluaran. Mengedit teks/nominal di sini tidak mengubah mutasi yang sudah tercatat.
                </div>
              )}

              {formError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-medium text-[#B91C1C]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#E5E7EB] bg-white px-4 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingNote ? 'Simpan Perubahan' : 'Simpan Catatan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Catatan Khusus Owner?"
        description={
          deleteTarget?.deductedFromWallet
            ? 'Catatan akan dihapus permanen. Mutasi pengeluaran yang sebelumnya tercatat pada dompet tidak ikut terhapus.'
            : 'Catatan ini akan dihapus permanen dari Firestore dan dicatat ke Audit Log.'
        }
        confirmLabel={deletingId ? 'Menghapus...' : 'Ya, Hapus'}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  );
}
