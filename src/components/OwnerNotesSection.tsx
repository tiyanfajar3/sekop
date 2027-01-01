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

function formatShortNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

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

  // Read detail modal state (track by ID so live status updates reflect immediately)
  const [detailNoteId, setDetailNoteId] = useState<string | null>(null);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<OwnerNote | null>(null);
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

  // Close detail modal on Escape (when no dialog is stacked on top)
  useEffect(() => {
    if (!detailNoteId || modalOpen || deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailNoteId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailNoteId, modalOpen, deleteTarget]);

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
      if (detailNoteId === deleteTarget.id) {
        setDetailNoteId(null);
      }
      setDeleteTarget(null);
    } finally {
      setDeletingId(null);
    }
  };

  const detailNote = detailNoteId
    ? ownerNotes.find((n) => n.id === detailNoteId) ?? null
    : null;

  return (
    <section
      className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:p-5"
      aria-label="Catatan Khusus Owner"
    >
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <StickyNote className="h-4.5 w-4.5 shrink-0 text-[#0F766E]" />
          <h2 className="font-display text-base font-bold tracking-tight text-[#111827] sm:text-lg">
            Catatan Khusus Owner
          </h2>
          <span className="inline-flex items-center gap-1 rounded-md border border-[#CCFBF1] bg-[#F0FDFA] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E]">
            <Lock className="h-2.5 w-2.5" />
            Privat Owner
          </span>
          <span className="rounded-md bg-[#F3F4F6] px-1.5 py-0.5 text-[11px] font-bold text-[#374151] tabular-nums">
            {counts.openCount} aktif · {counts.total} total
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

      {/* Status Filter Tabs */}
      {ownerNotes.length > 0 && (
        <div
          className="mt-3 inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-0.5"
          role="tablist"
          aria-label="Filter status catatan owner"
        >
          <button
            type="button"
            role="tab"
            aria-selected={statusFilter === 'all'}
            onClick={() => setStatusFilter('all')}
            className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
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
            className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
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
            className={`min-h-[30px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
              statusFilter === 'done'
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Selesai ({counts.doneCount})
          </button>
        </div>
      )}

      {/* Compact Scrollable List */}
      {filteredNotes.length === 0 ? (
        <div className="mt-3 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-4 py-5 text-center">
          <p className="text-xs font-semibold text-[#374151]">
            {ownerNotes.length === 0
              ? 'Belum ada catatan khusus owner'
              : statusFilter === 'open'
                ? 'Semua catatan sudah beres'
                : 'Belum ada catatan yang ditandai selesai'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B7280]">
            {ownerNotes.length === 0
              ? 'Contoh: "Kekurangan sekop saat ini: capitan goreng, gelas cup 16oz, dll."'
              : 'Ganti filter status di atas untuk melihat catatan lainnya.'}
          </p>
        </div>
      ) : (
        <div className="pos-scroll mt-3 max-h-64 divide-y divide-[#F3F4F6] overflow-y-auto rounded-xl border border-[#E5E7EB] bg-white">
          {filteredNotes.map((item) => {
            const isDone = item.status === 'done';
            const isToggling = togglingId === item.id;
            const singleLinePreview = item.content.replace(/\s+/g, ' ').trim();
            const wasEdited =
              item.updatedAt && item.createdAt && item.updatedAt !== item.createdAt;

            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setDetailNoteId(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setDetailNoteId(item.id);
                  }
                }}
                className={`group flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors focus-visible:bg-[#F0FDFA] focus-visible:outline-none sm:gap-3 sm:px-3.5 ${
                  isDone ? 'bg-[#F9FAFB]/70 opacity-85 hover:bg-[#F3F4F6]/60' : 'hover:bg-[#F9FAFB]'
                }`}
                title="Klik untuk melihat detail lengkap catatan"
              >
                {/* Status Checkbox */}
                <button
                  type="button"
                  disabled={isToggling}
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleToggleDone(item);
                  }}
                  aria-label={isDone ? 'Tandai belum beres' : 'Tandai selesai'}
                  title={isDone ? 'Tandai belum beres' : 'Tandai selesai / sudah dibeli'}
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors disabled:opacity-60 ${
                    isDone
                      ? 'border-[#0F766E] bg-[#0F766E] text-white hover:bg-[#115E59]'
                      : 'border-[#D1D5DB] bg-white text-transparent hover:border-[#0F766E]'
                  }`}
                >
                  {isToggling ? (
                    <Loader2 className="h-3 w-3 animate-spin text-[#0F766E]" />
                  ) : (
                    <Check className="h-3 w-3" />
                  )}
                </button>

                {/* Single-line Preview + Compact Mobile Meta */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p
                      className={`line-clamp-1 min-w-0 flex-1 text-xs sm:text-[13px] ${
                        isDone
                          ? 'text-[#6B7280] line-through'
                          : 'font-medium text-[#111827]'
                      }`}
                    >
                      {singleLinePreview}
                    </p>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#6B7280] sm:hidden">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                        isDone
                          ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                          : 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                      }`}
                    >
                      {isDone ? 'Selesai' : 'Belum Beres'}
                    </span>
                    <span className="truncate">
                      {item.createdByName} · {formatShortNoteDate(item.createdAt)}
                      {wasEdited ? '*' : ''}
                    </span>
                  </div>
                </div>

                {/* Status Badge (Desktop) */}
                <span
                  className={`hidden shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide sm:inline-flex ${
                    isDone
                      ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                      : 'border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                  }`}
                >
                  {isDone ? 'Selesai' : 'Belum Beres'}
                </span>

                {/* Short Creator / Date Info (Desktop) */}
                <span className="hidden shrink-0 text-[11px] text-[#6B7280] tabular-nums md:inline-flex">
                  {item.createdByName} · {formatShortNoteDate(item.createdAt)}
                  {wasEdited ? '*' : ''}
                </span>

                {/* Quick Edit + Delete Icons */}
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

      {/* Detail Catatan Modal (Full Content, Checklist Toggle, Edit History) */}
      {detailNote && (() => {
        const isDone = detailNote.status === 'done';
        const isToggling = togglingId === detailNote.id;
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
              aria-labelledby="owner-note-detail-title"
              onClick={() => setDetailNoteId(null)}
            >
              <div
                className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      id="owner-note-detail-title"
                      className="font-display text-base font-bold text-[#111827] sm:text-lg"
                    >
                      Detail Catatan Owner
                    </h3>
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
                  <button
                    type="button"
                    onClick={() => setDetailNoteId(null)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]"
                    aria-label="Tutup detail catatan"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="pos-scroll flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5">
                    <p
                      className={`whitespace-pre-line break-words text-sm leading-relaxed ${
                        isDone ? 'text-[#6B7280] line-through' : 'text-[#111827]'
                      }`}
                    >
                      {detailNote.content}
                    </p>
                  </div>

                  {/* Quick Checklist Toggle */}
                  <button
                    type="button"
                    disabled={isToggling}
                    onClick={() => void handleToggleDone(detailNote)}
                    className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors disabled:opacity-60 ${
                      isDone
                        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
                        : 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E] hover:bg-[#CCFBF1]/70'
                    }`}
                  >
                    {isToggling ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>
                      {isDone ? 'Tandai Kembali Belum Beres' : 'Tandai Selesai / Sudah Beres'}
                    </span>
                  </button>

                  {/* Creator & Edit History */}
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
                        Diperbarui oleh{' '}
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
                      onClick={() => setDetailNoteId(null)}
                      className="min-h-[40px] rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailNote;
                        setDetailNoteId(null);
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
