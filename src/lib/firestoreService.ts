import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  limit,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, OperationType, buildFirestoreErrorInfo } from './firebase';
import {
  AppSettingsDoc,
  AttendanceSettings,
  AttendanceSubmission,
  CategoryItem,
  EmployeeAttendance,
  EmployeeItem,
  MenuItem,
  Transaction,
  UserProfile,
  UserRole,
  WalletItem,
  WalletTransaction,
} from '../types';
import {
  buildSeedCategories,
  buildSeedMenu,
  buildSeedWallets,
  DEFAULT_EXPENSE_CATEGORIES,
} from '../data/seed';
import { normalizeAttendanceSettings, sortCategories } from '../utils/storage';
import { buildAttendanceSubmissionId } from '../utils/attendance';

export const COLLECTIONS = {
  CATEGORIES: 'categories',
  MENUS: 'menus',
  TRANSACTIONS: 'transactions',
  WALLETS: 'wallets',
  WALLET_MUTATIONS: 'walletMutations',
  EMPLOYEES: 'employees',
  EMPLOYEE_ATTENDANCE: 'employeeAttendance',
  ATTENDANCE_SUBMISSIONS: 'attendanceSubmissions',
  SETTINGS: 'settings',
  USERS: 'users',
} as const;

export const APP_SETTINGS_DOC_ID = 'app';
export const ATTENDANCE_SETTINGS_DOC_ID = 'attendance';

export interface SnapshotCallbacks<T> {
  onData: (items: T[], fromCache: boolean) => void;
  onError: (error: unknown, message: string) => void;
}

export interface UserProfileResult {
  exists: boolean;
  profile: UserProfile | null;
}

function logAndExtract(error: unknown, op: OperationType, path: string): string {
  const info = buildFirestoreErrorInfo(error, op, path);
  console.error('Firestore Error:', JSON.stringify(info));
  return info.error;
}

/**
 * Fetch user role profile from users/{uid}.
 * Returns { exists: false, profile: null } cleanly when the document is missing
 * (never throws or crashes).
 */
export async function fetchUserProfile(uid: string): Promise<UserProfileResult> {
  const path = `${COLLECTIONS.USERS}/${uid}`;
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.USERS, uid));
    if (!snap.exists()) {
      return { exists: false, profile: null };
    }
    const data = snap.data() as Partial<UserProfile>;
    const normalizedRole: UserRole =
      data.role === 'owner' ? 'owner' : 'kasir';
    return {
      exists: true,
      profile: {
        uid,
        email: typeof data.email === 'string' ? data.email : '',
        name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Pengguna',
        role: normalizedRole,
        isActive: data.isActive !== false,
      },
    };
  } catch (error) {
    logAndExtract(error, OperationType.GET, path);
    throw error;
  }
}

export function subscribeUserProfile(
  uid: string,
  onResult: (result: UserProfileResult, fromCache: boolean) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  const path = `${COLLECTIONS.USERS}/${uid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.USERS, uid),
    { includeMetadataChanges: true },
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      if (!snap.exists()) {
        onResult({ exists: false, profile: null }, fromCache);
        return;
      }
      const data = snap.data() as Partial<UserProfile>;
      const normalizedRole: UserRole = data.role === 'owner' ? 'owner' : 'kasir';
      onResult(
        {
          exists: true,
          profile: {
            uid,
            email: typeof data.email === 'string' ? data.email : '',
            name:
              typeof data.name === 'string' && data.name.trim()
                ? data.name.trim()
                : 'Pengguna',
            role: normalizedRole,
            isActive: data.isActive !== false,
          },
        },
        fromCache
      );
    },
    (error) => {
      logAndExtract(error, OperationType.GET, path);
      onError(error);
    }
  );
}

// ---------- Real-time Listeners ----------

export function subscribeCategories({
  onData,
  onError,
}: SnapshotCallbacks<CategoryItem>): Unsubscribe {
  const path = COLLECTIONS.CATEGORIES;
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as CategoryItem),
        id: d.id,
      }));
      onData(sortCategories(list), snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeMenus({
  onData,
  onError,
}: SnapshotCallbacks<MenuItem>): Unsubscribe {
  const path = COLLECTIONS.MENUS;
  const q = query(collection(db, path), limit(500));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as MenuItem),
          id: d.id,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeTransactions({
  onData,
  onError,
}: SnapshotCallbacks<Transaction>): Unsubscribe {
  const path = COLLECTIONS.TRANSACTIONS;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as Transaction),
        id: d.id,
      }));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeWallets({
  onData,
  onError,
}: SnapshotCallbacks<WalletItem>): Unsubscribe {
  const path = COLLECTIONS.WALLETS;
  const q = query(collection(db, path), limit(100));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as WalletItem),
          id: d.id,
        }))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeWalletMutations({
  onData,
  onError,
}: SnapshotCallbacks<WalletTransaction>): Unsubscribe {
  const path = COLLECTIONS.WALLET_MUTATIONS;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as WalletTransaction),
        id: d.id,
      }));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeAppSettings(
  onData: (settings: Partial<AppSettingsDoc> | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = `${COLLECTIONS.SETTINGS}/${APP_SETTINGS_DOC_ID}`;
  return onSnapshot(
    doc(db, COLLECTIONS.SETTINGS, APP_SETTINGS_DOC_ID),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.exists() ? (snap.data() as Partial<AppSettingsDoc>) : null,
        snap.metadata.fromCache
      );
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.GET, path);
      onError(error, msg);
    }
  );
}

// ---------- Writes: Categories ----------

export async function upsertCategoryDoc(category: CategoryItem): Promise<void> {
  const path = `${COLLECTIONS.CATEGORIES}/${category.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.CATEGORIES, category.id), category);
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function renameCategoryWithMenuSync(
  oldName: string,
  updated: CategoryItem
): Promise<void> {
  const path = `${COLLECTIONS.CATEGORIES}/${updated.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTIONS.CATEGORIES, updated.id), updated);

    if (oldName !== updated.name) {
      const menuSnap = await getDocs(
        query(collection(db, COLLECTIONS.MENUS), where('category', '==', oldName))
      );
      menuSnap.forEach((d) => {
        batch.update(d.ref, { category: updated.name });
      });
    }

    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteCategoryWithMenuMigration(
  target: CategoryItem,
  migrateToCategoryName?: string,
  newFallbackCategory?: CategoryItem
): Promise<void> {
  const path = `${COLLECTIONS.CATEGORIES}/${target.id}`;
  try {
    const batch = writeBatch(db);
    if (migrateToCategoryName) {
      const menuSnap = await getDocs(
        query(collection(db, COLLECTIONS.MENUS), where('category', '==', target.name))
      );
      menuSnap.forEach((d) => {
        batch.update(d.ref, { category: migrateToCategoryName });
      });
    }
    if (newFallbackCategory) {
      batch.set(
        doc(db, COLLECTIONS.CATEGORIES, newFallbackCategory.id),
        newFallbackCategory
      );
    }
    batch.delete(doc(db, COLLECTIONS.CATEGORIES, target.id));
    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function reorderCategoriesBatch(ordered: CategoryItem[]): Promise<void> {
  const path = COLLECTIONS.CATEGORIES;
  try {
    const batch = writeBatch(db);
    ordered.forEach((cat, idx) => {
      batch.update(doc(db, COLLECTIONS.CATEGORIES, cat.id), { sortOrder: idx + 1 });
    });
    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

// ---------- Writes: Menus ----------

export async function upsertMenuDoc(item: MenuItem): Promise<void> {
  const path = `${COLLECTIONS.MENUS}/${item.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.MENUS, item.id), item);
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function updateMenuAvailabilityDoc(
  menuId: string,
  available: boolean
): Promise<void> {
  const path = `${COLLECTIONS.MENUS}/${menuId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.MENUS, menuId), { available });
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteMenuDoc(menuId: string): Promise<void> {
  const path = `${COLLECTIONS.MENUS}/${menuId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.MENUS, menuId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Writes: Transactions ----------

export async function createTransactionDoc(trx: Transaction): Promise<void> {
  const path = `${COLLECTIONS.TRANSACTIONS}/${trx.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.TRANSACTIONS, trx.id), trx);
  } catch (error) {
    logAndExtract(error, OperationType.CREATE, path);
    throw error;
  }
}

function assertActiveOwner(
  actor: UserProfile | null | undefined,
  actionLabel: string
): UserProfile {
  if (!actor || !actor.isActive || actor.role !== 'owner') {
    throw new Error(
      `Akses ditolak: hanya akun Owner aktif yang dapat ${actionLabel}.`
    );
  }
  return actor;
}

function assertActiveStaff(
  actor: UserProfile | null | undefined,
  actionLabel: string
): UserProfile {
  if (!actor || !actor.isActive || (actor.role !== 'owner' && actor.role !== 'kasir')) {
    throw new Error(
      `Akses ditolak: akun aktif diperlukan untuk ${actionLabel}.`
    );
  }
  return actor;
}

export async function updateTransactionDoc(
  trx: Transaction,
  actor: UserProfile | null | undefined
): Promise<{ updatedAt: string; updatedBy: string }> {
  const owner = assertActiveOwner(actor, 'mengubah transaksi');
  const path = `${COLLECTIONS.TRANSACTIONS}/${trx.id}`;
  const updatedAt = trx.updatedAt || new Date().toISOString();
  const updatedBy = trx.updatedBy || owner.email || owner.name || owner.uid;

  if (!Array.isArray(trx.items) || trx.items.length === 0) {
    throw new Error('Transaksi harus memiliki minimal 1 item.');
  }
  if (!Number.isFinite(trx.total) || trx.total < 0) {
    throw new Error('Total transaksi tidak valid.');
  }

  try {
    await updateDoc(doc(db, COLLECTIONS.TRANSACTIONS, trx.id), {
      customerName: trx.customerName.trim() || 'Umum',
      note: (trx.note ?? '').trim(),
      paymentMethod: trx.paymentMethod,
      items: trx.items,
      total: trx.total,
      paid: trx.paid,
      change: trx.change,
      createdAt: trx.createdAt,
      isBackdated: Boolean(trx.isBackdated),
      recordedAt: trx.recordedAt ?? null,
      updatedAt,
      updatedBy,
    });
    return { updatedAt, updatedBy };
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteTransactionDoc(
  trxId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus transaksi');
  const path = `${COLLECTIONS.TRANSACTIONS}/${trxId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.TRANSACTIONS, trxId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Writes: Wallets & Mutations ----------

export async function upsertWalletDoc(wallet: WalletItem): Promise<void> {
  const path = `${COLLECTIONS.WALLETS}/${wallet.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.WALLETS, wallet.id), wallet);
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteWalletWithMutations(walletId: string): Promise<void> {
  const path = `${COLLECTIONS.WALLETS}/${walletId}`;
  try {
    const batch = writeBatch(db);
    const mutSnap = await getDocs(
      query(collection(db, COLLECTIONS.WALLET_MUTATIONS), where('walletId', '==', walletId))
    );
    mutSnap.forEach((d) => {
      batch.delete(d.ref);
    });
    batch.delete(doc(db, COLLECTIONS.WALLETS, walletId));
    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function createWalletMutationDoc(trx: WalletTransaction): Promise<void> {
  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${trx.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.WALLET_MUTATIONS, trx.id), trx);
  } catch (error) {
    logAndExtract(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function updateWalletMutationDoc(trx: WalletTransaction): Promise<void> {
  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${trx.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.WALLET_MUTATIONS, trx.id), {
      walletId: trx.walletId,
      type: trx.type,
      amount: trx.amount,
      expenseCategory: trx.expenseCategory,
      incomeSource: trx.incomeSource,
      date: trx.date,
      note: trx.note,
      proofUrl: trx.proofUrl ?? null,
    });
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteWalletMutationDoc(trxId: string): Promise<void> {
  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${trxId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.WALLET_MUTATIONS, trxId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Writes: Settings ----------

export async function saveSettingsDoc(
  partial: Partial<AppSettingsDoc>,
  updatedByUid?: string
): Promise<void> {
  const path = `${COLLECTIONS.SETTINGS}/${APP_SETTINGS_DOC_ID}`;
  try {
    const payload: Record<string, unknown> = {
      ...partial,
      updatedAt: new Date().toISOString(),
    };
    if (updatedByUid) {
      payload.updatedBy = updatedByUid;
    }
    await setDoc(doc(db, COLLECTIONS.SETTINGS, APP_SETTINGS_DOC_ID), payload, {
      merge: true,
    });
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------- Explicit Owner-Only Seed Action ----------

export interface SeedResult {
  categoriesAdded: number;
  menusAdded: number;
  walletsAdded: number;
  settingsInitialized: boolean;
}

/**
 * Seeds Sekop Purwakarta catalog data into Firestore ONLY for collections that
 * are currently empty. Never overwrites existing categories, menus, or wallets.
 */
export async function seedSekopCatalogToFirestore(
  updatedByUid?: string
): Promise<SeedResult> {
  const result: SeedResult = {
    categoriesAdded: 0,
    menusAdded: 0,
    walletsAdded: 0,
    settingsInitialized: false,
  };

  try {
    const [catSnap, menuSnap, walletSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, COLLECTIONS.CATEGORIES), limit(1))),
      getDocs(query(collection(db, COLLECTIONS.MENUS), limit(1))),
      getDocs(query(collection(db, COLLECTIONS.WALLETS), limit(1))),
      getDoc(doc(db, COLLECTIONS.SETTINGS, APP_SETTINGS_DOC_ID)),
    ]);

    const batch = writeBatch(db);

    if (catSnap.empty) {
      const cats = buildSeedCategories();
      cats.forEach((cat) => {
        batch.set(doc(db, COLLECTIONS.CATEGORIES, cat.id), cat);
      });
      result.categoriesAdded = cats.length;
    }

    if (menuSnap.empty) {
      const menus = buildSeedMenu();
      menus.forEach((m) => {
        batch.set(doc(db, COLLECTIONS.MENUS, m.id), m);
      });
      result.menusAdded = menus.length;
    }

    if (walletSnap.empty) {
      const seedWallets = buildSeedWallets();
      seedWallets.forEach((w) => {
        batch.set(doc(db, COLLECTIONS.WALLETS, w.id), w);
      });
      result.walletsAdded = seedWallets.length;
    }

    if (!settingsSnap.exists()) {
      batch.set(
        doc(db, COLLECTIONS.SETTINGS, APP_SETTINGS_DOC_ID),
        {
          storeName: 'Sekop Purwakarta',
          tagline: 'Seduhan Tenang di Sela Hari',
          paperSize: '58mm',
          qrisImage: null,
          expenseCategories: [...DEFAULT_EXPENSE_CATEGORIES],
          updatedAt: new Date().toISOString(),
          ...(updatedByUid ? { updatedBy: updatedByUid } : {}),
        },
        { merge: true }
      );
      result.settingsInitialized = true;
    }

    await batch.commit();
    return result;
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, 'seed_sekop_catalog');
    throw error;
  }
}

// ---------- Real-time Listeners: Employees & Attendance (Owner Only) ----------

export function subscribeEmployees({
  onData,
  onError,
}: SnapshotCallbacks<EmployeeItem>): Unsubscribe {
  const path = COLLECTIONS.EMPLOYEES;
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as EmployeeItem),
          id: d.id,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeEmployeeAttendance({
  onData,
  onError,
}: SnapshotCallbacks<EmployeeAttendance>): Unsubscribe {
  const path = COLLECTIONS.EMPLOYEE_ATTENDANCE;
  const q = query(
    collection(db, path),
    orderBy('date', 'desc'),
    limit(1000)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) => ({
        ...(d.data() as EmployeeAttendance),
        id: d.id,
      }));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

// ---------- Writes: Employees & Attendance (Owner Only) ----------

export async function upsertEmployeeDoc(employee: EmployeeItem): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEES}/${employee.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.EMPLOYEES, employee.id), employee);
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function renameEmployeeWithAttendanceSync(
  oldName: string,
  updated: EmployeeItem
): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEES}/${updated.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COLLECTIONS.EMPLOYEES, updated.id), updated);

    if (oldName !== updated.name) {
      const attSnap = await getDocs(
        query(
          collection(db, COLLECTIONS.EMPLOYEE_ATTENDANCE),
          where('employeeId', '==', updated.id)
        )
      );
      attSnap.forEach((d) => {
        batch.update(d.ref, { employeeName: updated.name });
      });
    }

    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteEmployeeWithAttendance(employeeId: string): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEES}/${employeeId}`;
  try {
    const batch = writeBatch(db);
    const attSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.EMPLOYEE_ATTENDANCE),
        where('employeeId', '==', employeeId)
      )
    );
    attSnap.forEach((d) => {
      batch.delete(d.ref);
    });
    batch.delete(doc(db, COLLECTIONS.EMPLOYEES, employeeId));
    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function upsertAttendanceDoc(record: EmployeeAttendance): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEE_ATTENDANCE}/${record.id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.EMPLOYEE_ATTENDANCE, record.id), record);
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function deleteAttendanceDoc(recordId: string): Promise<void> {
  const path = `${COLLECTIONS.EMPLOYEE_ATTENDANCE}/${recordId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.EMPLOYEE_ATTENDANCE, recordId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Attendance Settings (settings/attendance) ----------

export function subscribeAttendanceSettings(
  onData: (settings: AttendanceSettings | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = `${COLLECTIONS.SETTINGS}/${ATTENDANCE_SETTINGS_DOC_ID}`;
  return onSnapshot(
    doc(db, COLLECTIONS.SETTINGS, ATTENDANCE_SETTINGS_DOC_ID),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.exists()
          ? normalizeAttendanceSettings(snap.data() as Partial<AttendanceSettings>)
          : null,
        snap.metadata.fromCache
      );
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.GET, path);
      onError(error, msg);
    }
  );
}

export async function saveAttendanceSettingsDoc(
  settings: AttendanceSettings,
  actor: UserProfile | null | undefined
): Promise<AttendanceSettings> {
  const owner = assertActiveOwner(actor, 'mengubah pengaturan jam absen');
  const path = `${COLLECTIONS.SETTINGS}/${ATTENDANCE_SETTINGS_DOC_ID}`;
  const clean = normalizeAttendanceSettings(settings);
  const payload: AttendanceSettings = {
    ...clean,
    updatedAt: new Date().toISOString(),
    updatedBy: owner.email || owner.name || owner.uid,
  };
  try {
    await setDoc(doc(db, COLLECTIONS.SETTINGS, ATTENDANCE_SETTINGS_DOC_ID), payload, {
      merge: true,
    });
    return payload;
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------- Self-Employee Link Listener (Non-Owner Read Own Linked Doc) ----------

export function subscribeMyEmployeeDoc(
  userUid: string,
  onData: (employee: EmployeeItem | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = COLLECTIONS.EMPLOYEES;
  const q = query(
    collection(db, path),
    where('linkedUid', '==', userUid),
    limit(1)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const first = snap.docs[0];
      onData(
        first
          ? ({
              ...(first.data() as EmployeeItem),
              id: first.id,
            })
          : null,
        snap.metadata.fromCache
      );
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

// ---------- Selfie Attendance Submissions (attendanceSubmissions) ----------

export function subscribeAttendanceSubmissions(
  userProfile: UserProfile,
  { onData, onError }: SnapshotCallbacks<AttendanceSubmission>
): Unsubscribe {
  const path = COLLECTIONS.ATTENDANCE_SUBMISSIONS;
  const isOwner = userProfile.isActive && userProfile.role === 'owner';
  const q = isOwner
    ? query(collection(db, path), orderBy('submittedAt', 'desc'), limit(300))
    : query(
        collection(db, path),
        where('userUid', '==', userProfile.uid),
        limit(60)
      );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as AttendanceSubmission),
          id: d.id,
        }))
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export async function createAttendanceSubmissionDoc(
  submission: AttendanceSubmission,
  actor: UserProfile | null | undefined
): Promise<AttendanceSubmission> {
  const staff = assertActiveStaff(actor, 'mengirim pengajuan absen');
  const expectedId = buildAttendanceSubmissionId(submission.date, staff.uid);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(submission.date)) {
    throw new Error('Format tanggal absen tidak valid.');
  }
  if (
    typeof submission.selfieUrl !== 'string' ||
    !submission.selfieUrl.startsWith('data:image/') ||
    submission.selfieUrl.length > 400_000
  ) {
    throw new Error('Foto selfie wajib diambil dan tidak boleh melebihi batas ukuran.');
  }

  const cleanPayload: AttendanceSubmission = {
    id: expectedId,
    date: submission.date,
    submittedAt: submission.submittedAt || new Date().toISOString(),
    userUid: staff.uid,
    userEmail: staff.email || '',
    employeeId: submission.employeeId ?? null,
    employeeName: submission.employeeName.trim() || staff.name || 'Karyawan',
    status: 'pending',
    isLate: Boolean(submission.isLate),
    lateMinutes: Math.max(0, Math.round(Number(submission.lateMinutes) || 0)),
    selfieUrl: submission.selfieUrl,
    dailyWage: Math.max(0, Math.round(Number(submission.dailyWage) || 0)),
    mealAllowance: Math.max(0, Math.round(Number(submission.mealAllowance) || 0)),
    incentive: Math.max(0, Math.round(Number(submission.incentive) || 0)),
    total: Math.max(
      0,
      Math.round(
        (Number(submission.dailyWage) || 0) +
          (Number(submission.mealAllowance) || 0) +
          (Number(submission.incentive) || 0)
      )
    ),
    employeeNote: (submission.employeeNote || '').trim().slice(0, 300),
    ownerNote: '',
    reviewedAt: null,
    reviewedBy: null,
    attendanceRecordId: null,
  };

  const path = `${COLLECTIONS.ATTENDANCE_SUBMISSIONS}/${expectedId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ATTENDANCE_SUBMISSIONS, expectedId), cleanPayload);
    return cleanPayload;
  } catch (error) {
    logAndExtract(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function approveAttendanceSubmissionBatch(
  submission: AttendanceSubmission,
  attendanceRecord: EmployeeAttendance,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{ reviewedAt: string; reviewedBy: string; ownerNote: string }> {
  const owner = assertActiveOwner(actor, 'menyetujui pengajuan absen');
  const reviewedAt = new Date().toISOString();
  const reviewedBy = owner.email || owner.name || owner.uid;
  const cleanNote = ownerNote.trim().slice(0, 300);

  const safeDaily = Math.max(0, Math.round(Number(attendanceRecord.dailyWage) || 0));
  const safeMeal = Math.max(0, Math.round(Number(attendanceRecord.mealAllowance) || 0));
  const safeIncentive = Math.max(0, Math.round(Number(attendanceRecord.incentive) || 0));
  const safeTotal = safeDaily + safeMeal + safeIncentive;

  const finalAttendance: EmployeeAttendance = {
    ...attendanceRecord,
    userUid: submission.userUid,
    status: 'hadir',
    dailyWage: safeDaily,
    mealAllowance: safeMeal,
    incentive: safeIncentive,
    total: safeTotal,
    submissionId: submission.id,
    updatedAt: reviewedAt,
  };

  const path = `${COLLECTIONS.ATTENDANCE_SUBMISSIONS}/${submission.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, COLLECTIONS.ATTENDANCE_SUBMISSIONS, submission.id), {
      status: 'approved',
      employeeId: finalAttendance.employeeId,
      employeeName: finalAttendance.employeeName,
      dailyWage: safeDaily,
      mealAllowance: safeMeal,
      incentive: safeIncentive,
      total: safeTotal,
      ownerNote: cleanNote,
      reviewedAt,
      reviewedBy,
      attendanceRecordId: finalAttendance.id,
    });
    batch.set(
      doc(db, COLLECTIONS.EMPLOYEE_ATTENDANCE, finalAttendance.id),
      finalAttendance
    );
    await batch.commit();
    return { reviewedAt, reviewedBy, ownerNote: cleanNote };
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function rejectAttendanceSubmissionDoc(
  submissionId: string,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{ reviewedAt: string; reviewedBy: string; ownerNote: string }> {
  const owner = assertActiveOwner(actor, 'menolak pengajuan absen');
  const reviewedAt = new Date().toISOString();
  const reviewedBy = owner.email || owner.name || owner.uid;
  const cleanNote = ownerNote.trim().slice(0, 300);
  const path = `${COLLECTIONS.ATTENDANCE_SUBMISSIONS}/${submissionId}`;

  try {
    await updateDoc(doc(db, COLLECTIONS.ATTENDANCE_SUBMISSIONS, submissionId), {
      status: 'rejected',
      ownerNote: cleanNote,
      reviewedAt,
      reviewedBy,
    });
    return { reviewedAt, reviewedBy, ownerNote: cleanNote };
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteAttendanceSubmissionDoc(
  submissionId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus pengajuan absen');
  const path = `${COLLECTIONS.ATTENDANCE_SUBMISSIONS}/${submissionId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ATTENDANCE_SUBMISSIONS, submissionId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Kasir User Profiles & Personal Attendance Listeners ----------

export function subscribeCashierUsers({
  onData,
  onError,
}: SnapshotCallbacks<UserProfile>): Unsubscribe {
  const path = COLLECTIONS.USERS;
  const q = query(
    collection(db, path),
    where('role', '==', 'kasir'),
    limit(200)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list: UserProfile[] = snap.docs
        .map((d) => {
          const data = d.data() as Partial<UserProfile>;
          return {
            uid: d.id,
            email: typeof data.email === 'string' ? data.email : '',
            name:
              typeof data.name === 'string' && data.name.trim()
                ? data.name.trim()
                : 'Kasir',
            role: 'kasir' as UserRole,
            isActive: data.isActive !== false,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeMyEmployeeAttendance(
  userUid: string,
  { onData, onError }: SnapshotCallbacks<EmployeeAttendance>
): Unsubscribe {
  const path = COLLECTIONS.EMPLOYEE_ATTENDANCE;
  const q = query(
    collection(db, path),
    where('userUid', '==', userUid),
    limit(300)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          ...(d.data() as EmployeeAttendance),
          id: d.id,
        }))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface CashierRegistrationPayload {
  uid: string;
  email: string;
  name: string;
  isActive: boolean;
  dailyWage: number | null;
  mealAllowance: number | null;
  defaultIncentive: number | null;
}

/**
 * Links an already-created Firebase Auth user UID as a kasir profile in users/{uid}
 * and creates/updates the corresponding employees doc atomically without signing out Owner.
 */
export async function registerCashierProfileAndEmployeeBatch(
  payload: CashierRegistrationPayload,
  existingEmployees: EmployeeItem[],
  actor: UserProfile | null | undefined
): Promise<{ profile: UserProfile; employee: EmployeeItem }> {
  const owner = assertActiveOwner(actor, 'mendaftarkan profil kasir');
  const uid = payload.uid.trim();
  const email = payload.email.trim().toLowerCase();
  const name = payload.name.trim();

  if (!uid || uid.length < 6 || /\s/.test(uid)) {
    throw new Error('UID Firebase Auth tidak valid (minimal 6 karakter tanpa spasi).');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Alamat email kasir tidak valid.');
  }
  if (!name) {
    throw new Error('Nama lengkap kasir wajib diisi.');
  }

  const userRef = doc(db, COLLECTIONS.USERS, uid);
  const existingUserSnap = await getDoc(userRef);
  if (existingUserSnap.exists()) {
    const existingData = existingUserSnap.data() as Partial<UserProfile>;
    if (existingData.role === 'owner') {
      throw new Error('UID ini terdaftar sebagai akun Owner dan tidak dapat diubah menjadi kasir.');
    }
  }

  const nowIso = new Date().toISOString();
  const profile: UserProfile = {
    uid,
    email,
    name,
    role: 'kasir',
    isActive: payload.isActive,
  };

  const matchedEmp = existingEmployees.find((e) => e.linkedUid === uid);
  const employee: EmployeeItem = {
    id: matchedEmp ? matchedEmp.id : `emp_${uid}`,
    name,
    isActive: payload.isActive,
    createdAt: matchedEmp ? matchedEmp.createdAt : nowIso,
    linkedUid: uid,
    dailyWage: payload.dailyWage,
    mealAllowance: payload.mealAllowance,
    defaultIncentive: payload.defaultIncentive,
  };

  try {
    const batch = writeBatch(db);
    batch.set(
      userRef,
      {
        ...profile,
        updatedAt: nowIso,
        updatedBy: owner.email || owner.name || owner.uid,
      },
      { merge: true }
    );
    batch.set(doc(db, COLLECTIONS.EMPLOYEES, employee.id), employee, { merge: true });
    await batch.commit();
    return { profile, employee };
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, `${COLLECTIONS.USERS}/${uid}`);
    throw error;
  }
}

export async function updateCashierProfileAndWageBatch(
  cashier: UserProfile,
  employee: EmployeeItem,
  oldName: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  const owner = assertActiveOwner(actor, 'memperbarui profil & tarif kasir');
  const nowIso = new Date().toISOString();
  const path = `${COLLECTIONS.USERS}/${cashier.uid}`;

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, COLLECTIONS.USERS, cashier.uid),
      {
        uid: cashier.uid,
        email: cashier.email,
        name: cashier.name,
        role: 'kasir',
        isActive: cashier.isActive,
        updatedAt: nowIso,
        updatedBy: owner.email || owner.name || owner.uid,
      },
      { merge: true }
    );
    batch.set(
      doc(db, COLLECTIONS.EMPLOYEES, employee.id),
      {
        ...employee,
        linkedUid: cashier.uid,
        name: cashier.name,
        isActive: cashier.isActive,
      },
      { merge: true }
    );

    if (oldName !== cashier.name) {
      const attSnap = await getDocs(
        query(
          collection(db, COLLECTIONS.EMPLOYEE_ATTENDANCE),
          where('employeeId', '==', employee.id)
        )
      );
      attSnap.forEach((d) => {
        batch.update(d.ref, {
          employeeName: cashier.name,
          userUid: cashier.uid,
        });
      });
    }

    await batch.commit();
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}



