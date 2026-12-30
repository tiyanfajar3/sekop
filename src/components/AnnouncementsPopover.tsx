import { useEffect, useMemo, useRef, useState, FormEvent } from 'react';
import {
  Bell,
  CheckCheck,
  Clock,
  CalendarOff,
  Megaphone,
  UtensilsCrossed,
  Plus,
  Pencil,
  Trash2,
  X,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { AnnouncementItem, AnnouncementType, UserProfile } from '../types';
import { formatDateTime } from '../utils/format';

interface AnnouncementsPopoverProps {
  announcements: AnnouncementItem[];
  lastSeenAt: string | null;
  userProfile: UserProfile | null;
  onMarkAllRead: () => void;
  onCreateAnnouncement: (payload: {
    type: Exclude<AnnouncementType, 'menu_update'>;
    title: string;
    content: string;
  }) => Promise<void>;
  onUpdateAnnouncement: (
    id: string,
    payload: {
      type: AnnouncementType;
      title: string;
      content: string;
    }
  ) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  onBeforeOpen?: () => void;
}

type FilterMode = 'all' | 'info' | 'menu_update';

function formatRelativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time)) return '-';
  const diffSec = Math.floor((Date.now() - time) / 1000);
  if (diffSec < 60) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return formatDateTime(iso);
}

function getAnnouncementMeta(type: AnnouncementType) {
  switch (type) {
    case 'shift':
      return {
        label: 'Info Shift',
        icon: Clock,
        badgeCls: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
        iconBoxCls: 'bg-[#EFF6FF] text-[#1D4ED8]',
      };
    case 'holiday':
      return {
        label: 'Jadwal Libur',
        icon: CalendarOff,
        badgeCls: 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]',
        iconBoxCls: 'bg-[#FFFBEB] text-[#B45309]',
      };
    case 'menu_update':
      return {
        label: 'Update Menu',
        icon: UtensilsCrossed,
        badgeCls: 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E]',
        iconBoxCls: 'bg-[#F0FDFA] text-[#0F766E]',
      };
    default:
      return {
        label: 'Pengumuman',
        icon: Megaphone,
        badgeCls: 'border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]',
        iconBoxCls: 'bg-[#F3F4F6] text-[#374151]',
      };
  }
}

export function AnnouncementsPopover({
  announcements,
  lastSeenAt,
  userProfile,
  onMarkAllRead,
  onCreateAnnouncement,
  onUpdateAnnouncement,
  onDeleteAnnouncement,
  onBeforeOpen,
}: AnnouncementsPopoverProps) {
  const isOwner = Boolean(userProfile?.isActive && userProfile.role === 'owner');
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('all');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Owner inline compose/edit state
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [formType, setFormType] = useState<AnnouncementType>('info');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const lastSeenMs = useMemo(() => {
    if (!lastSeenAt) return 0;
    const parsed = new Date(lastSeenAt).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
  }, [lastSeenAt]);

  const unreadCount = useMemo(() => {
    return announcements.filter((item) => {
      const createdMs = new Date(item.createdAt).getTime();
      return Number.isFinite(createdMs) && createdMs > lastSeenMs;
    }).length;
  }, [announcements, lastSeenMs]);

  const filteredItems = useMemo(() => {
    if (filter === 'all') return announcements;
    if (filter === 'menu_update') {
      return announcements.filter((item) => item.type === 'menu_update');
    }
    return announcements.filter((item) => item.type !== 'menu_update');
  }, [announcements, filter]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        wrapperRef.current &&
        e.target instanceof Node &&
        !wrapperRef.current.contains(e.target)
      ) {
        setOpen(false);
        setConfirmDeleteId(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingItem(null);
    setFormType('info');
    setFormTitle('');
    setFormContent('');
    setFormError(null);
  };

  const handleOpenCreate = () => {
    setEditingItem(null);
    setFormType('info');
    setFormTitle('');
    setFormContent('');
    setFormError(null);
    setFormOpen(true);
    setConfirmDeleteId(null);
  };

  const handleOpenEdit = (item: AnnouncementItem) => {
    setEditingItem(item);
    setFormType(item.type);
    setFormTitle(item.title);
    setFormContent(item.content);
    setFormError(null);
    setFormOpen(true);
    setConfirmDeleteId(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    const cleanContent = formContent.trim();
    if (!cleanTitle || !cleanContent) {
      setFormError('Judul dan isi pengumuman wajib diisi.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      if (editingItem) {
        await onUpdateAnnouncement(editingItem.id, {
          type: formType,
          title: cleanTitle,
          content: cleanContent,
        });
      } else {
        const createType: Exclude<AnnouncementType, 'menu_update'> =
          formType === 'shift' || formType === 'holiday' ? formType : 'info';
        await onCreateAnnouncement({
          type: createType,
          title: cleanTitle,
          content: cleanContent,
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    setFormError(null);
    try {
      await onDeleteAnnouncement(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menghapus pengumuman.');
    } finally {
      setDeletingId(null);
    }
  };

  const unreadLabel = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <div ref={wrapperRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          if (next) onBeforeOpen?.();
          setOpen(next);
          if (!next) {
            setConfirmDeleteId(null);
          }
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Update & Info Sekop (${unreadCount} belum dibaca)`
            : 'Update & Info Sekop'
        }
        title="Update & Info Sekop"
        className={`relative inline-flex h-[36px] w-[36px] items-center justify-center rounded-lg border transition-all duration-150 active:scale-[0.96] sm:h-[38px] sm:w-[38px] ${
          open
            ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
            : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
        }`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="animate-sekop-pulse pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-white bg-[#D97706] px-1 text-[10px] font-bold leading-none text-white tabular-nums shadow-xs">
            {unreadLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Update & Info Sekop"
          className="animate-sekop-dropdown fixed inset-x-3 top-[68px] z-50 flex max-h-[calc(100dvh-90px)] flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl sm:absolute sm:inset-x-auto sm:top-[calc(100%+8px)] sm:right-0 sm:w-[400px] sm:max-h-[540px]"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-[#E5E7EB] bg-[#FAFAFA] px-4 py-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-[#111827]">
                  Update &amp; Info Sekop
                </h2>
                {unreadCount > 0 && (
                  <span className="rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#92400E] tabular-nums">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                Info shift, jadwal libur &amp; update katalog terbuka
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setConfirmDeleteId(null);
              }}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
              aria-label="Tutup panel update"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F3F5] px-4 py-2.5">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'info', label: 'Info & Shift' },
                  { id: 'menu_update', label: 'Update Menu' },
                ] as { id: FilterMode; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    filter === tab.id
                      ? 'bg-[#111827] text-white'
                      : 'text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {isOwner && !formOpen && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 text-[11px] font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.97]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Pengumuman</span>
              </button>
            )}
          </div>

          {/* Mark all read bar */}
          {unreadCount > 0 && !formOpen && (
            <div className="flex items-center justify-between border-b border-[#FDE68A]/70 bg-[#FFFBEB]/70 px-4 py-2">
              <span className="text-[11px] font-medium text-[#92400E] tabular-nums">
                {unreadCount} update belum dibaca
              </span>
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold text-[#0F766E] transition-colors hover:bg-[#F0FDFA]"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Tandai semua dibaca</span>
              </button>
            </div>
          )}

          {/* Owner Inline Form (Create / Edit) */}
          {isOwner && formOpen && (
            <form
              onSubmit={handleSubmit}
              className="space-y-2.5 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[#111827]">
                  {editingItem ? 'Edit Pengumuman' : 'Pengumuman Terbuka Baru'}
                </p>
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-[11px] font-semibold text-[#6B7280] hover:text-[#111827]"
                >
                  Batal
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'info', label: 'Info Umum' },
                    { id: 'shift', label: 'Info Shift' },
                    { id: 'holiday', label: 'Jadwal Libur' },
                  ] as { id: AnnouncementType; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormType(opt.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      formType === opt.id
                        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                {editingItem?.type === 'menu_update' && (
                  <button
                    type="button"
                    onClick={() => setFormType('menu_update')}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      formType === 'menu_update'
                        ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                        : 'border-[#D1D5DB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                    }`}
                  >
                    Update Menu
                  </button>
                )}
              </div>

              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                maxLength={120}
                placeholder="Judul (contoh: Jadwal Libur Idul Adha)"
                className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />

              <textarea
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                maxLength={600}
                rows={3}
                placeholder="Tulis info terbuka untuk seluruh kru (tanpa nominal fee/catatan pribadi)..."
                className="w-full resize-none rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />

              {formError && (
                <div className="flex items-start gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-[11px] font-medium text-[#B91C1C]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={resetForm}
                  className="min-h-[34px] rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{editingItem ? 'Simpan Perubahan' : 'Kirim Info'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Error banner outside form */}
          {!formOpen && formError && (
            <div className="mx-3 mt-2.5 flex items-start justify-between gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[11px] font-medium text-[#B91C1C]">
              <span>{formError}</span>
              <button
                type="button"
                onClick={() => setFormError(null)}
                className="shrink-0 font-bold"
                aria-label="Tutup error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Announcements List */}
          <div className="pos-scroll flex-1 divide-y divide-[#F1F3F5] overflow-y-auto">
            {filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F3F4F6] text-[#9CA3AF]">
                  <Bell className="h-5 w-5" />
                </span>
                <p className="mt-3 text-xs font-semibold text-[#374151]">
                  Belum ada pengumuman atau update menu.
                </p>
                <p className="mt-1 text-[11px] text-[#6B7280]">
                  {filter === 'all'
                    ? 'Info shift, libur, dan perubahan katalog akan tampil di sini.'
                    : 'Coba pilih filter "Semua" untuk melihat seluruh pembaruan.'}
                </p>
              </div>
            ) : (
              filteredItems.map((item) => {
                const meta = getAnnouncementMeta(item.type);
                const Icon = meta.icon;
                const createdMs = new Date(item.createdAt).getTime();
                const isUnread = Number.isFinite(createdMs) && createdMs > lastSeenMs;
                const isConfirmingDelete = confirmDeleteId === item.id;
                const isDeleting = deletingId === item.id;

                return (
                  <article
                    key={item.id}
                    className={`px-4 py-3 transition-colors ${
                      isUnread ? 'bg-[#F0FDFA]/55 hover:bg-[#F0FDFA]/80' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${meta.iconBoxCls}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}
                          >
                            {meta.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isUnread && (
                              <span
                                className="h-2 w-2 rounded-full bg-[#0F766E]"
                                title="Belum dibaca"
                              />
                            )}
                            <span
                              className="text-[10px] font-medium text-[#6B7280] tabular-nums"
                              title={formatDateTime(item.createdAt)}
                            >
                              {formatRelativeTime(item.createdAt)}
                            </span>
                          </div>
                        </div>

                        <h3 className="mt-1 text-xs font-bold leading-snug text-[#111827] break-words">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-[#4B5563] break-words">
                          {item.content}
                        </p>

                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[10px] text-[#9CA3AF]">
                            Oleh {item.createdByName}
                          </span>

                          {isOwner && !isConfirmingDelete && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(item)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#E5E7EB]/60 hover:text-[#111827]"
                                title="Edit pengumuman"
                                aria-label={`Edit ${item.title}`}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#6B7280] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                title="Hapus pengumuman"
                                aria-label={`Hapus ${item.title}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          )}

                          {isOwner && isConfirmingDelete && (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded px-2 py-0.5 text-[10px] font-semibold text-[#4B5563] hover:bg-[#E5E7EB]"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleConfirmDelete(item.id)}
                                className="inline-flex items-center gap-1 rounded bg-[#B91C1C] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                ) : null}
                                <span>Hapus</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Subtle footer when already caught up */}
          {unreadCount === 0 && announcements.length > 0 && (
            <div className="flex items-center justify-center gap-1.5 border-t border-[#F1F3F5] bg-[#FAFAFA] px-4 py-2 text-[10px] font-medium text-[#6B7280]">
              <CheckCheck className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Semua update sudah dibaca</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
