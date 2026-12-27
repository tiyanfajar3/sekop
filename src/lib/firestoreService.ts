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
import { sortCategories } from '../utils/storage';

export const COLLECTIONS = {
  CATEGORIES: 'categories',
  MENUS: 'menus',
  TRANSACTIONS: 'transactions',
  WALLETS: 'wallets',
  WALLET_MUTATIONS: 'walletMutations',
  EMPLOYEES: 'employees',
  EMPLOYEE_ATTENDANCE: 'employeeAttendance',
  SETTINGS: 'settings',
  USERS: 'users',
} as const;

export const APP_SETTINGS_DOC_ID = 'app';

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

export async function updateTransactionDoc(trx: Transaction): Promise<void> {
  const path = `${COLLECTIONS.TRANSACTIONS}/${trx.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.TRANSACTIONS, trx.id), {
      customerName: trx.customerName,
      note: trx.note ?? '',
      paymentMethod: trx.paymentMethod,
      items: trx.items,
      total: trx.total,
      paid: trx.paid,
      change: trx.change,
      createdAt: trx.createdAt,
      isBackdated: Boolean(trx.isBackdated),
      recordedAt: trx.recordedAt ?? null,
    });
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteTransactionDoc(trxId: string): Promise<void> {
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

