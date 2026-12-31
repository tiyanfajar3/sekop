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

  // Delete confirmation dialog state
  const [deleteTarget, setDeleteTarget] = useState<WalletNote | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isOwner = Boolean(
    userProfile && userProfile.isActive && userProfile.role === 'owner'
  );

  // Close modal on Escape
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
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section
      className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6"
      aria-label="Catatan Khusus Owner"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StickyNote className="h-5 w-5 text-[#0F766E]" />
            <h2 className="font-display text-lg font-bold text-[#111827]">
              Catatan Khusus Owner
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
              <Lock className="h-3 w-3" />
              Privat Owner
            </span>
            <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-bold text-[#374151] tabular-nums">
              {walletNotes.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Simpan pengingat arus uang, titipan, atau pengambilan kas. Tidak memotong saldo kecuali dicentang saat tambah.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Catatan</span>
        </button>
      </div>

      {/* Search & Wallet Filter */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari catatan, nama dompet, nominal, atau pembuat..."
            className="min-h-[40px] w-full rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] py-2 pr-3 pl-9 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          value={walletFilter}
          onChange={(e) => setWalletFilter(e.target.value)}
          aria-label="Filter dompet catatan"
          className="min-h-[40px] rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-medium text-[#374151] focus:border-[#0F766E] focus:bg-white focus:outline-none sm:w-[200px]"
        >
          <option value="all">Semua Dompet</option>
          <option value="none">Tanpa Dompet</option>
          {wallets.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      {/* Notes Grid / List */}
      {filteredNotes.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-8 text-center">
          <StickyNote className="mx-auto h-6 w-6 text-[#9CA3AF]" />
          <p className="mt-2 text-sm font-semibold text-[#374151]">
            {walletNotes.length === 0
              ? 'Belum ada catatan khusus owner'
              : 'Tidak ada catatan yang cocok dengan filter'}
          </p>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {walletNotes.length === 0
              ? 'Contoh: "uang diambil pakdicki 100.000" atau pengingat transfer bank.'
              : 'Ubah kata kunci pencarian atau pilih filter "Semua Dompet".'}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredNotes.map((item) => {
            const matchedWallet = item.walletId ? walletMap.get(item.walletId) : null;
            const displayWalletName = matchedWallet?.name || item.walletName;
            const wasEdited =
              item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt;

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5E7EB] bg-[#F9FAFB]/70 p-4 transition-colors hover:border-[#D1D5DB] hover:bg-white"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {displayWalletName ? (
                        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#374151]">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: matchedWallet?.color ?? '#0F766E' }}
                          />
                          <span>{displayWalletName}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#6B7280]">
                          <Wallet className="h-3 w-3" />
                          <span>Umum</span>
                        </span>
                      )}

                      {item.deductedFromWallet && (
                        <span className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                          Potong Saldo
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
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

                  <p className="mt-2.5 whitespace-pre-line break-words text-sm font-medium leading-relaxed text-[#111827]">
                    {item.note}
                  </p>

                  {item.amount !== null && item.amount > 0 && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-[#CCFBF1] bg-[#F0FDFA] px-2.5 py-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#0F766E]">
                        Nominal
                      </span>
                      <span className="font-mono text-xs font-bold text-[#115E59] tabular-nums">
                        {formatRupiah(item.amount)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#E5E7EB] pt-2.5 text-[11px] text-[#6B7280]">
                  <span className="font-semibold text-[#374151]">
                    {item.createdByName}
                  </span>
                  <span>·</span>
                  <span>{formatDateTime(item.createdAt)}</span>
                  {wasEdited && (
                    <span className="w-full text-[10px] text-[#9CA3AF]">
                      Diedit oleh {item.updatedByName} · {formatDateTime(item.updatedAt)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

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
