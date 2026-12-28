import {
  buildSeedCategories,
  buildSeedMenu,
  buildSeedTransactions,
  buildSeedWallets,
  buildSeedWalletTransactions,
  CATEGORY_COLOR_PRESETS,
  DEFAULT_ATTENDANCE_SETTINGS,
  DEFAULT_EMPLOYEE_WAGES,
  DEFAULT_EXPENSE_CATEGORIES,
  SEED_VERSION,
} from '../data/seed';
import {
  AttendanceSettings,
  CategoryItem,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
  MenuItem,
  SecuritySettings,
  ThermalPaperSize,
  Transaction,
  WalletItem,
  WalletTransaction,
} from '../types';

const SEED_VERSION_STORAGE_KEY = 'sekop_pos_seed_version';
const MENU_STORAGE_KEY = 'sekop_pos_menu_v1';
const CATEGORIES_STORAGE_KEY = 'sekop_pos_categories_v1';
const TRANSACTIONS_STORAGE_KEY = 'sekop_pos_transactions_v1';
const QRIS_IMAGE_STORAGE_KEY = 'sekop_pos_qris_image_v1';
const PAPER_SIZE_STORAGE_KEY = 'sekop_pos_paper_size_v1';
const WALLETS_STORAGE_KEY = 'sekop_pos_wallets_v1';
const WALLET_TRANSACTIONS_STORAGE_KEY = 'sekop_pos_wallet_transactions_v1';
const EXPENSE_CATEGORIES_STORAGE_KEY = 'sekop_pos_expense_categories_v1';
const EMPLOYEES_STORAGE_KEY = 'sekop_pos_employees_v1';
const EMPLOYEE_ATTENDANCE_STORAGE_KEY = 'sekop_pos_employee_attendance_v1';
const EMPLOYEE_WAGES_STORAGE_KEY = 'sekop_pos_employee_wages_v1';

/**
 * Ensures LocalStorage is synced whenever the bundled seed version changes.
 * Replaces old categories, menu items, and sample transactions automatically
 * while preserving the Owner password and custom QRIS image.
 */
export function ensureLatestSeedVersion(): void {
  try {
    const currentVersion = window.localStorage.getItem(SEED_VERSION_STORAGE_KEY);
    if (currentVersion !== SEED_VERSION) {
      const freshCategories = buildSeedCategories();
      const freshMenu = buildSeedMenu();
      const freshTransactions = buildSeedTransactions();

      window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(freshCategories));
      window.localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(freshMenu));
      window.localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(freshTransactions));
      window.localStorage.setItem(SEED_VERSION_STORAGE_KEY, SEED_VERSION);
    }
  } catch {
    // Ignore storage access errors gracefully
  }
}

function normalizeTransaction(raw: Partial<Transaction>): Transaction | null {
  if (!raw || !raw.id || !Array.isArray(raw.items)) return null;
  const paymentMethod =
    raw.paymentMethod === 'qris'
      ? 'qris'
      : raw.paymentMethod === 'transfer'
        ? 'transfer'
        : 'cash';
  const isCash = paymentMethod === 'cash';
  const total = Number(raw.total) || 0;
  const paid = isCash ? Number(raw.paid) || 0 : total;
  const change = isCash ? Math.max(0, Number(raw.change ?? paid - total) || 0) : 0;

  return {
    id: raw.id,
    receiptNo: raw.receiptNo || `SKP-${raw.id.slice(-6).toUpperCase()}`,
    customerName: (raw.customerName && raw.customerName.trim()) || 'Umum',
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    paymentMethod,
    items: raw.items,
    total,
    paid,
    change,
    createdAt: raw.createdAt || new Date().toISOString(),
    ...(raw.isBackdated === true ? { isBackdated: true } : {}),
    ...(typeof raw.recordedAt === 'string' && raw.recordedAt ? { recordedAt: raw.recordedAt } : {}),
    ...(typeof raw.cashierUid === 'string' && raw.cashierUid ? { cashierUid: raw.cashierUid } : {}),
    ...(typeof raw.cashierName === 'string' && raw.cashierName ? { cashierName: raw.cashierName } : {}),
    ...(typeof raw.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === 'string' && raw.updatedBy ? { updatedBy: raw.updatedBy } : {}),
  };
}

export function sortCategories(list: CategoryItem[]): CategoryItem[] {
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'id'));
}

export function loadCategories(existingMenu: MenuItem[] = []): CategoryItem[] {
  try {
    const raw = window.localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sortCategories(parsed);
      }
    }
  } catch {
    // Fallback to seed
  }

  const seeded = buildSeedCategories();
  const seen = new Set(seeded.map((c) => c.name.toLowerCase()));
  let nextOrder = seeded.length + 1;

  for (const item of existingMenu) {
    const name = item.category?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      const color = CATEGORY_COLOR_PRESETS[(nextOrder - 1) % CATEGORY_COLOR_PRESETS.length].hex;
      seeded.push({
        id: `cat_auto_${nextOrder}_${Date.now()}`,
        name,
        color,
        sortOrder: nextOrder,
        createdAt: new Date().toISOString(),
      });
      nextOrder += 1;
    }
  }

  saveCategories(seeded);
  return sortCategories(seeded);
}

export function saveCategories(categories: CategoryItem[]): void {
  try {
    window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadMenu(): MenuItem[] {
  try {
    const raw = window.localStorage.getItem(MENU_STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedMenu();
      window.localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to seed if storage is corrupt or inaccessible
  }
  return buildSeedMenu();
}

export function saveMenu(items: MenuItem[]): void {
  try {
    window.localStorage.setItem(MENU_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadTransactions(): Transaction[] {
  try {
    const raw = window.localStorage.getItem(TRANSACTIONS_STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedTransactions();
      window.localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => normalizeTransaction(item))
        .filter((item): item is Transaction => item !== null);
    }
  } catch {
    // Fallback to seed
  }
  return buildSeedTransactions();
}

export function saveTransactions(transactions: Transaction[]): void {
  try {
    window.localStorage.setItem(TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadQrisImage(): string | null {
  try {
    const saved = window.localStorage.getItem(QRIS_IMAGE_STORAGE_KEY);
    return saved && saved.startsWith('data:image/') ? saved : null;
  } catch {
    return null;
  }
}

export function saveQrisImage(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      window.localStorage.setItem(QRIS_IMAGE_STORAGE_KEY, dataUrl);
    } else {
      window.localStorage.removeItem(QRIS_IMAGE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadPaperSize(): ThermalPaperSize {
  try {
    const saved = window.localStorage.getItem(PAPER_SIZE_STORAGE_KEY);
    return saved === '80mm' ? '80mm' : '58mm';
  } catch {
    return '58mm';
  }
}

export function savePaperSize(size: ThermalPaperSize): void {
  try {
    window.localStorage.setItem(PAPER_SIZE_STORAGE_KEY, size);
  } catch {
    // Ignore storage error
  }
}

export function loadWallets(): WalletItem[] {
  try {
    const raw = window.localStorage.getItem(WALLETS_STORAGE_KEY);
    if (raw === null) {
      const seed = buildSeedWallets();
      window.localStorage.setItem(WALLETS_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to seed
  }
  return buildSeedWallets();
}

export function saveWallets(wallets: WalletItem[]): void {
  try {
    window.localStorage.setItem(WALLETS_STORAGE_KEY, JSON.stringify(wallets));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadWalletTransactions(): WalletTransaction[] {
  try {
    const raw = window.localStorage.getItem(WALLET_TRANSACTIONS_STORAGE_KEY);
    if (raw === null) {
      const seed = buildSeedWalletTransactions();
      window.localStorage.setItem(WALLET_TRANSACTIONS_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Fallback to seed
  }
  return buildSeedWalletTransactions();
}

export function saveWalletTransactions(list: WalletTransaction[]): void {
  try {
    window.localStorage.setItem(WALLET_TRANSACTIONS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadExpenseCategories(): string[] {
  try {
    const raw = window.localStorage.getItem(EXPENSE_CATEGORIES_STORAGE_KEY);
    if (raw === null) {
      const seed = [...DEFAULT_EXPENSE_CATEGORIES];
      window.localStorage.setItem(EXPENSE_CATEGORIES_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0);
    }
  } catch {
    // Fallback to default
  }
  return [...DEFAULT_EXPENSE_CATEGORIES];
}

export function saveExpenseCategories(categories: string[]): void {
  try {
    window.localStorage.setItem(EXPENSE_CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadEmployees(): EmployeeItem[] {
  try {
    const raw = window.localStorage.getItem(EMPLOYEES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEmployees(list: EmployeeItem[]): void {
  try {
    window.localStorage.setItem(EMPLOYEES_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadEmployeeAttendance(): EmployeeAttendance[] {
  try {
    const raw = window.localStorage.getItem(EMPLOYEE_ATTENDANCE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEmployeeAttendance(list: EmployeeAttendance[]): void {
  try {
    window.localStorage.setItem(EMPLOYEE_ATTENDANCE_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadEmployeeWages(): EmployeeWageSettings {
  try {
    const raw = window.localStorage.getItem(EMPLOYEE_WAGES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EmployeeWageSettings>;
      return {
        dailyWage:
          typeof parsed.dailyWage === 'number' && parsed.dailyWage >= 0
            ? parsed.dailyWage
            : DEFAULT_EMPLOYEE_WAGES.dailyWage,
        mealAllowance:
          typeof parsed.mealAllowance === 'number' && parsed.mealAllowance >= 0
            ? parsed.mealAllowance
            : DEFAULT_EMPLOYEE_WAGES.mealAllowance,
        defaultIncentive:
          typeof parsed.defaultIncentive === 'number' && parsed.defaultIncentive >= 0
            ? parsed.defaultIncentive
            : DEFAULT_EMPLOYEE_WAGES.defaultIncentive,
      };
    }
  } catch {
    // Ignore storage error
  }
  return { ...DEFAULT_EMPLOYEE_WAGES };
}

export function saveEmployeeWages(wages: EmployeeWageSettings): void {
  try {
    window.localStorage.setItem(EMPLOYEE_WAGES_STORAGE_KEY, JSON.stringify(wages));
  } catch {
    // Ignore storage error
  }
}

const ATTENDANCE_SETTINGS_STORAGE_KEY = 'sekop_pos_attendance_settings_v1';

export function loadAttendanceSettings(): AttendanceSettings {
  try {
    const raw = window.localStorage.getItem(ATTENDANCE_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AttendanceSettings>;
      return normalizeAttendanceSettings(parsed);
    }
  } catch {
    // Ignore storage error
  }
  return { ...DEFAULT_ATTENDANCE_SETTINGS };
}

export function normalizeAttendanceSettings(
  raw: Partial<AttendanceSettings> | null | undefined
): AttendanceSettings {
  if (!raw) return { ...DEFAULT_ATTENDANCE_SETTINGS };
  const validTime =
    typeof raw.startTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.startTime)
      ? raw.startTime
      : DEFAULT_ATTENDANCE_SETTINGS.startTime;
  const rawTolerance = Number(raw.lateToleranceMinutes);
  const tolerance =
    Number.isFinite(rawTolerance) && rawTolerance >= 0 && rawTolerance <= 240
      ? Math.round(rawTolerance)
      : DEFAULT_ATTENDANCE_SETTINGS.lateToleranceMinutes;
  return {
    enabled: raw.enabled !== false,
    startTime: validTime,
    lateToleranceMinutes: tolerance,
    allowEarlyOverride: raw.allowEarlyOverride === true,
    overrideNote: typeof raw.overrideNote === 'string' ? raw.overrideNote.trim() : '',
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedBy === 'string' ? { updatedBy: raw.updatedBy } : {}),
  };
}

export function saveAttendanceSettings(settings: AttendanceSettings): void {
  try {
    window.localStorage.setItem(
      ATTENDANCE_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeAttendanceSettings(settings))
    );
  } catch {
    // Ignore storage error
  }
}

const SECURITY_SETTINGS_STORAGE_KEY = 'sekop_pos_security_settings_v1';

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  autoLockEnabled: true,
  autoLockMinutes: 3,
};

export function normalizeSecuritySettings(
  raw: Partial<SecuritySettings> | null | undefined
): SecuritySettings {
  if (!raw) return { ...DEFAULT_SECURITY_SETTINGS };
  const rawMinutes = Number(raw.autoLockMinutes);
  const clampedMinutes = Number.isFinite(rawMinutes)
    ? Math.min(120, Math.max(3, Math.round(rawMinutes)))
    : DEFAULT_SECURITY_SETTINGS.autoLockMinutes;
  return {
    autoLockEnabled: raw.autoLockEnabled !== false,
    autoLockMinutes: clampedMinutes,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedByUid === 'string' ? { updatedByUid: raw.updatedByUid } : {}),
    ...(typeof raw.updatedByName === 'string' ? { updatedByName: raw.updatedByName } : {}),
  };
}

export function loadSecuritySettings(): SecuritySettings {
  try {
    const raw = window.localStorage.getItem(SECURITY_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SecuritySettings>;
      return normalizeSecuritySettings(parsed);
    }
  } catch {
    // Ignore storage error
  }
  return { ...DEFAULT_SECURITY_SETTINGS };
}

export function saveSecuritySettings(settings: SecuritySettings): void {
  try {
    window.localStorage.setItem(
      SECURITY_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeSecuritySettings(settings))
    );
  } catch {
    // Ignore storage error
  }
}
