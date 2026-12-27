import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';

/**
 * Firebase configuration for Sekop Purwakarta POS.
 * Reads Vite environment variables first and falls back to the provided
 * project credentials when env vars are not configured.
 */
const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyBaRg6QlD00ltiLRTfwYDXSuyf0idiZL7Y',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'sekop-f4079.firebaseapp.com',
  databaseURL:
    import.meta.env.VITE_FIREBASE_DATABASE_URL ||
    'https://sekop-f4079-default-rtdb.firebaseio.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || 'sekop-f4079',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'sekop-f4079.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '565282430223',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:565282430223:web:6a2d848cbf85c1c31cf27a',
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  // Enable IndexedDB persistent offline cache with multi-tab coordination
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  // Fallback when IndexedDB is unavailable or already initialized (e.g. strict private mode / HMR)
  firestoreInstance = getFirestore(app);
}

export const db: Firestore = firestoreInstance;
export const auth = getAuth(app);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirebaseErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
    return 'Email atau password tidak sesuai. Silakan periksa kembali.';
  }
  if (code === 'auth/user-not-found') {
    return 'Akun email belum terdaftar di Firebase Authentication.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format alamat email tidak valid.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan gagal. Tunggu sebentar lalu coba lagi.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Tidak dapat terhubung ke jaringan. Periksa koneksi internet Anda.';
  }
  if (
    code === 'permission-denied' ||
    raw.includes('Missing or insufficient permissions')
  ) {
    return 'Izin akses Firestore ditolak. Pastikan dokumen users/{uid} dan Firestore Rules sudah sesuai.';
  }
  if (code === 'unavailable' || raw.includes('the client is offline')) {
    return 'Koneksi ke Firestore sedang offline. Menampilkan data cache perangkat.';
  }
  return raw;
}

/**
 * Checks live connectivity to Cloud Firestore on startup.
 * Returns true if reachable, false if offline/unreachable (never throws).
 */
export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'settings', 'app'));
    return true;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    // A permission-denied response still means the server IS reachable.
    if (code === 'permission-denied') return true;
    const msg = error instanceof Error ? error.message : String(error);
    if (code === 'unavailable' || msg.includes('the client is offline')) {
      return false;
    }
    return navigator.onLine;
  }
}
