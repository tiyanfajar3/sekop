import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  AlertCircle,
  Check,
  Loader2,
  Lock,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { OwnerNote, OwnerNoteStatus, UserProfile } from '../types';
import { formatDateTime } from '../utils/format';
import { OwnerNotePayload } from '../lib/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';

interface OwnerNotesSectionProps {
  ownerNotes: OwnerNote[];
  userProfile: UserProfile | null;
  onCreateNote: (payload: OwnerNotePayload) => Promise<void>;
  onUpdateNote: (existing: OwnerNote, payload: OwnerNotePayload) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

type StatusFilter = 'all' | 'open' | 'done';

export function OwnerNotesSection({
  ownerNotes,
  userProfile,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: OwnerNotesSectionProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<OwnerNote | null>(null);
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<OwnerNoteStatus>('open');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Toggle status busy tracker
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<OwnerNote | null>(null);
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

  const counts = useMemo(() => {
    let openCount = 0;
    let doneCount = 0;
    for (const item of ownerNotes) {
      if (item.status === 'done') doneCount += 1;
      else openCount += 1;
    }
    return { total: ownerNotes.length, openCount, doneCount };
  }, [ownerNotes]);

  const filteredNotes = useMemo(() => {
    return ownerNotes.filter((item) => {
      if (statusFilter === 'open') return item.status !== 'done';
      if (statusFilter === 'done') return item.status === 'done';
      return true;
    });
  }, [ownerNotes, statusFilter]);

  // Strict UI isolation: never render for non-owner roles
  if (!isOwner) return null;

  const openAddModal = () => {
    setEditingNote(null);
    setContent('');
    setStatus('open');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (note: OwnerNote) => {
    setEditingNote(note);
    setContent(note.content);
    setStatus(note.status === 'done' ? 'done' : 'open');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanContent = content.trim();
    if (!cleanContent) {
      setFormError('Isi catatan wajib diisi.');
      return;
    }

    const payload: OwnerNotePayload = {
      content: cleanContent,
      status,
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

  const handleToggleDone = async (note: OwnerNote) => {
    if (togglingId === note.id) return;
    const nextStatus: OwnerNoteStatus = note.status === 'done' ? 'open' : 'done';
    setTogglingId(note.id);
    try {
      await onUpdateNote(note, {
        content: note.content,
        status: nextStatus,
      });
    } finally {
      setTogglingId(null);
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
      className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs sm:p-6"
      aria-label="Catatan Khusus Owner"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <StickyNote className="h-5 w-5 text-[#0F766E]" />
            <h2 className="font-display text-lg font-bold tracking-tight text-[#111827]">
              Catatan Khusus Owner
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
              <Lock className="h-3 w-3" />
              Privat Owner
            </span>
            <span className="rounded-md bg-[#F3F4F6] px-2 py-0.5 text-[11px] font-bold text-[#374151] tabular-nums">
              {counts.openCount} aktif · {counts.total} total
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            Pengingat pribadi operasional (belanja alat, stok kurang, atau tugas penting). Tersembunyi dari akun kasir dan terpisah dari catatan dompet.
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

      {/* Status Filter Tabs */}
      {ownerNotes.length > 0 && (
        <div
          className="mt-4 inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
          role="tablist"
          aria-label="Filter status catatan owner"
        >
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'all'}
            onClick={() => setStatusFilter('all')}
            className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              statusFilter === 'all'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Semua ({counts.total})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'open'}
            onClick={() => setStatusFilter('open')}
            className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              statusFilter === 'open'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Belum Beres ({counts.openCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'done'}
            onClick={() => setStatusFilter('done')}
            className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              statusFilter === 'done'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Selesai ({counts.doneCount})
          </button>
        </div>
      )}

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-8 text-center">
          <StickyNote className="mx-auto h-6 w-6 text-[#9CA3AF]" />
          <p className="mt-2 text-sm font-semibold text-[#374151]">
            {ownerNotes.length === 0
              ? 'Belum ada catatan khusus owner'
              : statusFilter === 'open'
                ? 'Semua catatan sudah beres'
                : 'Belum ada catatan yang ditandai selesai'}
          </p>
          <p className="mt-0.5 text-xs text-[#6B7280]">
            {ownerNotes.length === 0
              ? 'Contoh: "Kekurangan sekop saat ini: capitan goreng, gelas cup 16oz, dll."'
              : 'Ganti filter status di atas untuk melihat catatan lainnya.'}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filteredNotes.map((item) => {
            const isDone = item.status === 'done';
            const isToggling = togglingId === item.id;
            const wasEdited =
              item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt;

            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isDone
                    ? 'border-[#E5E7EB] bg-[#F9FAFB]/80 opacity-80'
                    : 'border-[#E5E7EB] bg-[#F9FAFB]/40 hover:border-[#D1D5DB] hover:bg-white'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isToggling}
                        onClick={() => void handleToggleDone(item)}
                        aria-label={isDone ? 'Tandai belum beres' : 'Tandai selesai'}
                        title={isDone ? 'Tandai belum beres' : 'Tandai selesai / sudah dibeli'}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-60 ${
                          isDone
                            ? 'border-[#0F766E] bg-[#0F766E] text-white hover:bg-[#115E59]'
                            : 'border-[#D1D5DB] bg-white text-transparent hover:border-[#0F766E]'
                        }`}
                      >
                        {isToggling ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isDone
                            ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                            : 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                        }`}
                      >
                        {isDone ? 'Selesai' : 'Belum Beres'}
                      </span>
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

                  <p
                    className={`mt-2.5 whitespace-pre-line break-words text-sm leading-relaxed ${
                      isDone
                        ? 'text-[#6B7280] line-through'
                        : 'font-medium text-[#111827]'
                    }`}
                  >
                    {item.content}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-[#E5E7EB] pt-2.5 text-[11px] text-[#6B7280]">
                  <span className="font-semibold text-[#374151]">
                    {item.createdByName}
                  </span>
                  <span>·</span>
                  <span>{formatDateTime(item.createdAt)}</span>
                  {wasEdited && (
                    <span className="w-full text-[10px] text-[#9CA3AF]">
                      Diperbarui oleh {item.updatedByName} · {formatDateTime(item.updatedAt)}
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
          aria-labelledby="owner-note-modal-title"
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
                  id="owner-note-modal-title"
                  className="font-display text-lg font-bold text-[#111827]"
                >
                  {editingNote ? 'Edit Catatan Owner' : 'Tambah Catatan Owner'}
                </h3>
                <p className="mt-0.5 text-xs text-[#6B7280]">
                  Hanya tampil di Dashboard Owner dan tercatat di Audit Log.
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
                    htmlFor="owner-note-content"
                    className="text-xs font-semibold text-[#374151]"
                  >
                    Isi Catatan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <span className="text-[11px] text-[#9CA3AF] tabular-nums">
                    {content.length}/1000
                  </span>
                </div>
                <textarea
                  id="owner-note-content"
                  rows={4}
                  maxLength={1000}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Contoh: Kekurangan sekop saat ini: capitan goreng, gelas cup 16oz, dll."
                  className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none"
                  autoFocus
                  required
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                  Status Catatan
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('open')}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      status === 'open'
                        ? 'border-[#F59E0B] bg-[#FFFBEB] text-[#92400E]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    Belum Beres
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('done')}
                    className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition-colors ${
                      status === 'done'
                        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    Selesai / Beres
                  </button>
                </div>
              </div>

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
        description="Catatan ini akan dihapus permanen dari Firestore dan dicatat ke Audit Log."
        confirmLabel={deletingId ? 'Menghapus...' : 'Ya, Hapus'}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </section>
  );
}
