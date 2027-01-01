import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  StockItem,
  StockOpnameSession,
  StockOpnameSessionStatus,
  UserProfile,
} from '../types';
import { StockOpnameStagePayload } from '../lib/firestoreService';
import { formatDateOnly, formatDateTime, formatTimeOnly } from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { ModalPortal } from './ModalPortal';

function getLocalDateInput(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatQty(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Number.isInteger(value)
    ? value.toLocaleString('id-ID')
    : value.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function parseQtyInput(raw: string): number | null {
  const trimmed = raw.trim().replace(',', '.');
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function getSessionStatusMeta(status: StockOpnameSessionStatus) {
  switch (status) {
    case 'open_needs_opening':
      return {
        label: 'Perlu Opname Datang',
        badge: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
        iconBg: 'bg-[#F1F5F9] text-[#475569]',
        border: 'border-[#CBD5E1]',
        icon: <ClipboardCheck className="h-4 w-4" />,
      };
    case 'opening_submitted':
      return {
        label: 'Opname Datang Tersimpan',
        badge: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
        iconBg: 'bg-[#EFF6FF] text-[#1D4ED8]',
        border: 'border-[#BFDBFE]',
        icon: <Clock className="h-4 w-4" />,
      };
    case 'pending_approval':
      return {
        label: 'Menunggu Persetujuan',
        badge: 'border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]',
        iconBg: 'bg-[#FEF3C7] text-[#B45309]',
        border: 'border-[#FCD34D]',
        icon: <Clock className="h-4 w-4" />,
      };
    case 'approved':
      return {
        label: 'Disetujui & Diterapkan',
        badge: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]',
        iconBg: 'bg-[#ECFDF5] text-[#047857]',
        border: 'border-[#E5E7EB]',
        icon: <CheckCircle2 className="h-4 w-4" />,
      };
    case 'rejected':
      return {
        label: 'Tolak / Cek Ulang',
        badge: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
        iconBg: 'bg-[#FEF2F2] text-[#B91C1C]',
        border: 'border-[#FECACA]',
        icon: <XCircle className="h-4 w-4" />,
      };
  }
}

/* ==================== KASIR 2-STAGE WIZARD ==================== */

interface KasirShiftOpnameWizardProps {
  stockItems: StockItem[];
  stockItemsError?: string | null;
  sessions: StockOpnameSession[];
  userProfile: UserProfile;
  requestedDate?: string | null;
  onOpenSession: (date: string) => Promise<StockOpnameSession>;
  onSubmitOpening: (sessionId: string, payload: StockOpnameStagePayload) => Promise<void>;
  onSubmitClosing: (sessionId: string, payload: StockOpnameStagePayload) => Promise<void>;
  onGoToHistory: () => void;
}

type WizardStep = 'opening' | 'closing';

export function KasirShiftOpnameWizard({
  stockItems,
  stockItemsError = null,
  sessions,
  userProfile,
  requestedDate,
  onOpenSession,
  onSubmitOpening,
  onSubmitClosing,
  onGoToHistory,
}: KasirShiftOpnameWizardProps) {
  const [selectedDate, setSelectedDate] = useState(() =>
    requestedDate || getLocalDateInput(new Date())
  );
  const [activeStep, setActiveStep] = useState<WizardStep>('opening');
  const [search, setSearch] = useState('');

  // Local form drafts
  const [openingQtyMap, setOpeningQtyMap] = useState<Record<string, string>>({});
  const [openingNoteMap, setOpeningNoteMap] = useState<Record<string, string>>({});
  const [openingSessionNote, setOpeningSessionNote] = useState('');

  const [closingQtyMap, setClosingQtyMap] = useState<Record<string, string>>({});
  const [closingNoteMap, setClosingNoteMap] = useState<Record<string, string>>({});
  const [closingSessionNote, setClosingSessionNote] = useState('');

  const [busyAction, setBusyAction] = useState<null | 'open' | 'opening' | 'closing'>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<
    null | 'fill_opening' | 'fill_closing' | 'save_opening' | 'submit_closing'
  >(null);

  useEffect(() => {
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      setSelectedDate(requestedDate);
    }
  }, [requestedDate]);

  const activeSession = useMemo(
    () =>
      sessions.find(
        (s) => s.date === selectedDate && s.cashierUid === userProfile.uid
      ) ?? null,
    [sessions, selectedDate, userProfile.uid]
  );

  // Sync draft state whenever switching date/session id or server status updates
  useEffect(() => {
    if (!activeSession) {
      setOpeningQtyMap({});
      setOpeningNoteMap({});
      setOpeningSessionNote('');
      setClosingQtyMap({});
      setClosingNoteMap({});
      setClosingSessionNote('');
      setActiveStep('opening');
      setErrorMsg(null);
      return;
    }

    const nextOpenQty: Record<string, string> = {};
    const nextOpenNote: Record<string, string> = {};
    const nextCloseQty: Record<string, string> = {};
    const nextCloseNote: Record<string, string> = {};

    for (const item of activeSession.items) {
      if (item.openingQty !== null) nextOpenQty[item.itemId] = String(item.openingQty);
      if (item.openingNote) nextOpenNote[item.itemId] = item.openingNote;
      if (item.closingQty !== null) nextCloseQty[item.itemId] = String(item.closingQty);
      if (item.closingNote) nextCloseNote[item.itemId] = item.closingNote;
    }

    setOpeningQtyMap(nextOpenQty);
    setOpeningNoteMap(nextOpenNote);
    setOpeningSessionNote(activeSession.openingNote || '');
    setClosingQtyMap(nextCloseQty);
    setClosingNoteMap(nextCloseNote);
    setClosingSessionNote(activeSession.closingNote || '');
    setErrorMsg(null);

    if (
      activeSession.status === 'opening_submitted' ||
      activeSession.status === 'pending_approval' ||
      activeSession.status === 'approved' ||
      activeSession.status === 'rejected' ||
      activeSession.allowBypassOpening
    ) {
      setActiveStep('closing');
    } else {
      setActiveStep('opening');
    }
  }, [activeSession?.id, activeSession?.status, activeSession?.allowBypassOpening]);

  const sessionItemById = useMemo(() => {
    const map = new Map<string, (typeof activeSession extends null ? never : NonNullable<typeof activeSession>['items'][number])>();
    if (activeSession) {
      for (const it of activeSession.items) {
        map.set(it.itemId, it);
      }
    }
    return map;
  }, [activeSession]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return stockItems;
    return stockItems.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q) ||
        it.unit.toLowerCase().includes(q)
    );
  }, [stockItems, search]);

  const openingEditable = Boolean(
    activeSession &&
      (activeSession.status === 'open_needs_opening' ||
        activeSession.status === 'opening_submitted')
  );
  const closingUnlocked = Boolean(
    activeSession &&
      (activeSession.status === 'opening_submitted' ||
        activeSession.status === 'rejected' ||
        (activeSession.status === 'open_needs_opening' &&
          activeSession.allowBypassOpening === true))
  );
  const closingEditable = closingUnlocked;
  const isReadOnlySubmitted = Boolean(
    activeSession &&
      (activeSession.status === 'pending_approval' || activeSession.status === 'approved')
  );

  const openingSummary = useMemo(() => {
    let counted = 0;
    const entries: { itemId: string; qty: number; note?: string }[] = [];
    for (const item of stockItems) {
      const raw = openingQtyMap[item.id] ?? '';
      if (!raw.trim()) continue;
      const qty = parseQtyInput(raw);
      if (qty === null) continue;
      counted += 1;
      entries.push({
        itemId: item.id,
        qty,
        note: (openingNoteMap[item.id] ?? '').trim(),
      });
    }
    return { counted, entries };
  }, [stockItems, openingQtyMap, openingNoteMap]);

  const closingSummary = useMemo(() => {
    let counted = 0;
    let shortage = 0;
    let surplus = 0;
    let matched = 0;
    const entries: { itemId: string; qty: number; note?: string }[] = [];
    for (const item of stockItems) {
      const raw = closingQtyMap[item.id] ?? '';
      if (!raw.trim()) continue;
      const qty = parseQtyInput(raw);
      if (qty === null) continue;
      counted += 1;
      const diff = Math.round((qty - item.currentStock) * 100) / 100;
      if (diff < 0) shortage += 1;
      else if (diff > 0) surplus += 1;
      else matched += 1;
      entries.push({
        itemId: item.id,
        qty,
        note: (closingNoteMap[item.id] ?? '').trim(),
      });
    }
    return { counted, shortage, surplus, matched, entries };
  }, [stockItems, closingQtyMap, closingNoteMap]);

  const handleOpenSession = async () => {
    if (busyAction) return;
    setBusyAction('open');
    setErrorMsg(null);
    try {
      await onOpenSession(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuka sesi shift.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFillSystem = (mode: 'opening' | 'closing') => {
    const next: Record<string, string> = {};
    for (const item of stockItems) {
      next[item.id] = String(item.currentStock);
    }
    if (mode === 'opening') {
      setOpeningQtyMap(next);
    } else {
      setClosingQtyMap(next);
    }
    setErrorMsg(null);
    setConfirmDialog(null);
  };

  const handleConfirmSaveOpening = async () => {
    setConfirmDialog(null);
    if (!activeSession || !openingEditable || busyAction) return;
    if (openingSummary.entries.length === 0) {
      setErrorMsg('Isi minimal 1 item Opname Datang sebelum menyimpan.');
      return;
    }
    setBusyAction('opening');
    setErrorMsg(null);
    try {
      await onSubmitOpening(activeSession.id, {
        note: openingSessionNote.trim(),
        items: openingSummary.entries,
      });
      setActiveStep('closing');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan Opname Datang.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmSubmitClosing = async () => {
    setConfirmDialog(null);
    if (!activeSession || !closingEditable || busyAction) return;
    if (closingSummary.entries.length === 0) {
      setErrorMsg('Isi minimal 1 item Opname Pulang sebelum mengajukan.');
      return;
    }
    setBusyAction('closing');
    setErrorMsg(null);
    try {
      await onSubmitClosing(activeSession.id, {
        note: closingSessionNote.trim(),
        items: closingSummary.entries,
      });
      onGoToHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengajukan Opname Shift.');
    } finally {
      setBusyAction(null);
    }
  };

  const statusMeta = activeSession ? getSessionStatusMeta(activeSession.status) : null;

  return (
    <div className="space-y-4">
      {/* Shift Date Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label
              htmlFor="shift-opname-date"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]"
            >
              Tanggal Shift
            </label>
            <input
              id="shift-opname-date"
              type="date"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setErrorMsg(null);
              }}
              className="min-h-[38px] rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
            />
          </div>
          {statusMeta ? (
            <div className="pt-4 sm:pt-4">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${statusMeta.badge}`}
              >
                {statusMeta.icon}
                <span>{statusMeta.label}</span>
              </span>
            </div>
          ) : (
            <div className="pt-4 sm:pt-4">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-1.5 text-xs font-semibold text-[#6B7280]">
                Sesi Belum Dibuka
              </span>
            </div>
          )}
        </div>

        {activeSession && (
          <div className="text-[11px] text-[#6B7280] tabular-nums sm:text-right">
            {activeSession.openingSubmittedAt && (
              <div>
                Datang: <strong className="text-[#374151]">{formatTimeOnly(activeSession.openingSubmittedAt)}</strong>
              </div>
            )}
            {activeSession.closingSubmittedAt && (
              <div>
                Pulang: <strong className="text-[#374151]">{formatTimeOnly(activeSession.closingSubmittedAt)}</strong>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Empty Stock Items or stockItems Error */}
      {stockItems.length === 0 ? (
        stockItemsError ? (
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-8 text-center">
            <AlertCircle className="mx-auto mb-2.5 h-8 w-8 text-[#B91C1C]" />
            <p className="text-sm font-bold text-[#991B1B]">
              Gagal memuat daftar item stok (stockItems)
            </p>
            <p
              className="mx-auto mt-2 max-w-xl break-words rounded-lg border border-[#FECACA] bg-white px-3 py-2 font-mono text-[11px] text-[#7F1D1D]"
              role="alert"
            >
              {stockItemsError}
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-12 text-center">
            <ClipboardCheck className="mx-auto mb-2.5 h-8 w-8 text-[#9CA3AF]" />
            <p className="text-sm font-semibold text-[#111827]">
              Belum ada item stok untuk dihitung
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Minta Owner menambahkan master item stok terlebih dahulu sebelum membuka sesi shift.
            </p>
          </div>
        )
      ) : !activeSession ? (
        /* Open Shift Session CTA */
        <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] px-5 py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#0F766E] shadow-xs ring-1 ring-[#99F6E4]">
            <Play className="h-5 w-5" />
          </div>
          <h2 className="font-display text-base font-bold text-[#111827] sm:text-lg">
            Buka Sesi Shift Stock Opname ({formatDateOnly(selectedDate)})
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs text-[#374151] sm:text-sm">
            Opname Kasir terdiri dari 2 tahap: <strong>Opname Datang</strong> saat mulai shift dan <strong>Opname Pulang</strong> sebelum tutup shift. Stok master tidak berubah sampai disetujui Owner.
          </p>
          {stockItemsError && (
            <p
              className="mx-auto mt-3 max-w-xl break-words rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2 text-left font-mono text-[11px] text-[#92400E]"
              role="alert"
            >
              Peringatan stockItems: {stockItemsError}
            </p>
          )}
          {errorMsg && (
            <p
              className="mx-auto mt-3 max-w-xl break-words rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-left font-mono text-[11px] text-[#991B1B]"
              role="alert"
            >
              {errorMsg}
            </p>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleOpenSession()}
            className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60 sm:text-sm"
          >
            {busyAction === 'open' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ClipboardCheck className="h-4 w-4" />
            )}
            <span>{busyAction === 'open' ? 'Membuka Sesi...' : 'Buka Sesi Shift Opname'}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Status Callouts */}
          {activeSession.status === 'rejected' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Owner meminta cek ulang (Ditolak)</p>
                <p className="mt-0.5">
                  {activeSession.ownerNote
                    ? `Catatan Owner: "${activeSession.ownerNote}"`
                    : 'Silakan periksa kembali hitungan Opname Pulang dan ajukan ulang.'}
                </p>
              </div>
            </div>
          )}

          {activeSession.allowBypassOpening &&
            activeSession.status === 'open_needs_opening' && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#DDD6FE] bg-[#F5F3FF] p-3.5 text-xs text-[#5B21B6]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">Bypass Opname Datang diizinkan Owner</p>
                  <p className="mt-0.5">
                    Anda boleh langsung mengisi dan mengajukan <strong>Opname Pulang</strong> untuk shift ini.
                  </p>
                </div>
              </div>
            )}

          {activeSession.status === 'pending_approval' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">Opname Shift sudah diajukan — Menunggu Persetujuan Owner</p>
                <p className="mt-0.5">
                  Data di bawah bersifat baca-saja selama menunggu review Owner. Stok master belum berubah.
                </p>
              </div>
            </div>
          )}

          {activeSession.status === 'approved' && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-xs text-[#065F46]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-bold">
                  Disetujui oleh {activeSession.reviewedByName || 'Owner'}
                </p>
                <p className="mt-0.5">
                  Stok master telah diperbarui mengikuti Opname Pulang.
                  {activeSession.ownerNote ? ` Catatan Owner: "${activeSession.ownerNote}"` : ''}
                </p>
              </div>
            </div>
          )}

          {/* 2-Stage Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1">
            <button
              type="button"
              onClick={() => {
                setActiveStep('opening');
                setErrorMsg(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors sm:text-sm ${
                activeStep === 'opening'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  activeSession.openingSubmittedAt
                    ? 'bg-[#DCFCE7] text-[#166534]'
                    : 'bg-[#DBEAFE] text-[#1D4ED8]'
                }`}
              >
                {activeSession.openingSubmittedAt ? <Check className="h-3 w-3" /> : '1'}
              </span>
              <span className="truncate">Opname Datang</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveStep('closing');
                setErrorMsg(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-3 text-xs font-bold transition-colors sm:text-sm ${
                activeStep === 'closing'
                  ? 'bg-white text-[#0F766E] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  !closingUnlocked && !isReadOnlySubmitted
                    ? 'bg-[#E5E7EB] text-[#6B7280]'
                    : activeSession.status === 'approved'
                      ? 'bg-[#DCFCE7] text-[#166534]'
                      : 'bg-[#CCFBF1] text-[#0F766E]'
                }`}
              >
                {!closingUnlocked && !isReadOnlySubmitted ? (
                  <Lock className="h-3 w-3" />
                ) : activeSession.status === 'approved' ? (
                  <Check className="h-3 w-3" />
                ) : (
                  '2'
                )}
              </span>
              <span className="truncate">Opname Pulang</span>
            </button>
          </div>

          {/* Search & Actions Bar (only when editable in current step) */}
          {((activeStep === 'opening' && openingEditable) ||
            (activeStep === 'closing' && closingEditable)) && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari item stok..."
                className="min-h-[38px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none sm:max-w-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDialog(activeStep === 'opening' ? 'fill_opening' : 'fill_closing')
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Samakan ke Sistem</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (activeStep === 'opening') {
                      setOpeningQtyMap({});
                      setOpeningNoteMap({});
                    } else {
                      setClosingQtyMap({});
                      setClosingNoteMap({});
                    }
                    setErrorMsg(null);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#4B5563] hover:bg-[#F3F4F6]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Kosongkan</span>
                </button>
              </div>
            </div>
          )}

          {/* ---------- STEP 1: OPNAME DATANG ---------- */}
          {activeStep === 'opening' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs">
                <label
                  htmlFor="opening-session-note"
                  className="mb-1 block text-xs font-semibold text-[#374151]"
                >
                  Catatan Opname Datang (Opsional)
                </label>
                <input
                  id="opening-session-note"
                  type="text"
                  disabled={!openingEditable}
                  value={openingSessionNote}
                  onChange={(e) => setOpeningSessionNote(e.target.value)}
                  maxLength={400}
                  placeholder="Contoh: Kondisi stok awal shift pagi lengkap"
                  className="min-h-[38px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB]"
                />
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                <div className="divide-y divide-[#F3F4F6]">
                  {filteredItems.map((item) => {
                    const savedItem = sessionItemById.get(item.id);
                    const rawVal = openingQtyMap[item.id] ?? '';
                    const parsedVal = rawVal.trim() ? parseQtyInput(rawVal) : null;
                    const sysRef = openingEditable
                      ? item.currentStock
                      : savedItem?.systemAtOpening ?? item.currentStock;
                    const diffOpen =
                      parsedVal !== null ? Math.round((parsedVal - sysRef) * 100) / 100 : null;

                    return (
                      <div
                        key={item.id}
                        className="grid gap-2.5 px-4 py-3 sm:grid-cols-[1.4fr_110px_120px_1fr] sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#111827]">{item.name}</div>
                          <p className="text-[11px] text-[#6B7280] tabular-nums">
                            {item.category} · Sistem: <strong>{formatQty(sysRef)} {item.unit}</strong>
                          </p>
                        </div>

                        <div>
                          <label className="mb-0.5 block text-[10px] font-semibold uppercase text-[#6B7280] sm:hidden">
                            Stok Datang ({item.unit})
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            disabled={!openingEditable}
                            value={rawVal}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
                              setOpeningQtyMap((prev) => ({ ...prev, [item.id]: cleaned }));
                            }}
                            placeholder={`Datang (${item.unit})`}
                            className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 font-mono text-xs font-bold text-[#111827] tabular-nums focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F9FAFB]"
                          />
                        </div>

                        <div className="text-xs">
                          {diffOpen === null ? (
                            <span className="text-[11px] text-[#9CA3AF]">Belum diisi</span>
                          ) : diffOpen === 0 ? (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#047857] tabular-nums">
                              Sesuai (0)
                            </span>
                          ) : (
                            <span
                              className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                diffOpen < 0
                                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                              }`}
                            >
                              {diffOpen > 0 ? `+${formatQty(diffOpen)}` : formatQty(diffOpen)}
                            </span>
                          )}
                        </div>

                        <input
                          type="text"
                          disabled={!openingEditable}
                          value={openingNoteMap[item.id] ?? ''}
                          onChange={(e) =>
                            setOpeningNoteMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          maxLength={200}
                          placeholder="Catatan datang (opsional)"
                          className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#1D4ED8] focus:outline-none disabled:bg-[#F9FAFB]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#B91C1C]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-words font-mono text-[11px]">{errorMsg}</span>
                </div>
              )}

              {openingEditable && (
                <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs font-semibold text-[#111827] tabular-nums">
                    {openingSummary.counted} dari {stockItems.length} item Opname Datang terisi
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null || openingSummary.counted === 0}
                    onClick={() => setConfirmDialog('save_opening')}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-xs font-bold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                  >
                    {busyAction === 'opening' ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>
                      {busyAction === 'opening'
                        ? 'Menyimpan...'
                        : activeSession.status === 'opening_submitted'
                          ? 'Perbarui Opname Datang'
                          : 'Simpan Opname Datang'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ---------- STEP 2: OPNAME PULANG ---------- */}
          {activeStep === 'closing' && (
            <div className="space-y-4">
              {!closingUnlocked && !isReadOnlySubmitted ? (
                <div className="rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-5 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
                    <Lock className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-base font-bold text-[#92400E]">
                    Opname Datang Belum Diisi
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs text-[#92400E]/90">
                    Anda wajib mengisi dan menyimpan <strong>Opname Datang</strong> terlebih dahulu sebelum mengajukan Opname Pulang (kecuali Owner memberikan izin bypass).
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveStep('opening')}
                    className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#92400E] shadow-xs ring-1 ring-[#FCD34D] hover:bg-[#FEF3C7]"
                  >
                    <span>Kembali ke Opname Datang</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 shadow-xs">
                    <label
                      htmlFor="closing-session-note"
                      className="mb-1 block text-xs font-semibold text-[#374151]"
                    >
                      Catatan Opname Pulang / Selisih Shift (Opsional)
                    </label>
                    <input
                      id="closing-session-note"
                      type="text"
                      disabled={!closingEditable}
                      value={closingSessionNote}
                      onChange={(e) => setClosingSessionNote(e.target.value)}
                      maxLength={400}
                      placeholder="Contoh: 1 cup penyok saat operasional sore"
                      className="min-h-[38px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB]"
                    />
                  </div>

                  {/* Comparison Table (Responsive) */}
                  <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                    <div className="hidden grid-cols-[1.4fr_80px_100px_110px_115px_1fr] gap-2 border-b border-[#E5E7EB] bg-[#F9FAFB] px-4 py-2.5 text-[10.5px] font-bold uppercase tracking-wide text-[#6B7280] lg:grid">
                      <span>Item Stok</span>
                      <span className="text-right">Datang</span>
                      <span className="text-right">Estimasi Sistem</span>
                      <span className="text-right">Pulang</span>
                      <span className="text-right">Selisih</span>
                      <span>Catatan Selisih</span>
                    </div>

                    <div className="divide-y divide-[#F3F4F6]">
                      {filteredItems.map((item) => {
                        const savedItem = sessionItemById.get(item.id);
                        const openingVal = savedItem?.openingQty ?? null;
                        const estSystem =
                          isReadOnlySubmitted && savedItem?.systemAtClosing !== null && savedItem?.systemAtClosing !== undefined
                            ? savedItem.systemAtClosing
                            : item.currentStock;
                        const rawClosing = closingQtyMap[item.id] ?? '';
                        const parsedClosing = rawClosing.trim() ? parseQtyInput(rawClosing) : null;
                        const diffVal =
                          parsedClosing !== null
                            ? Math.round((parsedClosing - estSystem) * 100) / 100
                            : null;

                        return (
                          <div
                            key={item.id}
                            className="grid gap-2.5 px-4 py-3 lg:grid-cols-[1.4fr_80px_100px_110px_115px_1fr] lg:items-center"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#111827]">
                                {item.name}{' '}
                                <span className="font-mono text-[10.5px] font-normal text-[#6B7280]">
                                  ({item.unit})
                                </span>
                              </div>
                              <p className="text-[11px] text-[#6B7280] lg:hidden tabular-nums">
                                Datang:{' '}
                                <strong>
                                  {openingVal !== null ? formatQty(openingVal) : 'Bypass'}
                                </strong>{' '}
                                · Estimasi Sistem: <strong>{formatQty(estSystem)}</strong>
                              </p>
                            </div>

                            <div className="hidden text-right font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums lg:block">
                              {openingVal !== null ? formatQty(openingVal) : '—'}
                            </div>

                            <div className="hidden text-right font-mono text-xs font-semibold text-[#4B5563] tabular-nums lg:block">
                              {formatQty(estSystem)}
                            </div>

                            <div>
                              <label className="mb-0.5 block text-[10px] font-semibold uppercase text-[#6B7280] lg:hidden">
                                Stok Pulang ({item.unit})
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!closingEditable}
                                value={rawClosing}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
                                  setClosingQtyMap((prev) => ({ ...prev, [item.id]: cleaned }));
                                }}
                                placeholder="Pulang"
                                className="min-h-[38px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 font-mono text-xs font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB] lg:text-right"
                              />
                            </div>

                            <div className="lg:text-right">
                              {diffVal === null ? (
                                <span className="text-[11px] text-[#9CA3AF]">Belum diisi</span>
                              ) : diffVal === 0 ? (
                                <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#047857] tabular-nums">
                                  Pas (0)
                                </span>
                              ) : (
                                <span
                                  className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                                    diffVal < 0
                                      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                                      : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                                  }`}
                                >
                                  {diffVal > 0 ? `+${formatQty(diffVal)}` : formatQty(diffVal)}
                                </span>
                              )}
                            </div>

                            <input
                              type="text"
                              disabled={!closingEditable}
                              value={closingNoteMap[item.id] ?? ''}
                              onChange={(e) =>
                                setClosingNoteMap((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              maxLength={200}
                              placeholder="Catatan selisih (opsional)"
                              className="min-h-[38px] w-full rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span className="min-w-0 break-words font-mono text-[11px]">{errorMsg}</span>
                    </div>
                  )}

                  {closingEditable && (
                    <>
                      <div className="flex flex-col gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-[#111827] tabular-nums">
                            {closingSummary.counted} dari {stockItems.length} item dihitung
                          </span>
                          {closingSummary.shortage > 0 && (
                            <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 font-bold text-[#B91C1C] tabular-nums">
                              {closingSummary.shortage} kurang
                            </span>
                          )}
                          {closingSummary.surplus > 0 && (
                            <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-bold text-[#047857] tabular-nums">
                              {closingSummary.surplus} lebih
                            </span>
                          )}
                          {closingSummary.matched > 0 && (
                            <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-2 py-0.5 font-semibold text-[#374151] tabular-nums">
                              {closingSummary.matched} pas
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busyAction !== null || closingSummary.counted === 0}
                          onClick={() => setConfirmDialog('submit_closing')}
                          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white transition-colors hover:bg-[#115E59] disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                        >
                          {busyAction === 'closing' ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          <span>
                            {busyAction === 'closing'
                              ? 'Mengajukan...'
                              : 'Ajukan Opname Shift'}
                          </span>
                        </button>
                      </div>
                      <p className="text-center text-[11px] font-medium text-[#6B7280] sm:text-right">
                        Stok master tidak berubah saat input Datang maupun Pulang — perubahan baru diterapkan setelah Owner menyetujui.
                      </p>
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </>
      )}

      {/* Confirm Dialogs */}
      <ConfirmDialog
        open={confirmDialog === 'fill_opening' || confirmDialog === 'fill_closing'}
        title="Samakan Semua ke Stok Sistem?"
        description={`Seluruh ${stockItems.length} kolom akan diisi sama dengan estimasi stok sistem saat ini. Pastikan Anda tetap memeriksa jumlah fisik aktual.`}
        confirmLabel="Ya, Samakan"
        cancelLabel="Batal"
        onConfirm={() =>
          handleFillSystem(confirmDialog === 'fill_opening' ? 'opening' : 'closing')
        }
        onCancel={() => setConfirmDialog(null)}
      />

      <ConfirmDialog
        open={confirmDialog === 'save_opening'}
        title="Simpan Opname Datang?"
        description={`Sebanyak ${openingSummary.counted} item stok awal shift akan disimpan. Stok master tidak akan berubah dan tahap Opname Pulang akan terbuka.`}
        confirmLabel="Ya, Simpan Datang"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmSaveOpening()}
        onCancel={() => setConfirmDialog(null)}
      />

      <ConfirmDialog
        open={confirmDialog === 'submit_closing'}
        title="Ajukan Opname Shift ke Owner?"
        description={`Hasil Opname Pulang untuk ${closingSummary.counted} item (${closingSummary.shortage} kurang, ${closingSummary.surplus} lebih, ${closingSummary.matched} pas) akan dikirim untuk persetujuan Owner.`}
        confirmLabel="Ya, Ajukan Shift"
        cancelLabel="Batal"
        onConfirm={() => void handleConfirmSubmitClosing()}
        onCancel={() => setConfirmDialog(null)}
      />
    </div>
  );
}

/* ==================== SHIFT SESSIONS QUEUE & OWNER APPROVAL ==================== */

interface ShiftOpnameSessionsQueueProps {
  sessions: StockOpnameSession[];
  stockItems: StockItem[];
  isOwner: boolean;
  searchQuery: string;
  dateFilter: string;
  onApproveSession: (sessionId: string, ownerNote: string) => Promise<void>;
  onRejectSession: (sessionId: string, ownerNote: string) => Promise<void>;
  onToggleBypassOpening: (sessionId: string, enabled: boolean) => Promise<void>;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onResumeKasirSession?: (date: string) => void;
}

type SessionQueueFilter = 'pending' | 'in_progress' | 'approved' | 'rejected' | 'all';

export function ShiftOpnameSessionsQueue({
  sessions,
  stockItems,
  isOwner,
  searchQuery,
  dateFilter,
  onApproveSession,
  onRejectSession,
  onToggleBypassOpening,
  onDeleteSession,
  onResumeKasirSession,
}: ShiftOpnameSessionsQueueProps) {
  const [filter, setFilter] = useState<SessionQueueFilter>(() =>
    isOwner ? 'pending' : 'all'
  );
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reviewAction, setReviewAction] = useState<{
    mode: 'approve' | 'reject';
    session: StockOpnameSession;
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [processingReview, setProcessingReview] = useState(false);

  const [bypassTarget, setBypassTarget] = useState<{
    session: StockOpnameSession;
    enable: boolean;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StockOpnameSession | null>(null);

  const stockById = useMemo(
    () => new Map(stockItems.map((it) => [it.id, it])),
    [stockItems]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let inProgress = 0;
    let approved = 0;
    let rejected = 0;
    for (const s of sessions) {
      if (s.status === 'pending_approval') pending += 1;
      else if (s.status === 'open_needs_opening' || s.status === 'opening_submitted') {
        inProgress += 1;
      } else if (s.status === 'approved') approved += 1;
      else if (s.status === 'rejected') rejected += 1;
    }
    return { pending, inProgress, approved, rejected, total: sessions.length };
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter === 'pending' && s.status !== 'pending_approval') return false;
      if (
        filter === 'in_progress' &&
        s.status !== 'open_needs_opening' &&
        s.status !== 'opening_submitted'
      ) {
        return false;
      }
      if (filter === 'approved' && s.status !== 'approved') return false;
      if (filter === 'rejected' && s.status !== 'rejected') return false;
      if (dateFilter && s.date !== dateFilter) return false;
      if (!q) return true;
      return (
        s.date.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q) ||
        (s.openingNote || '').toLowerCase().includes(q) ||
        (s.closingNote || '').toLowerCase().includes(q) ||
        (s.ownerNote || '').toLowerCase().includes(q) ||
        s.items.some((it) => it.itemName.toLowerCase().includes(q))
      );
    });
  }, [sessions, filter, dateFilter, searchQuery]);

  const handleConfirmReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!reviewAction || processingReview) return;
    setProcessingReview(true);
    setReviewError(null);
    try {
      if (reviewAction.mode === 'approve') {
        await onApproveSession(reviewAction.session.id, reviewNote.trim());
      } else {
        await onRejectSession(reviewAction.session.id, reviewNote.trim());
      }
      setReviewAction(null);
      setReviewNote('');
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Gagal memproses review opname shift.'
      );
    } finally {
      setProcessingReview(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-sm font-bold text-[#111827] sm:text-base">
            {isOwner ? 'Antrean Sesi Opname Shift (Datang & Pulang)' : 'Riwayat Sesi Shift Saya'}
          </h2>
          {counts.pending > 0 && (
            <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-bold text-[#B45309] tabular-nums">
              {counts.pending} pending
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F3F4F6] p-0.5 text-[11px] font-semibold">
          {(
            [
              { id: 'pending', label: `Pending (${counts.pending})` },
              { id: 'in_progress', label: `Berjalan (${counts.inProgress})` },
              { id: 'approved', label: `Disetujui (${counts.approved})` },
              { id: 'rejected', label: `Cek Ulang (${counts.rejected})` },
              { id: 'all', label: `Semua (${counts.total})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`rounded-md px-2.5 py-1.5 transition-colors tabular-nums ${
                filter === opt.id
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white px-4 py-8 text-center">
          <Clock className="mx-auto mb-2 h-7 w-7 text-[#9CA3AF]" />
          <p className="text-sm font-semibold text-[#111827]">
            {isOwner
              ? filter === 'pending'
                ? 'Tidak ada sesi opname shift menunggu persetujuan'
                : 'Tidak ada sesi opname pada filter ini'
              : 'Belum ada sesi opname shift'}
          </p>
          <p className="mt-1 text-xs text-[#6B7280]">
            {isOwner
              ? 'Sesi shift kasir (Datang & Pulang) yang diajukan akan muncul di sini untuk ditinjau.'
              : 'Buka sesi shift di tab Input Stock Opname untuk mencatat Opname Datang & Pulang.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((session) => {
            const meta = getSessionStatusMeta(session.status);
            const isExpanded =
              Boolean(expandedIds[session.id]) ||
              (isOwner && session.status === 'pending_approval');

            return (
              <div
                key={session.id}
                className={`overflow-hidden rounded-2xl border bg-white shadow-xs ${meta.border}`}
              >
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedIds((prev) => ({ ...prev, [session.id]: !prev[session.id] }))
                    }
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconBg}`}
                    >
                      {meta.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm font-bold text-[#111827]">
                          Shift {formatDateOnly(session.date)}
                        </span>
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10.5px] font-bold ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                        {session.allowBypassOpening && (
                          <span className="rounded border border-[#DDD6FE] bg-[#F5F3FF] px-1.5 py-0.5 text-[10.5px] font-bold text-[#6D28D9]">
                            Bypass Datang
                          </span>
                        )}
                        {session.itemCount > 0 && (
                          <span className="rounded border border-[#E5E7EB] bg-[#F9FAFB] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B5563] tabular-nums">
                            {session.itemCount} item
                          </span>
                        )}
                        {session.shortageCount > 0 && (
                          <span className="rounded border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10.5px] font-bold text-[#B91C1C] tabular-nums">
                            {session.shortageCount} kurang
                          </span>
                        )}
                        {session.surplusCount > 0 && (
                          <span className="rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-bold text-[#047857] tabular-nums">
                            {session.surplusCount} lebih
                          </span>
                        )}
                        {session.matchedCount > 0 && (
                          <span className="rounded border border-[#E5E7EB] bg-[#F3F4F6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#374151] tabular-nums">
                            {session.matchedCount} pas
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                        Kasir: <strong className="text-[#374151]">{session.cashierName}</strong>
                        {session.openingSubmittedAt && (
                          <> · Datang {formatTimeOnly(session.openingSubmittedAt)}</>
                        )}
                        {session.closingSubmittedAt && (
                          <> · Pulang {formatTimeOnly(session.closingSubmittedAt)}</>
                        )}
                      </p>
                      {(session.openingNote || session.closingNote) && (
                        <p className="mt-1 text-xs text-[#374151]">
                          {session.openingNote && (
                            <span className="mr-2">
                              <strong className="text-[#6B7280]">Datang:</strong> {session.openingNote}
                            </span>
                          )}
                          {session.closingNote && (
                            <span>
                              <strong className="text-[#6B7280]">Pulang:</strong> {session.closingNote}
                            </span>
                          )}
                        </p>
                      )}
                      {session.reviewedAt && (
                        <p className="mt-1 text-[11px] text-[#4B5563] tabular-nums">
                          Ditinjau oleh <strong>{session.reviewedByName || 'Owner'}</strong> ·{' '}
                          {formatDateTime(session.reviewedAt)}
                          {session.ownerNote ? ` — "${session.ownerNote}"` : ''}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    {isOwner && session.status === 'pending_approval' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewAction({ mode: 'approve', session });
                            setReviewNote('');
                            setReviewError(null);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-xs font-bold text-white transition-colors hover:bg-[#115E59]"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Setujui &amp; Terapkan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setReviewAction({ mode: 'reject', session });
                            setReviewNote('');
                            setReviewError(null);
                          }}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 text-xs font-bold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Tolak / Cek Ulang</span>
                        </button>
                      </>
                    )}

                    {isOwner && session.status === 'open_needs_opening' && (
                      <button
                        type="button"
                        onClick={() =>
                          setBypassTarget({
                            session,
                            enable: !session.allowBypassOpening,
                          })
                        }
                        className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 text-xs font-bold transition-colors ${
                          session.allowBypassOpening
                            ? 'border-[#DDD6FE] bg-[#F5F3FF] text-[#6D28D9] hover:bg-[#EDE9FE]'
                            : 'border-[#D1D5DB] bg-white text-[#374151] hover:bg-[#F3F4F6]'
                        }`}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        <span>
                          {session.allowBypassOpening
                            ? 'Batalkan Bypass'
                            : 'Bypass Datang'}
                        </span>
                      </button>
                    )}

                    {!isOwner &&
                      onResumeKasirSession &&
                      (session.status === 'open_needs_opening' ||
                        session.status === 'opening_submitted' ||
                        session.status === 'rejected') && (
                        <button
                          type="button"
                          onClick={() => onResumeKasirSession(session.date)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-xs font-bold text-white hover:bg-[#115E59]"
                        >
                          <span>Lanjutkan Sesi</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}

                    {session.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedIds((prev) => ({
                            ...prev,
                            [session.id]: !prev[session.id],
                          }))
                        }
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Tutup</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>Rincian</span>
                          </>
                        )}
                      </button>
                    )}

                    {isOwner &&
                      (session.status === 'approved' || session.status === 'rejected') && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(session)}
                          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#6B7280] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          aria-label={`Hapus arsip shift ${session.date}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                  </div>
                </div>

                {isExpanded && session.items.length > 0 && (
                  <div className="overflow-x-auto border-t border-[#E5E7EB] bg-[#F9FAFB]/60">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E5E7EB] text-[10.5px] font-semibold uppercase tracking-wide text-[#6B7280]">
                        <tr>
                          <th className="px-4 py-2.5">Item</th>
                          <th className="px-4 py-2.5 text-right">Datang</th>
                          <th className="px-4 py-2.5 text-right">
                            {session.status === 'pending_approval' && isOwner
                              ? 'Sistem (Saat Ini)'
                              : 'Estimasi Sistem'}
                          </th>
                          <th className="px-4 py-2.5 text-right">Pulang</th>
                          <th className="px-4 py-2.5 text-right">Selisih</th>
                          <th className="px-4 py-2.5">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E7EB]/60 bg-white">
                        {session.items.map((entry) => {
                          const liveItem = stockById.get(entry.itemId);
                          const useLive =
                            session.status === 'pending_approval' && isOwner && liveItem;
                          const displaySys = useLive
                            ? liveItem.currentStock
                            : entry.systemAtClosing ?? entry.systemAtOpening;
                          const displayDiff =
                            entry.closingQty !== null
                              ? Math.round((entry.closingQty - displaySys) * 100) / 100
                              : null;

                          return (
                            <tr key={`${session.id}-${entry.itemId}`}>
                              <td className="px-4 py-2.5 font-semibold text-[#111827]">
                                {liveItem?.name || entry.itemName}{' '}
                                <span className="font-mono text-[10.5px] font-normal text-[#6B7280]">
                                  ({liveItem?.unit || entry.unit})
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[#1D4ED8] tabular-nums">
                                {entry.openingQty !== null
                                  ? formatQty(entry.openingQty)
                                  : session.allowBypassOpening
                                    ? 'Bypass'
                                    : '—'}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono text-[#4B5563] tabular-nums">
                                {formatQty(displaySys)}
                              </td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold text-[#111827] tabular-nums">
                                {entry.closingQty !== null
                                  ? formatQty(entry.closingQty)
                                  : '—'}
                              </td>
                              <td
                                className={`whitespace-nowrap px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                                  displayDiff === null
                                    ? 'text-[#9CA3AF]'
                                    : displayDiff < 0
                                      ? 'text-[#B91C1C]'
                                      : displayDiff > 0
                                        ? 'text-[#047857]'
                                        : 'text-[#6B7280]'
                                }`}
                              >
                                {displayDiff === null
                                  ? '—'
                                  : displayDiff > 0
                                    ? `+${formatQty(displayDiff)}`
                                    : formatQty(displayDiff)}
                              </td>
                              <td className="px-4 py-2.5 text-[11px] text-[#4B5563]">
                                {[
                                  entry.openingNote ? `Datang: ${entry.openingNote}` : '',
                                  entry.closingNote ? `Pulang: ${entry.closingNote}` : '',
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Owner Review Modal */}
      {reviewAction && (
        <ModalPortal>
          <div
            className="animate-sekop-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-2 backdrop-blur-[2px] sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-session-modal-title"
            onClick={() => {
              if (!processingReview) {
                setReviewAction(null);
                setReviewError(null);
              }
            }}
          >
            <div
              className="animate-sekop-modal flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-4 py-3.5 sm:px-6 sm:py-4">
                <div>
                  <h2
                    id="review-session-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    {reviewAction.mode === 'approve'
                      ? 'Setujui & Terapkan Opname Shift?'
                      : 'Tolak / Minta Cek Ulang?'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    {reviewAction.session.cashierName} · {formatDateOnly(reviewAction.session.date)} ({reviewAction.session.itemCount} item)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={processingReview}
                  onClick={() => {
                    setReviewAction(null);
                    setReviewError(null);
                  }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
                  aria-label="Tutup modal review shift"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => void handleConfirmReview(e)}
                className="flex min-h-0 flex-1 flex-col"
              >
                <div className="pos-scroll flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-6">
                  {reviewAction.mode === 'approve' ? (
                    <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#065F46]">
                      Saldo stok master akan diperbarui mengikuti angka <strong>Opname Pulang</strong> menggunakan transaksi atomik (<strong>runTransaction</strong>) dan tercatat ke <strong>auditLogs</strong>.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]">
                      Sesi akan dikembalikan ke kasir dengan status <strong>Tolak / Cek Ulang</strong> agar dapat diperbaiki dan diajukan ulang. Stok master <strong>tidak berubah</strong>.
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="review-session-note"
                      className="mb-1 block text-xs font-semibold text-[#374151]"
                    >
                      {reviewAction.mode === 'approve'
                        ? 'Catatan Owner (Opsional)'
                        : 'Catatan Cek Ulang / Alasan (Opsional)'}
                    </label>
                    <textarea
                      id="review-session-note"
                      rows={3}
                      maxLength={300}
                      disabled={processingReview}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={
                        reviewAction.mode === 'approve'
                          ? 'Contoh: Hitungan shift sesuai & diterima'
                          : 'Contoh: Hitung ulang item Mie & Cup sebelum ajukan kembali'
                      }
                      className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-xs text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:outline-none disabled:bg-[#F9FAFB]"
                    />
                  </div>

                  {reviewError && (
                    <div
                      role="alert"
                      className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C]"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{reviewError}</span>
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 gap-2.5 border-t border-[#E5E7EB] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:py-4">
                  <button
                    type="button"
                    disabled={processingReview}
                    onClick={() => {
                      setReviewAction(null);
                      setReviewError(null);
                    }}
                    className="min-h-[42px] flex-1 rounded-xl border border-[#D1D5DB] bg-white text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6] disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={processingReview}
                    className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-bold text-white disabled:opacity-60 ${
                      reviewAction.mode === 'approve'
                        ? 'bg-[#0F766E] hover:bg-[#115E59]'
                        : 'bg-[#B91C1C] hover:bg-[#991B1B]'
                    }`}
                  >
                    {processingReview ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : reviewAction.mode === 'approve' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    <span>
                      {processingReview
                        ? 'Memproses...'
                        : reviewAction.mode === 'approve'
                          ? 'Setujui & Terapkan'
                          : 'Tolak / Cek Ulang'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Owner Bypass Confirmation */}
      <ConfirmDialog
        open={Boolean(bypassTarget)}
        title={
          bypassTarget?.enable
            ? 'Izinkan Bypass Opname Datang?'
            : 'Batalkan Bypass Opname Datang?'
        }
        description={
          bypassTarget?.enable
            ? `Kasir ${bypassTarget.session.cashierName} (${formatDateOnly(bypassTarget.session.date)}) akan diizinkan mengajukan Opname Pulang tanpa mengisi Opname Datang terlebih dahulu.`
            : `Kasir ${bypassTarget?.session.cashierName || ''} wajib mengisi Opname Datang sebelum bisa mengajukan Opname Pulang.`
        }
        confirmLabel={bypassTarget?.enable ? 'Ya, Izinkan Bypass' : 'Ya, Batalkan Bypass'}
        cancelLabel="Batal"
        onConfirm={() => {
          if (bypassTarget) {
            const target = bypassTarget;
            setBypassTarget(null);
            void onToggleBypassOpening(target.session.id, target.enable);
          }
        }}
        onCancel={() => setBypassTarget(null)}
      />

      {/* Owner Delete Session Archive Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Arsip Sesi Opname?"
        description={
          deleteTarget
            ? `Arsip sesi shift ${formatDateOnly(deleteTarget.date)} (${deleteTarget.cashierName}) akan dihapus. Riwayat stok yang sudah diterapkan tidak berubah.`
            : ''
        }
        confirmLabel="Hapus Arsip"
        cancelLabel="Batal"
        onConfirm={() => {
          if (deleteTarget) {
            const targetId = deleteTarget.id;
            setDeleteTarget(null);
            void onDeleteSession(targetId);
          }
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
