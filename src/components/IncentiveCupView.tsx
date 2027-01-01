import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  CupSoda,
  Loader2,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  CategoryItem,
  IncentiveSettings,
  MenuItem,
  Transaction,
  TransactionItem,
  UserProfile,
} from '../types';
import {
  formatDateOnly,
  formatPlainNumber,
  formatRupiah,
} from '../utils/format';
import { TablePagination } from './TablePagination';

interface IncentiveCupViewProps {
  transactions: Transaction[];
  categories: CategoryItem[];
  menuItems: MenuItem[];
  cashierUsers: UserProfile[];
  settings: IncentiveSettings;
  onSaveSettings: (
    next: Pick<
      IncentiveSettings,
      'enabled' | 'startTime' | 'endTime' | 'ratePerCup' | 'excludedCategories'
    >
  ) => Promise<void>;
}

type IncentiveDateMode = 'today' | 'date' | 'range' | 'all';

const WIB_TIME_ZONE = 'Asia/Jakarta';

const wibDatePartsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: WIB_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const wibDateTimeLabelFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: WIB_TIME_ZONE,
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function getWibParts(date: Date): {
  dateKey: string;
  timeHHmm: string;
  minutesOfDay: number;
} {
  const parts = wibDatePartsFormatter.formatToParts(date);
  let year = '0000';
  let month = '01';
  let day = '01';
  let hour = '00';
  let minute = '00';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
    else if (part.type === 'hour') hour = part.value === '24' ? '00' : part.value;
    else if (part.type === 'minute') minute = part.value;
  }
  const h = Number(hour) || 0;
  const m = Number(minute) || 0;
  return {
    dateKey: `${year}-${month}-${day}`,
    timeHHmm: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    minutesOfDay: h * 60 + m,
  };
}

function getWibTodayKey(): string {
  return getWibParts(new Date()).dateKey;
}

function getWibOffsetDateKey(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return getWibParts(d).dateKey;
}

function formatWibDateTime(date: Date): string {
  return `${wibDateTimeLabelFormatter.format(date).replace(/\./g, ':')} WIB`;
}

function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec((hhmm || '').trim());
  if (!match) return 0;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

function isWithinTimeWindow(
  minutesOfDay: number,
  startHHmm: string,
  endHHmm: string
): boolean {
  const start = parseTimeToMinutes(startHHmm);
  const end = parseTimeToMinutes(endHHmm);
  if (start <= end) {
    return minutesOfDay >= start && minutesOfDay <= end;
  }
  // Support overnight shift window (e.g. 22:00 - 04:00)
  return minutesOfDay >= start || minutesOfDay <= end;
}

function isDefaultExcludedCategory(categoryName: string): boolean {
  const lower = categoryName.trim().toLowerCase();
  return lower.includes('snack') || lower.includes('indomie');
}

function isDeletedOrVoidedTransaction(trx: Transaction): boolean {
  const raw = trx as Transaction & {
    deleted?: boolean;
    isDeleted?: boolean;
    deletedAt?: string | null;
    void?: boolean;
    isVoid?: boolean;
    voided?: boolean;
    voidedAt?: string | null;
    status?: string;
  };
  if (raw.deleted === true || raw.isDeleted === true || Boolean(raw.deletedAt)) {
    return true;
  }
  if (raw.void === true || raw.isVoid === true || raw.voided === true || Boolean(raw.voidedAt)) {
    return true;
  }
  if (typeof raw.status === 'string') {
    const status = raw.status.trim().toLowerCase();
    if (
      status === 'void' ||
      status === 'voided' ||
      status === 'deleted' ||
      status === 'cancelled' ||
      status === 'canceled' ||
      status === 'batal'
    ) {
      return true;
    }
  }
  return false;
}

function getTransactionEffectiveDate(trx: Transaction): Date | null {
  const candidate =
    (trx as Transaction & { effectiveDate?: string }).effectiveDate ||
    trx.createdAt ||
    trx.recordedAt;
  if (!candidate) return null;
  const parsed = new Date(candidate);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  if (trx.recordedAt && trx.recordedAt !== candidate) {
    const fallback = new Date(trx.recordedAt);
    if (!Number.isNaN(fallback.getTime())) return fallback;
  }
  return null;
}

interface TransactionActorInfo {
  key: string;
  label: string;
  hasExplicitActor: boolean;
}

function getTransactionActor(
  trx: Transaction,
  cashierNameByUid: Map<string, string>
): TransactionActorInfo {
  const raw = trx as Transaction & {
    createdBy?: string | null;
    createdByName?: string | null;
    createdByUid?: string | null;
  };
  const uid = (trx.cashierUid || raw.createdByUid || '').trim();
  const explicitName = (
    trx.cashierName ||
    raw.createdByName ||
    raw.createdBy ||
    (uid ? cashierNameByUid.get(uid) : '') ||
    ''
  ).trim();

  if (uid) {
    return {
      key: `uid:${uid}`,
      label: explicitName || cashierNameByUid.get(uid) || 'Kasir',
      hasExplicitActor: true,
    };
  }
  if (explicitName) {
    return {
      key: `name:${explicitName.toLowerCase()}`,
      label: explicitName,
      hasExplicitActor: true,
    };
  }
  return {
    key: 'unknown',
    label: 'Tidak tercatat',
    hasExplicitActor: false,
  };
}

interface CalculatedIncentiveRow {
  transaction: Transaction;
  effectiveDate: Date;
  wibDateKey: string;
  wibTimeHHmm: string;
  wibDateTimeLabel: string;
  actor: TransactionActorInfo;
  countedItems: { item: TransactionItem; category: string }[];
  excludedItems: { item: TransactionItem; category: string }[];
  validCupCount: number;
  excludedCupCount: number;
  incentiveAmount: number;
}

export function IncentiveCupView({
  transactions,
  categories,
  menuItems,
  cashierUsers,
  settings,
  onSaveSettings,
}: IncentiveCupViewProps) {
  // Compute effective exclusion list (auto-default snack/indomie until Owner saves custom settings)
  const effectiveExcludedCategories = useMemo(() => {
    if (settings.hasCustomExclusions) {
      return settings.excludedCategories;
    }
    return categories
      .map((c) => c.name.trim())
      .filter((name) => name && isDefaultExcludedCategory(name));
  }, [settings.hasCustomExclusions, settings.excludedCategories, categories]);

  // All selectable category names (dynamic from `categories`, plus any previously saved category name)
  const availableCategoryNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      const name = cat.name.trim();
      if (!name) continue;
      map.set(name.toLowerCase(), name);
    }
    for (const savedName of effectiveExcludedCategories) {
      const name = savedName.trim();
      if (!name) continue;
      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), name);
      }
    }
    return Array.from(map.values());
  }, [categories, effectiveExcludedCategories]);

  // Settings form state
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [draftEnabled, setDraftEnabled] = useState(settings.enabled);
  const [draftStartTime, setDraftStartTime] = useState(settings.startTime);
  const [draftEndTime, setDraftEndTime] = useState(settings.endTime);
  const [draftRateInput, setDraftRateInput] = useState(String(settings.ratePerCup));
  const [draftExcluded, setDraftExcluded] = useState<string[]>(effectiveExcludedCategories);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsSavedNotice, setSettingsSavedNotice] = useState(false);

  // Sync draft when Firestore settings update or categories finish loading for never-saved defaults
  useEffect(() => {
    setDraftEnabled(settings.enabled);
    setDraftStartTime(settings.startTime);
    setDraftEndTime(settings.endTime);
    setDraftRateInput(String(settings.ratePerCup));
    setDraftExcluded(effectiveExcludedCategories);
  }, [
    settings.enabled,
    settings.startTime,
    settings.endTime,
    settings.ratePerCup,
    settings.updatedAt,
    effectiveExcludedCategories.join('|'),
  ]);

  const toggleExcludedCategory = (name: string) => {
    setDraftExcluded((prev) => {
      const lower = name.trim().toLowerCase();
      const exists = prev.some((c) => c.trim().toLowerCase() === lower);
      if (exists) {
        return prev.filter((c) => c.trim().toLowerCase() !== lower);
      }
      return [...prev, name.trim()];
    });
    setSettingsSavedNotice(false);
  };

  const handleSaveSettingsSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingSettings) return;
    setSettingsError(null);
    setSettingsSavedNotice(false);

    if (!/^\d{2}:\d{2}$/.test(draftStartTime) || !/^\d{2}:\d{2}$/.test(draftEndTime)) {
      setSettingsError('Format jam mulai dan jam selesai harus HH:mm.');
      return;
    }
    const parsedRate = Number(draftRateInput.replace(/[^\d]/g, ''));
    if (!Number.isFinite(parsedRate) || parsedRate < 0) {
      setSettingsError('Nominal insentif per cup tidak valid.');
      return;
    }

    setSavingSettings(true);
    try {
      await onSaveSettings({
        enabled: draftEnabled,
        startTime: draftStartTime,
        endTime: draftEndTime,
        ratePerCup: Math.round(parsedRate),
        excludedCategories: draftExcluded,
      });
      setSettingsSavedNotice(true);
      window.setTimeout(() => setSettingsSavedNotice(false), 3000);
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan insentif.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  // Date & Search filter state (mirrors OrdersView.tsx)
  const todayKey = getWibTodayKey();
  const defaultRangeStart = getWibOffsetDateKey(-6);

  const [dateMode, setDateMode] = useState<IncentiveDateMode>('today');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [rangeStartInput, setRangeStartInput] = useState<string>(defaultRangeStart);
  const [rangeEndInput, setRangeEndInput] = useState<string>(todayKey);
  const [appliedRangeStart, setAppliedRangeStart] = useState<string>(defaultRangeStart);
  const [appliedRangeEnd, setAppliedRangeEnd] = useState<string>(todayKey);
  const [rangeNotice, setRangeNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const handleApplyRange = () => {
    const start = rangeStartInput.trim();
    const end = rangeEndInput.trim();
    if (!start && !end) {
      setRangeNotice('Pilih minimal satu tanggal (Dari atau Sampai Tanggal).');
      return;
    }
    if (start && end && start > end) {
      setRangeStartInput(end);
      setRangeEndInput(start);
      setAppliedRangeStart(end);
      setAppliedRangeEnd(start);
      setRangeNotice('Tanggal awal lebih besar dari tanggal akhir — rentang ditukar otomatis.');
      return;
    }
    setAppliedRangeStart(start);
    setAppliedRangeEnd(end);
    setRangeNotice(null);
  };

  const handleResetRange = () => {
    setRangeStartInput(defaultRangeStart);
    setRangeEndInput(todayKey);
    setAppliedRangeStart(defaultRangeStart);
    setAppliedRangeEnd(todayKey);
    setRangeNotice(null);
  };

  // Lookup maps for menu categories & cashier names
  const { menuCategoryById, menuCategoryByName } = useMemo(() => {
    const byId = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const m of menuItems) {
      if (m.id && m.category) byId.set(m.id, m.category.trim());
      if (m.name && m.category) byName.set(m.name.trim().toLowerCase(), m.category.trim());
    }
    return { menuCategoryById: byId, menuCategoryByName: byName };
  }, [menuItems]);

  const cashierNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of cashierUsers) {
      if (u.uid && u.name) map.set(u.uid, u.name.trim());
    }
    return map;
  }, [cashierUsers]);

  // Active exclusion set (lowercase) — uses saved settings (or auto snack/indomie default)
  const excludedSet = useMemo(
    () =>
      new Set(
        effectiveExcludedCategories.map((c) => c.trim().toLowerCase()).filter(Boolean)
      ),
    [effectiveExcludedCategories]
  );

  // Main WIB calculation
  const {
    dateLabel,
    eligibleRows,
    totalValidCups,
    totalExcludedCups,
    totalIncentive,
    actorSummary,
    hasAnyActorField,
  } = useMemo(() => {
    let label = `Hari Ini (${formatDateOnly(`${todayKey}T00:00:00`)})`;
    if (dateMode === 'all') {
      label = 'Semua Tanggal';
    } else if (dateMode === 'date') {
      label = selectedDate ? formatDateOnly(`${selectedDate}T00:00:00`) : 'Semua Tanggal';
    } else if (dateMode === 'range') {
      if (appliedRangeStart && appliedRangeEnd) {
        label =
          appliedRangeStart === appliedRangeEnd
            ? formatDateOnly(`${appliedRangeStart}T00:00:00`)
            : `${formatDateOnly(`${appliedRangeStart}T00:00:00`)} s/d ${formatDateOnly(`${appliedRangeEnd}T00:00:00`)}`;
      } else if (appliedRangeStart) {
        label = `Mulai ${formatDateOnly(`${appliedRangeStart}T00:00:00`)}`;
      } else if (appliedRangeEnd) {
        label = `Sampai ${formatDateOnly(`${appliedRangeEnd}T00:00:00`)}`;
      } else {
        label = 'Semua Tanggal';
      }
    }

    if (!settings.enabled) {
      return {
        dateLabel: label,
        eligibleRows: [] as CalculatedIncentiveRow[],
        totalValidCups: 0,
        totalExcludedCups: 0,
        totalIncentive: 0,
        actorSummary: [] as {
          key: string;
          label: string;
          trxCount: number;
          validCups: number;
          incentiveAmount: number;
        }[],
        hasAnyActorField: false,
      };
    }

    const rows: CalculatedIncentiveRow[] = [];
    const byActor = new Map<
      string,
      {
        key: string;
        label: string;
        trxCount: number;
        validCups: number;
        incentiveAmount: number;
      }
    >();
    let validCupsSum = 0;
    let excludedCupsSum = 0;
    let incentiveSum = 0;
    let seenExplicitActor = false;

    const sorted = [...transactions].sort((a, b) => {
      const ta = getTransactionEffectiveDate(a)?.getTime() ?? 0;
      const tb = getTransactionEffectiveDate(b)?.getTime() ?? 0;
      return tb - ta;
    });

    for (const trx of sorted) {
      if (isDeletedOrVoidedTransaction(trx)) continue;
      const effectiveDate = getTransactionEffectiveDate(trx);
      if (!effectiveDate) continue;

      const wib = getWibParts(effectiveDate);
      if (dateMode === 'today' && wib.dateKey !== todayKey) continue;
      if (dateMode === 'date' && selectedDate && wib.dateKey !== selectedDate) continue;
      if (dateMode === 'range') {
        if (appliedRangeStart && wib.dateKey < appliedRangeStart) continue;
        if (appliedRangeEnd && wib.dateKey > appliedRangeEnd) continue;
      }

      if (!isWithinTimeWindow(wib.minutesOfDay, settings.startTime, settings.endTime)) {
        continue;
      }

      const countedItems: { item: TransactionItem; category: string }[] = [];
      const excludedItems: { item: TransactionItem; category: string }[] = [];
      let validQty = 0;
      let excludedQty = 0;

      for (const item of trx.items || []) {
        const qty = Number(item.qty) || 0;
        if (qty <= 0) continue;
        const resolvedCategory = (
          item.category ||
          menuCategoryById.get(item.menuId) ||
          menuCategoryByName.get((item.name || '').trim().toLowerCase()) ||
          'Lainnya'
        ).trim();

        const isExcluded = excludedSet.has(resolvedCategory.toLowerCase());
        if (isExcluded) {
          excludedItems.push({ item, category: resolvedCategory });
          excludedQty += qty;
        } else {
          countedItems.push({ item, category: resolvedCategory });
          validQty += qty;
        }
      }

      // Only include transactions that have at least 1 qualifying cup
      if (validQty <= 0) continue;

      const incentiveAmount = validQty * settings.ratePerCup;
      const actor = getTransactionActor(trx, cashierNameByUid);
      if (actor.hasExplicitActor) seenExplicitActor = true;

      rows.push({
        transaction: trx,
        effectiveDate,
        wibDateKey: wib.dateKey,
        wibTimeHHmm: wib.timeHHmm,
        wibDateTimeLabel: formatWibDateTime(effectiveDate),
        actor,
        countedItems,
        excludedItems,
        validCupCount: validQty,
        excludedCupCount: excludedQty,
        incentiveAmount,
      });

      validCupsSum += validQty;
      excludedCupsSum += excludedQty;
      incentiveSum += incentiveAmount;

      const existingActor = byActor.get(actor.key);
      if (existingActor) {
        existingActor.trxCount += 1;
        existingActor.validCups += validQty;
        existingActor.incentiveAmount += incentiveAmount;
      } else {
        byActor.set(actor.key, {
          key: actor.key,
          label: actor.label,
          trxCount: 1,
          validCups: validQty,
          incentiveAmount,
        });
      }
    }

    const actorList = Array.from(byActor.values()).sort(
      (a, b) => b.validCups - a.validCups || a.label.localeCompare(b.label, 'id')
    );

    return {
      dateLabel: label,
      eligibleRows: rows,
      totalValidCups: validCupsSum,
      totalExcludedCups: excludedCupsSum,
      totalIncentive: incentiveSum,
      actorSummary: actorList,
      hasAnyActorField: seenExplicitActor,
    };
  }, [
    transactions,
    settings.enabled,
    settings.startTime,
    settings.endTime,
    settings.ratePerCup,
    dateMode,
    todayKey,
    selectedDate,
    appliedRangeStart,
    appliedRangeEnd,
    menuCategoryById,
    menuCategoryByName,
    excludedSet,
    cashierNameByUid,
  ]);

  // Search filter
  const searchedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return eligibleRows;
    return eligibleRows.filter((row) => {
      const countedText = row.countedItems
        .map((c) => `${c.item.name} ${c.category}`)
        .join(' ');
      const excludedText = row.excludedItems
        .map((c) => `${c.item.name} ${c.category}`)
        .join(' ');
      const haystack = [
        row.transaction.receiptNo,
        row.transaction.customerName || 'umum',
        row.actor.label,
        row.wibDateTimeLabel,
        countedText,
        excludedText,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [eligibleRows, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateMode, selectedDate, appliedRangeStart, appliedRangeEnd, searchQuery, pageSize]);

  const totalPages = Math.max(1, Math.ceil(searchedRows.length / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return searchedRows.slice(start, start + pageSize);
  }, [searchedRows, safePage, pageSize]);

  const isDirty = useMemo(() => {
    if (draftEnabled !== settings.enabled) return true;
    if (draftStartTime !== settings.startTime) return true;
    if (draftEndTime !== settings.endTime) return true;
    const rateNum = Number(draftRateInput.replace(/[^\d]/g, ''));
    if (rateNum !== settings.ratePerCup) return true;
    const savedNorm = [...effectiveExcludedCategories]
      .map((s) => s.toLowerCase())
      .sort()
      .join('|');
    const draftNorm = [...draftExcluded]
      .map((s) => s.toLowerCase())
      .sort()
      .join('|');
    return savedNorm !== draftNorm || !settings.hasCustomExclusions;
  }, [
    draftEnabled,
    draftStartTime,
    draftEndTime,
    draftRateInput,
    draftExcluded,
    settings,
    effectiveExcludedCategories,
  ]);

  return (
    <div className="no-print mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5 pb-28 sm:px-6 lg:pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827]">
              Insentif Cup
            </h1>
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                settings.enabled
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                  : 'border-[#E5E7EB] bg-[#F3F4F6] text-[#4B5563]'
              }`}
            >
              {settings.enabled ? 'Aktif' : 'Nonaktif'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#6B7280]">
            Periode {dateLabel} · Jam {settings.startTime}–{settings.endTime} WIB ·{' '}
            <strong className="text-[#374151]">{formatRupiah(settings.ratePerCup)}</strong> / cup
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSettingsOpen((prev) => !prev)}
          className="inline-flex min-h-[38px] items-center gap-1.5 self-start rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] sm:self-auto"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#0F766E]" />
          <span>Pengaturan Insentif</span>
          {settingsOpen ? (
            <ChevronUp className="h-3.5 w-3.5 text-[#6B7280]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-[#6B7280]" />
          )}
        </button>
      </div>

      {/* Settings Card (settings/incentive) */}
      {settingsOpen && (
        <form
          onSubmit={handleSaveSettingsSubmit}
          className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4"
        >
          <div className="flex flex-col gap-3 border-b border-[#F3F4F6] pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-sm font-bold text-[#111827]">
                Pengaturan Perhitungan Insentif
              </h2>
              <p className="mt-0.5 text-[11px] text-[#6B7280]">
                Tersimpan khusus Owner di <span className="font-mono">settings/incentive</span>.
                {settings.updatedAt && (
                  <>
                    {' '}
                    · Diperbarui oleh <strong>{settings.updatedByName || 'Owner'}</strong> (
                    {formatWibDateTime(new Date(settings.updatedAt))})
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={draftEnabled}
              onClick={() => {
                setDraftEnabled((prev) => !prev);
                setSettingsSavedNotice(false);
              }}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors ${
                draftEnabled
                  ? 'border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]'
                  : 'border-[#D1D5DB] bg-[#F9FAFB] text-[#4B5563]'
              }`}
            >
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  draftEnabled ? 'bg-[#0F766E]' : 'bg-[#D1D5DB]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    draftEnabled ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
              <span>{draftEnabled ? 'Perhitungan Aktif' : 'Nonaktif'}</span>
            </button>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="incentive-start-time"
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#374151]"
              >
                <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Jam Mulai (WIB)</span>
              </label>
              <input
                id="incentive-start-time"
                type="time"
                value={draftStartTime}
                onChange={(e) => {
                  setDraftStartTime(e.target.value);
                  setSettingsSavedNotice(false);
                }}
                className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="incentive-end-time"
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#374151]"
              >
                <Clock className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Jam Selesai (WIB)</span>
              </label>
              <input
                id="incentive-end-time"
                type="time"
                value={draftEndTime}
                onChange={(e) => {
                  setDraftEndTime(e.target.value);
                  setSettingsSavedNotice(false);
                }}
                className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="incentive-rate-cup"
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#374151]"
              >
                <CupSoda className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Nominal per Cup (Rp)</span>
              </label>
              <input
                id="incentive-rate-cup"
                type="text"
                inputMode="numeric"
                value={draftRateInput}
                onChange={(e) => {
                  setDraftRateInput(e.target.value.replace(/[^\d]/g, ''));
                  setSettingsSavedNotice(false);
                }}
                placeholder="1000"
                className="min-h-[40px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 font-mono text-xs font-semibold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
              />
            </div>
          </div>

          {/* Excluded Categories */}
          <div className="mt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#374151]">
                Kategori yang Dikecualikan (tidak dihitung sebagai cup insentif)
              </span>
              <span className="text-[11px] text-[#6B7280] tabular-nums">
                {draftExcluded.length} kategori dikecualikan
              </span>
            </div>

            {availableCategoryNames.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-[#D1D5DB] bg-[#F9FAFB] px-3 py-2 text-xs text-[#6B7280]">
                Belum ada kategori menu di koleksi <span className="font-mono">categories</span>.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {availableCategoryNames.map((catName) => {
                  const checked = draftExcluded.some(
                    (c) => c.trim().toLowerCase() === catName.toLowerCase()
                  );
                  return (
                    <label
                      key={catName}
                      className={`inline-flex min-h-[34px] cursor-pointer items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors select-none ${
                        checked
                          ? 'border-[#9CA3AF] bg-[#F3F4F6] text-[#111827]'
                          : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F9FAFB]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleExcludedCategory(catName)}
                        className="h-3.5 w-3.5 rounded border-[#D1D5DB] accent-[#0F766E]"
                      />
                      <span>{catName}</span>
                    </label>
                  );
                })}
              </div>
            )}
            {!settings.hasCustomExclusions && (
              <p className="mt-1.5 text-[11px] text-[#6B7280]">
                Default otomatis mencentang kategori yang mengandung kata &quot;snack&quot; atau
                &quot;indomie&quot;. Klik Simpan Pengaturan untuk menyimpan ke Firestore.
              </p>
            )}
          </div>

          {settingsError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{settingsError}</span>
            </div>
          )}

          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#F3F4F6] pt-3">
            <span className="text-[11px] text-[#6B7280]">
              {settingsSavedNotice
                ? 'Pengaturan insentif berhasil disimpan.'
                : isDirty
                  ? 'Ada perubahan yang belum disimpan.'
                  : 'Pengaturan sudah tersinkron dengan Firestore.'}
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white transition-colors hover:bg-[#115E59] disabled:opacity-60"
            >
              {savingSettings ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Inactive Banner */}
      {!settings.enabled && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3.5 text-xs text-[#92400E]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-bold">Perhitungan insentif sedang dinonaktifkan</p>
            <p className="mt-0.5">
              Aktifkan kembali toggle <strong>Perhitungan Aktif</strong> lalu klik{' '}
              <strong>Simpan Pengaturan</strong> untuk mulai menghitung cup &amp; insentif.
            </p>
          </div>
        </div>
      )}

      {/* Compact Summary Strip (Matches OrdersView.tsx) */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">
            Total Transaksi Memenuhi Syarat
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {formatPlainNumber(eligibleRows.length)}
            <span className="ml-1.5 font-sans text-xs font-medium text-[#6B7280]">
              transaksi
            </span>
          </div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">Total Cup Terhitung</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {formatPlainNumber(totalValidCups)}
            <span className="ml-1.5 font-sans text-xs font-medium text-[#6B7280]">
              cup
            </span>
          </div>
          {totalExcludedCups > 0 && (
            <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
              {formatPlainNumber(totalExcludedCups)} item dikecualikan tidak dihitung
            </div>
          )}
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="text-xs font-medium text-[#6B7280]">Total Insentif (Rp)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[#0F766E] tabular-nums">
            {formatRupiah(totalIncentive)}
          </div>
        </div>
      </div>

      {/* Filter Date & Search Bar (Matches OrdersView.tsx) */}
      <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E7EB] bg-[#F3F4F6] p-1"
              role="tablist"
              aria-label="Filter tanggal insentif"
            >
              {(
                [
                  { id: 'today', label: 'Hari Ini' },
                  { id: 'date', label: 'Pilih Tanggal' },
                  { id: 'range', label: 'Rentang Tanggal' },
                  { id: 'all', label: 'Semua' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={dateMode === tab.id}
                  onClick={() => {
                    setDateMode(tab.id);
                    if (tab.id === 'today') setSelectedDate(todayKey);
                    setRangeNotice(null);
                  }}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    dateMode === tab.id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {dateMode === 'date' && (
              <div className="relative flex items-center">
                <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                <input
                  id="incentive-date-picker"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Pilih tanggal insentif"
                  className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="relative w-full lg:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <input
              id="incentive-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari no. struk, a.n., item, kasir..."
              aria-label="Cari rincian insentif"
              className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white py-2 pr-9 pl-10 text-xs font-medium text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus pencarian insentif"
                className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {dateMode === 'range' && (
          <div className="mt-3 border-t border-[#F3F4F6] pt-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="incentive-range-start"
                  className="text-[11px] font-semibold text-[#4B5563]"
                >
                  Dari Tanggal
                </label>
                <div className="relative flex items-center">
                  <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                  <input
                    id="incentive-range-start"
                    type="date"
                    value={rangeStartInput}
                    onChange={(e) => {
                      setRangeStartInput(e.target.value);
                      if (rangeNotice) setRangeNotice(null);
                    }}
                    className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                  />
                </div>
              </div>

              <span className="pb-2.5 text-xs font-semibold text-[#6B7280]">s/d</span>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="incentive-range-end"
                  className="text-[11px] font-semibold text-[#4B5563]"
                >
                  Sampai Tanggal
                </label>
                <div className="relative flex items-center">
                  <Calendar className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[#0F766E]" />
                  <input
                    id="incentive-range-end"
                    type="date"
                    value={rangeEndInput}
                    onChange={(e) => {
                      setRangeEndInput(e.target.value);
                      if (rangeNotice) setRangeNotice(null);
                    }}
                    className="min-h-[40px] rounded-xl border border-[#0F766E] bg-[#F0FDFA] py-1.5 pr-3 pl-9 font-mono text-xs font-semibold text-[#111827] focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyRange}
                className="min-h-[40px] rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white transition-colors hover:bg-[#115E59]"
              >
                Terapkan
              </button>
              <button
                type="button"
                onClick={handleResetRange}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
            {rangeNotice && (
              <p className="mt-2 text-[11px] font-medium text-[#B45309]">{rangeNotice}</p>
            )}
          </div>
        )}
      </div>

      {/* Rekap per Karyawan / Kasir */}
      {hasAnyActorField && actorSummary.length > 0 && (
        <div className="mt-4 rounded-xl border border-[#E5E7EB] bg-white p-4">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#0F766E]" />
            <h2 className="font-display text-sm font-bold text-[#111827]">
              Rekap per Karyawan / Kasir
            </h2>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {actorSummary.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#111827]">
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                    {formatPlainNumber(item.trxCount)} transaksi ·{' '}
                    <strong className="text-[#374151]">
                      {formatPlainNumber(item.validCups)} cup
                    </strong>
                  </div>
                </div>
                <div className="shrink-0 font-mono text-xs font-bold text-[#0F766E] tabular-nums sm:text-sm">
                  {formatRupiah(item.incentiveAmount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detail Transaction Table (Desktop) */}
      <div className="mt-4 hidden overflow-hidden rounded-xl border border-[#E5E7EB] bg-white md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
              <tr>
                <th className="px-4 py-3">No. Struk &amp; Waktu (WIB)</th>
                <th className="px-4 py-3">Pesanan a.n.</th>
                <th className="px-4 py-3">Item Terhitung</th>
                <th className="px-4 py-3">Item Dikecualikan</th>
                <th className="px-4 py-3 text-right">Cup Valid</th>
                <th className="px-4 py-3 text-right">Total Insentif</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {paginatedRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-sm text-[#6B7280]">
                    <div className="flex flex-col items-center gap-2">
                      <CupSoda className="h-8 w-8 text-[#D1D5DB]" />
                      {!settings.enabled ? (
                        <p>Perhitungan insentif sedang nonaktif.</p>
                      ) : searchQuery.trim() ? (
                        <>
                          <p>
                            Tidak ada transaksi cocok dengan{' '}
                            <span className="font-semibold text-[#111827]">
                              &quot;{searchQuery.trim()}&quot;
                            </span>
                            .
                          </p>
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="mt-1 inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Hapus Pencarian</span>
                          </button>
                        </>
                      ) : (
                        <p>
                          Belum ada transaksi memenuhi syarat ({settings.startTime}–
                          {settings.endTime} WIB) untuk {dateLabel}.
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRows.map((row) => (
                  <tr
                    key={row.transaction.id}
                    className="align-top transition-colors hover:bg-[#F9FAFB]"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
                        <span>{row.transaction.receiptNo}</span>
                        {row.transaction.isBackdated && (
                          <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                            Backdate
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                        {row.wibDateTimeLabel}
                      </div>
                      {row.actor.hasExplicitActor && (
                        <div className="mt-0.5 text-[11px] text-[#4B5563]">
                          Kasir: <strong className="text-[#374151]">{row.actor.label}</strong>
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-[#111827]">
                        {row.transaction.customerName || 'Umum'}
                      </span>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        {row.countedItems.map(({ item, category }, idx) => (
                          <div key={`${row.transaction.id}-ok-${item.menuId}-${idx}`} className="text-xs text-[#111827]">
                            <span className="font-mono font-bold text-[#0F766E] tabular-nums">
                              {item.qty}×
                            </span>{' '}
                            <span className="font-medium">{item.name}</span>{' '}
                            <span className="text-[11px] text-[#6B7280]">({category})</span>
                          </div>
                        ))}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      {row.excludedItems.length === 0 ? (
                        <span className="text-[#9CA3AF]">—</span>
                      ) : (
                        <div className="space-y-1">
                          {row.excludedItems.map(({ item, category }, idx) => (
                            <div
                              key={`${row.transaction.id}-ex-${item.menuId}-${idx}`}
                              className="flex flex-wrap items-center gap-1.5 text-xs text-[#4B5563]"
                            >
                              <span className="font-mono font-semibold tabular-nums">
                                {item.qty}×
                              </span>
                              <span>{item.name}</span>
                              <span className="text-[11px] text-[#6B7280]">({category})</span>
                              <span className="rounded bg-[#E5E7EB] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B5563]">
                                Dikecualikan
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-bold text-[#111827] tabular-nums">
                      {formatPlainNumber(row.validCupCount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-bold text-[#0F766E] tabular-nums">
                      {formatRupiah(row.incentiveAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Cards */}
      <div className="mt-4 space-y-2.5 md:hidden">
        {paginatedRows.length === 0 ? (
          <div className="rounded-xl border border-[#E5E7EB] bg-white px-4 py-10 text-center text-xs text-[#6B7280]">
            <CupSoda className="mx-auto mb-2 h-7 w-7 text-[#D1D5DB]" />
            {!settings.enabled ? (
              <p>Perhitungan insentif sedang nonaktif.</p>
            ) : searchQuery.trim() ? (
              <p>Tidak ada transaksi cocok dengan &quot;{searchQuery.trim()}&quot;.</p>
            ) : (
              <p>
                Belum ada transaksi memenuhi syarat ({settings.startTime}–{settings.endTime} WIB)
                untuk {dateLabel}.
              </p>
            )}
          </div>
        ) : (
          paginatedRows.map((row) => (
            <div
              key={row.transaction.id}
              className="rounded-xl border border-[#E5E7EB] bg-white p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold text-[#111827] tabular-nums">
                    <span>{row.transaction.receiptNo}</span>
                    {row.transaction.isBackdated && (
                      <span className="rounded border border-[#FCD34D] bg-[#FFFBEB] px-1.5 py-0.5 font-sans text-[10px] font-bold text-[#92400E]">
                        Backdate
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#6B7280] tabular-nums">
                    {row.wibDateTimeLabel}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-mono text-sm font-bold text-[#0F766E] tabular-nums">
                    {formatRupiah(row.incentiveAmount)}
                  </div>
                  <div className="text-[11px] font-semibold text-[#374151] tabular-nums">
                    {formatPlainNumber(row.validCupCount)} cup valid
                  </div>
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#4B5563]">
                <span>
                  a.n. <strong className="text-[#111827]">{row.transaction.customerName || 'Umum'}</strong>
                </span>
                {row.actor.hasExplicitActor && (
                  <span>
                    Kasir: <strong className="text-[#111827]">{row.actor.label}</strong>
                  </span>
                )}
              </div>

              <div className="mt-2 space-y-1 border-t border-[#F3F4F6] pt-2 text-xs">
                {row.countedItems.map(({ item, category }, idx) => (
                  <div key={`${row.transaction.id}-mok-${item.menuId}-${idx}`}>
                    <span className="font-mono font-bold text-[#0F766E] tabular-nums">
                      {item.qty}×
                    </span>{' '}
                    <span className="font-medium text-[#111827]">{item.name}</span>{' '}
                    <span className="text-[11px] text-[#6B7280]">({category})</span>
                  </div>
                ))}
                {row.excludedItems.map(({ item, category }, idx) => (
                  <div
                    key={`${row.transaction.id}-mex-${item.menuId}-${idx}`}
                    className="flex flex-wrap items-center gap-1.5 text-[#4B5563]"
                  >
                    <span className="font-mono font-semibold tabular-nums">{item.qty}×</span>
                    <span>{item.name}</span>
                    <span className="text-[11px] text-[#6B7280]">({category})</span>
                    <span className="rounded bg-[#E5E7EB] px-1.5 py-0.5 text-[10px] font-semibold text-[#4B5563]">
                      Dikecualikan
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Pagination */}
      {searchedRows.length > 0 && (
        <div className="mt-3">
          <TablePagination
            currentPage={safePage}
            totalItems={searchedRows.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setCurrentPage(1);
            }}
            itemLabel="transaksi"
          />
        </div>
      )}
    </div>
  );
}
