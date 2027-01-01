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
  runTransaction,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { auth, db, OperationType, buildFirestoreErrorInfo } from './firebase';
import {
  AnnouncementItem,
  AnnouncementMenuAction,
  AnnouncementType,
  AppSettingsDoc,
  ApprovalRequest,
  ApprovalRequestStatus,
  ApprovalRequestTransactionState,
  AttendanceRejectionHistoryItem,
  AttendanceSettings,
  AttendanceSubmission,
  AuditAction,
  AuditLogEntry,
  BankInfo,
  CashierWallet,
  CashierWalletMutation,
  CashierWalletMutationType,
  CategoryItem,
  EmployeeAttendance,
  EmployeeItem,
  IncentiveSettings,
  KasirNote,
  KasirNotePriority,
  KasirNoteTarget,
  MenuItem,
  OwnerNote,
  OwnerNoteStatus,
  PaymentMethod,
  SecuritySettings,
  SocialLinkItem,
  SocialPlatform,
  StockItem,
  StockOpnameEntry,
  StockOpnameLog,
  StockOpnameSession,
  StockOpnameSessionItem,
  StockOpnameSessionStatus,
  StockOpnameSubmission,
  StockOpnameSubmissionStatus,
  StockUnit,
  Transaction,
  TransactionItem,
  UserProfile,
  UserRole,
  WalletItem,
  WalletNote,
  WalletTransaction,
  WalletWithdrawRequest,
  WithdrawMethod,
  WithdrawRequestStatus,
} from '../types';
import {
  buildSeedCategories,
  buildSeedMenu,
  buildSeedWallets,
  DEFAULT_EXPENSE_CATEGORIES,
} from '../data/seed';
import {
  normalizeAttendanceSettings,
  normalizeSecuritySettings,
  sortCategories,
} from '../utils/storage';
import { buildAttendanceSubmissionId } from '../utils/attendance';

export const COLLECTIONS = {
  CATEGORIES: 'categories',
  MENUS: 'menus',
  TRANSACTIONS: 'transactions',
  WALLETS: 'wallets',
  WALLET_MUTATIONS: 'walletMutations',
  WALLET_NOTES: 'walletNotes',
  CASHIER_WALLETS: 'cashierWallets',
  CASHIER_WALLET_MUTATIONS: 'cashierWalletMutations',
  WALLET_WITHDRAW_REQUESTS: 'walletWithdrawRequests',
  OWNER_NOTES: 'ownerNotes',
  STOCK_ITEMS: 'stockItems',
  STOCK_OPNAME_LOGS: 'stockOpnameLogs',
  STOCK_OPNAME_SUBMISSIONS: 'stockOpnameSubmissions',
  STOCK_OPNAME_SESSIONS: 'stockOpnameSessions',
  APPROVAL_REQUESTS: 'approvalRequests',
  EMPLOYEES: 'employees',
  EMPLOYEE_ATTENDANCE: 'employeeAttendance',
  ATTENDANCE_SUBMISSIONS: 'attendanceSubmissions',
  SETTINGS: 'settings',
  USERS: 'users',
  KASIR_NOTES: 'kasirNotes',
  ANNOUNCEMENTS: 'announcements',
  AUDIT_LOGS: 'auditLogs',
} as const;

export const APP_SETTINGS_DOC_ID = 'app';
export const ATTENDANCE_SETTINGS_DOC_ID = 'attendance';
export const SECURITY_SETTINGS_DOC_ID = 'security';
export const INCENTIVE_SETTINGS_DOC_ID = 'incentive';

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
        photoUrl: readNormalizedAvatar(data),
        socialLinks: normalizeSocialLinks(data.socialLinks),
        mustChangePassword: data.mustChangePassword === true,
        resetRequestedAt:
          typeof data.resetRequestedAt === 'string' ? data.resetRequestedAt : null,
        resetRequestedBy:
          typeof data.resetRequestedBy === 'string' ? data.resetRequestedBy : null,
        resetCompletedAt:
          typeof data.resetCompletedAt === 'string' ? data.resetCompletedAt : null,
        lastSeenAnnouncementAt:
          typeof data.lastSeenAnnouncementAt === 'string'
            ? data.lastSeenAnnouncementAt
            : null,
        bankInfo: normalizeBankInfo(data.bankInfo),
        canInputStockOpname: data.canInputStockOpname === true,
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
            photoUrl: readNormalizedAvatar(data),
            socialLinks: normalizeSocialLinks(data.socialLinks),
            mustChangePassword: data.mustChangePassword === true,
            resetRequestedAt:
              typeof data.resetRequestedAt === 'string' ? data.resetRequestedAt : null,
            resetRequestedBy:
              typeof data.resetRequestedBy === 'string' ? data.resetRequestedBy : null,
            resetCompletedAt:
              typeof data.resetCompletedAt === 'string' ? data.resetCompletedAt : null,
            lastSeenAnnouncementAt:
              typeof data.lastSeenAnnouncementAt === 'string'
                ? data.lastSeenAnnouncementAt
                : null,
            bankInfo: normalizeBankInfo(data.bankInfo),
            canInputStockOpname: data.canInputStockOpname === true,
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

export interface WalletTransferPayload {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  proofUrl?: string | null;
}

export interface WalletTransferResult {
  transferGroupId: string;
  outMutation: WalletTransaction;
  inMutation: WalletTransaction;
  fromWalletName: string;
  toWalletName: string;
}

/**
 * Atomically executes an Owner-only transfer between two wallets using runTransaction:
 * 1) Verifies both wallets exist and are distinct.
 * 2) Writes linked transfer_out (source wallet) & transfer_in (target wallet) sharing transferGroupId.
 * 3) Appends an auditLogs entry with actor identity from users/{uid}.
 */
export async function createWalletTransferAtomic(
  payload: WalletTransferPayload,
  actor: UserProfile | null | undefined
): Promise<WalletTransferResult> {
  const owner = assertActiveOwner(actor, 'melakukan transfer antar dompet');
  const fromWalletId = payload.fromWalletId.trim();
  const toWalletId = payload.toWalletId.trim();
  const cleanAmount = Math.round(Number(payload.amount));

  if (!fromWalletId || !toWalletId) {
    throw new Error('Pilih dompet asal dan dompet tujuan.');
  }
  if (fromWalletId === toWalletId) {
    throw new Error('Dompet asal dan dompet tujuan tidak boleh sama.');
  }
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Nominal transfer harus lebih dari Rp 0.');
  }
  if (!payload.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    throw new Error('Tanggal transfer wajib valid (YYYY-MM-DD).');
  }
  const cleanProofUrl =
    payload.proofUrl && typeof payload.proofUrl === 'string' && payload.proofUrl.startsWith('data:image/')
      ? payload.proofUrl
      : null;

  const cleanNote = payload.note.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const rand = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now();
  const transferGroupId = `wtrf_${stamp}_${rand}`;
  const outId = `wtrx_${stamp}_out_${rand}`;
  const inId = `wtrx_${stamp}_in_${rand}`;
  const auditId = `log_${stamp}_${rand}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);

  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${transferGroupId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const fromRef = doc(db, COLLECTIONS.WALLETS, fromWalletId);
      const toRef = doc(db, COLLECTIONS.WALLETS, toWalletId);

      const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);
      if (!fromSnap.exists()) {
        throw new Error('Dompet asal tidak ditemukan di Firestore.');
      }
      if (!toSnap.exists()) {
        throw new Error('Dompet tujuan tidak ditemukan di Firestore.');
      }

      const fromWalletName = String(fromSnap.data().name ?? 'Dompet Asal').trim().slice(0, 120);
      const toWalletName = String(toSnap.data().name ?? 'Dompet Tujuan').trim().slice(0, 120);

      const outMutation: WalletTransaction = {
        id: outId,
        walletId: fromWalletId,
        type: 'transfer_out',
        amount: cleanAmount,
        expenseCategory: 'Transfer Keluar',
        incomeSource: '',
        date: payload.date,
        note: cleanNote || `Transfer ke ${toWalletName}`,
        ...(cleanProofUrl ? { proofUrl: cleanProofUrl } : {}),
        transferGroupId,
        counterpartWalletId: toWalletId,
        counterpartWalletName: toWalletName,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };

      const inMutation: WalletTransaction = {
        id: inId,
        walletId: toWalletId,
        type: 'transfer_in',
        amount: cleanAmount,
        expenseCategory: '',
        incomeSource: 'Transfer Masuk',
        date: payload.date,
        note: cleanNote || `Transfer dari ${fromWalletName}`,
        ...(cleanProofUrl ? { proofUrl: cleanProofUrl } : {}),
        transferGroupId,
        counterpartWalletId: fromWalletId,
        counterpartWalletName: fromWalletName,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'wallet_transfer.create',
        targetType: COLLECTIONS.WALLET_MUTATIONS,
        targetId: transferGroupId,
        summary: `Transfer dari ${fromWalletName} ke ${toWalletName} · Rp ${cleanAmount.toLocaleString('id-ID')}${cleanNote ? ` (${cleanNote})` : ''}`.slice(0, 400),
        createdAt: nowIso,
      };

      tx.set(doc(db, COLLECTIONS.WALLET_MUTATIONS, outId), outMutation);
      tx.set(doc(db, COLLECTIONS.WALLET_MUTATIONS, inId), inMutation);
      tx.set(doc(db, COLLECTIONS.AUDIT_LOGS, auditId), auditEntry);

      return {
        transferGroupId,
        outMutation,
        inMutation,
        fromWalletName,
        toWalletName,
      };
    });
  } catch (error) {
    logAndExtract(error, OperationType.WRITE, path);
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      throw new Error(
        'Izin transfer dompet ditolak oleh Firestore Rules. Buka menu Pengaturan Owner, klik "Salin Firestore Rules", lalu tempel dan Publish di Firebase Console (sekop-f4079 → Firestore Database → Rules).'
      );
    }
    throw error;
  }
}

/**
 * Deletes both paired transfer_out & transfer_in mutations sharing a transferGroupId atomically.
 */
export async function deleteWalletTransferPairDoc(
  transferGroupId: string,
  fallbackDocId: string
): Promise<string[]> {
  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${transferGroupId}`;
  try {
    const q = query(
      collection(db, COLLECTIONS.WALLET_MUTATIONS),
      where('transferGroupId', '==', transferGroupId)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    const deletedIds: string[] = [];

    if (snap.empty) {
      batch.delete(doc(db, COLLECTIONS.WALLET_MUTATIONS, fallbackDocId));
      deletedIds.push(fallbackDocId);
    } else {
      snap.forEach((docSnap) => {
        batch.delete(docSnap.ref);
        deletedIds.push(docSnap.id);
      });
    }
    await batch.commit();
    return deletedIds;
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
    attemptCount: 1,
    previousRejections: [],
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

export async function resubmitAttendanceSubmissionDoc(
  existing: AttendanceSubmission,
  nextSubmission: AttendanceSubmission,
  actor: UserProfile | null | undefined
): Promise<AttendanceSubmission> {
  const staff = assertActiveStaff(actor, 'mengajukan ulang absen');
  const expectedId = buildAttendanceSubmissionId(existing.date, staff.uid);

  if (existing.userUid !== staff.uid || existing.id !== expectedId) {
    throw new Error('Anda hanya dapat mengajukan ulang absen milik akun sendiri.');
  }
  if (existing.status !== 'rejected') {
    throw new Error('Pengajuan ulang hanya tersedia jika absen sebelumnya berstatus Ditolak.');
  }
  if (
    typeof nextSubmission.selfieUrl !== 'string' ||
    !nextSubmission.selfieUrl.startsWith('data:image/') ||
    nextSubmission.selfieUrl.length > 400_000
  ) {
    throw new Error('Foto selfie terbaru wajib diambil dan tidak boleh melebihi batas ukuran.');
  }

  const prevAttempt =
    typeof existing.attemptCount === 'number' && existing.attemptCount >= 1
      ? Math.round(existing.attemptCount)
      : 1;
  const nextAttempt = prevAttempt + 1;

  const rejectionSnapshot: AttendanceRejectionHistoryItem = {
    attempt: prevAttempt,
    submittedAt: existing.submittedAt || new Date().toISOString(),
    reviewedAt: existing.reviewedAt ?? null,
    reviewedBy: existing.reviewedBy ?? null,
    ownerNote: (existing.ownerNote || '').trim().slice(0, 300),
  };

  const prevHistory = Array.isArray(existing.previousRejections)
    ? existing.previousRejections
    : [];
  const nextHistory = [...prevHistory, rejectionSnapshot].slice(-15);

  const updatedPayload: AttendanceSubmission = {
    id: expectedId,
    date: existing.date,
    submittedAt: nextSubmission.submittedAt || new Date().toISOString(),
    userUid: staff.uid,
    userEmail: staff.email || existing.userEmail || '',
    employeeId: nextSubmission.employeeId ?? existing.employeeId ?? null,
    employeeName: nextSubmission.employeeName.trim() || staff.name || existing.employeeName,
    status: 'pending',
    isLate: Boolean(nextSubmission.isLate),
    lateMinutes: Math.max(0, Math.round(Number(nextSubmission.lateMinutes) || 0)),
    selfieUrl: nextSubmission.selfieUrl,
    dailyWage: Math.max(0, Math.round(Number(nextSubmission.dailyWage) || 0)),
    mealAllowance: Math.max(0, Math.round(Number(nextSubmission.mealAllowance) || 0)),
    incentive: Math.max(0, Math.round(Number(nextSubmission.incentive) || 0)),
    total: Math.max(
      0,
      Math.round(
        (Number(nextSubmission.dailyWage) || 0) +
          (Number(nextSubmission.mealAllowance) || 0) +
          (Number(nextSubmission.incentive) || 0)
      )
    ),
    employeeNote: (nextSubmission.employeeNote || '').trim().slice(0, 300),
    ownerNote: '',
    reviewedAt: null,
    reviewedBy: null,
    attendanceRecordId: null,
    attemptCount: nextAttempt,
    previousRejections: nextHistory,
  };

  const path = `${COLLECTIONS.ATTENDANCE_SUBMISSIONS}/${expectedId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ATTENDANCE_SUBMISSIONS, expectedId), {
      submittedAt: updatedPayload.submittedAt,
      employeeId: updatedPayload.employeeId,
      employeeName: updatedPayload.employeeName,
      userEmail: updatedPayload.userEmail,
      status: 'pending',
      isLate: updatedPayload.isLate,
      lateMinutes: updatedPayload.lateMinutes,
      selfieUrl: updatedPayload.selfieUrl,
      dailyWage: updatedPayload.dailyWage,
      mealAllowance: updatedPayload.mealAllowance,
      incentive: updatedPayload.incentive,
      total: updatedPayload.total,
      employeeNote: updatedPayload.employeeNote,
      ownerNote: '',
      reviewedAt: null,
      reviewedBy: null,
      attendanceRecordId: null,
      attemptCount: nextAttempt,
      previousRejections: nextHistory,
    });
    return updatedPayload;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      console.warn('Attendance resubmission blocked by Firestore Rules:', path);
      throw new Error(
        'Izin pengajuan ulang absen belum aktif di project sekop-f4079. Minta Owner klik "Salin Firestore Rules" di Pengaturan → tempel & Publish di Firebase Console.'
      );
    }
    logAndExtract(error, OperationType.UPDATE, path);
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
            photoUrl: readNormalizedAvatar(data),
            socialLinks: normalizeSocialLinks(data.socialLinks),
            mustChangePassword: data.mustChangePassword === true,
            resetRequestedAt:
              typeof data.resetRequestedAt === 'string' ? data.resetRequestedAt : null,
            resetRequestedBy:
              typeof data.resetRequestedBy === 'string' ? data.resetRequestedBy : null,
            resetCompletedAt:
              typeof data.resetCompletedAt === 'string' ? data.resetCompletedAt : null,
            bankInfo: normalizeBankInfo(data.bankInfo),
            canInputStockOpname: data.canInputStockOpname === true,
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

  const existingUserData = existingUserSnap.exists()
    ? (existingUserSnap.data() as Partial<UserProfile>)
    : null;
  const nowIso = new Date().toISOString();
  const profile: UserProfile = {
    uid,
    email,
    name,
    role: 'kasir',
    isActive: payload.isActive,
    canInputStockOpname: existingUserData?.canInputStockOpname === true,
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

export async function updateCashierStockOpnamePermissionDoc(
  cashier: UserProfile,
  canInputStockOpname: boolean,
  actor: UserProfile | null | undefined
): Promise<void> {
  const owner = assertActiveOwner(actor, 'mengubah izin Stock Opname kasir');
  const path = `${COLLECTIONS.USERS}/${cashier.uid}`;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, cashier.uid), {
      canInputStockOpname,
      updatedAt: nowIso,
      updatedBy: owner.email || owner.name || owner.uid,
    });
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

// ---------- Audit Logs (Append-only, Owner read) ----------

export interface AuditEventInput {
  action: AuditAction;
  targetType: string;
  targetId: string;
  summary: string;
}

/**
 * Centralized audit logger writing immutable events to auditLogs/{logId}.
 * Fails softly (warns in console) so live POS operations are never blocked
 * by transient offline states or pending Firestore rules updates.
 */
export async function logAuditEvent(
  actor: UserProfile | null | undefined,
  event: AuditEventInput
): Promise<void> {
  if (!actor || !actor.uid || !actor.isActive) return;
  if (!auth.currentUser || auth.currentUser.uid !== actor.uid) return;

  const nowIso = new Date().toISOString();
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const entry: AuditLogEntry = {
    id,
    actorUid: actor.uid,
    actorName: (actor.name || actor.email || 'Pengguna').trim().slice(0, 120),
    actorRole: actor.role === 'owner' ? 'owner' : 'kasir',
    action: event.action,
    targetType: event.targetType.trim().slice(0, 60) || 'system',
    targetId: event.targetId.trim().slice(0, 160) || '-',
    summary: event.summary.trim().slice(0, 400) || event.action,
    createdAt: nowIso,
  };

  try {
    await setDoc(doc(db, COLLECTIONS.AUDIT_LOGS, id), entry);
  } catch (error) {
    console.warn(
      'Audit log write skipped:',
      error instanceof Error ? error.message : String(error)
    );
  }
}

export function subscribeAuditLogs({
  onData,
  onError,
}: SnapshotCallbacks<AuditLogEntry>): Unsubscribe {
  const path = COLLECTIONS.AUDIT_LOGS;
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
        ...(d.data() as AuditLogEntry),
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

// ---------- Kasir Dashboard Notes (Owner CRUD, Kasir targeted read) ----------

function normalizeKasirNote(id: string, raw: Partial<KasirNote>): KasirNote {
  const priority: KasirNotePriority =
    raw.priority === 'urgent'
      ? 'urgent'
      : raw.priority === 'important'
        ? 'important'
        : 'info';
  const targetType: KasirNoteTarget = raw.targetType === 'specific' ? 'specific' : 'all';
  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    priority,
    targetType,
    targetUid:
      targetType === 'specific' && typeof raw.targetUid === 'string' ? raw.targetUid : null,
    targetName:
      targetType === 'specific' && typeof raw.targetName === 'string' ? raw.targetName : null,
    isActive: raw.isActive !== false,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName: typeof raw.createdByName === 'string' ? raw.createdByName : 'Owner',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : 'Owner',
  };
}

export function subscribeKasirNotes({
  onData,
  onError,
}: SnapshotCallbacks<KasirNote>): Unsubscribe {
  const path = COLLECTIONS.KASIR_NOTES;
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeKasirNote(d.id, d.data() as Partial<KasirNote>))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

/**
 * Subscribes a kasir strictly to active notes targeted to "all" or their own UID.
 * Uses two equality queries so Firestore Rules can prove authorization without composite indexes.
 */
export function subscribeMyKasirNotes(
  userUid: string,
  { onData, onError }: SnapshotCallbacks<KasirNote>
): Unsubscribe {
  const path = COLLECTIONS.KASIR_NOTES;
  let allNotes: KasirNote[] = [];
  let myNotes: KasirNote[] = [];
  let allFromCache = true;
  let myFromCache = true;

  const emit = () => {
    const merged = new Map<string, KasirNote>();
    for (const n of allNotes) merged.set(n.id, n);
    for (const n of myNotes) merged.set(n.id, n);
    const list = Array.from(merged.values()).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    onData(list, allFromCache && myFromCache);
  };

  const qAll = query(
    collection(db, path),
    where('isActive', '==', true),
    where('targetType', '==', 'all'),
    limit(50)
  );
  const qMine = query(
    collection(db, path),
    where('isActive', '==', true),
    where('targetUid', '==', userUid),
    limit(50)
  );

  const unsubAll = onSnapshot(
    qAll,
    { includeMetadataChanges: true },
    (snap) => {
      allNotes = snap.docs.map((d) => normalizeKasirNote(d.id, d.data() as Partial<KasirNote>));
      allFromCache = snap.metadata.fromCache;
      emit();
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );

  const unsubMine = onSnapshot(
    qMine,
    { includeMetadataChanges: true },
    (snap) => {
      myNotes = snap.docs.map((d) => normalizeKasirNote(d.id, d.data() as Partial<KasirNote>));
      myFromCache = snap.metadata.fromCache;
      emit();
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );

  return () => {
    unsubAll();
    unsubMine();
  };
}

export interface KasirNotePayload {
  title: string;
  content: string;
  priority: KasirNotePriority;
  targetType: KasirNoteTarget;
  targetUid: string | null;
  targetName: string | null;
  isActive: boolean;
}

export async function createKasirNoteDoc(
  payload: KasirNotePayload,
  actor: UserProfile | null | undefined
): Promise<KasirNote> {
  const owner = assertActiveOwner(actor, 'membuat catatan kasir');
  const title = payload.title.trim().slice(0, 120);
  const content = payload.content.trim().slice(0, 1000);
  if (!title || !content) {
    throw new Error('Judul dan isi catatan wajib diisi.');
  }
  if (payload.targetType === 'specific' && !payload.targetUid) {
    throw new Error('Pilih akun kasir tujuan terlebih dahulu.');
  }

  const nowIso = new Date().toISOString();
  const id = `note_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const note: KasirNote = {
    id,
    title,
    content,
    priority: payload.priority,
    targetType: payload.targetType,
    targetUid: payload.targetType === 'specific' ? payload.targetUid : null,
    targetName: payload.targetType === 'specific' ? payload.targetName : null,
    isActive: payload.isActive,
    createdAt: nowIso,
    createdByUid: owner.uid,
    createdByName: ownerName,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  const path = `${COLLECTIONS.KASIR_NOTES}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.KASIR_NOTES, id), note);
    return note;
  } catch (error) {
    logAndExtract(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function updateKasirNoteDoc(
  existing: KasirNote,
  payload: KasirNotePayload,
  actor: UserProfile | null | undefined
): Promise<KasirNote> {
  const owner = assertActiveOwner(actor, 'mengubah catatan kasir');
  const title = payload.title.trim().slice(0, 120);
  const content = payload.content.trim().slice(0, 1000);
  if (!title || !content) {
    throw new Error('Judul dan isi catatan wajib diisi.');
  }
  if (payload.targetType === 'specific' && !payload.targetUid) {
    throw new Error('Pilih akun kasir tujuan terlebih dahulu.');
  }

  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const updated: KasirNote = {
    ...existing,
    title,
    content,
    priority: payload.priority,
    targetType: payload.targetType,
    targetUid: payload.targetType === 'specific' ? payload.targetUid : null,
    targetName: payload.targetType === 'specific' ? payload.targetName : null,
    isActive: payload.isActive,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  const path = `${COLLECTIONS.KASIR_NOTES}/${existing.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.KASIR_NOTES, existing.id), {
      title: updated.title,
      content: updated.content,
      priority: updated.priority,
      targetType: updated.targetType,
      targetUid: updated.targetUid,
      targetName: updated.targetName,
      isActive: updated.isActive,
      updatedAt: updated.updatedAt,
      updatedByUid: updated.updatedByUid,
      updatedByName: updated.updatedByName,
      createdByUid: existing.createdByUid,
      createdByName: existing.createdByName,
    });
    return updated;
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteKasirNoteDoc(
  noteId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus catatan kasir');
  const path = `${COLLECTIONS.KASIR_NOTES}/${noteId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.KASIR_NOTES, noteId));
  } catch (error) {
    logAndExtract(error, OperationType.DELETE, path);
    throw error;
  }
}

// ---------- Owner-only Cashier Password Reset (Protected Endpoint + Safe Fallback) ----------

export interface ResetPasswordResult {
  mode: 'backend' | 'fallback';
  mustChangePassword: boolean;
  resetRequestedAt: string | null;
  resetCompletedAt: string | null;
  message: string;
}

function isSafeEndpointUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Triggers a protected Cloud Function endpoint (VITE_RESET_PASSWORD_ENDPOINT) verified
 * via Firebase ID token and server-side owner role check to reset a cashier password
 * to the default ("sekop69"). When the endpoint is not configured or unreachable,
 * safely falls back to marking mustChangePassword: true and resetRequestedAt on
 * users/{uid} without exposing any Admin credentials in frontend code.
 */
export async function resetCashierPasswordOrFallback(
  cashier: UserProfile,
  actor: UserProfile | null | undefined
): Promise<ResetPasswordResult> {
  const owner = assertActiveOwner(actor, 'mereset password akun kasir');
  if (cashier.role !== 'kasir') {
    throw new Error('Reset password cepat hanya tersedia untuk akun ber-role kasir.');
  }

  const nowIso = new Date().toISOString();
  const actorLabel = (owner.name || owner.email || owner.uid).trim();
  const endpointRaw = String(import.meta.env.VITE_RESET_PASSWORD_ENDPOINT ?? '').trim();

  if (endpointRaw && isSafeEndpointUrl(endpointRaw) && auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const response = await fetch(endpointRaw, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          targetUid: cashier.uid,
          action: 'reset_to_default',
        }),
      });

      if (response.ok) {
        await updateDoc(doc(db, COLLECTIONS.USERS, cashier.uid), {
          mustChangePassword: true,
          resetRequestedAt: null,
          resetRequestedBy: actorLabel,
          resetCompletedAt: nowIso,
          updatedAt: nowIso,
          updatedBy: owner.email || actorLabel,
        });
        await logAuditEvent(owner, {
          action: 'cashier.reset_password',
          targetType: 'users',
          targetId: cashier.uid,
          summary: `Reset password akun kasir "${cashier.name}" (${cashier.email}) ke default via endpoint server`,
        });
        return {
          mode: 'backend',
          mustChangePassword: true,
          resetRequestedAt: null,
          resetCompletedAt: nowIso,
          message: `Password "${cashier.name}" berhasil direset ke default melalui endpoint server.`,
        };
      }
    } catch (error) {
      console.warn(
        'Reset password endpoint unavailable, falling back to Firestore flag:',
        error instanceof Error ? error.message : String(error)
      );
    }
  }

  // Safe client fallback: flag mustChangePassword & resetRequestedAt without admin credentials
  const userRef = doc(db, COLLECTIONS.USERS, cashier.uid);
  const path = `${COLLECTIONS.USERS}/${cashier.uid}`;
  try {
    await updateDoc(userRef, {
      mustChangePassword: true,
      resetRequestedAt: nowIso,
      resetRequestedBy: actorLabel,
      updatedAt: nowIso,
      updatedBy: owner.email || actorLabel,
    });
    await logAuditEvent(owner, {
      action: 'cashier.reset_password_request',
      targetType: 'users',
      targetId: cashier.uid,
      summary: `Permintaan reset password default untuk kasir "${cashier.name}" (${cashier.email}) dicatat (endpoint server belum aktif)`,
    });
    return {
      mode: 'fallback',
      mustChangePassword: true,
      resetRequestedAt: nowIso,
      resetCompletedAt: null,
      message: `Endpoint reset belum terpasang. Permintaan reset & tanda wajib ganti password untuk "${cashier.name}" telah dicatat.`,
    };
  } catch (error) {
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

// ---------- Self-Service Profile & Password (users/{uid}) ----------

const VALID_SOCIAL_PLATFORMS: SocialPlatform[] = [
  'Instagram',
  'TikTok',
  'WhatsApp',
  'X',
  'Facebook',
  'LinkedIn',
  'Lainnya',
];

function normalizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return trimmed.length <= 200_000 ? trimmed : null;
  }
  if (/^https:\/\//i.test(trimmed) && trimmed.length <= 2000) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  }
  return null;
}

function readNormalizedAvatar(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const rec = data as { photoUrl?: unknown; avatarUrl?: unknown };
  return normalizeAvatarUrl(rec.photoUrl) ?? normalizeAvatarUrl(rec.avatarUrl);
}

function normalizeSocialLinks(raw: unknown): SocialLinkItem[] {
  if (!Array.isArray(raw)) return [];
  const result: SocialLinkItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SocialLinkItem>;
    const rawPlatform = typeof obj.platform === 'string' ? obj.platform : 'Lainnya';
    const platform: SocialPlatform = VALID_SOCIAL_PLATFORMS.includes(
      rawPlatform as SocialPlatform
    )
      ? (rawPlatform as SocialPlatform)
      : 'Lainnya';
    const value = typeof obj.value === 'string' ? obj.value.trim().slice(0, 200) : '';
    if (!value) continue;
    // Disallow dangerous URI schemes inside stored social links
    if (/^(javascript|data|vbscript):/i.test(value)) continue;
    const id =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `soc_${result.length}_${Date.now()}`;
    result.push({ id, platform, value });
    if (result.length >= 10) break;
  }
  return result;
}

export interface SelfProfileUpdatePayload {
  name: string;
  photoUrl: string | null;
  socialLinks: SocialLinkItem[];
}

export async function updateMyProfileDoc(
  actor: UserProfile | null | undefined,
  payload: SelfProfileUpdatePayload
): Promise<{ name: string; photoUrl: string | null; socialLinks: SocialLinkItem[] }> {
  const staff = assertActiveStaff(actor, 'memperbarui profil akun');
  if (!auth.currentUser || auth.currentUser.uid !== staff.uid) {
    throw new Error('Sesi akun tidak cocok. Silakan login ulang.');
  }

  const cleanName = payload.name.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Nama lengkap tidak boleh kosong.');
  }

  const cleanPhotoUrl = normalizeAvatarUrl(payload.photoUrl);
  if (payload.photoUrl && !cleanPhotoUrl) {
    throw new Error('Format foto profil tidak valid atau melebihi batas ukuran (maks. 200 KB).');
  }

  const cleanLinks = normalizeSocialLinks(payload.socialLinks);
  const nowIso = new Date().toISOString();
  const path = `${COLLECTIONS.USERS}/${staff.uid}`;

  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, staff.uid), {
      name: cleanName,
      photoUrl: cleanPhotoUrl,
      socialLinks: cleanLinks,
      updatedAt: nowIso,
      updatedBy: staff.email || cleanName,
    });
    const updatedActor: UserProfile = {
      ...staff,
      name: cleanName,
      photoUrl: cleanPhotoUrl,
      socialLinks: cleanLinks,
    };
    const photoChanged = cleanPhotoUrl !== (staff.photoUrl ?? null);
    const photoNote = photoChanged
      ? cleanPhotoUrl
        ? ', foto diperbarui'
        : ', foto dihapus'
      : '';
    const roleLabel = updatedActor.role === 'owner' ? 'Owner' : 'Kasir';
    await logAuditEvent(updatedActor, {
      action: 'profile_updated',
      targetType: 'users',
      targetId: staff.uid,
      summary: `Memperbarui profil ${roleLabel} "${cleanName}" (${cleanLinks.length} tautan sosial media${photoNote})`,
    });
    return {
      name: cleanName,
      photoUrl: cleanPhotoUrl,
      socialLinks: cleanLinks,
    };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      console.warn('Profile update blocked by Firestore Rules:', path);
      throw new Error(
        'Izin Firestore untuk mengubah profil sendiri belum aktif di project sekop-f4079. Minta Owner membuka menu Pengaturan → klik "Salin Firestore Rules" → tempel & Publish di Firebase Console (Firestore Database → Rules).'
      );
    }
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function changeOwnPassword(
  actor: UserProfile | null | undefined,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const staff = assertActiveStaff(actor, 'mengganti password akun');
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== staff.uid || !currentUser.email) {
    throw new Error('Sesi login tidak ditemukan. Silakan login ulang lalu coba lagi.');
  }
  if (!currentPassword) {
    throw new Error('Masukkan password saat ini terlebih dahulu.');
  }
  if (newPassword.length < 6) {
    throw new Error('Password baru minimal 6 karakter.');
  }
  if (newPassword === currentPassword) {
    throw new Error('Password baru tidak boleh sama dengan password saat ini.');
  }

  try {
    const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
    await reauthenticateWithCredential(currentUser, credential);
    await updatePassword(currentUser, newPassword);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Password saat ini tidak sesuai. Periksa kembali lalu coba lagi.');
    }
    if (code === 'auth/weak-password') {
      throw new Error('Password baru terlalu lemah. Gunakan minimal 6 karakter.');
    }
    if (code === 'auth/requires-recent-login') {
      throw new Error('Sesi login terlalu lama. Silakan logout lalu login kembali.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.');
    }
    throw new Error(
      error instanceof Error ? error.message : 'Gagal mengganti password akun.'
    );
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, staff.uid), {
      mustChangePassword: false,
      updatedAt: nowIso,
      updatedBy: staff.email || staff.name,
    });
  } catch (error) {
    console.warn(
      'Unable to clear mustChangePassword flag:',
      error instanceof Error ? error.message : String(error)
    );
  }

  await logAuditEvent(staff, {
    action: 'password_changed',
    targetType: 'users',
    targetId: staff.uid,
    summary: `Akun "${staff.name}" (${staff.role}) mengganti password sendiri`,
  });
}

// ---------- Owner-only Wallet Notes (walletNotes/{noteId}) ----------

function normalizeWalletNote(id: string, raw: Partial<WalletNote>): WalletNote {
  const walletId =
    typeof raw.walletId === 'string' && raw.walletId.trim() ? raw.walletId.trim() : null;
  const walletName =
    typeof raw.walletName === 'string' && raw.walletName.trim()
      ? raw.walletName.trim().slice(0, 120)
      : null;
  const amount =
    typeof raw.amount === 'number' && Number.isFinite(raw.amount) && raw.amount >= 0
      ? raw.amount
      : null;
  const nowIso = new Date().toISOString();
  return {
    id,
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    walletId,
    walletName,
    amount,
    deductedFromWallet: raw.deductedFromWallet === true,
    linkedMutationId:
      typeof raw.linkedMutationId === 'string' && raw.linkedMutationId.trim()
        ? raw.linkedMutationId.trim()
        : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName:
      typeof raw.createdByName === 'string' && raw.createdByName.trim()
        ? raw.createdByName.trim()
        : 'Owner',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    updatedByName:
      typeof raw.updatedByName === 'string' && raw.updatedByName.trim()
        ? raw.updatedByName.trim()
        : 'Owner',
  };
}

export function subscribeWalletNotes({
  onData,
  onError,
}: SnapshotCallbacks<WalletNote>): Unsubscribe {
  const path = COLLECTIONS.WALLET_NOTES;
  const q = query(collection(db, path), limit(300));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeWalletNote(d.id, d.data() as Partial<WalletNote>))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface WalletNotePayload {
  note: string;
  walletId: string | null;
  walletName: string | null;
  amount: number | null;
  deductFromWallet?: boolean;
}

function throwWalletNotesPermissionMessage(error: unknown, op: OperationType, path: string): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    console.warn('Wallet note operation blocked by Firestore Rules:', path);
    throw new Error(
      'Izin koleksi walletNotes belum aktif di project sekop-f4079. Klik "Salin Firestore Rules" di menu Pengaturan Owner, lalu tempel & Publish di Firebase Console (Firestore Database → Rules).'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

function getLocalTodayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function createWalletNoteDoc(
  payload: WalletNotePayload,
  actor: UserProfile | null | undefined
): Promise<{ note: WalletNote; createdMutation: WalletTransaction | null }> {
  const owner = assertActiveOwner(actor, 'menambah catatan khusus owner');
  const cleanNote = payload.note.trim().slice(0, 500);
  if (!cleanNote) {
    throw new Error('Isi catatan tidak boleh kosong.');
  }
  const cleanWalletId = payload.walletId?.trim() || null;
  const cleanWalletName = cleanWalletId ? payload.walletName?.trim().slice(0, 120) || null : null;
  const cleanAmount =
    typeof payload.amount === 'number' && Number.isFinite(payload.amount) && payload.amount > 0
      ? Math.round(payload.amount)
      : null;
  const shouldDeduct = Boolean(payload.deductFromWallet && cleanWalletId && cleanAmount);

  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const noteId = `wnote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mutationId = shouldDeduct
    ? `wtrx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    : null;

  const createdNote: WalletNote = {
    id: noteId,
    note: cleanNote,
    walletId: cleanWalletId,
    walletName: cleanWalletName,
    amount: cleanAmount,
    deductedFromWallet: shouldDeduct,
    linkedMutationId: mutationId,
    createdAt: nowIso,
    createdByUid: owner.uid,
    createdByName: ownerName,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  let createdMutation: WalletTransaction | null = null;
  const notePath = `${COLLECTIONS.WALLET_NOTES}/${noteId}`;

  try {
    if (shouldDeduct && mutationId && cleanWalletId && cleanAmount) {
      createdMutation = {
        id: mutationId,
        walletId: cleanWalletId,
        type: 'expense',
        amount: cleanAmount,
        expenseCategory: 'Catatan Owner',
        incomeSource: '',
        date: getLocalTodayKey(),
        note: `[Catatan Owner] ${cleanNote}`,
        createdAt: nowIso,
      };
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.WALLET_NOTES, noteId), createdNote);
      batch.set(doc(db, COLLECTIONS.WALLET_MUTATIONS, mutationId), createdMutation);
      await batch.commit();
    } else {
      await setDoc(doc(db, COLLECTIONS.WALLET_NOTES, noteId), createdNote);
    }
    return { note: createdNote, createdMutation };
  } catch (error) {
    throwWalletNotesPermissionMessage(error, OperationType.CREATE, notePath);
  }
}

export async function updateWalletNoteDoc(
  existing: WalletNote,
  payload: WalletNotePayload,
  actor: UserProfile | null | undefined
): Promise<WalletNote> {
  const owner = assertActiveOwner(actor, 'mengubah catatan khusus owner');
  const cleanNote = payload.note.trim().slice(0, 500);
  if (!cleanNote) {
    throw new Error('Isi catatan tidak boleh kosong.');
  }
  const cleanWalletId = payload.walletId?.trim() || null;
  const cleanWalletName = cleanWalletId ? payload.walletName?.trim().slice(0, 120) || null : null;
  const cleanAmount =
    typeof payload.amount === 'number' && Number.isFinite(payload.amount) && payload.amount > 0
      ? Math.round(payload.amount)
      : null;

  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const updated: WalletNote = {
    ...existing,
    note: cleanNote,
    walletId: cleanWalletId,
    walletName: cleanWalletName,
    amount: cleanAmount,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  const path = `${COLLECTIONS.WALLET_NOTES}/${existing.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.WALLET_NOTES, existing.id), {
      note: updated.note,
      walletId: updated.walletId,
      walletName: updated.walletName,
      amount: updated.amount,
      updatedAt: updated.updatedAt,
      updatedByUid: updated.updatedByUid,
      updatedByName: updated.updatedByName,
      createdByUid: existing.createdByUid,
      createdByName: existing.createdByName,
    });
    return updated;
  } catch (error) {
    throwWalletNotesPermissionMessage(error, OperationType.UPDATE, path);
  }
}

export async function deleteWalletNoteDoc(
  noteId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus catatan khusus owner');
  const path = `${COLLECTIONS.WALLET_NOTES}/${noteId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.WALLET_NOTES, noteId));
  } catch (error) {
    throwWalletNotesPermissionMessage(error, OperationType.DELETE, path);
  }
}

// ---------- Owner-only Dashboard Notes (ownerNotes/{noteId}) ----------

function normalizeOwnerNote(id: string, raw: Partial<OwnerNote>): OwnerNote {
  const nowIso = new Date().toISOString();
  const status: OwnerNoteStatus = raw.status === 'done' ? 'done' : 'open';
  return {
    id,
    content: typeof raw.content === 'string' ? raw.content.trim() : '',
    status,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName:
      typeof raw.createdByName === 'string' && raw.createdByName.trim()
        ? raw.createdByName.trim()
        : 'Owner',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    updatedByName:
      typeof raw.updatedByName === 'string' && raw.updatedByName.trim()
        ? raw.updatedByName.trim()
        : 'Owner',
  };
}

export function subscribeOwnerNotes({
  onData,
  onError,
}: SnapshotCallbacks<OwnerNote>): Unsubscribe {
  const path = COLLECTIONS.OWNER_NOTES;
  const q = query(collection(db, path), limit(300));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeOwnerNote(d.id, d.data() as Partial<OwnerNote>))
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
          return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
        });
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface OwnerNotePayload {
  content: string;
  status?: OwnerNoteStatus;
}

function throwOwnerNotesPermissionMessage(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    console.warn('Owner note operation blocked by Firestore Rules:', path);
    throw new Error(
      'Izin koleksi ownerNotes belum aktif di project sekop-f4079. Klik "Salin Firestore Rules" di menu Pengaturan Owner, lalu tempel & Publish di Firebase Console (Firestore Database → Rules).'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export async function createOwnerNoteDoc(
  payload: OwnerNotePayload,
  actor: UserProfile | null | undefined
): Promise<OwnerNote> {
  const owner = assertActiveOwner(actor, 'menambah catatan khusus owner');
  const cleanContent = payload.content.trim().slice(0, 1000);
  if (!cleanContent) {
    throw new Error('Isi catatan tidak boleh kosong.');
  }
  const cleanStatus: OwnerNoteStatus = payload.status === 'done' ? 'done' : 'open';
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const noteId = `onote_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdNote: OwnerNote = {
    id: noteId,
    content: cleanContent,
    status: cleanStatus,
    createdAt: nowIso,
    createdByUid: owner.uid,
    createdByName: ownerName,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };
  const path = `${COLLECTIONS.OWNER_NOTES}/${noteId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.OWNER_NOTES, noteId), createdNote);
    return createdNote;
  } catch (error) {
    throwOwnerNotesPermissionMessage(error, OperationType.CREATE, path);
  }
}

export async function updateOwnerNoteDoc(
  existing: OwnerNote,
  payload: OwnerNotePayload,
  actor: UserProfile | null | undefined
): Promise<OwnerNote> {
  const owner = assertActiveOwner(actor, 'mengubah catatan khusus owner');
  const cleanContent = payload.content.trim().slice(0, 1000);
  if (!cleanContent) {
    throw new Error('Isi catatan tidak boleh kosong.');
  }
  const cleanStatus: OwnerNoteStatus =
    payload.status === 'done' ? 'done' : payload.status === 'open' ? 'open' : existing.status;
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const updated: OwnerNote = {
    ...existing,
    content: cleanContent,
    status: cleanStatus,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };
  const path = `${COLLECTIONS.OWNER_NOTES}/${existing.id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.OWNER_NOTES, existing.id), {
      content: updated.content,
      status: updated.status,
      updatedAt: updated.updatedAt,
      updatedByUid: updated.updatedByUid,
      updatedByName: updated.updatedByName,
      createdByUid: existing.createdByUid,
      createdByName: existing.createdByName,
    });
    return updated;
  } catch (error) {
    throwOwnerNotesPermissionMessage(error, OperationType.UPDATE, path);
  }
}

export async function deleteOwnerNoteDoc(
  noteId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus catatan khusus owner');
  const path = `${COLLECTIONS.OWNER_NOTES}/${noteId}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.OWNER_NOTES, noteId));
  } catch (error) {
    throwOwnerNotesPermissionMessage(error, OperationType.DELETE, path);
  }
}

// ---------- Owner-only Auto-Lock Security Settings (settings/security) ----------

export function subscribeSecuritySettings(
  onData: (settings: SecuritySettings | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = `${COLLECTIONS.SETTINGS}/${SECURITY_SETTINGS_DOC_ID}`;
  return onSnapshot(
    doc(db, COLLECTIONS.SETTINGS, SECURITY_SETTINGS_DOC_ID),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onData(null, snap.metadata.fromCache);
        return;
      }
      const normalized = normalizeSecuritySettings(
        snap.data() as Partial<SecuritySettings>
      );
      onData(normalized, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.GET, path);
      onError(error, msg);
    }
  );
}

export async function saveSecuritySettingsDoc(
  settings: Pick<SecuritySettings, 'autoLockEnabled' | 'autoLockMinutes'>,
  actor: UserProfile | null | undefined
): Promise<SecuritySettings> {
  const owner = assertActiveOwner(actor, 'mengubah pengaturan keamanan layar');
  const rawMinutes = Number(settings.autoLockMinutes);
  if (!Number.isFinite(rawMinutes) || rawMinutes < 3) {
    throw new Error('Durasi kunci layar otomatis minimal 3 menit.');
  }
  const cleanMinutes = Math.min(120, Math.round(rawMinutes));
  const payload: SecuritySettings = {
    autoLockEnabled: Boolean(settings.autoLockEnabled),
    autoLockMinutes: cleanMinutes,
    updatedAt: new Date().toISOString(),
    updatedByUid: owner.uid,
    updatedByName: (owner.name || owner.email || owner.uid).trim(),
  };
  const path = `${COLLECTIONS.SETTINGS}/${SECURITY_SETTINGS_DOC_ID}`;
  try {
    await setDoc(doc(db, COLLECTIONS.SETTINGS, SECURITY_SETTINGS_DOC_ID), payload, {
      merge: true,
    });
    return payload;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      throw new Error(
        'Izin menyimpan pengaturan keamanan ditolak. Pastikan Firestore Rules terbaru sudah di-publish di Firebase Console.'
      );
    }
    logAndExtract(error, OperationType.WRITE, path);
    throw error;
  }
}

// ---------- Owner-only Cup Incentive Settings (settings/incentive) ----------

export function createDefaultIncentiveSettings(): IncentiveSettings {
  return {
    enabled: true,
    startTime: '12:00',
    endTime: '19:00',
    ratePerCup: 1000,
    excludedCategories: [],
    hasCustomExclusions: false,
  };
}

function normalizeTimeHHmm(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return /^\d{2}:\d{2}$/.test(trimmed) ? trimmed : fallback;
}

export function normalizeIncentiveSettings(
  raw: Partial<IncentiveSettings> | null | undefined
): IncentiveSettings {
  const defaults = createDefaultIncentiveSettings();
  if (!raw || typeof raw !== 'object') return defaults;

  const rate = Number(raw.ratePerCup);
  const cleanRate = Number.isFinite(rate) && rate >= 0 ? Math.round(rate) : defaults.ratePerCup;

  const hasCustom =
    raw.hasCustomExclusions === true || Array.isArray(raw.excludedCategories);
  const excludedCategories = Array.isArray(raw.excludedCategories)
    ? Array.from(
        new Set(
          raw.excludedCategories
            .filter((item): item is string => typeof item === 'string')
            .map((item) => item.trim())
            .filter(Boolean)
        )
      )
    : [];

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
    startTime: normalizeTimeHHmm(raw.startTime, defaults.startTime),
    endTime: normalizeTimeHHmm(raw.endTime, defaults.endTime),
    ratePerCup: cleanRate,
    excludedCategories,
    hasCustomExclusions: hasCustom,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedByUid === 'string' ? { updatedByUid: raw.updatedByUid } : {}),
    ...(typeof raw.updatedByName === 'string' ? { updatedByName: raw.updatedByName } : {}),
  };
}

export function subscribeIncentiveSettings(
  onData: (settings: IncentiveSettings | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = `${COLLECTIONS.SETTINGS}/${INCENTIVE_SETTINGS_DOC_ID}`;
  return onSnapshot(
    doc(db, COLLECTIONS.SETTINGS, INCENTIVE_SETTINGS_DOC_ID),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onData(null, snap.metadata.fromCache);
        return;
      }
      const normalized = normalizeIncentiveSettings(
        snap.data() as Partial<IncentiveSettings>
      );
      onData(normalized, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.GET, path);
      onError(error, msg);
    }
  );
}

export async function saveIncentiveSettingsDoc(
  settings: Pick<
    IncentiveSettings,
    'enabled' | 'startTime' | 'endTime' | 'ratePerCup' | 'excludedCategories'
  >,
  actor: UserProfile | null | undefined
): Promise<IncentiveSettings> {
  const owner = assertActiveOwner(actor, 'mengubah pengaturan insentif cup');
  const startTime = (settings.startTime || '').trim();
  const endTime = (settings.endTime || '').trim();
  if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
    throw new Error('Format jam mulai dan jam selesai harus HH:mm (contoh: 12:00).');
  }
  const rate = Number(settings.ratePerCup);
  if (!Number.isFinite(rate) || rate < 0) {
    throw new Error('Nominal insentif per cup harus berupa angka 0 atau lebih.');
  }
  const excludedCategories = Array.from(
    new Set(
      (settings.excludedCategories || [])
        .map((c) => c.trim())
        .filter(Boolean)
    )
  ).slice(0, 100);

  const payload: IncentiveSettings = {
    enabled: Boolean(settings.enabled),
    startTime,
    endTime,
    ratePerCup: Math.round(rate),
    excludedCategories,
    hasCustomExclusions: true,
    updatedAt: new Date().toISOString(),
    updatedByUid: owner.uid,
    updatedByName: (owner.name || owner.email || owner.uid).trim().slice(0, 120),
  };

  const path = `${COLLECTIONS.SETTINGS}/${INCENTIVE_SETTINGS_DOC_ID}`;
  try {
    await setDoc(doc(db, COLLECTIONS.SETTINGS, INCENTIVE_SETTINGS_DOC_ID), payload, {
      merge: true,
    });
    return payload;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    logAndExtract(error, OperationType.WRITE, path);
    throw new Error(`Gagal menyimpan pengaturan insentif (${path}) [${code || 'unknown'}]: ${msg}`);
  }
}

/**
 * Validates the currently signed-in Owner's password via Firebase Auth
 * reauthenticateWithCredential WITHOUT calling signOut().
 */
export async function verifyOwnerPasswordForUnlock(
  actor: UserProfile | null | undefined,
  password: string
): Promise<void> {
  const owner = assertActiveOwner(actor, 'membuka kunci layar owner');
  const currentUser = auth.currentUser;
  const ownerEmail = currentUser?.email || owner.email;
  if (!currentUser || currentUser.uid !== owner.uid || !ownerEmail) {
    throw new Error('Sesi akun Owner tidak ditemukan. Silakan Logout Penuh dan login kembali.');
  }
  if (!password) {
    throw new Error('Masukkan password Owner terlebih dahulu.');
  }
  try {
    const credential = EmailAuthProvider.credential(ownerEmail, password);
    await reauthenticateWithCredential(currentUser, credential);
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
      throw new Error('Password salah. Layar tetap terkunci, silakan coba lagi.');
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Terlalu banyak percobaan salah. Tunggu sebentar lalu coba lagi.');
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Tidak dapat menghubungi server autentikasi. Periksa koneksi internet Anda.');
    }
    if (code === 'auth/user-mismatch' || code === 'auth/user-token-expired') {
      throw new Error('Sesi tidak valid. Silakan gunakan tombol "Logout Penuh" dan login kembali.');
    }
    throw new Error('Gagal memverifikasi password. Silakan coba lagi.');
  }
}

// ---------- Transaction Approval Requests: Delete & Edit (approvalRequests/{requestId}) ----------

function normalizeApprovalTxState(
  raw: unknown,
  fallbackCreatedAt: string
): ApprovalRequestTransactionState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<ApprovalRequestTransactionState>;
  const paymentMethod: PaymentMethod =
    obj.paymentMethod === 'qris' || obj.paymentMethod === 'transfer'
      ? obj.paymentMethod
      : 'cash';
  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: TransactionItem[] = rawItems
    .filter((i): i is TransactionItem => Boolean(i && typeof i === 'object'))
    .map((item) => {
      const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
      const unitPrice = Math.max(
        0,
        Math.round(
          typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
            ? item.unitPrice
            : Number(item.price) || 0
        )
      );
      const fee =
        typeof item.fee === 'number' && Number.isFinite(item.fee) && item.fee > 0
          ? Math.round(item.fee)
          : undefined;
      return {
        menuId: typeof item.menuId === 'string' ? item.menuId : '',
        name: typeof item.name === 'string' ? item.name : 'Menu',
        category: typeof item.category === 'string' ? item.category : 'Umum',
        price: unitPrice,
        unitPrice,
        ...(typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
          ? { originalPrice: Math.round(item.originalPrice) }
          : {}),
        ...(typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
          ? { masterPrice: Math.round(item.masterPrice) }
          : {}),
        qty,
        subtotal: qty * unitPrice,
        ...(fee ? { fee } : {}),
        ...(item.priceOverride ? { priceOverride: true } : {}),
        ...(item.priceOverridden ? { priceOverridden: true } : {}),
        ...(typeof item.priceOverrideReason === 'string' && item.priceOverrideReason.trim()
          ? { priceOverrideReason: item.priceOverrideReason.trim() }
          : {}),
      };
    });
  const computedTotal = items.reduce((sum, i) => sum + i.subtotal, 0);
  const total =
    items.length > 0
      ? computedTotal
      : typeof obj.total === 'number' && Number.isFinite(obj.total) && obj.total >= 0
        ? Math.round(obj.total)
        : 0;
  const rawPaid =
    typeof obj.paid === 'number' && Number.isFinite(obj.paid) && obj.paid >= 0
      ? Math.round(obj.paid)
      : total;
  const paid = paymentMethod === 'cash' ? rawPaid : total;
  const change = paymentMethod === 'cash' ? paid - total : 0;

  return {
    customerName:
      typeof obj.customerName === 'string' && obj.customerName.trim()
        ? obj.customerName.trim()
        : 'Umum',
    note: typeof obj.note === 'string' ? obj.note.trim() : '',
    paymentMethod,
    items,
    total,
    paid,
    change,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : fallbackCreatedAt,
    isBackdated: Boolean(obj.isBackdated),
    recordedAt: typeof obj.recordedAt === 'string' ? obj.recordedAt : null,
  };
}

function normalizeApprovalRequest(
  id: string,
  raw: Partial<ApprovalRequest>
): ApprovalRequest {
  const nowIso = new Date().toISOString();
  const type: ApprovalRequest['type'] =
    raw.type === 'edit_transaction' ? 'edit_transaction' : 'delete_transaction';
  const status: ApprovalRequestStatus =
    raw.status === 'approved'
      ? 'approved'
      : raw.status === 'rejected'
        ? 'rejected'
        : 'pending';
  const rawSnap = (raw.snapshot ?? {}) as Partial<ApprovalRequest['snapshot']>;
  const paymentMethod: PaymentMethod =
    rawSnap.paymentMethod === 'qris' || rawSnap.paymentMethod === 'transfer'
      ? rawSnap.paymentMethod
      : 'cash';

  const beforeSnapshot = normalizeApprovalTxState(raw.beforeSnapshot, nowIso);
  const proposedChanges = normalizeApprovalTxState(raw.proposedChanges, nowIso);

  return {
    id,
    type,
    status,
    targetId: typeof raw.targetId === 'string' ? raw.targetId : '',
    receiptNo: typeof raw.receiptNo === 'string' ? raw.receiptNo : '-',
    snapshot: {
      total:
        typeof rawSnap.total === 'number' && Number.isFinite(rawSnap.total)
          ? rawSnap.total
          : beforeSnapshot?.total ?? 0,
      paymentMethod: rawSnap.paymentMethod ? paymentMethod : beforeSnapshot?.paymentMethod ?? 'cash',
      customerName:
        typeof rawSnap.customerName === 'string' && rawSnap.customerName.trim()
          ? rawSnap.customerName.trim()
          : beforeSnapshot?.customerName ?? 'Umum',
      createdAt:
        typeof rawSnap.createdAt === 'string'
          ? rawSnap.createdAt
          : beforeSnapshot?.createdAt ?? nowIso,
      itemCount:
        typeof rawSnap.itemCount === 'number' && Number.isFinite(rawSnap.itemCount)
          ? rawSnap.itemCount
          : beforeSnapshot
            ? beforeSnapshot.items.reduce((sum, i) => sum + i.qty, 0)
            : undefined,
    },
    ...(type === 'edit_transaction'
      ? {
          beforeSnapshot,
          proposedChanges,
        }
      : {}),
    reason: typeof raw.reason === 'string' ? raw.reason.trim() : '',
    requestedByUid: typeof raw.requestedByUid === 'string' ? raw.requestedByUid : '',
    requestedByName:
      typeof raw.requestedByName === 'string' && raw.requestedByName.trim()
        ? raw.requestedByName.trim()
        : 'Kasir',
    requestedByRole: raw.requestedByRole === 'owner' ? 'owner' : 'kasir',
    requestedAt: typeof raw.requestedAt === 'string' ? raw.requestedAt : nowIso,
    ownerNote: typeof raw.ownerNote === 'string' ? raw.ownerNote.trim() : '',
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy : null,
    reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : null,
  };
}

function throwApprovalPermissionMessage(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    console.warn('Approval request blocked by Firestore Rules:', path);
    throw new Error(
      'Izin koleksi approvalRequests belum aktif di project sekop-f4079. Minta Owner membuka menu Pengaturan → klik "Salin Firestore Rules" → tempel & Publish di Firebase Console (Firestore Database → Rules).'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export function subscribeApprovalRequests(
  actor: UserProfile,
  { onData, onError }: SnapshotCallbacks<ApprovalRequest>
): Unsubscribe {
  const path = COLLECTIONS.APPROVAL_REQUESTS;
  const q =
    actor.role === 'owner'
      ? query(collection(db, path), limit(300))
      : query(collection(db, path), where('requestedByUid', '==', actor.uid), limit(200));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeApprovalRequest(d.id, d.data() as Partial<ApprovalRequest>))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.requestedAt || '').localeCompare(a.requestedAt || '');
        });
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export async function createTransactionDeleteRequestDoc(
  trx: Transaction,
  reason: string,
  actor: UserProfile | null | undefined
): Promise<ApprovalRequest> {
  const staff = assertActiveStaff(actor, 'mengajukan penghapusan struk');
  const cleanReason = reason.trim().slice(0, 400);
  if (cleanReason.length < 5) {
    throw new Error('Alasan penghapusan wajib diisi (minimal 5 karakter).');
  }
  const nowIso = new Date().toISOString();
  const reqId = `delreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const requesterName = (staff.name || staff.email || 'Kasir').trim();
  const itemCount = trx.items.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);

  const created: ApprovalRequest = {
    id: reqId,
    type: 'delete_transaction',
    status: 'pending',
    targetId: trx.id,
    receiptNo: trx.receiptNo || trx.id,
    snapshot: {
      total: Number(trx.total) || 0,
      paymentMethod: trx.paymentMethod,
      customerName: trx.customerName?.trim() || 'Umum',
      createdAt: trx.createdAt || nowIso,
      itemCount,
    },
    reason: cleanReason,
    requestedByUid: staff.uid,
    requestedByName: requesterName,
    requestedByRole: staff.role,
    requestedAt: nowIso,
    ownerNote: '',
    reviewedAt: null,
    reviewedBy: null,
    reviewedByUid: null,
  };

  const path = `${COLLECTIONS.APPROVAL_REQUESTS}/${reqId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.APPROVAL_REQUESTS, reqId), created);
    return created;
  } catch (error) {
    throwApprovalPermissionMessage(error, OperationType.CREATE, path);
  }
}

export async function approveTransactionDeleteRequestAtomic(
  request: ApprovalRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<ApprovalRequest> {
  const owner = assertActiveOwner(actor, 'menyetujui penghapusan struk');
  const cleanNote = ownerNote.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const reviewerName = (owner.name || owner.email || 'Owner').trim();
  const reqRef = doc(db, COLLECTIONS.APPROVAL_REQUESTS, request.id);
  const trxRef = doc(db, COLLECTIONS.TRANSACTIONS, request.targetId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Dokumen pengajuan tidak ditemukan atau sudah dihapus.');
      }
      const reqData = reqSnap.data() as Partial<ApprovalRequest>;
      if (reqData.status !== 'pending') {
        throw new Error('Pengajuan ini sudah diproses sebelumnya.');
      }
      // Delete target transaction atomically (safe even if already deleted)
      tx.delete(trxRef);
      tx.update(reqRef, {
        status: 'approved',
        ownerNote: cleanNote,
        reviewedAt: nowIso,
        reviewedBy: reviewerName,
        reviewedByUid: owner.uid,
      });
    });

    return {
      ...request,
      status: 'approved',
      ownerNote: cleanNote,
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      reviewedByUid: owner.uid,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') || error.message.includes('sudah diproses'))
    ) {
      throw error;
    }
    throwApprovalPermissionMessage(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.APPROVAL_REQUESTS}/${request.id}`
    );
  }
}

export async function rejectTransactionDeleteRequestAtomic(
  request: ApprovalRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<ApprovalRequest> {
  const owner = assertActiveOwner(actor, 'menolak penghapusan struk');
  const cleanNote = ownerNote.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const reviewerName = (owner.name || owner.email || 'Owner').trim();
  const reqRef = doc(db, COLLECTIONS.APPROVAL_REQUESTS, request.id);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Dokumen pengajuan tidak ditemukan atau sudah dihapus.');
      }
      const reqData = reqSnap.data() as Partial<ApprovalRequest>;
      if (reqData.status !== 'pending') {
        throw new Error('Pengajuan ini sudah diproses sebelumnya.');
      }
      tx.update(reqRef, {
        status: 'rejected',
        ownerNote: cleanNote,
        reviewedAt: nowIso,
        reviewedBy: reviewerName,
        reviewedByUid: owner.uid,
      });
    });

    return {
      ...request,
      status: 'rejected',
      ownerNote: cleanNote,
      reviewedAt: nowIso,
      reviewedBy: reviewerName,
      reviewedByUid: owner.uid,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') || error.message.includes('sudah diproses'))
    ) {
      throw error;
    }
    throwApprovalPermissionMessage(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.APPROVAL_REQUESTS}/${request.id}`
    );
  }
}

export async function createTransactionEditRequestDoc(
  trx: Transaction,
  proposed: ApprovalRequestTransactionState,
  reason: string,
  menuItems: MenuItem[],
  actor: UserProfile | null | undefined
): Promise<ApprovalRequest> {
  const staff = assertActiveStaff(actor, 'mengajukan edit struk');
  const cleanReason = reason.trim().slice(0, 400);
  if (cleanReason.length < 5) {
    throw new Error('Alasan perubahan struk wajib diisi (minimal 5 karakter).');
  }
  if (!Array.isArray(proposed.items) || proposed.items.length === 0) {
    throw new Error('Minimal harus ada 1 item pada pengajuan edit struk.');
  }

  // Strictly lock item prices to existing transaction snapshot or official master catalog
  const existingItemPriceMap = new Map<string, TransactionItem>();
  for (const item of trx.items) {
    existingItemPriceMap.set(item.menuId, item);
  }
  const catalogById = new Map<string, MenuItem>();
  for (const m of menuItems) {
    catalogById.set(m.id, m);
  }

  const sanitizedProposedItems: TransactionItem[] = proposed.items.map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    const existing = existingItemPriceMap.get(item.menuId);
    const master = catalogById.get(item.menuId);

    // Kasir CANNOT override unit price freely: lock to existing receipt snapshot or master catalog
    const lockedPrice = existing
      ? Math.max(
          0,
          Math.round(
            typeof existing.unitPrice === 'number' && Number.isFinite(existing.unitPrice)
              ? existing.unitPrice
              : existing.price
          )
        )
      : master
        ? Math.max(0, Math.round(master.price))
        : (() => {
            throw new Error(`Menu "${item.name}" tidak ditemukan di katalog resmi.`);
          })();

    const feeRaw = existing?.fee ?? master?.fee;
    const fee =
      typeof feeRaw === 'number' && Number.isFinite(feeRaw) && feeRaw > 0
        ? Math.round(feeRaw)
        : undefined;
    const originalPrice =
      typeof existing?.originalPrice === 'number' && Number.isFinite(existing.originalPrice)
        ? Math.round(existing.originalPrice)
        : master
          ? Math.round(master.price)
          : lockedPrice;
    const masterPrice = master ? Math.round(master.price) : lockedPrice;

    return {
      menuId: item.menuId,
      name: existing?.name || master?.name || item.name,
      category: existing?.category || master?.category || item.category || 'Umum',
      price: lockedPrice,
      unitPrice: lockedPrice,
      originalPrice,
      masterPrice,
      qty,
      subtotal: qty * lockedPrice,
      ...(fee ? { fee } : {}),
      ...(existing?.priceOverride ? { priceOverride: true } : {}),
      ...(existing?.priceOverridden ? { priceOverridden: true } : {}),
      ...(existing?.priceOverrideReason
        ? { priceOverrideReason: existing.priceOverrideReason }
        : {}),
    };
  });

  const nextTotal = sanitizedProposedItems.reduce((sum, i) => sum + i.subtotal, 0);
  if (nextTotal <= 0) {
    throw new Error('Total transaksi baru harus lebih dari Rp 0.');
  }

  const nextMethod: PaymentMethod =
    proposed.paymentMethod === 'qris' || proposed.paymentMethod === 'transfer'
      ? proposed.paymentMethod
      : 'cash';
  const nextPaid =
    nextMethod === 'cash'
      ? Math.max(0, Math.round(Number(proposed.paid) || 0))
      : nextTotal;
  if (nextMethod === 'cash' && nextPaid < nextTotal) {
    throw new Error('Uang diterima kurang dari total tagihan baru.');
  }

  const nowIso = new Date().toISOString();
  const reqId = `editreq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const requesterName = (staff.name || staff.email || 'Kasir').trim();

  const beforeItems: TransactionItem[] = trx.items.map((item) => {
    const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
    const unitPrice = Math.max(
      0,
      Math.round(
        typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
          ? item.unitPrice
          : item.price
      )
    );
    const fee =
      typeof item.fee === 'number' && Number.isFinite(item.fee) && item.fee > 0
        ? Math.round(item.fee)
        : undefined;
    return {
      menuId: item.menuId,
      name: item.name,
      category: item.category || 'Umum',
      price: unitPrice,
      unitPrice,
      ...(typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
        ? { originalPrice: Math.round(item.originalPrice) }
        : {}),
      ...(typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
        ? { masterPrice: Math.round(item.masterPrice) }
        : {}),
      qty,
      subtotal: qty * unitPrice,
      ...(fee ? { fee } : {}),
      ...(item.priceOverride ? { priceOverride: true } : {}),
      ...(item.priceOverridden ? { priceOverridden: true } : {}),
      ...(item.priceOverrideReason ? { priceOverrideReason: item.priceOverrideReason } : {}),
    };
  });

  const beforeSnapshot: ApprovalRequestTransactionState = {
    customerName: trx.customerName?.trim() || 'Umum',
    note: trx.note?.trim() || '',
    paymentMethod: trx.paymentMethod,
    items: beforeItems,
    total: Number(trx.total) || 0,
    paid: Number(trx.paid) || 0,
    change: Number(trx.change) || 0,
    createdAt: trx.createdAt || nowIso,
    isBackdated: Boolean(trx.isBackdated),
    recordedAt: trx.recordedAt ?? null,
  };

  const originalDate = new Date(trx.createdAt);
  const nextDate = new Date(proposed.createdAt || trx.createdAt);
  const validNextDate = Number.isNaN(nextDate.getTime()) ? originalDate : nextDate;
  const dateChanged =
    !Number.isNaN(originalDate.getTime()) &&
    !Number.isNaN(validNextDate.getTime()) &&
    Math.abs(validNextDate.getTime() - originalDate.getTime()) >= 60_000;

  const proposedChanges: ApprovalRequestTransactionState = {
    customerName: proposed.customerName?.trim() || 'Umum',
    note: (proposed.note || '').trim().slice(0, 200),
    paymentMethod: nextMethod,
    items: sanitizedProposedItems,
    total: nextTotal,
    paid: nextPaid,
    change: nextMethod === 'cash' ? nextPaid - nextTotal : 0,
    createdAt: validNextDate.toISOString(),
    isBackdated: Boolean(trx.isBackdated || dateChanged),
    recordedAt: trx.recordedAt ?? (dateChanged ? nowIso : null),
  };

  const created: ApprovalRequest = {
    id: reqId,
    type: 'edit_transaction',
    status: 'pending',
    targetId: trx.id,
    receiptNo: trx.receiptNo || trx.id,
    snapshot: {
      total: beforeSnapshot.total,
      paymentMethod: beforeSnapshot.paymentMethod,
      customerName: beforeSnapshot.customerName,
      createdAt: beforeSnapshot.createdAt,
      itemCount: beforeItems.reduce((sum, i) => sum + i.qty, 0),
    },
    beforeSnapshot,
    proposedChanges,
    reason: cleanReason,
    requestedByUid: staff.uid,
    requestedByName: requesterName,
    requestedByRole: staff.role,
    requestedAt: nowIso,
    ownerNote: '',
    reviewedAt: null,
    reviewedBy: null,
    reviewedByUid: null,
  };

  const path = `${COLLECTIONS.APPROVAL_REQUESTS}/${reqId}`;
  try {
    await setDoc(doc(db, COLLECTIONS.APPROVAL_REQUESTS, reqId), created);
    return created;
  } catch (error) {
    throwApprovalPermissionMessage(error, OperationType.CREATE, path);
  }
}

export async function approveTransactionEditRequestAtomic(
  request: ApprovalRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{ updatedRequest: ApprovalRequest; updatedTransaction: Transaction }> {
  const owner = assertActiveOwner(actor, 'menyetujui edit struk');
  if (!request.proposedChanges || request.proposedChanges.items.length === 0) {
    throw new Error('Data perubahan struk tidak lengkap.');
  }

  const cleanNote = ownerNote.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const reviewerName = (owner.name || owner.email || 'Owner').trim();
  const reqRef = doc(db, COLLECTIONS.APPROVAL_REQUESTS, request.id);
  const trxRef = doc(db, COLLECTIONS.TRANSACTIONS, request.targetId);

  try {
    const updatedTransaction = await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Dokumen pengajuan edit tidak ditemukan atau sudah dihapus.');
      }
      const reqData = reqSnap.data() as Partial<ApprovalRequest>;
      if (reqData.status !== 'pending') {
        throw new Error('Pengajuan edit ini sudah diproses sebelumnya.');
      }

      const trxSnap = await tx.get(trxRef);
      if (!trxSnap.exists()) {
        throw new Error('Transaksi target tidak ditemukan atau sudah dihapus.');
      }
      const currentTrx = trxSnap.data() as Transaction;
      const cleanProposed = normalizeApprovalTxState(
        reqData.proposedChanges ?? request.proposedChanges,
        currentTrx.createdAt || nowIso
      );
      if (!cleanProposed || cleanProposed.items.length === 0) {
        throw new Error('Perubahan item tidak valid.');
      }

      const txPatch: Partial<Transaction> = {
        customerName: cleanProposed.customerName,
        note: cleanProposed.note,
        paymentMethod: cleanProposed.paymentMethod,
        items: cleanProposed.items,
        total: cleanProposed.total,
        paid: cleanProposed.paid,
        change: cleanProposed.change,
        createdAt: cleanProposed.createdAt,
        isBackdated: Boolean(currentTrx.isBackdated || cleanProposed.isBackdated),
        recordedAt: currentTrx.recordedAt ?? cleanProposed.recordedAt ?? null,
        updatedAt: nowIso,
        updatedBy: owner.email || reviewerName,
      };

      tx.update(trxRef, txPatch);
      tx.update(reqRef, {
        status: 'approved',
        ownerNote: cleanNote,
        reviewedAt: nowIso,
        reviewedBy: reviewerName,
        reviewedByUid: owner.uid,
      });

      return {
        ...currentTrx,
        ...txPatch,
        id: request.targetId,
      };
    });

    return {
      updatedRequest: {
        ...request,
        status: 'approved',
        ownerNote: cleanNote,
        reviewedAt: nowIso,
        reviewedBy: reviewerName,
        reviewedByUid: owner.uid,
      },
      updatedTransaction,
    };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah diproses') ||
        error.message.includes('tidak valid') ||
        error.message.includes('tidak lengkap'))
    ) {
      throw error;
    }
    throwApprovalPermissionMessage(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.APPROVAL_REQUESTS}/${request.id}`
    );
  }
}

export async function rejectTransactionEditRequestAtomic(
  request: ApprovalRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<ApprovalRequest> {
  return rejectTransactionDeleteRequestAtomic(request, ownerNote, actor);
}

// ---------- Stock Opname & Master Item Stok (Owner only) ----------

const VALID_STOCK_UNITS: StockUnit[] = ['pcs', 'gr', 'pack', 'box', 'ml', 'liter'];

function normalizeStockUnit(raw: unknown): StockUnit {
  if (typeof raw === 'string' && VALID_STOCK_UNITS.includes(raw as StockUnit)) {
    return raw as StockUnit;
  }
  return 'pcs';
}

function roundQty(value: unknown, fallback = 0): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num * 100) / 100;
}

function normalizeStockItem(id: string, raw: Partial<StockItem>): StockItem {
  const nowIso = new Date().toISOString();
  const minRaw = raw.minStock;
  const minStock =
    minRaw === null || minRaw === undefined
      ? null
      : Number.isFinite(Number(minRaw)) && Number(minRaw) >= 0
        ? roundQty(minRaw, 0)
        : null;
  return {
    id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Item Stok',
    category:
      typeof raw.category === 'string' && raw.category.trim()
        ? raw.category.trim()
        : 'Bahan Baku',
    unit: normalizeStockUnit(raw.unit),
    currentStock: roundQty(raw.currentStock, 0),
    minStock,
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : undefined,
    updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : undefined,
  };
}

function normalizeStockOpnameLog(
  id: string,
  raw: Partial<StockOpnameLog>
): StockOpnameLog {
  const nowIso = new Date().toISOString();
  const entries: StockOpnameEntry[] = Array.isArray(raw.entries)
    ? raw.entries
        .filter((e): e is StockOpnameEntry => Boolean(e && typeof e === 'object'))
        .map((entry) => {
          const sys = roundQty(entry.systemStock, 0);
          const phys = roundQty(entry.physicalStock, 0);
          return {
            itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
            itemName:
              typeof entry.itemName === 'string' && entry.itemName.trim()
                ? entry.itemName.trim()
                : 'Item Stok',
            unit: normalizeStockUnit(entry.unit),
            systemStock: sys,
            physicalStock: phys,
            diff: Math.round((phys - sys) * 100) / 100,
            ...(typeof entry.note === 'string' && entry.note.trim()
              ? { note: entry.note.trim() }
              : {}),
          };
        })
    : [];

  let shortageCount = 0;
  let surplusCount = 0;
  let matchedCount = 0;
  for (const e of entries) {
    if (e.diff < 0) shortageCount += 1;
    else if (e.diff > 0) surplusCount += 1;
    else matchedCount += 1;
  }

  return {
    id,
    date: typeof raw.date === 'string' ? raw.date : nowIso.slice(0, 10),
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    entries,
    itemCount: entries.length,
    shortageCount,
    surplusCount,
    matchedCount,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName:
      typeof raw.createdByName === 'string' && raw.createdByName.trim()
        ? raw.createdByName.trim()
        : 'Owner',
  };
}

function throwStockPermissionMessage(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    console.warn('Stock Opname blocked by Firestore Rules:', path);
    throw new Error(
      'Izin koleksi Stock Opname (stockItems / stockOpnameLogs / stockOpnameSubmissions) belum aktif di project sekop-f4079. Minta Owner membuka menu Pengaturan → klik "Salin Firestore Rules" → tempel & Publish di Firebase Console (Firestore Database → Rules).'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export interface StockItemPayload {
  name: string;
  category: string;
  unit: StockUnit;
  currentStock: number;
  minStock: number | null;
  note: string;
}

export interface StockOpnameSessionPayload {
  date: string;
  note: string;
  entries: { itemId: string; physicalStock: number; note?: string }[];
}

export function subscribeStockItems({
  onData,
  onError,
}: SnapshotCallbacks<StockItem>): Unsubscribe {
  const path = COLLECTIONS.STOCK_ITEMS;
  const q = query(collection(db, path), limit(500));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeStockItem(d.id, d.data() as Partial<StockItem>))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeStockOpnameLogs({
  onData,
  onError,
}: SnapshotCallbacks<StockOpnameLog>): Unsubscribe {
  const path = COLLECTIONS.STOCK_OPNAME_LOGS;
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeStockOpnameLog(d.id, d.data() as Partial<StockOpnameLog>))
        .sort((a, b) => {
          const byDate = (b.date || '').localeCompare(a.date || '');
          if (byDate !== 0) return byDate;
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        });
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export async function createStockItemDoc(
  payload: StockItemPayload,
  actor: UserProfile | null | undefined
): Promise<StockItem> {
  const owner = assertActiveOwner(actor, 'menambah item stok');
  const cleanName = payload.name.trim().slice(0, 120);
  if (!cleanName) throw new Error('Nama item stok wajib diisi.');
  const nowIso = new Date().toISOString();
  const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim();

  const item: StockItem = {
    id,
    name: cleanName,
    category: payload.category.trim() || 'Bahan Baku',
    unit: normalizeStockUnit(payload.unit),
    currentStock: roundQty(payload.currentStock, 0),
    minStock:
      payload.minStock === null || payload.minStock === undefined
        ? null
        : roundQty(payload.minStock, 0),
    note: payload.note.trim().slice(0, 300),
    createdAt: nowIso,
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  try {
    await setDoc(doc(db, COLLECTIONS.STOCK_ITEMS, id), item);
    return item;
  } catch (error) {
    throwStockPermissionMessage(error, OperationType.CREATE, `${COLLECTIONS.STOCK_ITEMS}/${id}`);
  }
}

export async function updateStockItemDoc(
  existing: StockItem,
  payload: StockItemPayload,
  actor: UserProfile | null | undefined
): Promise<StockItem> {
  const owner = assertActiveOwner(actor, 'mengubah item stok');
  const cleanName = payload.name.trim().slice(0, 120);
  if (!cleanName) throw new Error('Nama item stok wajib diisi.');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();

  const updated: StockItem = {
    ...existing,
    name: cleanName,
    category: payload.category.trim() || 'Bahan Baku',
    unit: normalizeStockUnit(payload.unit),
    currentStock: roundQty(payload.currentStock, 0),
    minStock:
      payload.minStock === null || payload.minStock === undefined
        ? null
        : roundQty(payload.minStock, 0),
    note: payload.note.trim().slice(0, 300),
    updatedAt: nowIso,
    updatedByUid: owner.uid,
    updatedByName: ownerName,
  };

  try {
    await updateDoc(doc(db, COLLECTIONS.STOCK_ITEMS, existing.id), {
      name: updated.name,
      category: updated.category,
      unit: updated.unit,
      currentStock: updated.currentStock,
      minStock: updated.minStock,
      note: updated.note,
      updatedAt: updated.updatedAt,
      updatedByUid: updated.updatedByUid,
      updatedByName: updated.updatedByName,
    });
    return updated;
  } catch (error) {
    throwStockPermissionMessage(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.STOCK_ITEMS}/${existing.id}`
    );
  }
}

export async function deleteStockItemDoc(
  itemId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus item stok');
  try {
    await deleteDoc(doc(db, COLLECTIONS.STOCK_ITEMS, itemId));
  } catch (error) {
    throwStockPermissionMessage(
      error,
      OperationType.DELETE,
      `${COLLECTIONS.STOCK_ITEMS}/${itemId}`
    );
  }
}

export async function submitStockOpnameAtomic(
  payload: StockOpnameSessionPayload,
  actor: UserProfile | null | undefined
): Promise<{ log: StockOpnameLog; updatedItems: { itemId: string; currentStock: number; updatedAt: string }[] }> {
  const owner = assertActiveOwner(actor, 'menyimpan sesi stock opname');
  if (!payload.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    throw new Error('Tanggal stock opname tidak valid.');
  }
  if (!Array.isArray(payload.entries) || payload.entries.length === 0) {
    throw new Error('Isi minimal 1 item stok fisik sebelum menyimpan.');
  }

  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim();
  const logId = `opn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const logRef = doc(db, COLLECTIONS.STOCK_OPNAME_LOGS, logId);
  const cleanSessionNote = (payload.note || '').trim().slice(0, 400);

  try {
    const result = await runTransaction(db, async (tx) => {
      // Deduplicate itemIds defensively
      const uniqueMap = new Map<string, { itemId: string; physicalStock: number; note: string }>();
      for (const e of payload.entries) {
        if (!e.itemId) continue;
        uniqueMap.set(e.itemId, {
          itemId: e.itemId,
          physicalStock: roundQty(e.physicalStock, 0),
          note: (e.note || '').trim().slice(0, 200),
        });
      }
      const uniqueEntries = Array.from(uniqueMap.values());
      if (uniqueEntries.length === 0) {
        throw new Error('Tidak ada item valid untuk disimpan.');
      }

      // Read all target stock items before any writes
      const snapshots = await Promise.all(
        uniqueEntries.map((e) => tx.get(doc(db, COLLECTIONS.STOCK_ITEMS, e.itemId)))
      );

      const finalEntries: StockOpnameEntry[] = [];
      const updatedItems: { itemId: string; currentStock: number; updatedAt: string }[] = [];

      for (let i = 0; i < uniqueEntries.length; i += 1) {
        const reqEntry = uniqueEntries[i];
        const snap = snapshots[i];
        if (!snap.exists()) continue;
        const data = snap.data() as Partial<StockItem>;
        const systemStock = roundQty(data.currentStock, 0);
        const physicalStock = reqEntry.physicalStock;
        const diff = Math.round((physicalStock - systemStock) * 100) / 100;
        const itemName =
          typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Item Stok';
        const unit = normalizeStockUnit(data.unit);

        tx.update(doc(db, COLLECTIONS.STOCK_ITEMS, reqEntry.itemId), {
          currentStock: physicalStock,
          updatedAt: nowIso,
          updatedByUid: owner.uid,
          updatedByName: ownerName,
        });

        updatedItems.push({
          itemId: reqEntry.itemId,
          currentStock: physicalStock,
          updatedAt: nowIso,
        });

        finalEntries.push({
          itemId: reqEntry.itemId,
          itemName,
          unit,
          systemStock,
          physicalStock,
          diff,
          ...(reqEntry.note ? { note: reqEntry.note } : {}),
        });
      }

      if (finalEntries.length === 0) {
        throw new Error('Item stok tidak ditemukan di database.');
      }

      let shortageCount = 0;
      let surplusCount = 0;
      let matchedCount = 0;
      for (const e of finalEntries) {
        if (e.diff < 0) shortageCount += 1;
        else if (e.diff > 0) surplusCount += 1;
        else matchedCount += 1;
      }

      const logDoc: StockOpnameLog = {
        id: logId,
        date: payload.date,
        note: cleanSessionNote,
        entries: finalEntries,
        itemCount: finalEntries.length,
        shortageCount,
        surplusCount,
        matchedCount,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };

      tx.set(logRef, logDoc);
      return { log: logDoc, updatedItems };
    });

    return result;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak valid') ||
        error.message.includes('minimal 1') ||
        error.message.includes('tidak ditemukan'))
    ) {
      throw error;
    }
    throwStockPermissionMessage(error, OperationType.WRITE, COLLECTIONS.STOCK_OPNAME_LOGS);
  }
}

export async function deleteStockOpnameLogDoc(
  logId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus riwayat stock opname');
  try {
    await deleteDoc(doc(db, COLLECTIONS.STOCK_OPNAME_LOGS, logId));
  } catch (error) {
    throwStockPermissionMessage(
      error,
      OperationType.DELETE,
      `${COLLECTIONS.STOCK_OPNAME_LOGS}/${logId}`
    );
  }
}

// ---------- Pengajuan Stock Opname Kasir (stockOpnameSubmissions/{id}) ----------

const VALID_SUBMISSION_STATUSES: StockOpnameSubmissionStatus[] = [
  'pending',
  'approved',
  'rejected',
];

function normalizeStockOpnameSubmission(
  id: string,
  raw: Partial<StockOpnameSubmission>
): StockOpnameSubmission {
  const nowIso = new Date().toISOString();
  const entries: StockOpnameEntry[] = Array.isArray(raw.entries)
    ? raw.entries
        .filter((e): e is StockOpnameEntry => Boolean(e && typeof e === 'object'))
        .map((entry) => {
          const sys = roundQty(entry.systemStock, 0);
          const phys = roundQty(entry.physicalStock, 0);
          return {
            itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
            itemName:
              typeof entry.itemName === 'string' && entry.itemName.trim()
                ? entry.itemName.trim()
                : 'Item Stok',
            unit: normalizeStockUnit(entry.unit),
            systemStock: sys,
            physicalStock: phys,
            diff: Math.round((phys - sys) * 100) / 100,
            ...(typeof entry.note === 'string' && entry.note.trim()
              ? { note: entry.note.trim() }
              : {}),
          };
        })
    : [];

  let shortageCount = 0;
  let surplusCount = 0;
  let matchedCount = 0;
  for (const e of entries) {
    if (e.diff < 0) shortageCount += 1;
    else if (e.diff > 0) surplusCount += 1;
    else matchedCount += 1;
  }

  const status: StockOpnameSubmissionStatus =
    typeof raw.status === 'string' &&
    VALID_SUBMISSION_STATUSES.includes(raw.status as StockOpnameSubmissionStatus)
      ? (raw.status as StockOpnameSubmissionStatus)
      : 'pending';

  return {
    id,
    date: typeof raw.date === 'string' ? raw.date : nowIso.slice(0, 10),
    note: typeof raw.note === 'string' ? raw.note.trim() : '',
    entries,
    itemCount: entries.length,
    shortageCount,
    surplusCount,
    matchedCount,
    status,
    submittedByUid: typeof raw.submittedByUid === 'string' ? raw.submittedByUid : '',
    submittedByName:
      typeof raw.submittedByName === 'string' && raw.submittedByName.trim()
        ? raw.submittedByName.trim()
        : 'Kasir',
    submittedAt: typeof raw.submittedAt === 'string' ? raw.submittedAt : nowIso,
    reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : null,
    reviewedByName: typeof raw.reviewedByName === 'string' ? raw.reviewedByName : null,
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
    ownerNote: typeof raw.ownerNote === 'string' ? raw.ownerNote.trim() : '',
    appliedLogId: typeof raw.appliedLogId === 'string' ? raw.appliedLogId : null,
  };
}

function sortSubmissions(list: StockOpnameSubmission[]): StockOpnameSubmission[] {
  const rank = (s: StockOpnameSubmissionStatus) =>
    s === 'pending' ? 0 : s === 'approved' ? 1 : 2;
  return [...list].sort((a, b) => {
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) return byStatus;
    return (b.submittedAt || '').localeCompare(a.submittedAt || '');
  });
}

export function subscribeStockOpnameSubmissions({
  onData,
  onError,
}: SnapshotCallbacks<StockOpnameSubmission>): Unsubscribe {
  const path = COLLECTIONS.STOCK_OPNAME_SUBMISSIONS;
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeStockOpnameSubmission(d.id, d.data() as Partial<StockOpnameSubmission>)
      );
      onData(sortSubmissions(list), snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeMyStockOpnameSubmissions(
  uid: string,
  { onData, onError }: SnapshotCallbacks<StockOpnameSubmission>
): Unsubscribe {
  const path = COLLECTIONS.STOCK_OPNAME_SUBMISSIONS;
  const q = query(
    collection(db, path),
    where('submittedByUid', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) =>
          normalizeStockOpnameSubmission(d.id, d.data() as Partial<StockOpnameSubmission>)
        )
        .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export async function createStockOpnameSubmissionDoc(
  payload: StockOpnameSessionPayload,
  stockItemsSnapshot: StockItem[],
  actor: UserProfile | null | undefined
): Promise<StockOpnameSubmission> {
  if (!actor || !actor.isActive || !auth.currentUser || auth.currentUser.uid !== actor.uid) {
    throw new Error('Sesi akun tidak aktif. Silakan login kembali.');
  }
  if (actor.role !== 'kasir' && actor.role !== 'owner') {
    throw new Error('Peran akun tidak memiliki akses mengajukan Stock Opname.');
  }
  if (actor.role === 'kasir' && actor.canInputStockOpname !== true) {
    throw new Error('Menunggu izin Stock Opname dari Owner.');
  }
  if (!payload.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    throw new Error('Tanggal stock opname tidak valid.');
  }
  if (!Array.isArray(payload.entries) || payload.entries.length === 0) {
    throw new Error('Isi minimal 1 item stok fisik sebelum mengirim.');
  }

  // Deduplicate entries defensively
  const uniqueMap = new Map<string, { itemId: string; physicalStock: number; note: string }>();
  for (const e of payload.entries) {
    if (!e.itemId) continue;
    uniqueMap.set(e.itemId, {
      itemId: e.itemId,
      physicalStock: roundQty(e.physicalStock, 0),
      note: (e.note || '').trim().slice(0, 200),
    });
  }
  const uniqueEntries = Array.from(uniqueMap.values());
  if (uniqueEntries.length === 0) {
    throw new Error('Tidak ada item valid untuk diajukan.');
  }

  const fallbackById = new Map(stockItemsSnapshot.map((item) => [item.id, item]));
  const finalEntries: StockOpnameEntry[] = [];

  try {
    // Read latest stockItems snapshot without writing to stockItems
    const itemSnaps = await Promise.all(
      uniqueEntries.map((e) => getDoc(doc(db, COLLECTIONS.STOCK_ITEMS, e.itemId)))
    );

    for (let i = 0; i < uniqueEntries.length; i += 1) {
      const reqEntry = uniqueEntries[i];
      const snap = itemSnaps[i];
      const fallback = fallbackById.get(reqEntry.itemId);
      if (!snap.exists() && !fallback) continue;
      const data = (snap.exists() ? snap.data() : fallback) as Partial<StockItem>;
      const systemStock = roundQty(data.currentStock, 0);
      const physicalStock = reqEntry.physicalStock;
      const diff = Math.round((physicalStock - systemStock) * 100) / 100;
      const itemName =
        typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'Item Stok';
      const unit = normalizeStockUnit(data.unit);

      finalEntries.push({
        itemId: reqEntry.itemId,
        itemName,
        unit,
        systemStock,
        physicalStock,
        diff,
        ...(reqEntry.note ? { note: reqEntry.note } : {}),
      });
    }
  } catch (error) {
    throwStockPermissionMessage(error, OperationType.GET, COLLECTIONS.STOCK_ITEMS);
  }

  if (finalEntries.length === 0) {
    throw new Error('Item stok tidak ditemukan di database.');
  }

  let shortageCount = 0;
  let surplusCount = 0;
  let matchedCount = 0;
  for (const e of finalEntries) {
    if (e.diff < 0) shortageCount += 1;
    else if (e.diff > 0) surplusCount += 1;
    else matchedCount += 1;
  }

  const nowIso = new Date().toISOString();
  const id = `opnsub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const submitterName = (actor.name || actor.email || 'Kasir').trim().slice(0, 120);
  const cleanNote = (payload.note || '').trim().slice(0, 400);

  const submission: StockOpnameSubmission = {
    id,
    date: payload.date,
    note: cleanNote,
    entries: finalEntries,
    itemCount: finalEntries.length,
    shortageCount,
    surplusCount,
    matchedCount,
    status: 'pending',
    submittedByUid: actor.uid,
    submittedByName: submitterName,
    submittedAt: nowIso,
    reviewedByUid: null,
    reviewedByName: null,
    reviewedAt: null,
    ownerNote: '',
    appliedLogId: null,
  };

  try {
    await setDoc(doc(db, COLLECTIONS.STOCK_OPNAME_SUBMISSIONS, id), submission);
    return submission;
  } catch (error) {
    throwStockPermissionMessage(
      error,
      OperationType.CREATE,
      `${COLLECTIONS.STOCK_OPNAME_SUBMISSIONS}/${id}`
    );
  }
}

export async function approveStockOpnameSubmissionAtomic(
  submissionId: string,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{
  submission: StockOpnameSubmission;
  log: StockOpnameLog;
  updatedItems: { itemId: string; currentStock: number; updatedAt: string }[];
}> {
  const owner = assertActiveOwner(actor, 'menyetujui pengajuan stock opname');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const cleanOwnerNote = (ownerNote || '').trim().slice(0, 300);
  const logId = `opn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const subRef = doc(db, COLLECTIONS.STOCK_OPNAME_SUBMISSIONS, submissionId);
  const logRef = doc(db, COLLECTIONS.STOCK_OPNAME_LOGS, logId);
  const auditRef = doc(db, COLLECTIONS.AUDIT_LOGS, auditId);

  try {
    return await runTransaction(db, async (tx) => {
      // 1. Read submission
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) {
        throw new Error('Pengajuan stock opname tidak ditemukan.');
      }
      const sub = normalizeStockOpnameSubmission(
        subSnap.id,
        subSnap.data() as Partial<StockOpnameSubmission>
      );
      if (sub.status !== 'pending') {
        throw new Error('Pengajuan ini sudah diproses sebelumnya.');
      }

      // Deduplicate entries
      const uniqueMap = new Map<string, StockOpnameEntry>();
      for (const e of sub.entries) {
        if (!e.itemId) continue;
        uniqueMap.set(e.itemId, e);
      }
      const uniqueEntries = Array.from(uniqueMap.values());
      if (uniqueEntries.length === 0) {
        throw new Error('Daftar item pada pengajuan kosong.');
      }

      // 2. Read all target stock items before any writes
      const itemSnaps = await Promise.all(
        uniqueEntries.map((e) => tx.get(doc(db, COLLECTIONS.STOCK_ITEMS, e.itemId)))
      );

      const finalEntries: StockOpnameEntry[] = [];
      const updatedItems: { itemId: string; currentStock: number; updatedAt: string }[] = [];

      for (let i = 0; i < uniqueEntries.length; i += 1) {
        const reqEntry = uniqueEntries[i];
        const snap = itemSnaps[i];
        if (!snap.exists()) continue;
        const data = snap.data() as Partial<StockItem>;
        const liveSystemStock = roundQty(data.currentStock, 0);
        const physicalStock = roundQty(reqEntry.physicalStock, 0);
        const diff = Math.round((physicalStock - liveSystemStock) * 100) / 100;
        const itemName =
          typeof data.name === 'string' && data.name.trim()
            ? data.name.trim()
            : reqEntry.itemName || 'Item Stok';
        const unit = normalizeStockUnit(data.unit ?? reqEntry.unit);

        finalEntries.push({
          itemId: reqEntry.itemId,
          itemName,
          unit,
          systemStock: liveSystemStock,
          physicalStock,
          diff,
          ...(reqEntry.note ? { note: reqEntry.note } : {}),
        });

        updatedItems.push({
          itemId: reqEntry.itemId,
          currentStock: physicalStock,
          updatedAt: nowIso,
        });
      }

      if (finalEntries.length === 0) {
        throw new Error('Tidak ada item stok aktif yang ditemukan untuk diperbarui.');
      }

      let shortageCount = 0;
      let surplusCount = 0;
      let matchedCount = 0;
      for (const e of finalEntries) {
        if (e.diff < 0) shortageCount += 1;
        else if (e.diff > 0) surplusCount += 1;
        else matchedCount += 1;
      }

      // 3. Writes (all after reads)
      for (const u of updatedItems) {
        tx.update(doc(db, COLLECTIONS.STOCK_ITEMS, u.itemId), {
          currentStock: u.currentStock,
          updatedAt: u.updatedAt,
          updatedByUid: owner.uid,
          updatedByName: ownerName,
        });
      }

      const logNoteParts = [`Pengajuan Kasir: ${sub.submittedByName}`];
      if (sub.note) logNoteParts.push(sub.note);
      if (cleanOwnerNote) logNoteParts.push(`Catatan Owner: ${cleanOwnerNote}`);

      const logDoc: StockOpnameLog = {
        id: logId,
        date: sub.date,
        note: logNoteParts.join(' · ').slice(0, 400),
        entries: finalEntries,
        itemCount: finalEntries.length,
        shortageCount,
        surplusCount,
        matchedCount,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };
      tx.set(logRef, logDoc);

      tx.update(subRef, {
        status: 'approved',
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
        appliedLogId: logId,
      });

      const auditSummary = `Setujui & terapkan opname ${sub.date} dari ${sub.submittedByName}: ${finalEntries.length} item (${shortageCount} kurang, ${surplusCount} lebih, ${matchedCount} pas)${cleanOwnerNote ? ` · ${cleanOwnerNote}` : ''}`.slice(
        0,
        400
      );
      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'stock_opname.approve',
        targetType: COLLECTIONS.STOCK_OPNAME_SUBMISSIONS,
        targetId: submissionId,
        summary: auditSummary,
        createdAt: nowIso,
      };
      tx.set(auditRef, auditEntry);

      const updatedSub: StockOpnameSubmission = {
        ...sub,
        status: 'approved',
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
        appliedLogId: logId,
      };

      return { submission: updatedSub, log: logDoc, updatedItems };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah diproses') ||
        error.message.includes('kosong'))
    ) {
      throw error;
    }
    throwStockPermissionMessage(
      error,
      OperationType.WRITE,
      `${COLLECTIONS.STOCK_OPNAME_SUBMISSIONS}/${submissionId}`
    );
  }
}

export async function rejectStockOpnameSubmissionDoc(
  submissionId: string,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<StockOpnameSubmission> {
  const owner = assertActiveOwner(actor, 'menolak pengajuan stock opname');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const cleanOwnerNote = (ownerNote || '').trim().slice(0, 300);
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const subRef = doc(db, COLLECTIONS.STOCK_OPNAME_SUBMISSIONS, submissionId);
  const auditRef = doc(db, COLLECTIONS.AUDIT_LOGS, auditId);

  try {
    return await runTransaction(db, async (tx) => {
      const subSnap = await tx.get(subRef);
      if (!subSnap.exists()) {
        throw new Error('Pengajuan stock opname tidak ditemukan.');
      }
      const sub = normalizeStockOpnameSubmission(
        subSnap.id,
        subSnap.data() as Partial<StockOpnameSubmission>
      );
      if (sub.status !== 'pending') {
        throw new Error('Pengajuan ini sudah diproses sebelumnya.');
      }

      tx.update(subRef, {
        status: 'rejected',
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
      });

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'stock_opname.reject',
        targetType: COLLECTIONS.STOCK_OPNAME_SUBMISSIONS,
        targetId: submissionId,
        summary: `Tolak opname ${sub.date} dari ${sub.submittedByName}${cleanOwnerNote ? ` · Alasan: ${cleanOwnerNote}` : ''}`.slice(
          0,
          400
        ),
        createdAt: nowIso,
      };
      tx.set(auditRef, auditEntry);

      return {
        ...sub,
        status: 'rejected',
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('sudah diproses'))
    ) {
      throw error;
    }
    throwStockPermissionMessage(
      error,
      OperationType.UPDATE,
      `${COLLECTIONS.STOCK_OPNAME_SUBMISSIONS}/${submissionId}`
    );
  }
}

export async function deleteStockOpnameSubmissionDoc(
  submissionId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus pengajuan stock opname');
  try {
    await deleteDoc(doc(db, COLLECTIONS.STOCK_OPNAME_SUBMISSIONS, submissionId));
  } catch (error) {
    throwStockPermissionMessage(
      error,
      OperationType.DELETE,
      `${COLLECTIONS.STOCK_OPNAME_SUBMISSIONS}/${submissionId}`
    );
  }
}

// ---------- Sesi Shift Stock Opname 2 Tahap (stockOpnameSessions/{date__uid}) ----------

const VALID_SESSION_STATUSES: StockOpnameSessionStatus[] = [
  'open_needs_opening',
  'opening_submitted',
  'pending_approval',
  'approved',
  'rejected',
];

export interface StockOpnameStageItemInput {
  itemId: string;
  qty: number;
  note?: string;
}

export interface StockOpnameStagePayload {
  note: string;
  items: StockOpnameStageItemInput[];
}

export function buildStockOpnameSessionId(date: string, cashierUid: string): string {
  return `${date}__${cashierUid}`;
}

function normalizeNullableQty(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function computeSessionCounts(items: StockOpnameSessionItem[]) {
  let shortageCount = 0;
  let surplusCount = 0;
  let matchedCount = 0;
  for (const e of items) {
    if (e.diff === null) continue;
    if (e.diff < 0) shortageCount += 1;
    else if (e.diff > 0) surplusCount += 1;
    else matchedCount += 1;
  }
  return { shortageCount, surplusCount, matchedCount };
}

function normalizeStockOpnameSession(
  id: string,
  raw: Partial<StockOpnameSession>
): StockOpnameSession {
  const nowIso = new Date().toISOString();
  const items: StockOpnameSessionItem[] = Array.isArray(raw.items)
    ? raw.items
        .filter((e): e is StockOpnameSessionItem => Boolean(e && typeof e === 'object'))
        .map((entry) => {
          const systemAtOpening = roundQty(entry.systemAtOpening, 0);
          const openingQty = normalizeNullableQty(entry.openingQty);
          const systemAtClosing = normalizeNullableQty(entry.systemAtClosing);
          const closingQty = normalizeNullableQty(entry.closingQty);
          const refSys = systemAtClosing !== null ? systemAtClosing : systemAtOpening;
          const diff =
            closingQty !== null ? Math.round((closingQty - refSys) * 100) / 100 : null;
          return {
            itemId: typeof entry.itemId === 'string' ? entry.itemId : '',
            itemName:
              typeof entry.itemName === 'string' && entry.itemName.trim()
                ? entry.itemName.trim()
                : 'Item Stok',
            unit: normalizeStockUnit(entry.unit),
            systemAtOpening,
            openingQty,
            ...(typeof entry.openingNote === 'string' && entry.openingNote.trim()
              ? { openingNote: entry.openingNote.trim() }
              : {}),
            systemAtClosing,
            closingQty,
            ...(typeof entry.closingNote === 'string' && entry.closingNote.trim()
              ? { closingNote: entry.closingNote.trim() }
              : {}),
            diff,
          };
        })
    : [];

  const { shortageCount, surplusCount, matchedCount } = computeSessionCounts(items);
  const status: StockOpnameSessionStatus =
    typeof raw.status === 'string' &&
    VALID_SESSION_STATUSES.includes(raw.status as StockOpnameSessionStatus)
      ? (raw.status as StockOpnameSessionStatus)
      : 'open_needs_opening';

  return {
    id,
    date: typeof raw.date === 'string' ? raw.date : nowIso.slice(0, 10),
    cashierUid: typeof raw.cashierUid === 'string' ? raw.cashierUid : '',
    cashierName:
      typeof raw.cashierName === 'string' && raw.cashierName.trim()
        ? raw.cashierName.trim()
        : 'Kasir',
    status,
    items,
    itemCount: items.length,
    shortageCount,
    surplusCount,
    matchedCount,
    openingSubmittedAt:
      typeof raw.openingSubmittedAt === 'string' ? raw.openingSubmittedAt : null,
    openingNote: typeof raw.openingNote === 'string' ? raw.openingNote.trim() : '',
    closingSubmittedAt:
      typeof raw.closingSubmittedAt === 'string' ? raw.closingSubmittedAt : null,
    closingNote: typeof raw.closingNote === 'string' ? raw.closingNote.trim() : '',
    allowBypassOpening: raw.allowBypassOpening === true,
    bypassApprovedByUid:
      typeof raw.bypassApprovedByUid === 'string' ? raw.bypassApprovedByUid : null,
    bypassApprovedByName:
      typeof raw.bypassApprovedByName === 'string' ? raw.bypassApprovedByName : null,
    bypassApprovedAt:
      typeof raw.bypassApprovedAt === 'string' ? raw.bypassApprovedAt : null,
    reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : null,
    reviewedByName: typeof raw.reviewedByName === 'string' ? raw.reviewedByName : null,
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
    ownerNote: typeof raw.ownerNote === 'string' ? raw.ownerNote.trim() : '',
    appliedLogId: typeof raw.appliedLogId === 'string' ? raw.appliedLogId : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
  };
}

function sortSessions(list: StockOpnameSession[]): StockOpnameSession[] {
  const rank = (s: StockOpnameSessionStatus) =>
    s === 'pending_approval'
      ? 0
      : s === 'rejected'
        ? 1
        : s === 'opening_submitted'
          ? 2
          : s === 'open_needs_opening'
            ? 3
            : 4;
  return [...list].sort((a, b) => {
    const byStatus = rank(a.status) - rank(b.status);
    if (byStatus !== 0) return byStatus;
    const byDate = (b.date || '').localeCompare(a.date || '');
    if (byDate !== 0) return byDate;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });
}

export function subscribeStockOpnameSessions({
  onData,
  onError,
}: SnapshotCallbacks<StockOpnameSession>): Unsubscribe {
  const path = COLLECTIONS.STOCK_OPNAME_SESSIONS;
  const q = query(collection(db, path), limit(250));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeStockOpnameSession(d.id, d.data() as Partial<StockOpnameSession>)
      );
      onData(sortSessions(list), snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeMyStockOpnameSessions(
  uid: string,
  { onData, onError }: SnapshotCallbacks<StockOpnameSession>
): Unsubscribe {
  const path = COLLECTIONS.STOCK_OPNAME_SESSIONS;
  const q = query(
    collection(db, path),
    where('cashierUid', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) =>
          normalizeStockOpnameSession(d.id, d.data() as Partial<StockOpnameSession>)
        )
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

function extractRawFirestoreError(error: unknown): {
  code: string;
  message: string;
  isPermissionDenied: boolean;
} {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const message = error instanceof Error ? error.message : String(error);
  const isPermissionDenied =
    code === 'permission-denied' ||
    message.includes('Missing or insufficient permissions');
  return { code, message, isPermissionDenied };
}

function throwRawStockFirestoreError(
  step: string,
  path: string,
  error: unknown,
  op: OperationType,
  extraDetail?: string
): never {
  const { code, message } = extractRawFirestoreError(error);
  logAndExtract(error, op, path);
  const detail = `Gagal ${step} (${path}) [${code || 'unknown'}]: ${message}`;
  throw new Error(extraDetail ? `${detail} | ${extraDetail}` : detail);
}

export async function openStockOpnameSessionDoc(
  date: string,
  actor: UserProfile | null | undefined
): Promise<StockOpnameSession> {
  if (!actor || !actor.isActive || !auth.currentUser || auth.currentUser.uid !== actor.uid) {
    throw new Error('Sesi akun tidak aktif. Silakan login kembali.');
  }
  if (actor.role === 'kasir' && actor.canInputStockOpname !== true) {
    throw new Error('Menunggu izin Stock Opname dari Owner.');
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error('Tanggal sesi shift tidak valid.');
  }

  const sessionId = buildStockOpnameSessionId(date, actor.uid);
  const sessionPath = `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`;
  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);

  let getDocErrorDetail: string | null = null;
  try {
    const existing = await getDoc(sessionRef);
    if (existing.exists()) {
      return normalizeStockOpnameSession(
        existing.id,
        existing.data() as Partial<StockOpnameSession>
      );
    }
  } catch (error) {
    const { code, message, isPermissionDenied } = extractRawFirestoreError(error);
    if (isPermissionDenied) {
      // Dokumen mungkin belum ada dan rules lama menolak getDoc saat resource == null;
      // lanjutkan ke setDoc agar error sebenarnya (jika ada) tetap terlihat jelas.
      console.warn(`getDoc ${sessionPath} returned ${code || 'permission-denied'}: ${message}`);
      getDocErrorDetail = `getDoc ${sessionPath} [${code || 'permission-denied'}]: ${message}`;
    } else {
      throwRawStockFirestoreError('getDoc', sessionPath, error, OperationType.GET);
    }
  }

  const nowIso = new Date().toISOString();
  const cashierName = (actor.name || actor.email || 'Kasir').trim().slice(0, 120) || 'Kasir';
  const session: StockOpnameSession = {
    id: sessionId,
    date,
    cashierUid: actor.uid,
    cashierName,
    status: 'open_needs_opening',
    items: [],
    itemCount: 0,
    shortageCount: 0,
    surplusCount: 0,
    matchedCount: 0,
    openingSubmittedAt: null,
    openingNote: '',
    closingSubmittedAt: null,
    closingNote: '',
    allowBypassOpening: false,
    bypassApprovedByUid: null,
    bypassApprovedByName: null,
    bypassApprovedAt: null,
    reviewedByUid: null,
    reviewedByName: null,
    reviewedAt: null,
    ownerNote: '',
    appliedLogId: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(sessionRef, session);
    return session;
  } catch (error) {
    throwRawStockFirestoreError(
      'setDoc',
      sessionPath,
      error,
      OperationType.CREATE,
      getDocErrorDetail ?? undefined
    );
  }
}

export async function submitOpeningOpnameSessionDoc(
  sessionId: string,
  payload: StockOpnameStagePayload,
  stockItemsSnapshot: StockItem[],
  actor: UserProfile | null | undefined
): Promise<StockOpnameSession> {
  if (!actor || !actor.isActive || !auth.currentUser || auth.currentUser.uid !== actor.uid) {
    throw new Error('Sesi akun tidak aktif. Silakan login kembali.');
  }
  if (actor.role === 'kasir' && actor.canInputStockOpname !== true) {
    throw new Error('Menunggu izin Stock Opname dari Owner.');
  }
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('Isi minimal 1 item Opname Datang sebelum menyimpan.');
  }

  const sessionPath = `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`;
  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);

  let existing: StockOpnameSession;
  try {
    const snap = await getDoc(sessionRef);
    if (!snap.exists()) {
      throw new Error('Sesi shift opname tidak ditemukan. Buka sesi terlebih dahulu.');
    }
    existing = normalizeStockOpnameSession(
      snap.id,
      snap.data() as Partial<StockOpnameSession>
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('tidak ditemukan')) {
      throw error;
    }
    throwRawStockFirestoreError('getDoc', sessionPath, error, OperationType.GET);
  }

  if (actor.role === 'kasir' && existing.cashierUid !== actor.uid) {
    throw new Error('Anda tidak memiliki akses mengubah sesi shift kasir lain.');
  }
  if (
    existing.status !== 'open_needs_opening' &&
    existing.status !== 'opening_submitted'
  ) {
    throw new Error('Opname Datang tidak dapat diubah karena sesi sudah diajukan atau selesai.');
  }

  const inputMap = new Map<string, StockOpnameStageItemInput>();
  for (const entry of payload.items) {
    if (!entry.itemId) continue;
    inputMap.set(entry.itemId, {
      itemId: entry.itemId,
      qty: roundQty(entry.qty, 0),
      note: (entry.note || '').trim().slice(0, 200),
    });
  }
  if (inputMap.size === 0) {
    throw new Error('Tidak ada item valid untuk Opname Datang.');
  }

  const stockById = new Map(stockItemsSnapshot.map((s) => [s.id, s]));
  const existingItemMap = new Map(existing.items.map((it) => [it.itemId, it]));
  const mergedItems: StockOpnameSessionItem[] = [];

  for (const [itemId, input] of inputMap.entries()) {
    const live = stockById.get(itemId);
    const prev = existingItemMap.get(itemId);
    const sysOpening = live
      ? roundQty(live.currentStock, 0)
      : prev?.systemAtOpening ?? 0;
    const itemName = (live?.name || prev?.itemName || 'Item Stok').trim().slice(0, 120);
    const unit = normalizeStockUnit(live?.unit ?? prev?.unit);
    mergedItems.push({
      itemId,
      itemName,
      unit,
      systemAtOpening: sysOpening,
      openingQty: input.qty,
      ...(input.note ? { openingNote: input.note } : {}),
      systemAtClosing: prev?.systemAtClosing ?? null,
      closingQty: prev?.closingQty ?? null,
      ...(prev?.closingNote ? { closingNote: prev.closingNote } : {}),
      diff: null,
    });
  }

  const nowIso = new Date().toISOString();
  const cleanOpeningNote = (payload.note || '').trim().slice(0, 400);
  const updatedFields = {
    status: 'opening_submitted' as StockOpnameSessionStatus,
    items: mergedItems,
    itemCount: mergedItems.length,
    shortageCount: 0,
    surplusCount: 0,
    matchedCount: 0,
    openingSubmittedAt: nowIso,
    openingNote: cleanOpeningNote,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(sessionRef, updatedFields);
    return {
      ...existing,
      ...updatedFields,
    };
  } catch (error) {
    throwRawStockFirestoreError('updateDoc', sessionPath, error, OperationType.UPDATE);
  }
}

export async function submitClosingOpnameSessionDoc(
  sessionId: string,
  payload: StockOpnameStagePayload,
  stockItemsSnapshot: StockItem[],
  actor: UserProfile | null | undefined
): Promise<StockOpnameSession> {
  if (!actor || !actor.isActive || !auth.currentUser || auth.currentUser.uid !== actor.uid) {
    throw new Error('Sesi akun tidak aktif. Silakan login kembali.');
  }
  if (actor.role === 'kasir' && actor.canInputStockOpname !== true) {
    throw new Error('Menunggu izin Stock Opname dari Owner.');
  }
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error('Isi minimal 1 item Opname Pulang sebelum mengajukan.');
  }

  const sessionPath = `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`;
  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);

  let existing: StockOpnameSession;
  try {
    const snap = await getDoc(sessionRef);
    if (!snap.exists()) {
      throw new Error('Sesi shift opname tidak ditemukan.');
    }
    existing = normalizeStockOpnameSession(
      snap.id,
      snap.data() as Partial<StockOpnameSession>
    );
  } catch (error) {
    if (error instanceof Error && error.message.includes('tidak ditemukan')) {
      throw error;
    }
    throwRawStockFirestoreError('getDoc', sessionPath, error, OperationType.GET);
  }

  if (actor.role === 'kasir' && existing.cashierUid !== actor.uid) {
    throw new Error('Anda tidak memiliki akses mengubah sesi shift kasir lain.');
  }

  const canSubmitClosing =
    existing.status === 'opening_submitted' ||
    existing.status === 'rejected' ||
    (existing.status === 'open_needs_opening' && existing.allowBypassOpening === true);
  if (!canSubmitClosing) {
    throw new Error(
      'Isi dan simpan Opname Datang terlebih dahulu sebelum mengajukan Opname Pulang (kecuali Owner memberi bypass).'
    );
  }

  const inputMap = new Map<string, StockOpnameStageItemInput>();
  for (const entry of payload.items) {
    if (!entry.itemId) continue;
    inputMap.set(entry.itemId, {
      itemId: entry.itemId,
      qty: roundQty(entry.qty, 0),
      note: (entry.note || '').trim().slice(0, 200),
    });
  }
  if (inputMap.size === 0) {
    throw new Error('Tidak ada item valid untuk Opname Pulang.');
  }

  // Read latest stockItems snapshot without modifying stockItems
  const itemIds = Array.from(inputMap.keys());
  const liveMap = new Map<string, Partial<StockItem>>();
  try {
    const liveSnaps = await Promise.all(
      itemIds.map((id) => getDoc(doc(db, COLLECTIONS.STOCK_ITEMS, id)))
    );
    for (let i = 0; i < itemIds.length; i += 1) {
      if (liveSnaps[i].exists()) {
        liveMap.set(itemIds[i], liveSnaps[i].data() as Partial<StockItem>);
      }
    }
  } catch (error) {
    throwRawStockFirestoreError(
      'getDoc stockItems',
      COLLECTIONS.STOCK_ITEMS,
      error,
      OperationType.GET
    );
  }

  const fallbackById = new Map(stockItemsSnapshot.map((s) => [s.id, s]));
  const existingItemMap = new Map(existing.items.map((it) => [it.itemId, it]));
  const mergedItems: StockOpnameSessionItem[] = [];

  for (const itemId of itemIds) {
    const input = inputMap.get(itemId)!;
    const liveData = liveMap.get(itemId) || fallbackById.get(itemId);
    const prev = existingItemMap.get(itemId);
    const systemAtClosing = roundQty(
      liveData?.currentStock ?? prev?.systemAtClosing ?? prev?.systemAtOpening,
      0
    );
    const systemAtOpening = prev ? prev.systemAtOpening : systemAtClosing;
    const openingQty = prev?.openingQty ?? null;
    const closingQty = input.qty;
    const diff = Math.round((closingQty - systemAtClosing) * 100) / 100;
    const itemName = (liveData?.name || prev?.itemName || 'Item Stok').trim().slice(0, 120);
    const unit = normalizeStockUnit(liveData?.unit ?? prev?.unit);

    mergedItems.push({
      itemId,
      itemName,
      unit,
      systemAtOpening,
      openingQty,
      ...(prev?.openingNote ? { openingNote: prev.openingNote } : {}),
      systemAtClosing,
      closingQty,
      ...(input.note ? { closingNote: input.note } : {}),
      diff,
    });
  }

  const { shortageCount, surplusCount, matchedCount } = computeSessionCounts(mergedItems);
  const nowIso = new Date().toISOString();
  const cleanClosingNote = (payload.note || '').trim().slice(0, 400);
  const updatedFields = {
    status: 'pending_approval' as StockOpnameSessionStatus,
    items: mergedItems,
    itemCount: mergedItems.length,
    shortageCount,
    surplusCount,
    matchedCount,
    closingSubmittedAt: nowIso,
    closingNote: cleanClosingNote,
    updatedAt: nowIso,
  };

  try {
    await updateDoc(sessionRef, updatedFields);
    return {
      ...existing,
      ...updatedFields,
    };
  } catch (error) {
    throwRawStockFirestoreError('updateDoc', sessionPath, error, OperationType.UPDATE);
  }
}

export async function grantBypassOpeningOpnameSessionDoc(
  sessionId: string,
  enabled: boolean,
  actor: UserProfile | null | undefined
): Promise<StockOpnameSession> {
  const owner = assertActiveOwner(actor, 'memberi izin bypass Opname Datang');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);
  const auditRef = doc(db, COLLECTIONS.AUDIT_LOGS, auditId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(sessionRef);
      if (!snap.exists()) {
        throw new Error('Sesi shift opname tidak ditemukan.');
      }
      const existing = normalizeStockOpnameSession(
        snap.id,
        snap.data() as Partial<StockOpnameSession>
      );
      if (existing.status !== 'open_needs_opening') {
        throw new Error('Bypass hanya berlaku saat sesi masih berstatus perlu Opname Datang.');
      }

      const patch = {
        allowBypassOpening: enabled,
        bypassApprovedByUid: enabled ? owner.uid : null,
        bypassApprovedByName: enabled ? ownerName : null,
        bypassApprovedAt: enabled ? nowIso : null,
        updatedAt: nowIso,
      };
      tx.update(sessionRef, patch);

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'stock_opname_session.bypass',
        targetType: COLLECTIONS.STOCK_OPNAME_SESSIONS,
        targetId: sessionId,
        summary: `${enabled ? 'Izinkan' : 'Batalkan'} bypass Opname Datang untuk ${existing.cashierName} (${existing.date})`.slice(
          0,
          400
        ),
        createdAt: nowIso,
      };
      tx.set(auditRef, auditEntry);

      return { ...existing, ...patch };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') || error.message.includes('Bypass hanya berlaku'))
    ) {
      throw error;
    }
    throwRawStockFirestoreError(
      'runTransaction (bypass)',
      `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`,
      error,
      OperationType.UPDATE
    );
  }
}

export async function approveStockOpnameSessionAtomic(
  sessionId: string,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{
  session: StockOpnameSession;
  log: StockOpnameLog;
  updatedItems: { itemId: string; currentStock: number; updatedAt: string }[];
}> {
  const owner = assertActiveOwner(actor, 'menyetujui sesi stock opname shift');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const cleanOwnerNote = (ownerNote || '').trim().slice(0, 300);
  const logId = `opn_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);
  const logRef = doc(db, COLLECTIONS.STOCK_OPNAME_LOGS, logId);
  const auditRef = doc(db, COLLECTIONS.AUDIT_LOGS, auditId);

  try {
    return await runTransaction(db, async (tx) => {
      const sessionSnap = await tx.get(sessionRef);
      if (!sessionSnap.exists()) {
        throw new Error('Sesi stock opname tidak ditemukan.');
      }
      const session = normalizeStockOpnameSession(
        sessionSnap.id,
        sessionSnap.data() as Partial<StockOpnameSession>
      );
      if (session.status !== 'pending_approval') {
        throw new Error('Sesi ini tidak berada pada status menunggu persetujuan.');
      }

      const closingItems = session.items.filter(
        (it) => it.itemId && it.closingQty !== null
      );
      if (closingItems.length === 0) {
        throw new Error('Daftar item Opname Pulang kosong.');
      }

      const itemSnaps = await Promise.all(
        closingItems.map((e) => tx.get(doc(db, COLLECTIONS.STOCK_ITEMS, e.itemId)))
      );

      const finalEntries: StockOpnameEntry[] = [];
      const updatedSessionItems: StockOpnameSessionItem[] = [];
      const updatedItems: { itemId: string; currentStock: number; updatedAt: string }[] = [];

      for (let i = 0; i < closingItems.length; i += 1) {
        const reqItem = closingItems[i];
        const snap = itemSnaps[i];
        if (!snap.exists()) {
          updatedSessionItems.push(reqItem);
          continue;
        }
        const data = snap.data() as Partial<StockItem>;
        const liveSystemStock = roundQty(data.currentStock, 0);
        const closingQty = roundQty(reqItem.closingQty, 0);
        const diff = Math.round((closingQty - liveSystemStock) * 100) / 100;
        const itemName =
          typeof data.name === 'string' && data.name.trim()
            ? data.name.trim()
            : reqItem.itemName || 'Item Stok';
        const unit = normalizeStockUnit(data.unit ?? reqItem.unit);

        const noteParts: string[] = [];
        if (reqItem.openingQty !== null) {
          noteParts.push(`Datang: ${reqItem.openingQty}`);
        } else {
          noteParts.push('Datang: Bypass');
        }
        if (reqItem.closingNote) {
          noteParts.push(reqItem.closingNote);
        }

        finalEntries.push({
          itemId: reqItem.itemId,
          itemName,
          unit,
          systemStock: liveSystemStock,
          physicalStock: closingQty,
          diff,
          note: noteParts.join(' · ').slice(0, 200),
        });

        updatedSessionItems.push({
          ...reqItem,
          itemName,
          unit,
          systemAtClosing: liveSystemStock,
          closingQty,
          diff,
        });

        updatedItems.push({
          itemId: reqItem.itemId,
          currentStock: closingQty,
          updatedAt: nowIso,
        });
      }

      if (finalEntries.length === 0) {
        throw new Error('Tidak ada item stok aktif yang ditemukan untuk diperbarui.');
      }

      let shortageCount = 0;
      let surplusCount = 0;
      let matchedCount = 0;
      for (const e of finalEntries) {
        if (e.diff < 0) shortageCount += 1;
        else if (e.diff > 0) surplusCount += 1;
        else matchedCount += 1;
      }

      // All writes after reads
      for (const u of updatedItems) {
        tx.update(doc(db, COLLECTIONS.STOCK_ITEMS, u.itemId), {
          currentStock: u.currentStock,
          updatedAt: u.updatedAt,
          updatedByUid: owner.uid,
          updatedByName: ownerName,
        });
      }

      const logNoteParts = [`Shift Kasir: ${session.cashierName}`];
      if (session.allowBypassOpening) logNoteParts.push('Bypass Datang');
      if (session.closingNote) logNoteParts.push(session.closingNote);
      if (cleanOwnerNote) logNoteParts.push(`Catatan Owner: ${cleanOwnerNote}`);

      const logDoc: StockOpnameLog = {
        id: logId,
        date: session.date,
        note: logNoteParts.join(' · ').slice(0, 400),
        entries: finalEntries,
        itemCount: finalEntries.length,
        shortageCount,
        surplusCount,
        matchedCount,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };
      tx.set(logRef, logDoc);

      tx.update(sessionRef, {
        status: 'approved',
        items: updatedSessionItems,
        itemCount: updatedSessionItems.length,
        shortageCount,
        surplusCount,
        matchedCount,
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
        appliedLogId: logId,
        updatedAt: nowIso,
      });

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'stock_opname_session.approve',
        targetType: COLLECTIONS.STOCK_OPNAME_SESSIONS,
        targetId: sessionId,
        summary: `Setujui & terapkan opname shift ${session.date} (${session.cashierName}): ${finalEntries.length} item (${shortageCount} kurang, ${surplusCount} lebih, ${matchedCount} pas)${cleanOwnerNote ? ` · ${cleanOwnerNote}` : ''}`.slice(
          0,
          400
        ),
        createdAt: nowIso,
      };
      tx.set(auditRef, auditEntry);

      const updatedSession: StockOpnameSession = {
        ...session,
        status: 'approved',
        items: updatedSessionItems,
        itemCount: updatedSessionItems.length,
        shortageCount,
        surplusCount,
        matchedCount,
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
        appliedLogId: logId,
        updatedAt: nowIso,
      };

      return { session: updatedSession, log: logDoc, updatedItems };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('tidak berada pada status') ||
        error.message.includes('kosong'))
    ) {
      throw error;
    }
    throwRawStockFirestoreError(
      'runTransaction (approve)',
      `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`,
      error,
      OperationType.WRITE
    );
  }
}

export async function rejectStockOpnameSessionDoc(
  sessionId: string,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<StockOpnameSession> {
  const owner = assertActiveOwner(actor, 'menolak / meminta cek ulang opname shift');
  const nowIso = new Date().toISOString();
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const cleanOwnerNote = (ownerNote || '').trim().slice(0, 300);
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const sessionRef = doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId);
  const auditRef = doc(db, COLLECTIONS.AUDIT_LOGS, auditId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(sessionRef);
      if (!snap.exists()) {
        throw new Error('Sesi stock opname tidak ditemukan.');
      }
      const existing = normalizeStockOpnameSession(
        snap.id,
        snap.data() as Partial<StockOpnameSession>
      );
      if (existing.status !== 'pending_approval') {
        throw new Error('Sesi ini tidak berada pada status menunggu persetujuan.');
      }

      const patch = {
        status: 'rejected' as StockOpnameSessionStatus,
        reviewedByUid: owner.uid,
        reviewedByName: ownerName,
        reviewedAt: nowIso,
        ownerNote: cleanOwnerNote,
        updatedAt: nowIso,
      };
      tx.update(sessionRef, patch);

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'stock_opname_session.reject',
        targetType: COLLECTIONS.STOCK_OPNAME_SESSIONS,
        targetId: sessionId,
        summary: `Tolak / cek ulang opname shift ${existing.date} (${existing.cashierName})${cleanOwnerNote ? ` · Catatan: ${cleanOwnerNote}` : ''}`.slice(
          0,
          400
        ),
        createdAt: nowIso,
      };
      tx.set(auditRef, auditEntry);

      return { ...existing, ...patch };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('tidak berada pada status'))
    ) {
      throw error;
    }
    throwRawStockFirestoreError(
      'runTransaction (reject)',
      `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`,
      error,
      OperationType.UPDATE
    );
  }
}

export async function deleteStockOpnameSessionDoc(
  sessionId: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus sesi stock opname');
  try {
    await deleteDoc(doc(db, COLLECTIONS.STOCK_OPNAME_SESSIONS, sessionId));
  } catch (error) {
    throwRawStockFirestoreError(
      'deleteDoc',
      `${COLLECTIONS.STOCK_OPNAME_SESSIONS}/${sessionId}`,
      error,
      OperationType.DELETE
    );
  }
}

// ---------- Open Crew Announcements & Public Menu Updates (announcements/{id}) ----------

const VALID_ANNOUNCEMENT_TYPES: AnnouncementType[] = [
  'info',
  'shift',
  'holiday',
  'menu_update',
];

const VALID_MENU_ACTIONS: AnnouncementMenuAction[] = [
  'create',
  'update',
  'delete',
  'toggle',
];

function normalizeAnnouncement(id: string, raw: Partial<AnnouncementItem>): AnnouncementItem {
  const nowIso = new Date().toISOString();
  const type: AnnouncementType = VALID_ANNOUNCEMENT_TYPES.includes(
    raw.type as AnnouncementType
  )
    ? (raw.type as AnnouncementType)
    : 'info';
  const menuAction: AnnouncementMenuAction | null = VALID_MENU_ACTIONS.includes(
    raw.menuAction as AnnouncementMenuAction
  )
    ? (raw.menuAction as AnnouncementMenuAction)
    : null;
  return {
    id,
    type,
    title: typeof raw.title === 'string' ? raw.title.trim() : '',
    content: typeof raw.content === 'string' ? raw.content.trim() : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName:
      typeof raw.createdByName === 'string' && raw.createdByName.trim()
        ? raw.createdByName.trim()
        : 'Owner',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
    menuId: typeof raw.menuId === 'string' ? raw.menuId : null,
    menuAction,
  };
}

function throwAnnouncementPermissionMessage(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    throw new Error(
      'Izin koleksi announcements belum aktif di project sekop-f4079. Klik "Salin Firestore Rules" di menu Pengaturan Owner, lalu tempel & Publish di Firebase Console.'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export function subscribeAnnouncements({
  onData,
  onError,
}: SnapshotCallbacks<AnnouncementItem>): Unsubscribe {
  const path = COLLECTIONS.ANNOUNCEMENTS;
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeAnnouncement(d.id, d.data() as Partial<AnnouncementItem>))
        .filter((item) => item.title.length > 0 && item.content.length > 0);
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface AnnouncementPayload {
  type: AnnouncementType;
  title: string;
  content: string;
  menuId?: string | null;
  menuAction?: AnnouncementMenuAction | null;
}

export async function createAnnouncementDoc(
  payload: AnnouncementPayload,
  actor: UserProfile | null | undefined
): Promise<AnnouncementItem> {
  const owner = assertActiveOwner(actor, 'membuat pengumuman terbuka');
  const cleanTitle = payload.title.trim().slice(0, 120);
  const cleanContent = payload.content.trim().slice(0, 600);
  if (!cleanTitle) {
    throw new Error('Judul pengumuman tidak boleh kosong.');
  }
  if (!cleanContent) {
    throw new Error('Isi pengumuman tidak boleh kosong.');
  }
  const cleanType: AnnouncementType = VALID_ANNOUNCEMENT_TYPES.includes(payload.type)
    ? payload.type
    : 'info';
  const nowIso = new Date().toISOString();
  const id = `ann_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docData: AnnouncementItem = {
    id,
    type: cleanType,
    title: cleanTitle,
    content: cleanContent,
    createdAt: nowIso,
    createdByUid: owner.uid,
    createdByName: (owner.name || owner.email || 'Owner').trim().slice(0, 120),
    updatedAt: nowIso,
    menuId: payload.menuId ? payload.menuId.slice(0, 120) : null,
    menuAction:
      payload.menuAction && VALID_MENU_ACTIONS.includes(payload.menuAction)
        ? payload.menuAction
        : null,
  };
  const path = `${COLLECTIONS.ANNOUNCEMENTS}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.ANNOUNCEMENTS, id), docData);
    return docData;
  } catch (error) {
    throwAnnouncementPermissionMessage(error, OperationType.CREATE, path);
  }
}

export async function updateAnnouncementDoc(
  id: string,
  payload: Pick<AnnouncementPayload, 'type' | 'title' | 'content'>,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'memperbarui pengumuman terbuka');
  const cleanTitle = payload.title.trim().slice(0, 120);
  const cleanContent = payload.content.trim().slice(0, 600);
  if (!cleanTitle || !cleanContent) {
    throw new Error('Judul dan isi pengumuman wajib diisi.');
  }
  const cleanType: AnnouncementType = VALID_ANNOUNCEMENT_TYPES.includes(payload.type)
    ? payload.type
    : 'info';
  const path = `${COLLECTIONS.ANNOUNCEMENTS}/${id}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.ANNOUNCEMENTS, id), {
      type: cleanType,
      title: cleanTitle,
      content: cleanContent,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    throwAnnouncementPermissionMessage(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncementDoc(
  id: string,
  actor: UserProfile | null | undefined
): Promise<void> {
  assertActiveOwner(actor, 'menghapus pengumuman terbuka');
  const path = `${COLLECTIONS.ANNOUNCEMENTS}/${id}`;
  try {
    await deleteDoc(doc(db, COLLECTIONS.ANNOUNCEMENTS, id));
  } catch (error) {
    throwAnnouncementPermissionMessage(error, OperationType.DELETE, path);
  }
}

/**
 * Non-blocking helper to publish public-safe catalog updates (NO fee, margin, HPP, or internal notes).
 * Silently warns if Firestore Rules haven't been republished yet so menu CRUD is never interrupted.
 */
export async function publishPublicMenuAnnouncement(
  payload: {
    menuId: string;
    menuAction: AnnouncementMenuAction;
    title: string;
    content: string;
  },
  actor: UserProfile | null | undefined
): Promise<void> {
  if (!actor || !actor.isActive || actor.role !== 'owner') return;
  try {
    await createAnnouncementDoc(
      {
        type: 'menu_update',
        title: payload.title,
        content: payload.content,
        menuId: payload.menuId,
        menuAction: payload.menuAction,
      },
      actor
    );
  } catch (error) {
    console.warn('Public menu announcement skipped:', error);
  }
}

/**
 * Persist read cursor on users/{uid} when rules permit (caller should also store in localStorage).
 */
export async function updateLastSeenAnnouncementAtDoc(
  uid: string,
  isoTimestamp: string
): Promise<void> {
  if (!uid || !isoTimestamp) return;
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, uid), {
      lastSeenAnnouncementAt: isoTimestamp.slice(0, 40),
      updatedAt: isoTimestamp,
      updatedBy: uid,
    });
  } catch (error) {
    console.warn('Sync lastSeenAnnouncementAt skipped (fallback localStorage active):', error);
  }
}

// ---------- Cashier Personal Wallets (cashierWallets & cashierWalletMutations) ----------

function normalizeCashierWallet(
  docId: string,
  raw: Partial<CashierWallet>
): CashierWallet {
  const safeNum = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0;
  return {
    cashierUid: typeof raw.cashierUid === 'string' && raw.cashierUid.trim() ? raw.cashierUid.trim() : docId,
    cashierName:
      typeof raw.cashierName === 'string' && raw.cashierName.trim()
        ? raw.cashierName.trim()
        : 'Kasir',
    balance: safeNum(raw.balance),
    totalEarned: safeNum(raw.totalEarned),
    totalWithdrawn: safeNum(raw.totalWithdrawn),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
}

function normalizeCashierWalletMutation(
  docId: string,
  raw: Partial<CashierWalletMutation>
): CashierWalletMutation {
  const type: CashierWalletMutationType = raw.type === 'out' ? 'out' : 'in';
  const amount =
    typeof raw.amount === 'number' && Number.isFinite(raw.amount)
      ? Math.max(0, Math.round(raw.amount))
      : 0;
  return {
    id: docId,
    cashierUid: typeof raw.cashierUid === 'string' ? raw.cashierUid : '',
    cashierName:
      typeof raw.cashierName === 'string' && raw.cashierName.trim()
        ? raw.cashierName.trim()
        : 'Kasir',
    type,
    amount,
    note: typeof raw.note === 'string' ? raw.note : '',
    createdBy:
      typeof raw.createdBy === 'string' && raw.createdBy.trim()
        ? raw.createdBy.trim()
        : 'Owner',
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : undefined,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

function throwCashierWalletPermissionError(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    throw new Error(
      'Izin koleksi dompet kasir (cashierWallets / cashierWalletMutations) belum aktif di project sekop-f4079. Klik "Salin Firestore Rules" di Pengaturan Owner, lalu tempel & Publish di Firebase Console.'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export function subscribeMyCashierWallet(
  cashierUid: string,
  onData: (wallet: CashierWallet | null, fromCache: boolean) => void,
  onError: (error: unknown, message: string) => void
): Unsubscribe {
  const path = `${COLLECTIONS.CASHIER_WALLETS}/${cashierUid}`;
  return onSnapshot(
    doc(db, COLLECTIONS.CASHIER_WALLETS, cashierUid),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onData(null, snap.metadata.fromCache);
        return;
      }
      onData(
        normalizeCashierWallet(snap.id, snap.data() as Partial<CashierWallet>),
        snap.metadata.fromCache
      );
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.GET, path);
      onError(error, msg);
    }
  );
}

export function subscribeMyCashierWalletMutations(
  cashierUid: string,
  { onData, onError }: SnapshotCallbacks<CashierWalletMutation>
): Unsubscribe {
  const path = COLLECTIONS.CASHIER_WALLET_MUTATIONS;
  const q = query(
    collection(db, path),
    where('cashierUid', '==', cashierUid),
    limit(200)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) =>
          normalizeCashierWalletMutation(d.id, d.data() as Partial<CashierWalletMutation>)
        )
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeAllCashierWallets({
  onData,
  onError,
}: SnapshotCallbacks<CashierWallet>): Unsubscribe {
  const path = COLLECTIONS.CASHIER_WALLETS;
  const q = query(collection(db, path), limit(200));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeCashierWallet(d.id, d.data() as Partial<CashierWallet>))
        .sort((a, b) => a.cashierName.localeCompare(b.cashierName, 'id'));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeAllCashierWalletMutations({
  onData,
  onError,
}: SnapshotCallbacks<CashierWalletMutation>): Unsubscribe {
  const path = COLLECTIONS.CASHIER_WALLET_MUTATIONS;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeCashierWalletMutation(d.id, d.data() as Partial<CashierWalletMutation>)
      );
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface CashierWalletMutationPayload {
  cashierUid: string;
  cashierName: string;
  type: CashierWalletMutationType;
  amount: number;
  note: string;
}

export interface CashierWalletMutationResult {
  wallet: CashierWallet;
  mutation: CashierWalletMutation;
}

/**
 * Atomically updates cashierWallets/{cashierUid}, appends cashierWalletMutations/{mutationId},
 * and logs an Owner entry in auditLogs inside a single Firestore transaction.
 */
export async function recordCashierWalletMutationAtomic(
  payload: CashierWalletMutationPayload,
  actor: UserProfile | null | undefined
): Promise<CashierWalletMutationResult> {
  const owner = assertActiveOwner(actor, 'mengelola dompet kasir');
  const cashierUid = payload.cashierUid.trim();
  const cashierName = (payload.cashierName || 'Kasir').trim().slice(0, 120);
  const type: CashierWalletMutationType = payload.type === 'out' ? 'out' : 'in';
  const cleanAmount = Math.round(Number(payload.amount));
  const cleanNote = payload.note.trim().slice(0, 400);

  if (!cashierUid) {
    throw new Error('Akun kasir tidak valid.');
  }
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Nominal harus lebih dari Rp 0.');
  }

  const nowIso = new Date().toISOString();
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const mutationId = `cwm_${stamp}_${rand}`;
  const auditId = `log_${stamp}_${rand}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const walletPath = `${COLLECTIONS.CASHIER_WALLETS}/${cashierUid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const walletRef = doc(db, COLLECTIONS.CASHIER_WALLETS, cashierUid);
      const walletSnap = await tx.get(walletRef);
      const existing = walletSnap.exists()
        ? normalizeCashierWallet(walletSnap.id, walletSnap.data() as Partial<CashierWallet>)
        : {
            cashierUid,
            cashierName,
            balance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: nowIso,
          };

      if (type === 'out' && cleanAmount > existing.balance) {
        throw new Error(
          `Saldo tidak mencukupi. Saldo tersedia ${cashierName}: Rp ${existing.balance.toLocaleString('id-ID')}.`
        );
      }

      const nextWallet: CashierWallet = {
        cashierUid,
        cashierName,
        balance:
          type === 'in'
            ? existing.balance + cleanAmount
            : existing.balance - cleanAmount,
        totalEarned:
          type === 'in'
            ? existing.totalEarned + cleanAmount
            : existing.totalEarned,
        totalWithdrawn:
          type === 'out'
            ? existing.totalWithdrawn + cleanAmount
            : existing.totalWithdrawn,
        updatedAt: nowIso,
      };

      const mutation: CashierWalletMutation = {
        id: mutationId,
        cashierUid,
        cashierName,
        type,
        amount: cleanAmount,
        note:
          cleanNote ||
          (type === 'in'
            ? 'Bayaran harian / isi saldo kasir'
            : 'Pengambilan uang kasir'),
        createdBy: ownerName,
        createdByUid: owner.uid,
        createdAt: nowIso,
      };

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: type === 'in' ? 'cashier_wallet.in' : 'cashier_wallet.out',
        targetType: COLLECTIONS.CASHIER_WALLETS,
        targetId: cashierUid,
        summary: `${
          type === 'in' ? 'Isi dompet' : 'Catat ambil uang'
        } ${cashierName} · Rp ${cleanAmount.toLocaleString('id-ID')} (saldo: Rp ${nextWallet.balance.toLocaleString('id-ID')})${
          mutation.note ? ` · ${mutation.note}` : ''
        }`.slice(0, 400),
        createdAt: nowIso,
      };

      tx.set(walletRef, nextWallet);
      tx.set(doc(db, COLLECTIONS.CASHIER_WALLET_MUTATIONS, mutationId), mutation);
      tx.set(doc(db, COLLECTIONS.AUDIT_LOGS, auditId), auditEntry);

      return { wallet: nextWallet, mutation };
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Saldo tidak mencukupi.')) {
      throw error;
    }
    throwCashierWalletPermissionError(error, OperationType.WRITE, walletPath);
  }
}

// ---------- Bank Info & Wallet Withdraw Requests (walletWithdrawRequests) ----------

function normalizeBankInfo(raw: unknown): BankInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<BankInfo>;
  const bankName = typeof obj.bankName === 'string' ? obj.bankName.trim().slice(0, 60) : '';
  const accountNumber =
    typeof obj.accountNumber === 'string' ? obj.accountNumber.trim().slice(0, 60) : '';
  const accountHolder =
    typeof obj.accountHolder === 'string' ? obj.accountHolder.trim().slice(0, 100) : '';
  if (!bankName && !accountNumber && !accountHolder) return null;
  return { bankName, accountNumber, accountHolder };
}

export async function updateMyBankInfoDoc(
  actor: UserProfile | null | undefined,
  rawBankInfo: BankInfo
): Promise<BankInfo | null> {
  const staff = assertActiveStaff(actor, 'menyimpan rekening pencairan');
  if (!auth.currentUser || auth.currentUser.uid !== staff.uid) {
    throw new Error('Sesi akun tidak cocok. Silakan login ulang.');
  }
  const clean = normalizeBankInfo(rawBankInfo);
  if (clean && (!clean.bankName || !clean.accountNumber)) {
    throw new Error('Nama Bank / E-Wallet dan Nomor Rekening / No. HP wajib diisi.');
  }
  const nowIso = new Date().toISOString();
  const path = `${COLLECTIONS.USERS}/${staff.uid}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.USERS, staff.uid), {
      bankInfo: clean,
      updatedAt: nowIso,
      updatedBy: staff.email || staff.name || staff.uid,
    });
    return clean;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
      throw new Error(
        'Izin simpan rekening (bankInfo) belum aktif di project sekop-f4079. Minta Owner klik "Salin Rules" di Pengaturan → tempel & Publish di Firebase Console.'
      );
    }
    logAndExtract(error, OperationType.UPDATE, path);
    throw error;
  }
}

function normalizeWithdrawRequest(
  docId: string,
  raw: Partial<WalletWithdrawRequest>
): WalletWithdrawRequest {
  const method: WithdrawMethod = raw.method === 'transfer' ? 'transfer' : 'cash';
  const status: WithdrawRequestStatus =
    raw.status === 'approved' || raw.status === 'rejected' ? raw.status : 'pending';
  const amount =
    typeof raw.amount === 'number' && Number.isFinite(raw.amount)
      ? Math.max(0, Math.round(raw.amount))
      : 0;
  return {
    id: docId,
    cashierUid: typeof raw.cashierUid === 'string' ? raw.cashierUid : '',
    cashierName:
      typeof raw.cashierName === 'string' && raw.cashierName.trim()
        ? raw.cashierName.trim()
        : 'Kasir',
    amount,
    method,
    bankInfo: normalizeBankInfo(raw.bankInfo),
    note: typeof raw.note === 'string' ? raw.note : '',
    status,
    requestedAt: typeof raw.requestedAt === 'string' ? raw.requestedAt : '',
    ownerNote: typeof raw.ownerNote === 'string' ? raw.ownerNote : '',
    reviewedAt: typeof raw.reviewedAt === 'string' ? raw.reviewedAt : null,
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy : null,
    reviewedByUid: typeof raw.reviewedByUid === 'string' ? raw.reviewedByUid : null,
  };
}

function throwWithdrawPermissionError(
  error: unknown,
  op: OperationType,
  path: string
): never {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    throw new Error(
      'Izin koleksi pengajuan tarik saldo (walletWithdrawRequests) belum aktif di project sekop-f4079. Minta Owner klik "Salin Rules" di Pengaturan → tempel & Publish di Firebase Console.'
    );
  }
  logAndExtract(error, op, path);
  throw error;
}

export function subscribeMyWithdrawRequests(
  cashierUid: string,
  { onData, onError }: SnapshotCallbacks<WalletWithdrawRequest>
): Unsubscribe {
  const path = COLLECTIONS.WALLET_WITHDRAW_REQUESTS;
  const q = query(
    collection(db, path),
    where('cashierUid', '==', cashierUid),
    limit(100)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs
        .map((d) =>
          normalizeWithdrawRequest(d.id, d.data() as Partial<WalletWithdrawRequest>)
        )
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export function subscribeAllWithdrawRequests({
  onData,
  onError,
}: SnapshotCallbacks<WalletWithdrawRequest>): Unsubscribe {
  const path = COLLECTIONS.WALLET_WITHDRAW_REQUESTS;
  const q = query(
    collection(db, path),
    orderBy('requestedAt', 'desc'),
    limit(300)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list = snap.docs.map((d) =>
        normalizeWithdrawRequest(d.id, d.data() as Partial<WalletWithdrawRequest>)
      );
      onData(list, snap.metadata.fromCache);
    },
    (error) => {
      const msg = logAndExtract(error, OperationType.LIST, path);
      onError(error, msg);
    }
  );
}

export interface CreateWithdrawRequestPayload {
  amount: number;
  method: WithdrawMethod;
  note: string;
}

export async function createWithdrawRequestDoc(
  payload: CreateWithdrawRequestPayload,
  actor: UserProfile | null | undefined
): Promise<WalletWithdrawRequest> {
  const staff = assertActiveStaff(actor, 'mengajukan tarik saldo');
  const cleanAmount = Math.round(Number(payload.amount));
  const method: WithdrawMethod = payload.method === 'transfer' ? 'transfer' : 'cash';
  const cleanNote = payload.note.trim().slice(0, 400);

  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Nominal pengajuan harus lebih dari Rp 0.');
  }

  let bankSnapshot: BankInfo | null = null;
  if (method === 'transfer') {
    const cleanBank = normalizeBankInfo(staff.bankInfo);
    if (!cleanBank || !cleanBank.bankName || !cleanBank.accountNumber) {
      throw new Error(
        'Untuk pencairan via Transfer, silakan lengkapi Nama Bank & Nomor Rekening terlebih dahulu di menu Pengaturan.'
      );
    }
    bankSnapshot = cleanBank;
  }

  // Verify live wallet balance before creating request
  const walletSnap = await getDoc(doc(db, COLLECTIONS.CASHIER_WALLETS, staff.uid));
  const currentBalance = walletSnap.exists()
    ? normalizeCashierWallet(walletSnap.id, walletSnap.data() as Partial<CashierWallet>).balance
    : 0;
  if (cleanAmount > currentBalance) {
    throw new Error(
      `Nominal pengajuan melebihi saldo tersedia (Rp ${currentBalance.toLocaleString('id-ID')}).`
    );
  }

  const nowIso = new Date().toISOString();
  const id = `wwr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docData: WalletWithdrawRequest = {
    id,
    cashierUid: staff.uid,
    cashierName: (staff.name || staff.email || 'Kasir').trim().slice(0, 120),
    amount: cleanAmount,
    method,
    bankInfo: bankSnapshot,
    note: cleanNote,
    status: 'pending',
    requestedAt: nowIso,
    ownerNote: '',
    reviewedAt: null,
    reviewedBy: null,
    reviewedByUid: null,
  };

  const path = `${COLLECTIONS.WALLET_WITHDRAW_REQUESTS}/${id}`;
  try {
    await setDoc(doc(db, COLLECTIONS.WALLET_WITHDRAW_REQUESTS, id), docData);
    return docData;
  } catch (error) {
    throwWithdrawPermissionError(error, OperationType.CREATE, path);
  }
}

export async function approveWithdrawRequestAtomic(
  req: WalletWithdrawRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<{
  request: WalletWithdrawRequest;
  wallet: CashierWallet;
  mutation: CashierWalletMutation;
}> {
  const owner = assertActiveOwner(actor, 'menyetujui pencairan saldo kasir');
  const cleanOwnerNote = ownerNote.trim().slice(0, 400);
  const nowIso = new Date().toISOString();
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const mutationId = `cwm_${stamp}_${rand}`;
  const auditId = `log_${stamp}_${rand}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const path = `${COLLECTIONS.WALLET_WITHDRAW_REQUESTS}/${req.id}`;

  try {
    return await runTransaction(db, async (tx) => {
      const reqRef = doc(db, COLLECTIONS.WALLET_WITHDRAW_REQUESTS, req.id);
      const walletRef = doc(db, COLLECTIONS.CASHIER_WALLETS, req.cashierUid);

      const [reqSnap, walletSnap] = await Promise.all([tx.get(reqRef), tx.get(walletRef)]);
      if (!reqSnap.exists()) {
        throw new Error('Data pengajuan tarik saldo tidak ditemukan.');
      }
      const freshReq = normalizeWithdrawRequest(
        reqSnap.id,
        reqSnap.data() as Partial<WalletWithdrawRequest>
      );
      if (freshReq.status !== 'pending') {
        throw new Error('Pengajuan ini sudah ditinjau sebelumnya.');
      }

      const existingWallet = walletSnap.exists()
        ? normalizeCashierWallet(walletSnap.id, walletSnap.data() as Partial<CashierWallet>)
        : {
            cashierUid: freshReq.cashierUid,
            cashierName: freshReq.cashierName,
            balance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: nowIso,
          };

      if (freshReq.amount > existingWallet.balance) {
        throw new Error(
          `Saldo kasir ${freshReq.cashierName} tidak mencukupi (tersedia: Rp ${existingWallet.balance.toLocaleString('id-ID')}).`
        );
      }

      const nextWallet: CashierWallet = {
        cashierUid: freshReq.cashierUid,
        cashierName: freshReq.cashierName,
        balance: existingWallet.balance - freshReq.amount,
        totalEarned: existingWallet.totalEarned,
        totalWithdrawn: existingWallet.totalWithdrawn + freshReq.amount,
        updatedAt: nowIso,
      };

      const methodSummary =
        freshReq.method === 'transfer' && freshReq.bankInfo
          ? `Transfer ${freshReq.bankInfo.bankName} ${freshReq.bankInfo.accountNumber}${
              freshReq.bankInfo.accountHolder ? ` a.n. ${freshReq.bankInfo.accountHolder}` : ''
            }`
          : 'Tunai (Cash)';

      const mutationNoteParts = [
        `Pencairan ${methodSummary}`,
        freshReq.note ? `Catatan kasir: ${freshReq.note}` : null,
        cleanOwnerNote ? `Owner: ${cleanOwnerNote}` : null,
      ].filter(Boolean);

      const mutation: CashierWalletMutation = {
        id: mutationId,
        cashierUid: freshReq.cashierUid,
        cashierName: freshReq.cashierName,
        type: 'out',
        amount: freshReq.amount,
        note: mutationNoteParts.join(' · ').slice(0, 400),
        createdBy: ownerName,
        createdByUid: owner.uid,
        createdAt: nowIso,
      };

      const updatedReq: WalletWithdrawRequest = {
        ...freshReq,
        status: 'approved',
        ownerNote: cleanOwnerNote,
        reviewedAt: nowIso,
        reviewedBy: ownerName,
        reviewedByUid: owner.uid,
      };

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'wallet_withdraw.approve',
        targetType: COLLECTIONS.WALLET_WITHDRAW_REQUESTS,
        targetId: freshReq.id,
        summary: `Setujui pencairan ${freshReq.cashierName} · Rp ${freshReq.amount.toLocaleString('id-ID')} (${methodSummary}) · Sisa saldo Rp ${nextWallet.balance.toLocaleString('id-ID')}${
          cleanOwnerNote ? ` · ${cleanOwnerNote}` : ''
        }`.slice(0, 400),
        createdAt: nowIso,
      };

      tx.update(reqRef, {
        status: 'approved',
        ownerNote: cleanOwnerNote,
        reviewedAt: nowIso,
        reviewedBy: ownerName,
        reviewedByUid: owner.uid,
      });
      tx.set(walletRef, nextWallet);
      tx.set(doc(db, COLLECTIONS.CASHIER_WALLET_MUTATIONS, mutationId), mutation);
      tx.set(doc(db, COLLECTIONS.AUDIT_LOGS, auditId), auditEntry);

      return { request: updatedReq, wallet: nextWallet, mutation };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Saldo kasir') ||
        error.message.includes('sudah ditinjau') ||
        error.message.includes('tidak ditemukan'))
    ) {
      throw error;
    }
    throwWithdrawPermissionError(error, OperationType.WRITE, path);
  }
}

export async function rejectWithdrawRequestAtomic(
  req: WalletWithdrawRequest,
  ownerNote: string,
  actor: UserProfile | null | undefined
): Promise<WalletWithdrawRequest> {
  const owner = assertActiveOwner(actor, 'menolak pengajuan tarik saldo');
  const cleanOwnerNote = ownerNote.trim().slice(0, 400);
  if (!cleanOwnerNote) {
    throw new Error('Mohon tuliskan alasan penolakan pengajuan.');
  }
  const nowIso = new Date().toISOString();
  const auditId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const path = `${COLLECTIONS.WALLET_WITHDRAW_REQUESTS}/${req.id}`;

  try {
    return await runTransaction(db, async (tx) => {
      const reqRef = doc(db, COLLECTIONS.WALLET_WITHDRAW_REQUESTS, req.id);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error('Data pengajuan tarik saldo tidak ditemukan.');
      }
      const freshReq = normalizeWithdrawRequest(
        reqSnap.id,
        reqSnap.data() as Partial<WalletWithdrawRequest>
      );
      if (freshReq.status !== 'pending') {
        throw new Error('Pengajuan ini sudah ditinjau sebelumnya.');
      }

      const updatedReq: WalletWithdrawRequest = {
        ...freshReq,
        status: 'rejected',
        ownerNote: cleanOwnerNote,
        reviewedAt: nowIso,
        reviewedBy: ownerName,
        reviewedByUid: owner.uid,
      };

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'wallet_withdraw.reject',
        targetType: COLLECTIONS.WALLET_WITHDRAW_REQUESTS,
        targetId: freshReq.id,
        summary: `Tolak tarik saldo ${freshReq.cashierName} · Rp ${freshReq.amount.toLocaleString('id-ID')} · Alasan: ${cleanOwnerNote}`.slice(
          0,
          400
        ),
        createdAt: nowIso,
      };

      tx.update(reqRef, {
        status: 'rejected',
        ownerNote: cleanOwnerNote,
        reviewedAt: nowIso,
        reviewedBy: ownerName,
        reviewedByUid: owner.uid,
      });
      tx.set(doc(db, COLLECTIONS.AUDIT_LOGS, auditId), auditEntry);

      return updatedReq;
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('sudah ditinjau') ||
        error.message.includes('tidak ditemukan') ||
        error.message.includes('alasan penolakan'))
    ) {
      throw error;
    }
    throwWithdrawPermissionError(error, OperationType.WRITE, path);
  }
}

export interface WalletToCashierTransferPayload {
  fromWalletId: string;
  cashierUid: string;
  cashierName: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note: string;
  proofUrl?: string | null;
}

export interface WalletToCashierTransferResult {
  transferGroupId: string;
  outMutation: WalletTransaction;
  cashierWallet: CashierWallet;
  cashierMutation: CashierWalletMutation;
  fromWalletName: string;
  cashierName: string;
}

/**
 * Atomically transfers funds from a Business Wallet to a Cashier Wallet:
 * 1) Verifies source business wallet exists.
 * 2) Writes `transfer_out` mutation in `walletMutations` (reducing source wallet balance).
 * 3) Increments `cashierWallets/{cashierUid}` (`balance` & `totalEarned`).
 * 4) Writes `in` mutation in `cashierWalletMutations`.
 * 5) Appends an `auditLogs` entry.
 */
export async function createWalletToCashierTransferAtomic(
  payload: WalletToCashierTransferPayload,
  actor: UserProfile | null | undefined
): Promise<WalletToCashierTransferResult> {
  const owner = assertActiveOwner(actor, 'melakukan transfer ke akun kasir');
  const fromWalletId = payload.fromWalletId.trim();
  const cashierUid = payload.cashierUid.trim();
  const fallbackCashierName = payload.cashierName.trim().slice(0, 120) || 'Kasir';
  const cleanAmount = Math.round(Number(payload.amount));

  if (!fromWalletId) {
    throw new Error('Pilih dompet bisnis asal.');
  }
  if (!cashierUid) {
    throw new Error('Pilih akun kasir tujuan.');
  }
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
    throw new Error('Nominal transfer harus lebih dari Rp 0.');
  }
  if (!payload.date || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)) {
    throw new Error('Tanggal transfer wajib valid (YYYY-MM-DD).');
  }

  const cleanProofUrl =
    payload.proofUrl &&
    typeof payload.proofUrl === 'string' &&
    payload.proofUrl.startsWith('data:image/')
      ? payload.proofUrl
      : null;

  const cleanNote = payload.note.trim().slice(0, 300);
  const nowIso = new Date().toISOString();
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const transferGroupId = `wtrfc_${stamp}_${rand}`;
  const outId = `wtrx_${stamp}_out_${rand}`;
  const cashierMutationId = `cwm_${stamp}_${rand}`;
  const auditId = `log_${stamp}_${rand}`;
  const ownerName = (owner.name || owner.email || 'Owner').trim().slice(0, 120);
  const path = `${COLLECTIONS.WALLET_MUTATIONS}/${outId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const fromRef = doc(db, COLLECTIONS.WALLETS, fromWalletId);
      const cashierUserRef = doc(db, COLLECTIONS.USERS, cashierUid);
      const cashierWalletRef = doc(db, COLLECTIONS.CASHIER_WALLETS, cashierUid);

      const [fromSnap, cashierUserSnap, cashierWalletSnap] = await Promise.all([
        tx.get(fromRef),
        tx.get(cashierUserRef),
        tx.get(cashierWalletRef),
      ]);

      if (!fromSnap.exists()) {
        throw new Error('Dompet bisnis asal tidak ditemukan di Firestore.');
      }

      const fromWalletName = String(fromSnap.data().name ?? 'Dompet Bisnis')
        .trim()
        .slice(0, 120);

      const resolvedCashierName = cashierUserSnap.exists()
        ? String(cashierUserSnap.data().name ?? fallbackCashierName)
            .trim()
            .slice(0, 120) || fallbackCashierName
        : fallbackCashierName;

      if (cashierUserSnap.exists()) {
        const userData = cashierUserSnap.data();
        if (userData.role !== 'kasir' || userData.isActive === false) {
          throw new Error('Akun tujuan bukan kasir aktif.');
        }
      }

      const existingWallet = cashierWalletSnap.exists()
        ? normalizeCashierWallet(
            cashierWalletSnap.id,
            cashierWalletSnap.data() as Partial<CashierWallet>
          )
        : {
            cashierUid,
            cashierName: resolvedCashierName,
            balance: 0,
            totalEarned: 0,
            totalWithdrawn: 0,
            updatedAt: nowIso,
          };

      const nextCashierWallet: CashierWallet = {
        cashierUid,
        cashierName: resolvedCashierName,
        balance: existingWallet.balance + cleanAmount,
        totalEarned: existingWallet.totalEarned + cleanAmount,
        totalWithdrawn: existingWallet.totalWithdrawn,
        updatedAt: nowIso,
      };

      const outMutation: WalletTransaction = {
        id: outId,
        walletId: fromWalletId,
        type: 'transfer_out',
        amount: cleanAmount,
        expenseCategory: 'Transfer ke Kasir',
        incomeSource: '',
        date: payload.date,
        note: cleanNote || `Transfer ke Akun Kasir: ${resolvedCashierName}`,
        ...(cleanProofUrl ? { proofUrl: cleanProofUrl } : {}),
        transferGroupId,
        counterpartWalletId: `cashier:${cashierUid}`,
        counterpartWalletName: `Kasir ${resolvedCashierName}`,
        createdAt: nowIso,
        createdByUid: owner.uid,
        createdByName: ownerName,
      };

      const cashierNote = (
        cleanNote
          ? `Transfer dari ${fromWalletName} · ${cleanNote}`
          : `Transfer dari Dompet Bisnis: ${fromWalletName}`
      ).slice(0, 400);

      const cashierMutation: CashierWalletMutation = {
        id: cashierMutationId,
        cashierUid,
        cashierName: resolvedCashierName,
        type: 'in',
        amount: cleanAmount,
        note: cashierNote,
        createdBy: ownerName,
        createdByUid: owner.uid,
        createdAt: nowIso,
      };

      const auditEntry: AuditLogEntry = {
        id: auditId,
        actorUid: owner.uid,
        actorName: ownerName,
        actorRole: 'owner',
        action: 'wallet_transfer.create',
        targetType: COLLECTIONS.WALLET_MUTATIONS,
        targetId: transferGroupId,
        summary: `Transfer dari ${fromWalletName} ke Akun Kasir ${resolvedCashierName} · Rp ${cleanAmount.toLocaleString('id-ID')}${
          cleanNote ? ` (${cleanNote})` : ''
        }`.slice(0, 400),
        createdAt: nowIso,
      };

      tx.set(doc(db, COLLECTIONS.WALLET_MUTATIONS, outId), outMutation);
      tx.set(cashierWalletRef, nextCashierWallet);
      tx.set(doc(db, COLLECTIONS.CASHIER_WALLET_MUTATIONS, cashierMutationId), cashierMutation);
      tx.set(doc(db, COLLECTIONS.AUDIT_LOGS, auditId), auditEntry);

      return {
        transferGroupId,
        outMutation,
        cashierWallet: nextCashierWallet,
        cashierMutation,
        fromWalletName,
        cashierName: resolvedCashierName,
      };
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('tidak ditemukan') ||
        error.message.includes('bukan kasir aktif'))
    ) {
      throw error;
    }
    logAndExtract(error, OperationType.WRITE, path);
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'permission-denied') {
      throw new Error(
        'Izin transfer ke dompet kasir ditolak oleh Firestore Rules. Pastikan aturan Firestore terbaru sudah di-Publish di Firebase Console (sekop-f4079).'
      );
    }
    throw error;
  }
}






