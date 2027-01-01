import { useEffect, useState, useCallback, useRef } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  LayoutDashboard,
  Store,
  ClipboardList,
  UtensilsCrossed,
  Wallet,
  Package,
  BarChart3,
  Users,
  Settings,
  LogOut,
  AlertCircle,
  Wifi,
  WifiOff,
  Loader2,
  Copy,
  Check,
  KeyRound,
  ChevronDown,
  X,
  ClipboardCheck,
  History,
  CupSoda,
} from 'lucide-react';
import {
  AnnouncementItem,
  AnnouncementType,
  AppTab,
  ApprovalRequest,
  ApprovalRequestTransactionState,
  AttendanceSettings,
  AttendanceSubmission,
  AuditLogEntry,
  BankInfo,
  CartItem,
  CashierWallet,
  CashierWalletMutation,
  CategoryItem,
  ConnectionStatus,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
  IncentiveSettings,
  KasirNote,
  MenuItem,
  OwnerNote,
  SecuritySettings,
  StockItem,
  StockOpnameLog,
  StockOpnameSession,
  StockOpnameSubmission,
  ThermalPaperSize,
  Transaction,
  UserProfile,
  WalletItem,
  WalletNote,
  WalletTransaction,
  WalletWithdrawRequest,
} from './types';
import {
  loadAttendanceSettings,
  loadCategories,
  loadEmployeeAttendance,
  loadEmployees,
  loadEmployeeWages,
  loadExpenseCategories,
  loadMenu,
  loadPaperSize,
  loadQrisImage,
  loadSecuritySettings,
  loadTransactions,
  loadWallets,
  loadWalletTransactions,
  saveAttendanceSettings,
  saveCategories,
  saveEmployeeAttendance,
  saveEmployees,
  saveEmployeeWages,
  saveExpenseCategories,
  saveMenu,
  savePaperSize,
  saveQrisImage,
  saveSecuritySettings,
  saveTransactions,
  saveWallets,
  saveWalletTransactions,
  sortCategories,
} from './utils/storage';
import {
  auth,
  formatFirebaseErrorMessage,
  testFirestoreConnection,
} from './lib/firebase';
import {
  approveAttendanceSubmissionBatch,
  approveTransactionDeleteRequestAtomic,
  approveTransactionEditRequestAtomic,
  CashierRegistrationPayload,
  changeOwnPassword,
  createAttendanceSubmissionDoc,
  createKasirNoteDoc,
  createOwnerNoteDoc,
  createTransactionDeleteRequestDoc,
  createTransactionDoc,
  createTransactionEditRequestDoc,
  createWalletMutationDoc,
  createWalletNoteDoc,
  createWalletTransferAtomic,
  deleteAttendanceDoc,
  deleteAttendanceSubmissionDoc,
  deleteCategoryWithMenuMigration,
  deleteEmployeeWithAttendance,
  deleteKasirNoteDoc,
  deleteMenuDoc,
  deleteOwnerNoteDoc,
  deleteTransactionDoc,
  deleteWalletMutationDoc,
  deleteWalletNoteDoc,
  deleteWalletTransferPairDoc,
  deleteWalletWithMutations,
  fetchUserProfile,
  KasirNotePayload,
  logAuditEvent,
  OwnerNotePayload,
  registerCashierProfileAndEmployeeBatch,
  rejectAttendanceSubmissionDoc,
  rejectTransactionDeleteRequestAtomic,
  rejectTransactionEditRequestAtomic,
  renameCategoryWithMenuSync,
  renameEmployeeWithAttendanceSync,
  reorderCategoriesBatch,
  resetCashierPasswordOrFallback,
  ResetPasswordResult,
  resubmitAttendanceSubmissionDoc,
  saveAttendanceSettingsDoc,
  saveSecuritySettingsDoc,
  saveSettingsDoc,
  seedSekopCatalogToFirestore,
  SelfProfileUpdatePayload,
  subscribeAppSettings,
  subscribeApprovalRequests,
  subscribeAttendanceSettings,
  subscribeAttendanceSubmissions,
  subscribeAuditLogs,
  subscribeCashierUsers,
  subscribeCategories,
  subscribeEmployeeAttendance,
  subscribeEmployees,
  subscribeKasirNotes,
  subscribeMenus,
  subscribeMyEmployeeAttendance,
  subscribeMyEmployeeDoc,
  subscribeMyKasirNotes,
  subscribeOwnerNotes,
  subscribeSecuritySettings,
  subscribeIncentiveSettings,
  createDefaultIncentiveSettings,
  saveIncentiveSettingsDoc,
  subscribeTransactions,
  subscribeUserProfile,
  subscribeWalletMutations,
  subscribeWalletNotes,
  subscribeWallets,
  updateCashierProfileAndWageBatch,
  updateKasirNoteDoc,
  updateMenuAvailabilityDoc,
  updateMyProfileDoc,
  updateOwnerNoteDoc,
  updateTransactionDoc,
  updateWalletMutationDoc,
  updateWalletNoteDoc,
  upsertAttendanceDoc,
  upsertCategoryDoc,
  upsertMenuDoc,
  upsertWalletDoc,
  verifyOwnerPasswordForUnlock,
  WalletNotePayload,
  WalletTransferPayload,
  StockItemPayload,
  StockOpnameSessionPayload,
  StockOpnameStagePayload,
  subscribeStockItems,
  subscribeStockOpnameLogs,
  subscribeStockOpnameSubmissions,
  subscribeMyStockOpnameSubmissions,
  subscribeStockOpnameSessions,
  subscribeMyStockOpnameSessions,
  createStockItemDoc,
  updateStockItemDoc,
  deleteStockItemDoc,
  submitStockOpnameAtomic,
  createStockOpnameSubmissionDoc,
  approveStockOpnameSubmissionAtomic,
  rejectStockOpnameSubmissionDoc,
  deleteStockOpnameSubmissionDoc,
  deleteStockOpnameLogDoc,
  openStockOpnameSessionDoc,
  submitOpeningOpnameSessionDoc,
  submitClosingOpnameSessionDoc,
  grantBypassOpeningOpnameSessionDoc,
  approveStockOpnameSessionAtomic,
  rejectStockOpnameSessionDoc,
  deleteStockOpnameSessionDoc,
  updateCashierStockOpnamePermissionDoc,
  subscribeAnnouncements,
  createAnnouncementDoc,
  updateAnnouncementDoc,
  deleteAnnouncementDoc,
  publishPublicMenuAnnouncement,
  updateLastSeenAnnouncementAtDoc,
  CashierWalletMutationPayload,
  subscribeMyCashierWallet,
  subscribeMyCashierWalletMutations,
  subscribeAllCashierWallets,
  subscribeAllCashierWalletMutations,
  recordCashierWalletMutationAtomic,
  updateMyBankInfoDoc,
  CreateWithdrawRequestPayload,
  subscribeMyWithdrawRequests,
  subscribeAllWithdrawRequests,
  createWithdrawRequestDoc,
  approveWithdrawRequestAtomic,
  rejectWithdrawRequestAtomic,
  WalletToCashierTransferPayload,
  createWalletToCashierTransferAtomic,
} from './lib/firestoreService';
import {
  DEFAULT_EMPLOYEE_WAGES,
  DEFAULT_EXPENSE_CATEGORIES,
} from './data/seed';
import { generateId, generateReceiptNo } from './utils/format';
import { SekopLogo } from './components/SekopLogo';
import { IntroGate } from './components/IntroGate';
import { OwnerDashboardView } from './components/OwnerDashboardView';
import { OwnerAccessDenied } from './components/OwnerAccessDenied';
import { PosView } from './components/PosView';
import { OrdersView } from './components/OrdersView';
import { MenuManagerView } from './components/MenuManagerView';
import { WalletView } from './components/WalletView';
import { CashierWalletView } from './components/CashierWalletView';
import { StockOpnameView, type StockSubTab } from './components/StockOpnameView';
import { ReportView } from './components/ReportView';
import { EmployeeView } from './components/EmployeeView';
import { IncentiveCupView } from './components/IncentiveCupView';
import { SettingsView } from './components/SettingsView';
import { KasirSettingsView } from './components/KasirSettingsView';
import { OwnerLockScreen } from './components/OwnerLockScreen';
import { ReceiptModal } from './components/ReceiptModal';
import { QrisSettingsModal } from './components/QrisSettingsModal';
import { ProfilePhotoLightbox } from './components/ProfilePhotoLightbox';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CelebrationBurst } from './components/CelebrationBurst';
import { LogoutConfirmModal } from './components/LogoutConfirmModal';
import { AnnouncementsPopover } from './components/AnnouncementsPopover';
import { useOwnerIdleLock } from './hooks/useOwnerIdleLock';
import firestoreRulesText from '../firestore.rules?raw';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('kasir');
  const hasRedirectedUidRef = useRef<string | null>(null);
  const pendingLoginAuditRef = useRef(false);

  // Firebase Auth & users/{uid} profile state
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileMissing, setProfileMissing] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Connection status indicator (online / offline / connecting / error)
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    typeof navigator !== 'undefined' && navigator.onLine ? 'connecting' : 'offline'
  );
  const [syncErrors, setSyncErrors] = useState<
    Record<string, { message: string; isPermissionDenied: boolean }>
  >({});
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedRules, setCopiedRules] = useState(false);

  // Live Firestore-backed state initialized from local cache for seamless offline fallback
  const [menuItems, setMenuItems] = useState<MenuItem[]>(() => loadMenu());
  const [categories, setCategories] = useState<CategoryItem[]>(() => loadCategories());
  const [transactions, setTransactions] = useState<Transaction[]>(() => loadTransactions());
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>([]);
  const [walletNotes, setWalletNotes] = useState<WalletNote[]>([]);
  const [myCashierWallet, setMyCashierWallet] = useState<CashierWallet | null>(null);
  const [myCashierWalletMutations, setMyCashierWalletMutations] = useState<
    CashierWalletMutation[]
  >([]);
  const [allCashierWallets, setAllCashierWallets] = useState<CashierWallet[]>([]);
  const [allCashierWalletMutations, setAllCashierWalletMutations] = useState<
    CashierWalletMutation[]
  >([]);
  const [myWithdrawRequests, setMyWithdrawRequests] = useState<WalletWithdrawRequest[]>([]);
  const [allWithdrawRequests, setAllWithdrawRequests] = useState<WalletWithdrawRequest[]>([]);
  const [ownerNotes, setOwnerNotes] = useState<OwnerNote[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [stockOpnameLogs, setStockOpnameLogs] = useState<StockOpnameLog[]>([]);
  const [stockOpnameSubmissions, setStockOpnameSubmissions] = useState<StockOpnameSubmission[]>([]);
  const [stockOpnameSessions, setStockOpnameSessions] = useState<StockOpnameSession[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<string[]>(() =>
    loadExpenseCategories()
  );
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [cashierUsers, setCashierUsers] = useState<UserProfile[]>([]);
  const [employeeAttendance, setEmployeeAttendance] = useState<EmployeeAttendance[]>([]);
  const [myAttendanceRecords, setMyAttendanceRecords] = useState<EmployeeAttendance[]>([]);
  const [employeeWages, setEmployeeWages] = useState<EmployeeWageSettings>(() =>
    loadEmployeeWages()
  );
  const [attendanceSettings, setAttendanceSettings] = useState<AttendanceSettings>(() =>
    loadAttendanceSettings()
  );
  const [securitySettings, setSecuritySettings] = useState<SecuritySettings>(() =>
    loadSecuritySettings()
  );
  const [incentiveSettings, setIncentiveSettings] = useState<IncentiveSettings>(() =>
    createDefaultIncentiveSettings()
  );
  const [isOwnerLocked, setIsOwnerLocked] = useState(false);
  const [attendanceSubmissions, setAttendanceSubmissions] = useState<AttendanceSubmission[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<ApprovalRequest[]>([]);
  const [myEmployeeDoc, setMyEmployeeDoc] = useState<EmployeeItem | null>(null);
  const [kasirNotes, setKasirNotes] = useState<KasirNote[]>([]);
  const [myKasirNotes, setMyKasirNotes] = useState<KasirNote[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [lastSeenAnnouncementAt, setLastSeenAnnouncementAt] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [qrisImage, setQrisImage] = useState<string | null>(() => loadQrisImage());
  const [paperSize, setPaperSize] = useState<ThermalPaperSize>(() => loadPaperSize());

  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [openOwnerNavGroup, setOpenOwnerNavGroup] = useState<string | null>(null);
  const [openMobileOwnerNavGroup, setOpenMobileOwnerNavGroup] = useState<string | null>(null);
  const [stockNavRequest, setStockNavRequest] = useState<{
    tab: 'opname' | 'history';
    nonce: number;
  } | null>(null);
  const [activeStockSubTab, setActiveStockSubTab] = useState<StockSubTab>('opname');
  const ownerNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openOwnerNavGroup && !openMobileOwnerNavGroup) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        openOwnerNavGroup &&
        ownerNavRef.current &&
        e.target instanceof Node &&
        !ownerNavRef.current.contains(e.target)
      ) {
        setOpenOwnerNavGroup(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenOwnerNavGroup(null);
        setOpenMobileOwnerNavGroup(null);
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
  }, [openOwnerNavGroup, openMobileOwnerNavGroup]);

  const [activeReceipt, setActiveReceipt] = useState<{
    transaction: Transaction;
    mode: 'checkout' | 'reprint';
  } | null>(null);

  const [qrisModalOpen, setQrisModalOpen] = useState(false);
  const [headerAvatarLightboxOpen, setHeaderAvatarLightboxOpen] = useState(false);
  const [headerAvatarBroken, setHeaderAvatarBroken] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrationId, setCelebrationId] = useState(0);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const triggerCelebration = useCallback(() => {
    setCelebrationId((prev) => prev + 1);
  }, []);

  useEffect(() => {
    setHeaderAvatarBroken(false);
    if (!userProfile?.photoUrl) {
      setHeaderAvatarLightboxOpen(false);
    }
  }, [userProfile?.photoUrl]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3000);
  }, []);

  const isOwnerRole = Boolean(userProfile && userProfile.isActive && userProfile.role === 'owner');
  const isStaffActive = Boolean(
    userProfile &&
      userProfile.isActive &&
      (userProfile.role === 'owner' || userProfile.role === 'kasir')
  );

  // Trigger Owner-only idle lock (NEVER signs out so Firebase Auth stays active for re-auth)
  const handleOwnerIdleLock = useCallback(() => {
    if (!userProfile || !userProfile.isActive || userProfile.role !== 'owner') return;
    setIsOwnerLocked(true);
    void logAuditEvent(userProfile, {
      action: 'owner.lock',
      targetType: 'auth',
      targetId: userProfile.uid,
      summary: `Layar Owner "${userProfile.name}" terkunci otomatis (${securitySettings.autoLockMinutes} menit idle)`,
    });
  }, [userProfile, securitySettings.autoLockMinutes]);

  const { resetIdleTimer } = useOwnerIdleLock({
    enabled: Boolean(
      firebaseUser && isOwnerRole && securitySettings.autoLockEnabled && !isOwnerLocked
    ),
    timeoutMinutes: securitySettings.autoLockMinutes,
    onIdle: handleOwnerIdleLock,
  });

  // Browser online/offline event listener + authenticated Firestore reachability test
  useEffect(() => {
    let mounted = true;
    const checkOnline = async () => {
      if (!navigator.onLine) {
        if (mounted) setConnectionStatus('offline');
        return;
      }
      if (!isStaffActive) {
        if (mounted) setConnectionStatus('online');
        return;
      }
      const reachable = await testFirestoreConnection();
      if (mounted) {
        setConnectionStatus(reachable ? 'online' : 'offline');
      }
    };

    void checkOnline();

    const handleOnline = () => {
      setConnectionStatus('connecting');
      void checkOnline();
    };
    const handleOffline = () => {
      setConnectionStatus('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      mounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isStaffActive]);

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthLoading(false);
      if (!user) {
        hasRedirectedUidRef.current = null;
        pendingLoginAuditRef.current = false;
        setUserProfile(null);
        setProfileMissing(false);
        setProfileError(null);
        setWallets([]);
        setWalletTransactions([]);
        setWalletNotes([]);
        setMyCashierWallet(null);
        setMyCashierWalletMutations([]);
        setAllCashierWallets([]);
        setAllCashierWalletMutations([]);
        setMyWithdrawRequests([]);
        setAllWithdrawRequests([]);
        setOwnerNotes([]);
        setStockItems([]);
        setStockOpnameLogs([]);
        setStockOpnameSubmissions([]);
        setEmployees([]);
        setEmployeeAttendance([]);
        setCashierUsers([]);
        setKasirNotes([]);
        setMyKasirNotes([]);
        setAnnouncements([]);
        setLastSeenAnnouncementAt(null);
        setAuditLogs([]);
        setIsOwnerLocked(false);
        setActiveTab('kasir');
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to users/{uid} profile in Firestore when signed in
  const uid = firebaseUser?.uid ?? null;
  useEffect(() => {
    if (!uid) return;
    setProfileError(null);

    const unsubscribe = subscribeUserProfile(
      uid,
      (result, fromCache) => {
        if (!result.exists || !result.profile) {
          hasRedirectedUidRef.current = null;
          setUserProfile(null);
          setProfileMissing(true);
          setProfileError(null);
          setActiveTab('kasir');
        } else {
          setUserProfile(result.profile);
          setProfileMissing(false);
          setProfileError(null);
          if (!result.profile.isActive) {
            hasRedirectedUidRef.current = null;
            pendingLoginAuditRef.current = false;
            setActiveTab('kasir');
          } else {
            if (pendingLoginAuditRef.current) {
              pendingLoginAuditRef.current = false;
              void logAuditEvent(result.profile, {
                action: 'auth.login',
                targetType: 'auth',
                targetId: result.profile.uid,
                summary: `${result.profile.name} (${result.profile.role}) berhasil login ke Sekop POS`,
              });
            }
            if (result.profile.role === 'owner') {
              if (hasRedirectedUidRef.current !== result.profile.uid) {
                hasRedirectedUidRef.current = result.profile.uid;
                setActiveTab('dashboard');
              }
            } else {
              hasRedirectedUidRef.current = result.profile.uid;
              setActiveTab((curr) =>
                curr === 'kasir' ||
                curr === 'pesanan' ||
                curr === 'dompet' ||
                curr === 'stok' ||
                curr === 'karyawan' ||
                curr === 'pengaturan'
                  ? curr
                  : 'kasir'
              );
            }
          }
        }
        if (!fromCache && navigator.onLine) {
          setConnectionStatus('online');
        }
      },
      (error) => {
        setUserProfile(null);
        setProfileMissing(false);
        setProfileError(formatFirebaseErrorMessage(error));
        setConnectionStatus(navigator.onLine ? 'error' : 'offline');
      }
    );

    return unsubscribe;
  }, [uid]);

  // Real-time Firestore listeners for shared staff collections (only when active profile exists)
  useEffect(() => {
    if (!uid || !isStaffActive) {
      setSyncErrors({});
      return;
    }

    const isPermissionError = (error: unknown): boolean => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      const msg = error instanceof Error ? error.message : String(error);
      return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
    };

    const recordSyncError = (source: string, error: unknown) => {
      const msg = formatFirebaseErrorMessage(error);
      const denied = isPermissionError(error);
      setSyncErrors((prev) => ({
        ...prev,
        [source]: { message: msg, isPermissionDenied: denied },
      }));
      if (!navigator.onLine) {
        setConnectionStatus('offline');
      }
    };

    const clearSyncError = (source: string, fromCache: boolean) => {
      if (!fromCache) {
        setSyncErrors((prev) => {
          if (!(source in prev)) return prev;
          const next = { ...prev };
          delete next[source];
          return next;
        });
      }
      if (!navigator.onLine) {
        setConnectionStatus('offline');
      } else if (!fromCache) {
        setConnectionStatus('online');
      }
    };

    const unsubCategories = subscribeCategories({
      onData: (items, fromCache) => {
        setCategories(items);
        saveCategories(items);
        clearSyncError('categories', fromCache);
      },
      onError: (error) => recordSyncError('categories', error),
    });

    const unsubMenus = subscribeMenus({
      onData: (items, fromCache) => {
        setMenuItems(items);
        saveMenu(items);
        clearSyncError('menus', fromCache);
      },
      onError: (error) => recordSyncError('menus', error),
    });

    const unsubTransactions = subscribeTransactions({
      onData: (items, fromCache) => {
        setTransactions(items);
        saveTransactions(items);
        clearSyncError('transactions', fromCache);
      },
      onError: (error) => recordSyncError('transactions', error),
    });

    const unsubSettings = subscribeAppSettings(
      (settings, fromCache) => {
        if (settings) {
          if (settings.paperSize === '58mm' || settings.paperSize === '80mm') {
            setPaperSize(settings.paperSize);
            savePaperSize(settings.paperSize);
          }
          if (settings.qrisImage !== undefined) {
            const cleanQr =
              typeof settings.qrisImage === 'string' && settings.qrisImage.startsWith('data:image/')
                ? settings.qrisImage
                : null;
            setQrisImage(cleanQr);
            saveQrisImage(cleanQr);
          }
          if (
            Array.isArray(settings.expenseCategories) &&
            settings.expenseCategories.length > 0
          ) {
            setExpenseCategories(settings.expenseCategories);
            saveExpenseCategories(settings.expenseCategories);
          }
          if (settings.employeeWages) {
            const w: EmployeeWageSettings = {
              dailyWage:
                typeof settings.employeeWages.dailyWage === 'number' &&
                settings.employeeWages.dailyWage >= 0
                  ? settings.employeeWages.dailyWage
                  : DEFAULT_EMPLOYEE_WAGES.dailyWage,
              mealAllowance:
                typeof settings.employeeWages.mealAllowance === 'number' &&
                settings.employeeWages.mealAllowance >= 0
                  ? settings.employeeWages.mealAllowance
                  : DEFAULT_EMPLOYEE_WAGES.mealAllowance,
              defaultIncentive:
                typeof settings.employeeWages.defaultIncentive === 'number' &&
                settings.employeeWages.defaultIncentive >= 0
                  ? settings.employeeWages.defaultIncentive
                  : DEFAULT_EMPLOYEE_WAGES.defaultIncentive,
            };
            setEmployeeWages(w);
            saveEmployeeWages(w);
          }
        }
        clearSyncError('settings/app', fromCache);
      },
      (error) => recordSyncError('settings/app', error)
    );

    const unsubAttendanceSettings = subscribeAttendanceSettings(
      (settings, fromCache) => {
        if (settings) {
          setAttendanceSettings(settings);
          saveAttendanceSettings(settings);
        }
        clearSyncError('settings/attendance', fromCache);
      },
      (error) => recordSyncError('settings/attendance', error)
    );

    const unsubSubmissions = userProfile
      ? subscribeAttendanceSubmissions(userProfile, {
          onData: (items, fromCache) => {
            setAttendanceSubmissions(items);
            clearSyncError('attendanceSubmissions', fromCache);
          },
          onError: (error) => recordSyncError('attendanceSubmissions', error),
        })
      : () => {};

    const unsubApprovalRequests = userProfile
      ? subscribeApprovalRequests(userProfile, {
          onData: (items, fromCache) => {
            setApprovalRequests(items);
            clearSyncError('approvalRequests', fromCache);
          },
          onError: (error) => recordSyncError('approvalRequests', error),
        })
      : () => {};

    const unsubMyEmployee =
      userProfile && userProfile.role !== 'owner'
        ? subscribeMyEmployeeDoc(
            userProfile.uid,
            (emp, fromCache) => {
              setMyEmployeeDoc(emp);
              clearSyncError('employees', fromCache);
            },
            (error) => recordSyncError('employees', error)
          )
        : () => {};

    const unsubMyAttendance =
      userProfile && userProfile.role !== 'owner'
        ? subscribeMyEmployeeAttendance(userProfile.uid, {
            onData: (items, fromCache) => {
              setMyAttendanceRecords(items);
              clearSyncError('employeeAttendance', fromCache);
            },
            onError: (error) => recordSyncError('employeeAttendance', error),
          })
        : () => {};

    const unsubMyKasirNotes =
      userProfile && userProfile.role !== 'owner'
        ? subscribeMyKasirNotes(userProfile.uid, {
            onData: (items, fromCache) => {
              setMyKasirNotes(items);
              clearSyncError('kasirNotes', fromCache);
            },
            onError: (error) => recordSyncError('kasirNotes', error),
          })
        : () => {};

    // Read-only personal wallet strictly scoped to logged-in Kasir UID
    const unsubMyCashierWallet =
      userProfile && userProfile.role === 'kasir'
        ? subscribeMyCashierWallet(
            userProfile.uid,
            (walletDoc, fromCache) => {
              setMyCashierWallet(walletDoc);
              clearSyncError('cashierWallets', fromCache);
            },
            (error) => recordSyncError('cashierWallets', error)
          )
        : () => {};

    const unsubMyCashierWalletMutations =
      userProfile && userProfile.role === 'kasir'
        ? subscribeMyCashierWalletMutations(userProfile.uid, {
            onData: (items, fromCache) => {
              setMyCashierWalletMutations(items);
              clearSyncError('cashierWalletMutations', fromCache);
            },
            onError: (error) => recordSyncError('cashierWalletMutations', error),
          })
        : () => {};

    const unsubMyWithdrawRequests =
      userProfile && userProfile.role === 'kasir'
        ? subscribeMyWithdrawRequests(userProfile.uid, {
            onData: (items, fromCache) => {
              setMyWithdrawRequests(items);
              clearSyncError('walletWithdrawRequests', fromCache);
            },
            onError: (error) => recordSyncError('walletWithdrawRequests', error),
          })
        : () => {};

    // Read-only stock items & own opname submissions strictly scoped for Kasir
    const unsubKasirStockItems =
      userProfile && userProfile.role === 'kasir'
        ? subscribeStockItems({
            onData: (items, fromCache) => {
              setStockItems(items);
              clearSyncError('stockItems', fromCache);
            },
            onError: (error, rawMsg) => {
              const code =
                typeof error === 'object' && error !== null && 'code' in error
                  ? String((error as { code?: unknown }).code || '')
                  : '';
              const detail = `[${code || 'unknown'}] ${rawMsg || (error instanceof Error ? error.message : String(error))}`;
              setSyncErrors((prev) => ({
                ...prev,
                stockItems: {
                  message: `stockItems: ${detail}`,
                  isPermissionDenied: isPermissionError(error),
                },
              }));
              if (!navigator.onLine) {
                setConnectionStatus('offline');
              }
            },
          })
        : () => {};

    const unsubMyStockOpnameSubmissions =
      userProfile && userProfile.role === 'kasir'
        ? subscribeMyStockOpnameSubmissions(userProfile.uid, {
            onData: (items, fromCache) => {
              setStockOpnameSubmissions(items);
              clearSyncError('stockOpnameSubmissions', fromCache);
            },
            onError: (error) => recordSyncError('stockOpnameSubmissions', error),
          })
        : () => {};

    const unsubMyStockOpnameSessions =
      userProfile && userProfile.role === 'kasir'
        ? subscribeMyStockOpnameSessions(userProfile.uid, {
            onData: (items, fromCache) => {
              setStockOpnameSessions(items);
              clearSyncError('stockOpnameSessions', fromCache);
            },
            onError: (error) => {
              // Jangan tampilkan banner "Izin koleksi Stock Opname belum aktif" hanya karena
              // listener awal stockOpnameSessions mengembalikan permission-denied.
              if (isPermissionError(error)) {
                console.warn('Initial stockOpnameSessions listener permission-denied:', error);
                return;
              }
              recordSyncError('stockOpnameSessions', error);
            },
          })
        : () => {};

    // Open crew announcements (safe for both Kasir & Owner; NEVER contains internal Owner data)
    const unsubAnnouncements = subscribeAnnouncements({
      onData: (items, fromCache) => {
        setAnnouncements(items);
        clearSyncError('announcements', fromCache);
      },
      onError: (error) => recordSyncError('announcements', error),
    });

    return () => {
      unsubCategories();
      unsubMenus();
      unsubTransactions();
      unsubSettings();
      unsubAttendanceSettings();
      unsubSubmissions();
      unsubApprovalRequests();
      unsubMyEmployee();
      unsubMyAttendance();
      unsubMyKasirNotes();
      unsubMyCashierWallet();
      unsubMyCashierWalletMutations();
      unsubMyWithdrawRequests();
      unsubKasirStockItems();
      unsubMyStockOpnameSubmissions();
      unsubMyStockOpnameSessions();
      unsubAnnouncements();
    };
  }, [uid, isStaffActive, userProfile?.role]);

  // Load newest lastSeenAnnouncementAt cursor across localStorage and users/{uid}
  useEffect(() => {
    if (!uid) {
      setLastSeenAnnouncementAt(null);
      return;
    }
    let localIso: string | null = null;
    try {
      localIso = window.localStorage.getItem(`sekop_last_seen_announcement_${uid}`);
    } catch {
      localIso = null;
    }
    const profileIso = userProfile?.lastSeenAnnouncementAt ?? null;
    const localMs = localIso ? new Date(localIso).getTime() : 0;
    const profileMs = profileIso ? new Date(profileIso).getTime() : 0;
    if (profileMs > localMs && profileIso) {
      setLastSeenAnnouncementAt(profileIso);
    } else if (localIso && Number.isFinite(localMs) && localMs > 0) {
      setLastSeenAnnouncementAt(localIso);
    } else {
      setLastSeenAnnouncementAt(null);
    }
  }, [uid, userProfile?.lastSeenAnnouncementAt]);

  // Real-time Firestore listeners for Owner-only collections (wallets, mutations, employees, attendance, kasirNotes, auditLogs)
  useEffect(() => {
    if (!uid || !isOwnerRole) {
      setWallets([]);
      setWalletTransactions([]);
      setWalletNotes([]);
      setAllCashierWallets([]);
      setAllCashierWalletMutations([]);
      setAllWithdrawRequests([]);
      setOwnerNotes([]);
      setStockItems([]);
      setStockOpnameLogs([]);
      setStockOpnameSubmissions([]);
      setEmployees([]);
      setEmployeeAttendance([]);
      setCashierUsers([]);
      setKasirNotes([]);
      setAuditLogs([]);
      setIsOwnerLocked(false);
      return;
    }

    // Hydrate Owner-only offline cache only when verified Owner session is active
    setWallets((prev) => (prev.length > 0 ? prev : loadWallets()));
    setWalletTransactions((prev) => (prev.length > 0 ? prev : loadWalletTransactions()));
    setEmployees((prev) => (prev.length > 0 ? prev : loadEmployees()));
    setEmployeeAttendance((prev) => (prev.length > 0 ? prev : loadEmployeeAttendance()));

    const isPermissionError = (error: unknown): boolean => {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      const msg = error instanceof Error ? error.message : String(error);
      return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
    };

    const recordSyncError = (source: string, error: unknown) => {
      const msg = formatFirebaseErrorMessage(error);
      const denied = isPermissionError(error);
      setSyncErrors((prev) => ({
        ...prev,
        [source]: { message: msg, isPermissionDenied: denied },
      }));
      if (!navigator.onLine) {
        setConnectionStatus('offline');
      }
    };

    const clearSyncError = (source: string, fromCache: boolean) => {
      if (!fromCache) {
        setSyncErrors((prev) => {
          if (!(source in prev)) return prev;
          const next = { ...prev };
          delete next[source];
          return next;
        });
      }
    };

    const unsubWallets = subscribeWallets({
      onData: (items, fromCache) => {
        setWallets(items);
        saveWallets(items);
        clearSyncError('wallets', fromCache);
      },
      onError: (error) => recordSyncError('wallets', error),
    });

    const unsubMutations = subscribeWalletMutations({
      onData: (items, fromCache) => {
        setWalletTransactions(items);
        saveWalletTransactions(items);
        clearSyncError('walletMutations', fromCache);
      },
      onError: (error) => recordSyncError('walletMutations', error),
    });

    const unsubWalletNotes = subscribeWalletNotes({
      onData: (items, fromCache) => {
        setWalletNotes(items);
        clearSyncError('walletNotes', fromCache);
      },
      onError: (error) => recordSyncError('walletNotes', error),
    });

    const unsubAllCashierWallets = subscribeAllCashierWallets({
      onData: (items, fromCache) => {
        setAllCashierWallets(items);
        clearSyncError('cashierWallets', fromCache);
      },
      onError: (error) => recordSyncError('cashierWallets', error),
    });

    const unsubAllCashierWalletMutations = subscribeAllCashierWalletMutations({
      onData: (items, fromCache) => {
        setAllCashierWalletMutations(items);
        clearSyncError('cashierWalletMutations', fromCache);
      },
      onError: (error) => recordSyncError('cashierWalletMutations', error),
    });

    const unsubAllWithdrawRequests = subscribeAllWithdrawRequests({
      onData: (items, fromCache) => {
        setAllWithdrawRequests(items);
        clearSyncError('walletWithdrawRequests', fromCache);
      },
      onError: (error) => recordSyncError('walletWithdrawRequests', error),
    });

    const unsubOwnerNotes = subscribeOwnerNotes({
      onData: (items, fromCache) => {
        setOwnerNotes(items);
        clearSyncError('ownerNotes', fromCache);
      },
      onError: (error) => recordSyncError('ownerNotes', error),
    });

    const unsubStockItems = subscribeStockItems({
      onData: (items, fromCache) => {
        setStockItems(items);
        clearSyncError('stockItems', fromCache);
      },
      onError: (error) => recordSyncError('stockItems', error),
    });

    const unsubStockOpnameLogs = subscribeStockOpnameLogs({
      onData: (items, fromCache) => {
        setStockOpnameLogs(items);
        clearSyncError('stockOpnameLogs', fromCache);
      },
      onError: (error) => recordSyncError('stockOpnameLogs', error),
    });

    const unsubStockOpnameSubmissions = subscribeStockOpnameSubmissions({
      onData: (items, fromCache) => {
        setStockOpnameSubmissions(items);
        clearSyncError('stockOpnameSubmissions', fromCache);
      },
      onError: (error) => recordSyncError('stockOpnameSubmissions', error),
    });

    const unsubStockOpnameSessions = subscribeStockOpnameSessions({
      onData: (items, fromCache) => {
        setStockOpnameSessions(items);
        clearSyncError('stockOpnameSessions', fromCache);
      },
      onError: (error) => recordSyncError('stockOpnameSessions', error),
    });

    const unsubEmployees = subscribeEmployees({
      onData: (items, fromCache) => {
        setEmployees(items);
        saveEmployees(items);
        clearSyncError('employees', fromCache);
      },
      onError: (error) => recordSyncError('employees', error),
    });

    const unsubAttendance = subscribeEmployeeAttendance({
      onData: (items, fromCache) => {
        setEmployeeAttendance(items);
        saveEmployeeAttendance(items);
        clearSyncError('employeeAttendance', fromCache);
      },
      onError: (error) => recordSyncError('employeeAttendance', error),
    });

    const unsubCashierUsers = subscribeCashierUsers({
      onData: (items, fromCache) => {
        setCashierUsers(items);
        clearSyncError('users', fromCache);
      },
      onError: (error) => recordSyncError('users', error),
    });

    const unsubKasirNotes = subscribeKasirNotes({
      onData: (items, fromCache) => {
        setKasirNotes(items);
        clearSyncError('kasirNotes', fromCache);
      },
      onError: (error) => recordSyncError('kasirNotes', error),
    });

    const unsubAuditLogs = subscribeAuditLogs({
      onData: (items, fromCache) => {
        setAuditLogs(items);
        clearSyncError('auditLogs', fromCache);
      },
      onError: (error) => recordSyncError('auditLogs', error),
    });

    const unsubSecuritySettings = subscribeSecuritySettings(
      (settings, fromCache) => {
        if (settings) {
          setSecuritySettings(settings);
          saveSecuritySettings(settings);
        }
        clearSyncError('settings/security', fromCache);
      },
      (error) => recordSyncError('settings/security', error)
    );

    const unsubIncentiveSettings = subscribeIncentiveSettings(
      (settings, fromCache) => {
        if (settings) {
          setIncentiveSettings(settings);
        }
        clearSyncError('settings/incentive', fromCache);
      },
      (error) => recordSyncError('settings/incentive', error)
    );

    return () => {
      unsubWallets();
      unsubMutations();
      unsubWalletNotes();
      unsubAllCashierWallets();
      unsubAllCashierWalletMutations();
      unsubAllWithdrawRequests();
      unsubOwnerNotes();
      unsubStockItems();
      unsubStockOpnameLogs();
      unsubStockOpnameSubmissions();
      unsubStockOpnameSessions();
      unsubEmployees();
      unsubAttendance();
      unsubCashierUsers();
      unsubKasirNotes();
      unsubAuditLogs();
      unsubSecuritySettings();
      unsubIncentiveSettings();
    };
  }, [uid, isOwnerRole]);

  // Auth handlers
  const handleSignInEmail = async (email: string, password: string) => {
    try {
      pendingLoginAuditRef.current = true;
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      pendingLoginAuditRef.current = false;
      throw new Error(formatFirebaseErrorMessage(error));
    }
  };

  const handleSignOut = async () => {
    if (userProfile && userProfile.isActive) {
      await logAuditEvent(userProfile, {
        action: 'auth.logout',
        targetType: 'auth',
        targetId: userProfile.uid,
        summary: `${userProfile.name} (${userProfile.role}) keluar dari Sekop POS`,
      });
    }
    try {
      await firebaseSignOut(auth);
    } catch (error) {
      showToast(formatFirebaseErrorMessage(error));
    }
    hasRedirectedUidRef.current = null;
    pendingLoginAuditRef.current = false;
    setOpenOwnerNavGroup(null);
    setOpenMobileOwnerNavGroup(null);
    setLogoutConfirmOpen(false);
    setLoggingOut(false);
    setActiveTab('kasir');
    setCart([]);
    setMobileCartOpen(false);
    setQrisModalOpen(false);
    setWallets([]);
    setWalletTransactions([]);
    setWalletNotes([]);
    setMyCashierWallet(null);
    setMyCashierWalletMutations([]);
    setAllCashierWallets([]);
    setAllCashierWalletMutations([]);
    setMyWithdrawRequests([]);
    setAllWithdrawRequests([]);
    setOwnerNotes([]);
    setStockItems([]);
    setStockOpnameLogs([]);
    setStockOpnameSubmissions([]);
    setEmployees([]);
    setEmployeeAttendance([]);
    setAttendanceSubmissions([]);
    setApprovalRequests([]);
    setMyEmployeeDoc(null);
    setMyAttendanceRecords([]);
    setCashierUsers([]);
    setKasirNotes([]);
    setMyKasirNotes([]);
    setAnnouncements([]);
    setLastSeenAnnouncementAt(null);
    setAuditLogs([]);
    setIsOwnerLocked(false);
    setSyncErrors({});
  };

  const handleRetryProfile = async () => {
    if (!firebaseUser) return;
    try {
      const result = await fetchUserProfile(firebaseUser.uid);
      if (!result.exists || !result.profile) {
        setUserProfile(null);
        setProfileMissing(true);
        setProfileError(null);
      } else {
        setUserProfile(result.profile);
        setProfileMissing(false);
        setProfileError(null);
        if (result.profile.isActive) {
          if (hasRedirectedUidRef.current !== result.profile.uid) {
            hasRedirectedUidRef.current = result.profile.uid;
            setActiveTab(result.profile.role === 'owner' ? 'dashboard' : 'kasir');
          } else if (result.profile.role !== 'owner') {
            setActiveTab((curr) =>
              curr === 'kasir' ||
              curr === 'pesanan' ||
              curr === 'dompet' ||
              curr === 'stok' ||
              curr === 'karyawan' ||
              curr === 'pengaturan'
                ? curr
                : 'kasir'
            );
          }
        }
        showToast('Profil akun berhasil dimuat!');
      }
    } catch (error) {
      setProfileError(formatFirebaseErrorMessage(error));
    }
  };

  // Helper to guard Owner-only writes
  const ensureOwnerWritable = (): boolean => {
    if (!isOwnerRole) {
      showToast('Aksi ini hanya dapat dilakukan oleh akun Owner.');
      return false;
    }
    return true;
  };

  // Cart handlers (local UI state)
  const handleAddToCart = (item: MenuItem) => {
    if (!item.available) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.menuId === item.id);
      if (existing) {
        return prev.map((c) => (c.menuId === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [
        ...prev,
        {
          menuId: item.id,
          name: item.name,
          category: item.category,
          price: item.price,
          qty: 1,
        },
      ];
    });
  };

  const handleUpdateQty = (menuId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menuId === menuId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleRemoveFromCart = (menuId: string) => {
    setCart((prev) => prev.filter((c) => c.menuId !== menuId));
  };

  const handleClearCart = () => {
    setCart([]);
  };

  // Transactions (Kasir & Owner can create; Owner only can backdate or delete)
  const handleCompleteTransaction = (transaction: Transaction) => {
    const now = new Date();
    const cashierUid = userProfile?.uid ?? null;
    const cashierName = userProfile?.name ?? null;
    const safeTransaction: Transaction = isOwnerRole
      ? {
          ...transaction,
          cashierUid: transaction.cashierUid ?? cashierUid,
          cashierName: transaction.cashierName ?? cashierName,
        }
      : {
          id: transaction.id,
          receiptNo: generateReceiptNo(now),
          customerName: transaction.customerName,
          note: transaction.note ?? '',
          paymentMethod: transaction.paymentMethod,
          items: transaction.items,
          total: transaction.total,
          paid: transaction.paid,
          change: transaction.change,
          createdAt: now.toISOString(),
          cashierUid,
          cashierName,
        };

    setTransactions((prev) => {
      const next = [safeTransaction, ...prev];
      saveTransactions(next);
      return next;
    });
    setActiveReceipt({ transaction: safeTransaction, mode: 'checkout' });
    triggerCelebration();

    void createTransactionDoc(safeTransaction)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'transaction.create',
          targetType: 'transactions',
          targetId: safeTransaction.receiptNo || safeTransaction.id,
          summary: `Transaksi ${safeTransaction.receiptNo} (${safeTransaction.customerName || 'Umum'}) · Rp ${Math.round(safeTransaction.total).toLocaleString('id-ID')} via ${safeTransaction.paymentMethod.toUpperCase()}${safeTransaction.isBackdated ? ' (backdate)' : ''}`,
        });
      })
      .catch((error) => {
        showToast(`Gagal sinkronisasi transaksi: ${formatFirebaseErrorMessage(error)}`);
      });
  };

  const handleNewOrder = () => {
    setActiveReceipt(null);
    setCart([]);
    setResetSignal((n) => n + 1);
  };

  const handleUpdateTransaction = async (updated: Transaction): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const previousTrx = transactions.find((t) => t.id === updated.id) ?? null;
    const { updatedAt, updatedBy } = await updateTransactionDoc(updated, userProfile);
    const savedTransaction: Transaction = {
      ...updated,
      updatedAt,
      updatedBy,
    };
    setTransactions((prev) => {
      const next = prev.map((t) => (t.id === savedTransaction.id ? savedTransaction : t));
      saveTransactions(next);
      return next;
    });
    setActiveReceipt((curr) =>
      curr && curr.transaction.id === savedTransaction.id
        ? { ...curr, transaction: savedTransaction }
        : curr
    );

    const prevItems = previousTrx?.items ?? [];
    for (let idx = 0; idx < savedTransaction.items.length; idx += 1) {
      const item = savedTransaction.items[idx];
      const isOverridden = Boolean(item.priceOverridden || item.priceOverride);
      if (!isOverridden) continue;

      const prevMatch =
        prevItems[idx] && prevItems[idx].menuId === item.menuId
          ? prevItems[idx]
          : prevItems.find((p) => p.menuId === item.menuId);
      const nextUnitPrice =
        typeof item.unitPrice === 'number' && Number.isFinite(item.unitPrice)
          ? item.unitPrice
          : item.price;
      const prevUnitPrice = prevMatch
        ? typeof prevMatch.unitPrice === 'number' && Number.isFinite(prevMatch.unitPrice)
          ? prevMatch.unitPrice
          : prevMatch.price
        : null;
      const prevWasOverridden = Boolean(
        prevMatch?.priceOverridden || prevMatch?.priceOverride
      );
      const nextReason = (item.priceOverrideReason ?? '').trim();
      const prevReason = (prevMatch?.priceOverrideReason ?? '').trim();

      const overrideChanged =
        !prevWasOverridden ||
        prevUnitPrice !== nextUnitPrice ||
        prevReason !== nextReason;

      if (overrideChanged) {
        const masterPrice =
          typeof item.masterPrice === 'number' && Number.isFinite(item.masterPrice)
            ? item.masterPrice
            : typeof item.originalPrice === 'number' && Number.isFinite(item.originalPrice)
              ? item.originalPrice
              : nextUnitPrice;
        const reasonText = nextReason ? ` · Alasan: ${nextReason}` : '';
        const summary = `No. ${savedTransaction.receiptNo} · Item "${item.name}": master Rp ${Math.round(masterPrice).toLocaleString('id-ID')} → struk Rp ${Math.round(nextUnitPrice).toLocaleString('id-ID')}${reasonText}`.slice(
          0,
          400
        );
        void logAuditEvent(userProfile, {
          action: 'transaction_price_overridden',
          targetType: 'transactions',
          targetId: savedTransaction.id,
          summary,
        });
      }
    }

    void logAuditEvent(userProfile, {
      action: 'transaction.update',
      targetType: 'transactions',
      targetId: savedTransaction.receiptNo || savedTransaction.id,
      summary: `Edit struk ${savedTransaction.receiptNo} (${savedTransaction.customerName || 'Umum'}) · Total Rp ${Math.round(savedTransaction.total).toLocaleString('id-ID')} via ${savedTransaction.paymentMethod.toUpperCase()}`,
    });
    showToast('Perubahan struk disimpan & laporan diperbarui');
  };

  const handleDeleteTransaction = (id: string) => {
    if (!ensureOwnerWritable()) return;
    const target = transactions.find((t) => t.id === id);
    setTransactions((prev) => {
      const next = prev.filter((t) => t.id !== id);
      saveTransactions(next);
      return next;
    });
    setActiveReceipt((curr) => (curr && curr.transaction.id === id ? null : curr));
    void deleteTransactionDoc(id, userProfile)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'transaction.delete',
          targetType: 'transactions',
          targetId: target?.receiptNo || id,
          summary: `Hapus transaksi ${target?.receiptNo || id}${target ? ` · Rp ${Math.round(target.total).toLocaleString('id-ID')}` : ''}`,
        });
        showToast('Transaksi dihapus dari Firestore');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Receipt Deletion Approval Workflow (Kasir requests -> Owner approves/rejects atomically)
  const handleRequestDeleteTransaction = async (
    trx: Transaction,
    reason: string
  ): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      throw new Error('Sesi akun tidak aktif. Silakan masuk ulang.');
    }
    const created = await createTransactionDeleteRequestDoc(trx, reason, userProfile);
    setApprovalRequests((prev) =>
      [created, ...prev.filter((r) => r.id !== created.id)].sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.requestedAt || '').localeCompare(a.requestedAt || '');
      })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_delete.request',
      targetType: 'approvalRequests',
      targetId: created.receiptNo || created.targetId,
      summary: `Ajukan hapus struk ${created.receiptNo} (Rp ${Math.round(created.snapshot.total).toLocaleString('id-ID')}) · Alasan: ${created.reason}`,
    });
    showToast(`Pengajuan hapus struk ${created.receiptNo} dikirim ke Owner`);
  };

  const handleApproveDeleteRequest = async (
    req: ApprovalRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await approveTransactionDeleteRequestAtomic(req, ownerNote, userProfile);
    setTransactions((prev) => {
      const next = prev.filter((t) => t.id !== req.targetId);
      saveTransactions(next);
      return next;
    });
    setActiveReceipt((curr) =>
      curr && curr.transaction.id === req.targetId ? null : curr
    );
    setApprovalRequests((prev) =>
      prev
        .map((r) => (r.id === updated.id ? updated : r))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.requestedAt || '').localeCompare(a.requestedAt || '');
        })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_delete.approve',
      targetType: 'approvalRequests',
      targetId: req.receiptNo || req.targetId,
      summary: `Setujui & hapus struk ${req.receiptNo} (Rp ${Math.round(req.snapshot.total).toLocaleString('id-ID')}, pemohon: ${req.requestedByName})${updated.ownerNote ? ` · Catatan: ${updated.ownerNote}` : ''}`,
    });
    triggerCelebration();
    showToast(`Struk ${req.receiptNo} disetujui & dihapus`);
  };

  const handleRejectDeleteRequest = async (
    req: ApprovalRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await rejectTransactionDeleteRequestAtomic(req, ownerNote, userProfile);
    setApprovalRequests((prev) =>
      prev
        .map((r) => (r.id === updated.id ? updated : r))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.requestedAt || '').localeCompare(a.requestedAt || '');
        })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_delete.reject',
      targetType: 'approvalRequests',
      targetId: req.receiptNo || req.targetId,
      summary: `Tolak pengajuan hapus struk ${req.receiptNo} (pemohon: ${req.requestedByName})${updated.ownerNote ? ` · Alasan: ${updated.ownerNote}` : ''}`,
    });
    showToast(`Pengajuan hapus struk ${req.receiptNo} ditolak`);
  };

  // Receipt Edit Approval Workflow (Kasir requests -> Owner approves/rejects atomically)
  const handleRequestEditTransaction = async (
    trx: Transaction,
    proposed: ApprovalRequestTransactionState,
    reason: string
  ): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      throw new Error('Sesi akun tidak aktif. Silakan masuk ulang.');
    }
    const created = await createTransactionEditRequestDoc(
      trx,
      proposed,
      reason,
      menuItems,
      userProfile
    );
    setApprovalRequests((prev) =>
      [created, ...prev.filter((r) => r.id !== created.id)].sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return (b.requestedAt || '').localeCompare(a.requestedAt || '');
      })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_edit.request',
      targetType: 'approvalRequests',
      targetId: created.receiptNo || created.targetId,
      summary: `Ajukan edit struk ${created.receiptNo} (Rp ${Math.round(trx.total).toLocaleString('id-ID')} → Rp ${Math.round(created.proposedChanges?.total ?? trx.total).toLocaleString('id-ID')}) · Alasan: ${created.reason}`,
    });
    showToast(`Pengajuan edit struk ${created.receiptNo} dikirim ke Owner`);
  };

  const handleApproveEditRequest = async (
    req: ApprovalRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { updatedRequest, updatedTransaction } =
      await approveTransactionEditRequestAtomic(req, ownerNote, userProfile);
    setTransactions((prev) => {
      const next = prev.map((t) =>
        t.id === updatedTransaction.id ? updatedTransaction : t
      );
      saveTransactions(next);
      return next;
    });
    setActiveReceipt((curr) =>
      curr && curr.transaction.id === updatedTransaction.id
        ? { ...curr, transaction: updatedTransaction }
        : curr
    );
    setApprovalRequests((prev) =>
      prev
        .map((r) => (r.id === updatedRequest.id ? updatedRequest : r))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.requestedAt || '').localeCompare(a.requestedAt || '');
        })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_edit.approve',
      targetType: 'approvalRequests',
      targetId: req.receiptNo || req.targetId,
      summary: `Setujui edit struk ${req.receiptNo} (pemohon: ${req.requestedByName}, Rp ${Math.round(req.beforeSnapshot?.total ?? req.snapshot.total).toLocaleString('id-ID')} → Rp ${Math.round(updatedTransaction.total).toLocaleString('id-ID')})${updatedRequest.ownerNote ? ` · Catatan: ${updatedRequest.ownerNote}` : ''}`,
    });
    triggerCelebration();
    showToast(`Edit struk ${req.receiptNo} disetujui & diterapkan`);
  };

  const handleRejectEditRequest = async (
    req: ApprovalRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await rejectTransactionEditRequestAtomic(req, ownerNote, userProfile);
    setApprovalRequests((prev) =>
      prev
        .map((r) => (r.id === updated.id ? updated : r))
        .sort((a, b) => {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (a.status !== 'pending' && b.status === 'pending') return 1;
          return (b.requestedAt || '').localeCompare(a.requestedAt || '');
        })
    );
    void logAuditEvent(userProfile, {
      action: 'transaction_edit.reject',
      targetType: 'approvalRequests',
      targetId: req.receiptNo || req.targetId,
      summary: `Tolak pengajuan edit struk ${req.receiptNo} (pemohon: ${req.requestedByName})${updated.ownerNote ? ` · Alasan: ${updated.ownerNote}` : ''}`,
    });
    showToast(`Pengajuan edit struk ${req.receiptNo} ditolak`);
  };

  // Menu CRUD handlers (Owner only -> Firestore + public announcement without fee/internal data)
  const handleAddMenu = (item: MenuItem) => {
    if (!ensureOwnerWritable()) return;
    void upsertMenuDoc(item)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'menu.create',
          targetType: 'menus',
          targetId: item.id,
          summary: `Tambah menu "${item.name}" (${item.category}) · Rp ${Math.round(item.price).toLocaleString('id-ID')}`,
        });
        void publishPublicMenuAnnouncement(
          {
            menuId: item.id,
            menuAction: 'create',
            title: `Menu baru: ${item.name}`,
            content: `Kategori ${item.category} · Harga jual Rp ${Math.round(item.price).toLocaleString('id-ID')} (${item.available ? 'Tersedia' : 'Habis'}).`,
          },
          userProfile
        );
        showToast(`Menu "${item.name}" ditambahkan`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleUpdateMenu = (updated: MenuItem) => {
    if (!ensureOwnerWritable()) return;
    const previous = menuItems.find((m) => m.id === updated.id) ?? null;
    setCart((prev) =>
      prev
        .map((c) =>
          c.menuId === updated.id
            ? {
                ...c,
                name: updated.name,
                category: updated.category,
                price: updated.price,
              }
            : c
        )
        .filter((c) => (updated.id === c.menuId ? updated.available : true))
    );
    void upsertMenuDoc(updated)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'menu.update',
          targetType: 'menus',
          targetId: updated.id,
          summary: `Edit menu "${updated.name}" (${updated.category}) · Rp ${Math.round(updated.price).toLocaleString('id-ID')}`,
        });
        // Only publish public announcement when customer-facing fields changed (NEVER leak fee-only edits)
        const priceChanged = previous ? previous.price !== updated.price : true;
        const nameChanged = previous ? previous.name !== updated.name : false;
        const categoryChanged = previous ? previous.category !== updated.category : false;
        const availChanged = previous ? previous.available !== updated.available : false;
        if (priceChanged || nameChanged || categoryChanged || availChanged) {
          const detailLines: string[] = [];
          if (priceChanged && previous) {
            detailLines.push(
              `Harga: Rp ${Math.round(previous.price).toLocaleString('id-ID')} → Rp ${Math.round(updated.price).toLocaleString('id-ID')}`
            );
          } else {
            detailLines.push(
              `Harga jual: Rp ${Math.round(updated.price).toLocaleString('id-ID')}`
            );
          }
          if (categoryChanged) {
            detailLines.push(`Kategori: ${updated.category}`);
          }
          if (availChanged) {
            detailLines.push(`Status: ${updated.available ? 'Tersedia' : 'Habis'}`);
          }
          void publishPublicMenuAnnouncement(
            {
              menuId: updated.id,
              menuAction: 'update',
              title: priceChanged
                ? `Perubahan harga: ${updated.name}`
                : `Update menu: ${updated.name}`,
              content: detailLines.join(' · '),
            },
            userProfile
          );
        }
        showToast(`Menu "${updated.name}" diperbarui`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleDeleteMenu = (id: string) => {
    if (!ensureOwnerWritable()) return;
    const target = menuItems.find((m) => m.id === id);
    setCart((prev) => prev.filter((c) => c.menuId !== id));
    void deleteMenuDoc(id)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'menu.delete',
          targetType: 'menus',
          targetId: id,
          summary: `Hapus menu "${target?.name || id}"`,
        });
        if (target) {
          void publishPublicMenuAnnouncement(
            {
              menuId: id,
              menuAction: 'delete',
              title: `Menu dihapus: ${target.name}`,
              content: `Menu "${target.name}" (${target.category}) sudah tidak tersedia di katalog kasir.`,
            },
            userProfile
          );
          showToast(`Menu "${target.name}" dihapus`);
        }
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleToggleAvailability = (id: string) => {
    if (!ensureOwnerWritable()) return;
    const target = menuItems.find((m) => m.id === id);
    if (!target) return;
    const nextAvailable = !target.available;
    if (!nextAvailable) {
      setCart((curr) => curr.filter((c) => c.menuId !== id));
    }
    void updateMenuAvailabilityDoc(id, nextAvailable)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'menu.toggle',
          targetType: 'menus',
          targetId: id,
          summary: `Ubah status "${target.name}" menjadi ${nextAvailable ? 'Tersedia' : 'Habis'}`,
        });
        void publishPublicMenuAnnouncement(
          {
            menuId: id,
            menuAction: 'toggle',
            title: `Status menu: ${target.name}`,
            content: `Menu "${target.name}" sekarang ditandai ${nextAvailable ? 'Tersedia' : 'Habis'}.`,
          },
          userProfile
        );
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Open crew announcements handlers (read-cursor for all staff; CRUD for Owner only)
  const handleMarkAllAnnouncementsRead = () => {
    if (!uid) return;
    const newestCreatedAt = announcements[0]?.createdAt ?? new Date().toISOString();
    const nowIso = new Date().toISOString();
    const cursorIso =
      new Date(newestCreatedAt).getTime() > new Date(nowIso).getTime()
        ? newestCreatedAt
        : nowIso;
    setLastSeenAnnouncementAt(cursorIso);
    try {
      window.localStorage.setItem(`sekop_last_seen_announcement_${uid}`, cursorIso);
    } catch {
      // Ignore storage quota errors
    }
    void updateLastSeenAnnouncementAtDoc(uid, cursorIso);
  };

  const handleCreateAnnouncement = async (payload: {
    type: Exclude<AnnouncementType, 'menu_update'>;
    title: string;
    content: string;
  }): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Hanya Owner yang dapat mengirim pengumuman.');
    }
    const created = await createAnnouncementDoc(payload, userProfile);
    setAnnouncements((prev) =>
      [created, ...prev.filter((a) => a.id !== created.id)].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      )
    );
    void logAuditEvent(userProfile, {
      action: 'announcement.create',
      targetType: 'announcements',
      targetId: created.id,
      summary: `Kirim pengumuman "${created.title}" (${created.type})`,
    });
    showToast('Pengumuman terbuka dikirim ke seluruh kru');
  };

  const handleUpdateAnnouncement = async (
    id: string,
    payload: { type: AnnouncementType; title: string; content: string }
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Hanya Owner yang dapat mengedit pengumuman.');
    }
    await updateAnnouncementDoc(id, payload, userProfile);
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              type: payload.type,
              title: payload.title.trim(),
              content: payload.content.trim(),
              updatedAt: new Date().toISOString(),
            }
          : a
      )
    );
    void logAuditEvent(userProfile, {
      action: 'announcement.update',
      targetType: 'announcements',
      targetId: id,
      summary: `Edit pengumuman "${payload.title}"`,
    });
    showToast('Pengumuman diperbarui');
  };

  const handleDeleteAnnouncement = async (id: string): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Hanya Owner yang dapat menghapus pengumuman.');
    }
    const target = announcements.find((a) => a.id === id);
    await deleteAnnouncementDoc(id, userProfile);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    void logAuditEvent(userProfile, {
      action: 'announcement.delete',
      targetType: 'announcements',
      targetId: id,
      summary: `Hapus pengumuman "${target?.title || id}"`,
    });
    showToast('Pengumuman dihapus');
  };

  // Category CRUD handlers (Owner only -> Firestore batch sync)
  const handleAddCategory = (category: CategoryItem) => {
    if (!ensureOwnerWritable()) return;
    void upsertCategoryDoc(category)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'category.create',
          targetType: 'categories',
          targetId: category.id,
          summary: `Tambah kategori "${category.name}"`,
        });
        showToast(`Kategori "${category.name}" ditambahkan`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleUpdateCategory = (oldName: string, updated: CategoryItem) => {
    if (!ensureOwnerWritable()) return;
    if (oldName !== updated.name) {
      setCart((prev) =>
        prev.map((c) => (c.category === oldName ? { ...c, category: updated.name } : c))
      );
    }
    void renameCategoryWithMenuSync(oldName, updated)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'category.update',
          targetType: 'categories',
          targetId: updated.id,
          summary: `Edit kategori "${oldName}" → "${updated.name}"`,
        });
        showToast(`Kategori "${updated.name}" diperbarui`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleDeleteCategory = (target: CategoryItem, migrateToCategoryName?: string) => {
    if (!ensureOwnerWritable()) return;
    const fallbackName = migrateToCategoryName?.trim();
    if (fallbackName) {
      setCart((prev) =>
        prev.map((c) => (c.category === target.name ? { ...c, category: fallbackName } : c))
      );
    }

    const needsNewFallbackCat =
      fallbackName &&
      !categories.some(
        (c) => c.id !== target.id && c.name.toLowerCase() === fallbackName.toLowerCase()
      );
    const newFallbackCategory: CategoryItem | undefined = needsNewFallbackCat
      ? {
          id: generateId('cat'),
          name: fallbackName,
          color: '#334155',
          sortOrder: categories.length,
          createdAt: new Date().toISOString(),
        }
      : undefined;

    void deleteCategoryWithMenuMigration(target, fallbackName, newFallbackCategory)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'category.delete',
          targetType: 'categories',
          targetId: target.id,
          summary: fallbackName
            ? `Hapus kategori "${target.name}" (menu dipindah ke "${fallbackName}")`
            : `Hapus kategori "${target.name}"`,
        });
        showToast(
          fallbackName
            ? `Kategori "${target.name}" dihapus & menu dipindah ke "${fallbackName}"`
            : `Kategori "${target.name}" dihapus`
        );
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleSwapCategoryOrder = (categoryId: string, direction: 'up' | 'down') => {
    if (!ensureOwnerWritable()) return;
    const ordered = sortCategories(categories);
    const idx = ordered.findIndex((c) => c.id === categoryId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= ordered.length) return;
    const copy = [...ordered];
    const temp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = temp;
    const reindexed = copy.map((item, i) => ({ ...item, sortOrder: i + 1 }));
    setCategories(reindexed);
    void reorderCategoriesBatch(reindexed)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'category.reorder',
          targetType: 'categories',
          targetId: categoryId,
          summary: `Ubah urutan kategori "${temp.name}" (${direction})`,
        });
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Explicit Owner-only Seed Data Menu Sekop action
  const handleSeedSekopData = async () => {
    if (!ensureOwnerWritable()) return;
    setSeeding(true);
    try {
      const res = await seedSekopCatalogToFirestore(uid ?? undefined);
      const parts: string[] = [];
      if (res.categoriesAdded > 0) parts.push(`${res.categoriesAdded} kategori`);
      if (res.menusAdded > 0) parts.push(`${res.menusAdded} menu`);
      if (res.walletsAdded > 0) parts.push(`${res.walletsAdded} dompet`);
      if (parts.length > 0) {
        void logAuditEvent(userProfile, {
          action: 'seed.catalog',
          targetType: 'system',
          targetId: 'seed',
          summary: `Seed katalog awal: ${parts.join(', ')}`,
        });
        showToast(`Berhasil mengisi ${parts.join(', ')} ke Firestore!`);
      } else {
        showToast('Data sudah tersedia di Firestore (tidak ada yang ditimpa).');
      }
    } catch (error) {
      showToast(formatFirebaseErrorMessage(error));
    } finally {
      setSeeding(false);
    }
  };

  // Wallet CRUD handlers (Owner only -> Firestore)
  const handleAddWallet = (wallet: WalletItem) => {
    if (!ensureOwnerWritable()) return;
    void upsertWalletDoc(wallet)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'wallet.create',
          targetType: 'wallets',
          targetId: wallet.id,
          summary: `Tambah dompet "${wallet.name}" · Saldo awal Rp ${Math.round(wallet.initialBalance).toLocaleString('id-ID')}`,
        });
        showToast(`Dompet "${wallet.name}" ditambahkan`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleUpdateWallet = (updated: WalletItem) => {
    if (!ensureOwnerWritable()) return;
    void upsertWalletDoc(updated)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'wallet.update',
          targetType: 'wallets',
          targetId: updated.id,
          summary: `Edit dompet "${updated.name}"`,
        });
        showToast(`Dompet "${updated.name}" diperbarui`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleDeleteWallet = (walletId: string) => {
    if (!ensureOwnerWritable()) return;
    const target = wallets.find((w) => w.id === walletId);
    void deleteWalletWithMutations(walletId)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'wallet.delete',
          targetType: 'wallets',
          targetId: walletId,
          summary: `Hapus dompet "${target?.name || walletId}"`,
        });
        if (target) showToast(`Dompet "${target.name}" dihapus`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleAddWalletTransaction = (trx: WalletTransaction) => {
    if (!ensureOwnerWritable()) return;
    void createWalletMutationDoc(trx)
      .then(() => {
        const wName = wallets.find((w) => w.id === trx.walletId)?.name || 'Dompet';
        void logAuditEvent(userProfile, {
          action: 'wallet_mutation.create',
          targetType: 'walletMutations',
          targetId: trx.id,
          summary: `${trx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} ${wName} · Rp ${Math.round(trx.amount).toLocaleString('id-ID')} (${trx.type === 'income' ? trx.incomeSource : trx.expenseCategory})`,
        });
        showToast(
          trx.type === 'income'
            ? 'Pemasukan berhasil dicatat ke Firestore'
            : 'Pengeluaran berhasil dicatat ke Firestore'
        );
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleUpdateWalletTransaction = (updated: WalletTransaction) => {
    if (!ensureOwnerWritable()) return;
    setWalletTransactions((prev) => {
      const next = prev.map((t) => (t.id === updated.id ? updated : t));
      saveWalletTransactions(next);
      return next;
    });
    void updateWalletMutationDoc(updated)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'wallet_mutation.update',
          targetType: 'walletMutations',
          targetId: updated.id,
          summary: `Edit mutasi ${updated.type === 'income' ? 'pemasukan' : 'pengeluaran'} · Rp ${Math.round(updated.amount).toLocaleString('id-ID')}`,
        });
        showToast('Perubahan mutasi disimpan & saldo diperbarui');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleDeleteWalletTransaction = (trxId: string) => {
    if (!ensureOwnerWritable()) return;
    const target = walletTransactions.find((t) => t.id === trxId);
    const isTransfer =
      target && (target.type === 'transfer_in' || target.type === 'transfer_out');

    if (isTransfer && target.transferGroupId) {
      const groupId = target.transferGroupId;
      void deleteWalletTransferPairDoc(groupId, trxId)
        .then((deletedIds) => {
          setWalletTransactions((prev) => {
            const removed = new Set(deletedIds);
            const next = prev.filter(
              (t) => !removed.has(t.id) && t.transferGroupId !== groupId
            );
            saveWalletTransactions(next);
            return next;
          });
          void logAuditEvent(userProfile, {
            action: 'wallet_transfer.delete',
            targetType: 'walletMutations',
            targetId: groupId,
            summary: `Hapus transfer antar dompet Rp ${Math.round(target.amount).toLocaleString('id-ID')}${target.counterpartWalletName ? ` (${target.counterpartWalletName})` : ''}`,
          });
          showToast('Pasangan transfer dihapus & saldo diperbarui');
        })
        .catch((error) => showToast(formatFirebaseErrorMessage(error)));
      return;
    }

    void deleteWalletMutationDoc(trxId)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'wallet_mutation.delete',
          targetType: 'walletMutations',
          targetId: trxId,
          summary: `Hapus mutasi ${target ? `${target.type === 'income' ? 'pemasukan' : 'pengeluaran'} Rp ${Math.round(target.amount).toLocaleString('id-ID')}` : trxId}`,
        });
        showToast('Mutasi dihapus & saldo diperbarui');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleTransferBetweenWallets = async (
    payload: WalletTransferPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Transfer antar dompet hanya dapat dilakukan oleh akun Owner.');
    }
    const result = await createWalletTransferAtomic(payload, userProfile);
    setWalletTransactions((prev) => {
      const next = [
        result.inMutation,
        result.outMutation,
        ...prev.filter(
          (t) => t.id !== result.inMutation.id && t.id !== result.outMutation.id
        ),
      ];
      saveWalletTransactions(next);
      return next;
    });
    showToast(
      `Transfer Rp ${Math.round(payload.amount).toLocaleString('id-ID')} dari ${result.fromWalletName} ke ${result.toWalletName} berhasil`
    );
  };

  const handleTransferToCashierWallet = async (
    payload: WalletToCashierTransferPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Transfer ke akun kasir hanya dapat dilakukan oleh akun Owner.');
    }
    const result = await createWalletToCashierTransferAtomic(payload, userProfile);
    setWalletTransactions((prev) => {
      const next = [
        result.outMutation,
        ...prev.filter((t) => t.id !== result.outMutation.id),
      ];
      saveWalletTransactions(next);
      return next;
    });
    setAllCashierWallets((prev) =>
      [
        result.cashierWallet,
        ...prev.filter((w) => w.cashierUid !== result.cashierWallet.cashierUid),
      ].sort((a, b) => a.cashierName.localeCompare(b.cashierName, 'id'))
    );
    setAllCashierWalletMutations((prev) =>
      [
        result.cashierMutation,
        ...prev.filter((m) => m.id !== result.cashierMutation.id),
      ].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    );
    showToast(
      `Transfer Rp ${Math.round(payload.amount).toLocaleString('id-ID')} dari ${result.fromWalletName} ke Kasir ${result.cashierName} berhasil`
    );
  };

  const handleAddExpenseCategory = (category: string) => {
    if (!ensureOwnerWritable()) return;
    const base = expenseCategories.length > 0 ? expenseCategories : DEFAULT_EXPENSE_CATEGORIES;
    if (base.some((c) => c.toLowerCase() === category.toLowerCase())) return;
    const next = [...base, category];
    setExpenseCategories(next);
    saveExpenseCategories(next);
    void saveSettingsDoc({ expenseCategories: next }, uid ?? undefined)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'settings.expense_category',
          targetType: 'settings',
          targetId: 'app',
          summary: `Tambah kategori pengeluaran "${category}"`,
        });
        showToast(`Kategori pengeluaran "${category}" ditambahkan`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Owner-only Wallet Notes CRUD handlers (Firestore walletNotes + auditLogs)
  const handleCreateWalletNote = async (payload: WalletNotePayload): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { note, createdMutation } = await createWalletNoteDoc(payload, userProfile);
    setWalletNotes((prev) => [note, ...prev.filter((n) => n.id !== note.id)]);
    if (createdMutation) {
      setWalletTransactions((prev) => {
        const next = [createdMutation, ...prev.filter((t) => t.id !== createdMutation.id)];
        saveWalletTransactions(next);
        return next;
      });
    }
    const refParts = [
      note.walletName ? `Dompet: ${note.walletName}` : null,
      note.amount !== null ? `Rp ${Math.round(note.amount).toLocaleString('id-ID')}` : null,
      createdMutation ? '(potong saldo)' : null,
    ].filter(Boolean);
    void logAuditEvent(userProfile, {
      action: 'wallet_note.create',
      targetType: 'walletNotes',
      targetId: note.id,
      summary: `Tambah catatan owner: "${note.note.slice(0, 120)}"${refParts.length ? ` · ${refParts.join(' ')}` : ''}`,
    });
    showToast(
      createdMutation
        ? 'Catatan disimpan & saldo dompet terpotong'
        : 'Catatan khusus owner disimpan'
    );
  };

  const handleUpdateWalletNote = async (
    existing: WalletNote,
    payload: WalletNotePayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await updateWalletNoteDoc(existing, payload, userProfile);
    setWalletNotes((prev) =>
      prev
        .map((n) => (n.id === updated.id ? updated : n))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))
    );
    void logAuditEvent(userProfile, {
      action: 'wallet_note.update',
      targetType: 'walletNotes',
      targetId: updated.id,
      summary: `Edit catatan owner: "${updated.note.slice(0, 120)}"${updated.walletName ? ` · ${updated.walletName}` : ''}${updated.amount !== null ? ` · Rp ${Math.round(updated.amount).toLocaleString('id-ID')}` : ''}`,
    });
    showToast('Catatan khusus owner diperbarui');
  };

  const handleDeleteWalletNote = async (noteId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = walletNotes.find((n) => n.id === noteId);
    try {
      await deleteWalletNoteDoc(noteId, userProfile);
      setWalletNotes((prev) => prev.filter((n) => n.id !== noteId));
      void logAuditEvent(userProfile, {
        action: 'wallet_note.delete',
        targetType: 'walletNotes',
        targetId: noteId,
        summary: `Hapus catatan owner: "${(target?.note || noteId).slice(0, 120)}"`,
      });
      showToast('Catatan khusus owner dihapus');
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  // Owner-only Cashier Wallet atomic mutation handler (cashierWallets + cashierWalletMutations + auditLogs)
  const handleRecordCashierWalletMutation = async (
    payload: CashierWalletMutationPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { wallet, mutation } = await recordCashierWalletMutationAtomic(
      payload,
      userProfile
    );
    setAllCashierWallets((prev) =>
      [wallet, ...prev.filter((w) => w.cashierUid !== wallet.cashierUid)].sort((a, b) =>
        a.cashierName.localeCompare(b.cashierName, 'id')
      )
    );
    setAllCashierWalletMutations((prev) =>
      [mutation, ...prev.filter((m) => m.id !== mutation.id)].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      )
    );
    showToast(
      mutation.type === 'in'
        ? `Dompet ${wallet.cashierName} diisi Rp ${Math.round(mutation.amount).toLocaleString('id-ID')}`
        : `Ambil uang ${wallet.cashierName} Rp ${Math.round(mutation.amount).toLocaleString('id-ID')} dicatat`
    );
  };

  // Cashier withdraw request-approval workflow (Kasir submits -> Owner approves/rejects atomically)
  const handleSubmitWithdrawRequest = async (
    payload: CreateWithdrawRequestPayload
  ): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      throw new Error('Sesi akun tidak aktif. Silakan masuk ulang.');
    }
    const created = await createWithdrawRequestDoc(payload, userProfile);
    setMyWithdrawRequests((prev) =>
      [created, ...prev.filter((r) => r.id !== created.id)].sort((a, b) =>
        (b.requestedAt || '').localeCompare(a.requestedAt || '')
      )
    );
    void logAuditEvent(userProfile, {
      action: 'wallet_withdraw.request',
      targetType: 'walletWithdrawRequests',
      targetId: created.id,
      summary: `Ajukan tarik saldo ${created.cashierName} · Rp ${Math.round(created.amount).toLocaleString('id-ID')} (${
        created.method === 'transfer' && created.bankInfo
          ? `Transfer ${created.bankInfo.bankName} ${created.bankInfo.accountNumber}`
          : 'Tunai'
      })`,
    });
    showToast('Pengajuan tarik saldo dikirim ke Owner');
  };

  const handleApproveWithdrawRequest = async (
    req: WalletWithdrawRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { request: updatedReq, wallet, mutation } = await approveWithdrawRequestAtomic(
      req,
      ownerNote,
      userProfile
    );
    setAllWithdrawRequests((prev) =>
      prev
        .map((r) => (r.id === updatedReq.id ? updatedReq : r))
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''))
    );
    setAllCashierWallets((prev) =>
      [wallet, ...prev.filter((w) => w.cashierUid !== wallet.cashierUid)].sort((a, b) =>
        a.cashierName.localeCompare(b.cashierName, 'id')
      )
    );
    setAllCashierWalletMutations((prev) =>
      [mutation, ...prev.filter((m) => m.id !== mutation.id)].sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      )
    );
    triggerCelebration();
    showToast(
      `Pencairan ${wallet.cashierName} Rp ${Math.round(mutation.amount).toLocaleString('id-ID')} disetujui`
    );
  };

  const handleRejectWithdrawRequest = async (
    req: WalletWithdrawRequest,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updatedReq = await rejectWithdrawRequestAtomic(req, ownerNote, userProfile);
    setAllWithdrawRequests((prev) =>
      prev
        .map((r) => (r.id === updatedReq.id ? updatedReq : r))
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''))
    );
    showToast(`Pengajuan tarik saldo ${req.cashierName} ditolak`);
  };

  const handleOpenBankSettings = () => {
    setActiveTab('pengaturan');
    window.setTimeout(() => {
      document
        .getElementById('rekening-pencairan')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
  };

  // Owner-only Dashboard Notes CRUD handlers (Firestore ownerNotes + auditLogs)
  const handleCreateOwnerNote = async (payload: OwnerNotePayload): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const created = await createOwnerNoteDoc(payload, userProfile);
    setOwnerNotes((prev) =>
      [created, ...prev.filter((n) => n.id !== created.id)].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
      })
    );
    void logAuditEvent(userProfile, {
      action: 'owner_note.create',
      targetType: 'ownerNotes',
      targetId: created.id,
      summary: `Tambah catatan dashboard owner (${created.status === 'done' ? 'selesai' : 'belum beres'}): "${created.content.slice(0, 140)}"`,
    });
    showToast('Catatan khusus owner ditambahkan');
  };

  const handleUpdateOwnerNote = async (
    existing: OwnerNote,
    payload: OwnerNotePayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await updateOwnerNoteDoc(existing, payload, userProfile);
    setOwnerNotes((prev) =>
      prev
        .map((n) => (n.id === updated.id ? updated : n))
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
          return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
        })
    );
    const statusChanged = existing.status !== updated.status;
    void logAuditEvent(userProfile, {
      action: 'owner_note.update',
      targetType: 'ownerNotes',
      targetId: updated.id,
      summary: statusChanged
        ? `Ubah status catatan owner ke "${updated.status === 'done' ? 'selesai' : 'belum beres'}": "${updated.content.slice(0, 120)}"`
        : `Edit catatan dashboard owner: "${updated.content.slice(0, 140)}"`,
    });
    showToast(
      statusChanged
        ? updated.status === 'done'
          ? 'Catatan ditandai selesai'
          : 'Catatan dibuka kembali'
        : 'Catatan khusus owner diperbarui'
    );
  };

  const handleDeleteOwnerNote = async (noteId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = ownerNotes.find((n) => n.id === noteId);
    try {
      await deleteOwnerNoteDoc(noteId, userProfile);
      setOwnerNotes((prev) => prev.filter((n) => n.id !== noteId));
      void logAuditEvent(userProfile, {
        action: 'owner_note.delete',
        targetType: 'ownerNotes',
        targetId: noteId,
        summary: `Hapus catatan dashboard owner: "${(target?.content || noteId).slice(0, 140)}"`,
      });
      showToast('Catatan khusus owner dihapus');
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  // Owner-only Stock Opname CRUD & Session handlers
  const handleCreateStockItem = async (payload: StockItemPayload): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const created = await createStockItemDoc(payload, userProfile);
    setStockItems((prev) =>
      [created, ...prev.filter((i) => i.id !== created.id)].sort((a, b) =>
        a.name.localeCompare(b.name, 'id')
      )
    );
    void logAuditEvent(userProfile, {
      action: 'stock_item.create',
      targetType: 'stockItems',
      targetId: created.id,
      summary: `Tambah item stok "${created.name}" (${created.currentStock} ${created.unit})`,
    });
    showToast(`Item stok "${created.name}" ditambahkan`);
  };

  const handleUpdateStockItem = async (
    existing: StockItem,
    payload: StockItemPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await updateStockItemDoc(existing, payload, userProfile);
    setStockItems((prev) =>
      prev
        .map((i) => (i.id === updated.id ? updated : i))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    );
    void logAuditEvent(userProfile, {
      action: 'stock_item.update',
      targetType: 'stockItems',
      targetId: updated.id,
      summary: `Edit item stok "${updated.name}" (${updated.currentStock} ${updated.unit})`,
    });
    showToast(`Item stok "${updated.name}" diperbarui`);
  };

  const handleDeleteStockItem = async (itemId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = stockItems.find((i) => i.id === itemId);
    try {
      await deleteStockItemDoc(itemId, userProfile);
      setStockItems((prev) => prev.filter((i) => i.id !== itemId));
      void logAuditEvent(userProfile, {
        action: 'stock_item.delete',
        targetType: 'stockItems',
        targetId: itemId,
        summary: `Hapus item stok "${target?.name || itemId}"`,
      });
      showToast('Item stok dihapus');
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  const handleSubmitStockOpname = async (
    payload: StockOpnameSessionPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { log, updatedItems } = await submitStockOpnameAtomic(payload, userProfile);
    const updatedMap = new Map(updatedItems.map((u) => [u.itemId, u]));
    setStockItems((prev) =>
      prev.map((item) => {
        const patch = updatedMap.get(item.id);
        return patch
          ? {
              ...item,
              currentStock: patch.currentStock,
              updatedAt: patch.updatedAt,
              updatedByUid: userProfile?.uid,
              updatedByName: userProfile?.name || userProfile?.email || 'Owner',
            }
          : item;
      })
    );
    setStockOpnameLogs((prev) =>
      [log, ...prev.filter((l) => l.id !== log.id)].sort((a, b) => {
        const byDate = (b.date || '').localeCompare(a.date || '');
        if (byDate !== 0) return byDate;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
    );
    void logAuditEvent(userProfile, {
      action: 'stock_opname.create',
      targetType: 'stockOpnameLogs',
      targetId: log.id,
      summary: `Stock opname ${log.date}: ${log.itemCount} item (${log.shortageCount} kurang, ${log.surplusCount} lebih, ${log.matchedCount} pas)${log.note ? ` · ${log.note}` : ''}`,
    });
    showToast(`Stock opname ${log.date} disimpan (${log.itemCount} item)`);
  };

  const handleDeleteStockOpnameLog = async (logId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = stockOpnameLogs.find((l) => l.id === logId);
    try {
      await deleteStockOpnameLogDoc(logId, userProfile);
      setStockOpnameLogs((prev) => prev.filter((l) => l.id !== logId));
      showToast(
        target
          ? `Riwayat opname ${target.date} dihapus`
          : 'Riwayat opname dihapus'
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  // Cashier Stock Opname submission & Owner review handlers
  const handleSubmitStockOpnameSubmission = async (
    payload: StockOpnameSessionPayload
  ): Promise<void> => {
    const submission = await createStockOpnameSubmissionDoc(
      payload,
      stockItems,
      userProfile
    );
    setStockOpnameSubmissions((prev) => {
      const next = [submission, ...prev.filter((s) => s.id !== submission.id)];
      return next.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
    });
    void logAuditEvent(userProfile, {
      action: 'stock_opname.submit',
      targetType: 'stockOpnameSubmissions',
      targetId: submission.id,
      summary: `Ajukan stock opname ${submission.date}: ${submission.itemCount} item (${submission.shortageCount} kurang, ${submission.surplusCount} lebih, ${submission.matchedCount} pas)${submission.note ? ` · ${submission.note}` : ''}`,
    });
    showToast(`Pengajuan stock opname ${submission.date} dikirim, menunggu review Owner`);
  };

  const handleApproveStockOpnameSubmission = async (
    submissionId: string,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { submission, log, updatedItems } = await approveStockOpnameSubmissionAtomic(
      submissionId,
      ownerNote,
      userProfile
    );
    const updatedMap = new Map(updatedItems.map((u) => [u.itemId, u]));
    setStockItems((prev) =>
      prev.map((item) => {
        const u = updatedMap.get(item.id);
        return u
          ? {
              ...item,
              currentStock: u.currentStock,
              updatedAt: u.updatedAt,
              updatedByUid: userProfile?.uid,
              updatedByName: userProfile?.name,
            }
          : item;
      })
    );
    setStockOpnameLogs((prev) =>
      [log, ...prev.filter((l) => l.id !== log.id)].sort((a, b) => {
        const byDate = (b.date || '').localeCompare(a.date || '');
        if (byDate !== 0) return byDate;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
    );
    setStockOpnameSubmissions((prev) =>
      prev.map((s) => (s.id === submission.id ? submission : s))
    );
    showToast(
      `Opname ${submission.date} dari ${submission.submittedByName} disetujui & stok diperbarui`
    );
  };

  const handleRejectStockOpnameSubmission = async (
    submissionId: string,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await rejectStockOpnameSubmissionDoc(
      submissionId,
      ownerNote,
      userProfile
    );
    setStockOpnameSubmissions((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    showToast(`Pengajuan opname ${updated.date} ditolak`);
  };

  const handleDeleteStockOpnameSubmission = async (
    submissionId: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    try {
      await deleteStockOpnameSubmissionDoc(submissionId, userProfile);
      setStockOpnameSubmissions((prev) => prev.filter((s) => s.id !== submissionId));
      showToast('Arsip pengajuan opname dihapus');
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  // 2-Stage Shift Stock Opname session handlers (Datang & Pulang)
  const handleOpenShiftSession = async (date: string): Promise<StockOpnameSession> => {
    const session = await openStockOpnameSessionDoc(date, userProfile);
    setStockOpnameSessions((prev) => {
      const next = [session, ...prev.filter((s) => s.id !== session.id)];
      return next.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    });
    void logAuditEvent(userProfile, {
      action: 'stock_opname_session.open',
      targetType: 'stockOpnameSessions',
      targetId: session.id,
      summary: `Buka sesi shift stock opname ${session.date}`,
    });
    showToast(`Sesi shift opname ${session.date} dibuka`);
    return session;
  };

  const handleSubmitShiftOpening = async (
    sessionId: string,
    payload: StockOpnameStagePayload
  ): Promise<void> => {
    const updated = await submitOpeningOpnameSessionDoc(
      sessionId,
      payload,
      stockItems,
      userProfile
    );
    setStockOpnameSessions((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    void logAuditEvent(userProfile, {
      action: 'stock_opname_session.opening',
      targetType: 'stockOpnameSessions',
      targetId: updated.id,
      summary: `Simpan Opname Datang ${updated.date}: ${updated.itemCount} item${updated.openingNote ? ` · ${updated.openingNote}` : ''}`,
    });
    showToast(`Opname Datang ${updated.date} disimpan. Lanjut ke Opname Pulang saat tutup shift.`);
  };

  const handleSubmitShiftClosing = async (
    sessionId: string,
    payload: StockOpnameStagePayload
  ): Promise<void> => {
    const updated = await submitClosingOpnameSessionDoc(
      sessionId,
      payload,
      stockItems,
      userProfile
    );
    setStockOpnameSessions((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    void logAuditEvent(userProfile, {
      action: 'stock_opname_session.submit',
      targetType: 'stockOpnameSessions',
      targetId: updated.id,
      summary: `Ajukan Opname Shift ${updated.date}: ${updated.itemCount} item (${updated.shortageCount} kurang, ${updated.surplusCount} lebih, ${updated.matchedCount} pas)${updated.closingNote ? ` · ${updated.closingNote}` : ''}`,
    });
    showToast(`Opname Shift ${updated.date} diajukan, menunggu persetujuan Owner`);
  };

  const handleToggleShiftBypass = async (
    sessionId: string,
    enabled: boolean
  ): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    try {
      const updated = await grantBypassOpeningOpnameSessionDoc(
        sessionId,
        enabled,
        userProfile
      );
      setStockOpnameSessions((prev) =>
        prev.map((s) => (s.id === updated.id ? updated : s))
      );
      showToast(
        enabled
          ? `Bypass Opname Datang diizinkan untuk ${updated.cashierName} (${updated.date})`
          : `Bypass Opname Datang dibatalkan untuk ${updated.cashierName}`
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  const handleApproveShiftSession = async (
    sessionId: string,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { session, log, updatedItems } = await approveStockOpnameSessionAtomic(
      sessionId,
      ownerNote,
      userProfile
    );
    const updatedMap = new Map(updatedItems.map((u) => [u.itemId, u]));
    setStockItems((prev) =>
      prev.map((item) => {
        const u = updatedMap.get(item.id);
        return u
          ? {
              ...item,
              currentStock: u.currentStock,
              updatedAt: u.updatedAt,
              updatedByUid: userProfile?.uid,
              updatedByName: userProfile?.name,
            }
          : item;
      })
    );
    setStockOpnameLogs((prev) =>
      [log, ...prev.filter((l) => l.id !== log.id)].sort((a, b) => {
        const byDate = (b.date || '').localeCompare(a.date || '');
        if (byDate !== 0) return byDate;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
    );
    setStockOpnameSessions((prev) =>
      prev.map((s) => (s.id === session.id ? session : s))
    );
    showToast(
      `Opname shift ${session.date} (${session.cashierName}) disetujui & stok diperbarui`
    );
  };

  const handleRejectShiftSession = async (
    sessionId: string,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await rejectStockOpnameSessionDoc(
      sessionId,
      ownerNote,
      userProfile
    );
    setStockOpnameSessions((prev) =>
      prev.map((s) => (s.id === updated.id ? updated : s))
    );
    showToast(`Opname shift ${updated.date} dikembalikan untuk cek ulang`);
  };

  const handleDeleteShiftSession = async (sessionId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    try {
      await deleteStockOpnameSessionDoc(sessionId, userProfile);
      setStockOpnameSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Arsip sesi opname shift dihapus');
    } catch (error) {
      showToast(error instanceof Error ? error.message : formatFirebaseErrorMessage(error));
    }
  };

  // Employee & Attendance CRUD handlers (Owner only -> Firestore + local cache)
  const handleRegisterCashier = async (
    payload: CashierRegistrationPayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const { profile, employee } = await registerCashierProfileAndEmployeeBatch(
      payload,
      employees,
      userProfile
    );
    setCashierUsers((prev) => {
      const filtered = prev.filter((u) => u.uid !== profile.uid);
      return [...filtered, profile].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    });
    setEmployees((prev) => {
      const filtered = prev.filter((e) => e.id !== employee.id && e.linkedUid !== profile.uid);
      const next = [...filtered, employee].sort((a, b) => a.name.localeCompare(b.name, 'id'));
      saveEmployees(next);
      return next;
    });
    void logAuditEvent(userProfile, {
      action: 'cashier.register',
      targetType: 'users',
      targetId: profile.uid,
      summary: `Daftarkan profil kasir "${profile.name}" (${profile.email})`,
    });
    showToast(`Profil kasir "${profile.name}" berhasil didaftarkan`);
  };

  const handleUpdateCashierAndWage = async (
    cashier: UserProfile,
    employee: EmployeeItem,
    oldName: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    await updateCashierProfileAndWageBatch(cashier, employee, oldName, userProfile);
    setCashierUsers((prev) =>
      prev
        .map((u) => (u.uid === cashier.uid ? cashier : u))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'))
    );
    setEmployees((prev) => {
      const exists = prev.some((e) => e.id === employee.id || e.linkedUid === cashier.uid);
      const next = (
        exists
          ? prev.map((e) =>
              e.id === employee.id || e.linkedUid === cashier.uid ? employee : e
            )
          : [...prev, employee]
      ).sort((a, b) => a.name.localeCompare(b.name, 'id'));
      saveEmployees(next);
      return next;
    });
    if (oldName !== cashier.name) {
      setEmployeeAttendance((prev) => {
        const next = prev.map((r) =>
          r.employeeId === employee.id
            ? { ...r, employeeName: cashier.name, userUid: cashier.uid }
            : r
        );
        saveEmployeeAttendance(next);
        return next;
      });
    }
    void logAuditEvent(userProfile, {
      action: 'cashier.update',
      targetType: 'users',
      targetId: cashier.uid,
      summary: `Perbarui profil & tarif kasir "${cashier.name}" (aktif: ${cashier.isActive ? 'ya' : 'tidak'})`,
    });
    showToast(`Profil & tarif "${cashier.name}" disimpan`);
  };

  const handleToggleCashierStockOpnamePermission = async (
    cashier: UserProfile,
    enabled: boolean
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    await updateCashierStockOpnamePermissionDoc(cashier, enabled, userProfile);
    setCashierUsers((prev) =>
      prev.map((u) =>
        u.uid === cashier.uid ? { ...u, canInputStockOpname: enabled } : u
      )
    );
    void logAuditEvent(userProfile, {
      action: 'cashier.stock_opname_permission',
      targetType: 'users',
      targetId: cashier.uid,
      summary: `${enabled ? 'Izinkan' : 'Tutup'} akses input Stock Opname untuk kasir "${cashier.name}"`,
    });
    showToast(
      enabled
        ? `Izin input Stock Opname diaktifkan untuk ${cashier.name}`
        : `Izin input Stock Opname dinonaktifkan untuk ${cashier.name}`
    );
  };

  const handleUpdateEmployee = (oldName: string, updated: EmployeeItem) => {
    if (!ensureOwnerWritable()) return;
    setEmployees((prev) => {
      const next = prev
        .map((e) => (e.id === updated.id ? updated : e))
        .sort((a, b) => a.name.localeCompare(b.name, 'id'));
      saveEmployees(next);
      return next;
    });
    if (oldName !== updated.name) {
      setEmployeeAttendance((prev) => {
        const next = prev.map((r) =>
          r.employeeId === updated.id ? { ...r, employeeName: updated.name } : r
        );
        saveEmployeeAttendance(next);
        return next;
      });
    }
    void renameEmployeeWithAttendanceSync(oldName, updated)
      .then(() => showToast(`Data karyawan "${updated.name}" diperbarui`))
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleDeleteEmployee = (employeeId: string) => {
    if (!ensureOwnerWritable()) return;
    const target = employees.find((e) => e.id === employeeId);
    setEmployees((prev) => {
      const next = prev.filter((e) => e.id !== employeeId);
      saveEmployees(next);
      return next;
    });
    setEmployeeAttendance((prev) => {
      const next = prev.filter((r) => r.employeeId !== employeeId);
      saveEmployeeAttendance(next);
      return next;
    });
    void deleteEmployeeWithAttendance(employeeId)
      .then(() => {
        if (target) showToast(`Karyawan "${target.name}" dihapus`);
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleSaveWageSettings = (nextWages: EmployeeWageSettings) => {
    if (!ensureOwnerWritable()) return;
    setEmployeeWages(nextWages);
    saveEmployeeWages(nextWages);
    void saveSettingsDoc({ employeeWages: nextWages }, uid ?? undefined)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'settings.wages',
          targetType: 'settings',
          targetId: 'app',
          summary: `Ubah upah default: Pokok Rp ${Math.round(nextWages.dailyWage).toLocaleString('id-ID')}, Makan Rp ${Math.round(nextWages.mealAllowance).toLocaleString('id-ID')}`,
        });
        showToast('Pengaturan upah default disimpan');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  const handleSaveAttendance = async (record: EmployeeAttendance): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    try {
      await upsertAttendanceDoc(record);
      setEmployeeAttendance((prev) => {
        const exists = prev.some((r) => r.id === record.id);
        const next = exists
          ? prev.map((r) => (r.id === record.id ? record : r))
          : [record, ...prev];
        saveEmployeeAttendance(next);
        return next;
      });
      void logAuditEvent(userProfile, {
        action: 'attendance_record.save',
        targetType: 'employeeAttendance',
        targetId: record.id,
        summary: `Simpan rekap upah "${record.employeeName}" (${record.date}) · Rp ${Math.round(record.total).toLocaleString('id-ID')}`,
      });
      showToast(`Catatan kehadiran "${record.employeeName}" disimpan`);
    } catch (error) {
      const message = formatFirebaseErrorMessage(error);
      showToast(message);
      throw new Error(message);
    }
  };

  const handleDeleteAttendance = (recordId: string) => {
    if (!ensureOwnerWritable()) return;
    const target = employeeAttendance.find((r) => r.id === recordId);
    setEmployeeAttendance((prev) => {
      const next = prev.filter((r) => r.id !== recordId);
      saveEmployeeAttendance(next);
      return next;
    });
    void deleteAttendanceDoc(recordId)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'attendance_record.delete',
          targetType: 'employeeAttendance',
          targetId: recordId,
          summary: `Hapus rekap upah ${target ? `"${target.employeeName}" (${target.date})` : recordId}`,
        });
        showToast('Catatan kehadiran dihapus');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Selfie Attendance Settings & Submissions handlers
  const handleSaveAttendanceSettings = async (next: AttendanceSettings): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const saved = await saveAttendanceSettingsDoc(next, userProfile);
    setAttendanceSettings(saved);
    saveAttendanceSettings(saved);
    void logAuditEvent(userProfile, {
      action: 'settings.attendance',
      targetType: 'settings',
      targetId: 'attendance',
      summary: `Pengaturan jam absen: ${saved.enabled ? 'Aktif' : 'Libur/Nonaktif'} · Mulai ${saved.startTime} (toleransi ${saved.lateToleranceMinutes}m)`,
    });
    showToast('Pengaturan jam absen disimpan ke Firestore');
  };

  const handleSubmitSelfAttendance = async (
    submission: AttendanceSubmission
  ): Promise<void> => {
    const saved = await createAttendanceSubmissionDoc(submission, userProfile);
    setAttendanceSubmissions((prev) => {
      const filtered = prev.filter((s) => s.id !== saved.id);
      return [saved, ...filtered].sort((a, b) =>
        (b.submittedAt || '').localeCompare(a.submittedAt || '')
      );
    });
    void logAuditEvent(userProfile, {
      action: 'attendance.submit',
      targetType: 'attendanceSubmissions',
      targetId: saved.id,
      summary: `Ajukan absen selfie (${saved.date})${saved.isLate ? ` · Telat ${saved.lateMinutes} menit` : ' · Tepat waktu'}`,
    });
    showToast('Pengajuan absen selfie terkirim, menunggu konfirmasi Owner');
  };

  const handleResubmitSelfAttendance = async (
    existing: AttendanceSubmission,
    nextSubmission: AttendanceSubmission
  ): Promise<void> => {
    const saved = await resubmitAttendanceSubmissionDoc(
      existing,
      nextSubmission,
      userProfile
    );
    setAttendanceSubmissions((prev) => {
      const filtered = prev.filter((s) => s.id !== saved.id);
      return [saved, ...filtered].sort((a, b) =>
        (b.submittedAt || '').localeCompare(a.submittedAt || '')
      );
    });
    void logAuditEvent(userProfile, {
      action: 'attendance_resubmitted',
      targetType: 'attendanceSubmissions',
      targetId: saved.id,
      summary: `Ajukan ulang absen selfie (${saved.date}) · Percobaan ke-${saved.attemptCount ?? 2}${saved.isLate ? ` · Telat ${saved.lateMinutes} menit` : ' · Tepat waktu'}`,
    });
    showToast(
      `Pengajuan ulang absen (percobaan ke-${saved.attemptCount ?? 2}) terkirim, menunggu konfirmasi Owner`
    );
  };

  const handleApproveSubmission = async (
    submission: AttendanceSubmission,
    attendanceRecord: EmployeeAttendance,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const meta = await approveAttendanceSubmissionBatch(
      submission,
      attendanceRecord,
      ownerNote,
      userProfile
    );
    setAttendanceSubmissions((prev) =>
      prev.map((s) =>
        s.id === submission.id
          ? {
              ...s,
              status: 'approved',
              employeeId: attendanceRecord.employeeId,
              employeeName: attendanceRecord.employeeName,
              dailyWage: attendanceRecord.dailyWage,
              mealAllowance: attendanceRecord.mealAllowance,
              incentive: attendanceRecord.incentive,
              total: attendanceRecord.total,
              ownerNote: meta.ownerNote,
              reviewedAt: meta.reviewedAt,
              reviewedBy: meta.reviewedBy,
              attendanceRecordId: attendanceRecord.id,
            }
          : s
      )
    );
    setEmployeeAttendance((prev) => {
      const exists = prev.some((r) => r.id === attendanceRecord.id);
      const next = exists
        ? prev.map((r) => (r.id === attendanceRecord.id ? attendanceRecord : r))
        : [attendanceRecord, ...prev];
      saveEmployeeAttendance(next);
      return next;
    });
    void logAuditEvent(userProfile, {
      action: 'attendance.approve',
      targetType: 'attendanceSubmissions',
      targetId: submission.id,
      summary: `Setujui absen "${attendanceRecord.employeeName}" (${submission.date}) · Upah Rp ${Math.round(attendanceRecord.total).toLocaleString('id-ID')}`,
    });
    triggerCelebration();
    showToast(`Absen ${attendanceRecord.employeeName} disetujui & masuk rekap upah`);
  };

  const handleRejectSubmission = async (
    submissionId: string,
    ownerNote: string
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const target = attendanceSubmissions.find((s) => s.id === submissionId);
    const meta = await rejectAttendanceSubmissionDoc(submissionId, ownerNote, userProfile);
    setAttendanceSubmissions((prev) =>
      prev.map((s) =>
        s.id === submissionId
          ? {
              ...s,
              status: 'rejected',
              ownerNote: meta.ownerNote,
              reviewedAt: meta.reviewedAt,
              reviewedBy: meta.reviewedBy,
            }
          : s
      )
    );
    void logAuditEvent(userProfile, {
      action: 'attendance.reject',
      targetType: 'attendanceSubmissions',
      targetId: submissionId,
      summary: `Tolak absen "${target?.employeeName || submissionId}"${ownerNote ? ` · Alasan: ${ownerNote}` : ''}`,
    });
    showToast('Pengajuan absen ditolak');
  };

  const handleDeleteSubmission = async (submissionId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = attendanceSubmissions.find((s) => s.id === submissionId);
    await deleteAttendanceSubmissionDoc(submissionId, userProfile);
    setAttendanceSubmissions((prev) => prev.filter((s) => s.id !== submissionId));
    void logAuditEvent(userProfile, {
      action: 'attendance.delete',
      targetType: 'attendanceSubmissions',
      targetId: submissionId,
      summary: `Hapus pengajuan absen "${target?.employeeName || submissionId}"`,
    });
    showToast('Pengajuan absen dihapus');
  };

  // Owner Settings handlers: Password reset & Kasir notes CRUD
  const handleResetCashierPassword = async (
    cashier: UserProfile
  ): Promise<ResetPasswordResult> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const res = await resetCashierPasswordOrFallback(cashier, userProfile);
    setCashierUsers((prev) =>
      prev.map((u) =>
        u.uid === cashier.uid
          ? {
              ...u,
              mustChangePassword: res.mustChangePassword,
              resetRequestedAt: res.resetRequestedAt,
              resetCompletedAt: res.resetCompletedAt,
              resetRequestedBy: userProfile?.name || userProfile?.email || userProfile?.uid || null,
            }
          : u
      )
    );
    showToast(res.message);
    return res;
  };

  const handleCreateKasirNote = async (payload: KasirNotePayload): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const created = await createKasirNoteDoc(payload, userProfile);
    setKasirNotes((prev) => [created, ...prev.filter((n) => n.id !== created.id)]);
    void logAuditEvent(userProfile, {
      action: 'kasir_note.create',
      targetType: 'kasirNotes',
      targetId: created.id,
      summary: `Buat catatan kasir "${created.title}" (target: ${created.targetType === 'all' ? 'Semua Kasir' : created.targetName || created.targetUid})`,
    });
    showToast(`Catatan "${created.title}" ditambahkan`);
  };

  const handleUpdateKasirNote = async (
    existing: KasirNote,
    payload: KasirNotePayload
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const updated = await updateKasirNoteDoc(existing, payload, userProfile);
    setKasirNotes((prev) =>
      prev
        .map((n) => (n.id === updated.id ? updated : n))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
    );
    void logAuditEvent(userProfile, {
      action: 'kasir_note.update',
      targetType: 'kasirNotes',
      targetId: updated.id,
      summary: `Edit catatan kasir "${updated.title}" (aktif: ${updated.isActive ? 'ya' : 'tidak'})`,
    });
    showToast(`Catatan "${updated.title}" diperbarui`);
  };

  const handleDeleteKasirNote = async (noteId: string): Promise<void> => {
    if (!ensureOwnerWritable()) return;
    const target = kasirNotes.find((n) => n.id === noteId);
    try {
      await deleteKasirNoteDoc(noteId, userProfile);
      setKasirNotes((prev) => prev.filter((n) => n.id !== noteId));
      void logAuditEvent(userProfile, {
        action: 'kasir_note.delete',
        targetType: 'kasirNotes',
        targetId: noteId,
        summary: `Hapus catatan kasir "${target?.title || noteId}"`,
      });
      showToast('Catatan kasir dihapus');
    } catch (error) {
      showToast(formatFirebaseErrorMessage(error));
    }
  };

  // Settings handlers (Paper Size & QRIS)
  const handleChangePaperSize = (size: ThermalPaperSize) => {
    setPaperSize(size);
    savePaperSize(size);
    if (isOwnerRole) {
      void saveSettingsDoc({ paperSize: size }, uid ?? undefined)
        .then(() => {
          void logAuditEvent(userProfile, {
            action: 'settings.paper',
            targetType: 'settings',
            targetId: 'app',
            summary: `Ubah ukuran kertas struk menjadi ${size}`,
          });
        })
        .catch(() => {
          // Silent fallback to local cache for non-critical preference
        });
    }
  };

  const handleRequestOpenQrisSettings = () => {
    if (!isOwnerRole) {
      showToast('Pengaturan QRIS khusus akun Owner.');
      return;
    }
    setQrisModalOpen(true);
  };

  const handleSaveQris = (dataUrl: string | null) => {
    if (!ensureOwnerWritable()) return;
    setQrisImage(dataUrl);
    saveQrisImage(dataUrl);
    void saveSettingsDoc({ qrisImage: dataUrl }, uid ?? undefined)
      .then(() => {
        void logAuditEvent(userProfile, {
          action: 'settings.qris',
          targetType: 'settings',
          targetId: 'app',
          summary: dataUrl ? 'Perbarui gambar QRIS toko' : 'Reset gambar QRIS ke default',
        });
        showToast(dataUrl ? 'Gambar QRIS disimpan ke Firestore' : 'QRIS direset ke default');
      })
      .catch((error) => showToast(formatFirebaseErrorMessage(error)));
  };

  // Self-service Owner & Kasir Profile & Password handlers (isolated to own users/{uid})
  const handleUpdateMyProfile = async (payload: SelfProfileUpdatePayload): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      const msg = 'Sesi akun tidak aktif.';
      showToast(msg);
      throw new Error(msg);
    }
    try {
      const saved = await updateMyProfileDoc(userProfile, payload);
      setUserProfile((prev) =>
        prev
          ? {
              ...prev,
              name: saved.name,
              photoUrl: saved.photoUrl,
              socialLinks: saved.socialLinks,
            }
          : prev
      );
      showToast('Profil akun berhasil diperbarui');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal menyimpan profil ke Firestore.';
      showToast(msg);
      throw error instanceof Error ? error : new Error(msg);
    }
  };

  const handleUpdateMyBankInfo = async (bankInfo: BankInfo): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      const msg = 'Sesi akun tidak aktif.';
      showToast(msg);
      throw new Error(msg);
    }
    try {
      const saved = await updateMyBankInfoDoc(userProfile, bankInfo);
      setUserProfile((prev) => (prev ? { ...prev, bankInfo: saved } : prev));
      showToast('Rekening pencairan berhasil disimpan');
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal menyimpan rekening ke Firestore.';
      showToast(msg);
      throw error instanceof Error ? error : new Error(msg);
    }
  };

  const handleChangeOwnPassword = async (
    currentPassword: string,
    newPassword: string
  ): Promise<void> => {
    if (!userProfile || !userProfile.isActive) {
      throw new Error('Sesi akun tidak aktif.');
    }
    await changeOwnPassword(userProfile, currentPassword, newPassword);
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            mustChangePassword: false,
          }
        : prev
    );
    showToast('Password akun berhasil diperbarui');
  };

  // Owner-only Auto Lock Screen handlers
  const handleSaveSecuritySettings = async (
    next: Pick<SecuritySettings, 'autoLockEnabled' | 'autoLockMinutes'>
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const saved = await saveSecuritySettingsDoc(next, userProfile);
    setSecuritySettings(saved);
    saveSecuritySettings(saved);
    resetIdleTimer();
    void logAuditEvent(userProfile, {
      action: 'settings.security',
      targetType: 'settings',
      targetId: 'security',
      summary: `Pengaturan kunci layar otomatis: ${saved.autoLockEnabled ? `Aktif (${saved.autoLockMinutes} menit)` : 'Nonaktif'}`,
    });
    showToast('Pengaturan kunci layar disimpan');
  };

  const handleSaveIncentiveSettings = async (
    next: Pick<
      IncentiveSettings,
      'enabled' | 'startTime' | 'endTime' | 'ratePerCup' | 'excludedCategories'
    >
  ): Promise<void> => {
    if (!ensureOwnerWritable()) {
      throw new Error('Aksi ini hanya dapat dilakukan oleh akun Owner.');
    }
    const saved = await saveIncentiveSettingsDoc(next, userProfile);
    setIncentiveSettings(saved);
    void logAuditEvent(userProfile, {
      action: 'settings.incentive',
      targetType: 'settings',
      targetId: 'incentive',
      summary: `Pengaturan insentif cup: ${saved.enabled ? 'Aktif' : 'Nonaktif'} (${saved.startTime}–${saved.endTime} WIB, Rp ${saved.ratePerCup.toLocaleString('id-ID')}/cup, ${saved.excludedCategories.length} kategori dikecualikan)`,
    });
    showToast('Pengaturan Insentif Cup disimpan');
  };

  const handleLockOwnerNow = () => {
    if (!ensureOwnerWritable()) return;
    setIsOwnerLocked(true);
    void logAuditEvent(userProfile, {
      action: 'owner.lock',
      targetType: 'auth',
      targetId: userProfile?.uid || 'owner',
      summary: `Owner "${userProfile?.name || 'Owner'}" mengunci layar secara manual`,
    });
  };

  const handleUnlockOwner = async (password: string): Promise<void> => {
    if (!userProfile || !isOwnerRole) {
      throw new Error('Sesi Owner tidak valid.');
    }
    await verifyOwnerPasswordForUnlock(userProfile, password);
    setIsOwnerLocked(false);
    resetIdleTimer();
    void logAuditEvent(userProfile, {
      action: 'owner.unlock',
      targetType: 'auth',
      targetId: userProfile.uid,
      summary: `Owner "${userProfile.name}" membuka kunci layar dengan verifikasi password`,
    });
    showToast('Layar berhasil dibuka');
  };

  // First screen gate: single-step Firebase Auth Email/Password + users/{uid} role check
  if (!firebaseUser || !isStaffActive) {
    return (
      <IntroGate
        authLoading={authLoading}
        firebaseUser={firebaseUser ? { uid: firebaseUser.uid, email: firebaseUser.email } : null}
        profileMissing={profileMissing}
        profileError={profileError}
        userProfile={userProfile}
        onSignInEmail={handleSignInEmail}
        onSignOut={handleSignOut}
        onRetryProfile={handleRetryProfile}
      />
    );
  }

  const pendingStockOpnameCount = isOwnerRole
    ? stockOpnameSubmissions.filter((s) => s.status === 'pending').length +
      stockOpnameSessions.filter((s) => s.status === 'pending_approval').length
    : 0;

  type NavDropdownItem = {
    key: string;
    tab: AppTab;
    label: string;
    icon: typeof Store;
    stockSubTab?: 'opname' | 'history';
  };
  type NavDropdownGroup = {
    id: string;
    label: string;
    icon: typeof Store;
    items: NavDropdownItem[];
  };

  const handleSelectNavDropdownItem = (item: NavDropdownItem, mobile = false) => {
    if (item.stockSubTab) {
      setStockNavRequest({ tab: item.stockSubTab, nonce: Date.now() });
      setActiveStockSubTab(item.stockSubTab);
    }
    setActiveTab(item.tab);
    if (mobile) {
      setOpenMobileOwnerNavGroup(null);
    } else {
      setOpenOwnerNavGroup(null);
    }
  };

  const isNavDropdownItemActive = (item: NavDropdownItem): boolean => {
    if (item.tab !== activeTab) return false;
    if (item.stockSubTab) {
      return activeStockSubTab === item.stockSubTab;
    }
    return true;
  };

  const kasirNavGroups: NavDropdownGroup[] = [
    {
      id: 'kasir-stok',
      label: 'Stok',
      icon: Package,
      items: [
        {
          key: 'kasir-stok-opname',
          tab: 'stok',
          label: 'Stock Opname',
          icon: ClipboardCheck,
          stockSubTab: 'opname',
        },
        {
          key: 'kasir-stok-riwayat',
          tab: 'stok',
          label: 'Riwayat Opname',
          icon: History,
          stockSubTab: 'history',
        },
      ],
    },
    {
      id: 'kasir-akun',
      label: 'Akun',
      icon: Users,
      items: [
        { key: 'kasir-akun-karyawan', tab: 'karyawan', label: 'Karyawan / Absensi', icon: Users },
        { key: 'kasir-akun-pengaturan', tab: 'pengaturan', label: 'Pengaturan', icon: Settings },
      ],
    },
  ];

  const ownerNavGroups: NavDropdownGroup[] = [
    {
      id: 'operasional',
      label: 'Operasional',
      icon: Store,
      items: [
        { key: 'kasir', tab: 'kasir', label: 'Kasir', icon: Store },
        { key: 'pesanan', tab: 'pesanan', label: 'Pesanan', icon: ClipboardList },
        { key: 'menu', tab: 'menu', label: 'Menu', icon: UtensilsCrossed },
      ],
    },
    {
      id: 'keuangan',
      label: 'Keuangan',
      icon: Wallet,
      items: [
        { key: 'dompet', tab: 'dompet', label: 'Dompet', icon: Wallet },
        { key: 'laporan', tab: 'laporan', label: 'Laporan', icon: BarChart3 },
      ],
    },
    {
      id: 'manajemen',
      label: 'Manajemen',
      icon: Package,
      items: [
        { key: 'stok', tab: 'stok', label: 'Stock Opname', icon: Package },
        { key: 'karyawan', tab: 'karyawan', label: 'Karyawan', icon: Users },
        { key: 'insentif', tab: 'insentif', label: 'Insentif Cup', icon: CupSoda },
        { key: 'pengaturan', tab: 'pengaturan', label: 'Pengaturan', icon: Settings },
      ],
    },
  ];
  const activeNavGroups = isOwnerRole ? ownerNavGroups : kasirNavGroups;
  const activeMobileNavGroup =
    activeNavGroups.find((g) => g.id === openMobileOwnerNavGroup) ?? null;

  const syncErrorEntries = Object.entries(syncErrors);
  const permissionDeniedCollections = syncErrorEntries
    .filter(([, entry]) => entry.isPermissionDenied)
    .map(([source]) => source);
  const effectiveConnectionStatus: ConnectionStatus =
    connectionStatus === 'offline'
      ? 'offline'
      : syncErrorEntries.length > 0
        ? 'error'
        : connectionStatus;
  const lastSyncError =
    permissionDeniedCollections.length > 0
      ? isOwnerRole
        ? `Izin Firestore ditolak (${permissionDeniedCollections.join(', ')}). Klik "Salin Rules", lalu tempel & Publish di Firebase Console (sekop-f4079 → Firestore Database → Rules).`
        : `Izin Firestore ditolak (${permissionDeniedCollections.join(', ')}). Minta Owner mempublikasikan Firestore Rules terbaru di Firebase Console (sekop-f4079).`
      : syncErrorEntries[0]?.[1]?.message ?? null;

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(firebaseUser.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      showToast(`UID: ${firebaseUser.uid}`);
    }
  };

  const handleCopyRules = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopiedRules(true);
      showToast('Isi firestore.rules disalin! Tempel & Publish di Firebase Console.');
      window.setTimeout(() => setCopiedRules(false), 2500);
    } catch {
      showToast('Gagal menyalin otomatis. Salin dari file firestore.rules.');
    }
  };

  const statusMeta =
    effectiveConnectionStatus === 'online'
      ? {
          label: 'Online',
          cls: 'border-[#CCFBF1] bg-[#F0FDFA] text-[#0F766E]',
          icon: <Wifi className="h-3.5 w-3.5" />,
        }
      : effectiveConnectionStatus === 'connecting'
        ? {
            label: 'Sinkron...',
            cls: 'border-[#E5E7EB] bg-[#F9FAFB] text-[#4B5563]',
            icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
          }
        : effectiveConnectionStatus === 'error'
          ? {
              label: 'Error Sync',
              cls: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
              icon: <AlertCircle className="h-3.5 w-3.5" />,
            }
          : {
              label: 'Offline',
              cls: 'border-[#FDE68A] bg-[#FEF3C7] text-[#B45309]',
              icon: <WifiOff className="h-3.5 w-3.5" />,
            };

  const lockedOwnerActive = Boolean(isOwnerRole && isOwnerLocked && userProfile);

  return (
    <>
      <div
        className="flex min-h-screen flex-col bg-[#F6F7F8] text-[#111827]"
        inert={lockedOwnerActive ? true : undefined}
        aria-hidden={lockedOwnerActive ? true : undefined}
      >
      {/* Sticky Top Header (3-zone contract) */}
      <header className="no-print sticky top-0 z-40 h-[61px] border-b border-[#E5E7EB] bg-white/95 backdrop-blur-sm print:hidden">
        <div className="mx-auto flex h-full w-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-4 lg:gap-6 lg:px-6">
          {/* Zone 1: Single-line Brand */}
          <button
            type="button"
            onClick={() => {
              setOpenOwnerNavGroup(null);
              setOpenMobileOwnerNavGroup(null);
              setActiveTab(isOwnerRole ? 'dashboard' : 'kasir');
            }}
            className="flex shrink-0 items-center gap-2 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F766E] sm:gap-2.5"
          >
            <SekopLogo className="h-8 w-8 shrink-0" />
            <span className="font-display text-lg font-bold tracking-tight text-[#111827] sm:text-xl">
              Sekop
            </span>
          </button>

          {/* Zone 2: Primary navigation tabs (desktop) */}
          {isOwnerRole ? (
            <nav
              ref={ownerNavRef}
              className="hidden shrink-0 items-center gap-2.5 md:flex lg:gap-6"
              aria-label="Navigasi utama owner"
            >
              <button
                type="button"
                aria-current={activeTab === 'dashboard' ? 'page' : undefined}
                onClick={() => {
                  setOpenOwnerNavGroup(null);
                  setActiveTab('dashboard');
                }}
                className={`relative flex h-[61px] shrink-0 items-center gap-1.5 whitespace-nowrap px-1 text-sm font-semibold transition-colors ${
                  activeTab === 'dashboard'
                    ? 'text-[#0F766E]'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                <span>Dashboard</span>
                {activeTab === 'dashboard' && (
                  <span
                    className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#0F766E]"
                    aria-hidden="true"
                  />
                )}
              </button>

              {ownerNavGroups.map((group) => {
                const isGroupOpen = openOwnerNavGroup === group.id;
                const isGroupActive = group.items.some((sub) => sub.tab === activeTab);
                const isLastGroup = group.id === 'manajemen';
                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isGroupOpen}
                      aria-haspopup="menu"
                      onClick={() =>
                        setOpenOwnerNavGroup((prev) =>
                          prev === group.id ? null : group.id
                        )
                      }
                      className={`relative flex h-[61px] shrink-0 items-center gap-1 whitespace-nowrap px-1 text-sm font-semibold transition-colors lg:gap-1.5 ${
                        isGroupActive || isGroupOpen
                          ? 'text-[#0F766E]'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          isGroupOpen ? 'rotate-180 text-[#0F766E]' : 'text-[#6B7280]'
                        }`}
                      />
                      {isGroupActive && (
                        <span
                          className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#0F766E]"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {isGroupOpen && (
                      <div
                        role="menu"
                        aria-label={`Menu ${group.label}`}
                        className={`animate-sekop-dropdown absolute top-[calc(100%-1px)] z-50 min-w-[205px] rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl ${
                          isLastGroup ? 'right-0 lg:right-auto lg:left-0' : 'left-0'
                        }`}
                      >
                        {group.items.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = isNavDropdownItemActive(sub);
                          return (
                            <button
                              key={sub.key}
                              type="button"
                              role="menuitem"
                              onClick={() => handleSelectNavDropdownItem(sub, false)}
                              className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
                                isSubActive
                                  ? 'bg-[#F0FDFA] text-[#0F766E]'
                                  : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]'
                              }`}
                            >
                              <SubIcon
                                className={`h-4 w-4 shrink-0 ${
                                  isSubActive ? 'text-[#0F766E]' : 'text-[#6B7280]'
                                }`}
                              />
                              <span className="whitespace-nowrap">{sub.label}</span>
                              {sub.tab === 'stok' && pendingStockOpnameCount > 0 && (
                                <span className="ml-auto rounded-full bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                                  {pendingStockOpnameCount}
                                </span>
                              )}
                              {isSubActive && !(sub.tab === 'stok' && pendingStockOpnameCount > 0) && (
                                <span
                                  className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          ) : (
            <nav
              ref={ownerNavRef}
              className="hidden shrink-0 items-center gap-2.5 md:flex lg:gap-6"
              aria-label="Navigasi utama kasir"
            >
              {(
                [
                  {
                    id: 'kasir' as AppTab,
                    label: 'Kasir',
                    isActive: activeTab === 'kasir' || activeTab === 'pesanan',
                  },
                  {
                    id: 'dompet' as AppTab,
                    label: 'Dompet',
                    isActive: activeTab === 'dompet',
                  },
                ]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-current={item.isActive ? 'page' : undefined}
                  onClick={() => {
                    setOpenOwnerNavGroup(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative flex h-[61px] shrink-0 items-center gap-1.5 whitespace-nowrap px-1 text-sm font-semibold transition-colors ${
                    item.isActive
                      ? 'text-[#0F766E]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.isActive && (
                    <span
                      className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#0F766E]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}

              {kasirNavGroups.map((group) => {
                const isGroupOpen = openOwnerNavGroup === group.id;
                const isGroupActive = group.items.some((sub) => sub.tab === activeTab);
                const isLastGroup = group.id === 'kasir-akun';
                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      aria-expanded={isGroupOpen}
                      aria-haspopup="menu"
                      onClick={() =>
                        setOpenOwnerNavGroup((prev) =>
                          prev === group.id ? null : group.id
                        )
                      }
                      className={`relative flex h-[61px] shrink-0 items-center gap-1 whitespace-nowrap px-1 text-sm font-semibold transition-colors lg:gap-1.5 ${
                        isGroupActive || isGroupOpen
                          ? 'text-[#0F766E]'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      <span>{group.label}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-150 ${
                          isGroupOpen ? 'rotate-180 text-[#0F766E]' : 'text-[#6B7280]'
                        }`}
                      />
                      {isGroupActive && (
                        <span
                          className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#0F766E]"
                          aria-hidden="true"
                        />
                      )}
                    </button>

                    {isGroupOpen && (
                      <div
                        role="menu"
                        aria-label={`Menu ${group.label}`}
                        className={`animate-sekop-dropdown absolute top-[calc(100%-1px)] z-50 min-w-[215px] rounded-xl border border-[#E5E7EB] bg-white p-1.5 shadow-xl ${
                          isLastGroup ? 'right-0 lg:right-auto lg:left-0' : 'left-0'
                        }`}
                      >
                        {group.items.map((sub) => {
                          const SubIcon = sub.icon;
                          const isSubActive = isNavDropdownItemActive(sub);
                          return (
                            <button
                              key={sub.key}
                              type="button"
                              role="menuitem"
                              onClick={() => handleSelectNavDropdownItem(sub, false)}
                              className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors ${
                                isSubActive
                                  ? 'bg-[#F0FDFA] text-[#0F766E]'
                                  : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]'
                              }`}
                            >
                              <SubIcon
                                className={`h-4 w-4 shrink-0 ${
                                  isSubActive ? 'text-[#0F766E]' : 'text-[#6B7280]'
                                }`}
                              />
                              <span className="whitespace-nowrap">{sub.label}</span>
                              {isSubActive && (
                                <span
                                  className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#0F766E]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Install button + Active User Name + Bell Notifications + Connection status + Logout button */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <PWAInstallButton />

            {userProfile?.name && (
              <div
                className="flex items-center gap-2"
                title={`${userProfile.name} (${userProfile.role})`}
              >
                {userProfile.photoUrl && !headerAvatarBroken && (
                  <button
                    type="button"
                    onClick={() => setHeaderAvatarLightboxOpen(true)}
                    className="h-7 w-7 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[#E5E7EB] transition-all hover:ring-2 hover:ring-[#0F766E]/40 focus:ring-2 focus:ring-[#0F766E]/50 focus:outline-none"
                    aria-label="Lihat foto profil"
                    title="Lihat Foto"
                  >
                    <img
                      src={userProfile.photoUrl}
                      alt={userProfile.name}
                      onError={() => setHeaderAvatarBroken(true)}
                      className="h-full w-full object-cover"
                    />
                  </button>
                )}
                <span className="hidden max-w-[130px] truncate text-xs font-semibold text-[#374151] xl:inline">
                  {userProfile.name}
                </span>
              </div>
            )}

            <AnnouncementsPopover
              announcements={announcements}
              lastSeenAt={lastSeenAnnouncementAt}
              userProfile={userProfile}
              onMarkAllRead={handleMarkAllAnnouncementsRead}
              onCreateAnnouncement={handleCreateAnnouncement}
              onUpdateAnnouncement={handleUpdateAnnouncement}
              onDeleteAnnouncement={handleDeleteAnnouncement}
              onBeforeOpen={() => {
                setOpenOwnerNavGroup(null);
                setOpenMobileOwnerNavGroup(null);
              }}
            />

            <span
              className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap sm:px-2.5 ${statusMeta.cls}`}
              title={lastSyncError || `Role aktif: ${userProfile?.role ?? '-'}`}
            >
              {effectiveConnectionStatus === 'online' ? (
                <span className="relative flex h-2 w-2 shrink-0 items-center justify-center">
                  <span
                    className="animate-sekop-dot-halo absolute inline-flex h-full w-full rounded-full bg-[#10B981]"
                    aria-hidden="true"
                  />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
                </span>
              ) : (
                statusMeta.icon
              )}
              <span className="hidden sm:inline">{statusMeta.label}</span>
            </span>

            {isOwnerRole && (
              <button
                type="button"
                onClick={() => {
                  setOpenMobileOwnerNavGroup(null);
                  setActiveTab('pengaturan');
                }}
                className={`inline-flex h-[36px] w-[36px] items-center justify-center rounded-lg border transition-all duration-150 active:scale-[0.98] md:hidden ${
                  activeTab === 'pengaturan'
                    ? 'border-[#0F766E] bg-[#F0FDFA] text-[#0F766E]'
                    : 'border-[#E5E7EB] bg-white text-[#4B5563] hover:bg-[#F3F4F6]'
                }`}
                aria-label="Pengaturan Owner"
                title="Pengaturan"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setOpenOwnerNavGroup(null);
                setOpenMobileOwnerNavGroup(null);
                setLogoutConfirmOpen(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E7EB] bg-white px-3 text-xs font-semibold text-[#111827] transition-all duration-150 hover:bg-[#F3F4F6] active:scale-[0.98]"
              title={`Logout (${userProfile?.email ?? ''} · ${userProfile?.role ?? '-'})`}
            >
              <LogOut className="h-3.5 w-3.5 text-[#4B5563]" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Password change reminder banner for kasir flagged by Owner */}
      {!isOwnerRole && userProfile?.mustChangePassword && (
        <div
          role="status"
          className="no-print border-b border-[#FDE68A] bg-[#FFFBEB] px-4 py-2 text-xs font-medium text-[#92400E] print:hidden"
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-2 text-center">
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span>
              Owner meminta Anda mengganti password akun demi keamanan.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('pengaturan')}
              className="inline-flex min-h-[24px] items-center rounded-md border border-[#D97706] bg-white px-2 text-[11px] font-semibold text-[#92400E] transition-colors hover:bg-[#FEF3C7]"
            >
              Ganti sekarang
            </button>
          </div>
        </div>
      )}

      {/* Offline / Sync Warning Strip (only when offline or Firestore error) */}
      {(effectiveConnectionStatus === 'offline' || effectiveConnectionStatus === 'error') && (
        <div
          role="status"
          className={`no-print border-b px-4 py-2 text-xs font-semibold print:hidden ${
            effectiveConnectionStatus === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
          }`}
        >
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-center gap-2 text-center">
            <span>
              {effectiveConnectionStatus === 'offline'
                ? 'Mode Offline: Menampilkan data cache perangkat. Perubahan akan tersinkronisasi saat koneksi kembali.'
                : lastSyncError ||
                  'Terjadi kendala sinkronisasi Firestore. Menampilkan data cache sementara.'}
            </span>
            {effectiveConnectionStatus === 'error' &&
              permissionDeniedCollections.length > 0 &&
              isOwnerRole && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyRules()}
                    className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-[#B91C1C] bg-[#B91C1C] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#991B1B]"
                  >
                    {copiedRules ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedRules ? 'Rules Disalin' : 'Salin Rules'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyUid()}
                    className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-[#FCA5A5] bg-white px-2 text-[11px] font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                  >
                    {copiedUid ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUid ? 'UID Disalin' : 'Salin UID'}</span>
                  </button>
                </div>
              )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex flex-1 flex-col">
        <div key={activeTab} className="animate-sekop-page flex flex-1 flex-col">
        {activeTab === 'dashboard' &&
          (isOwnerRole ? (
            <OwnerDashboardView
              userProfile={userProfile}
              transactions={transactions}
              menuItems={menuItems}
              wallets={wallets}
              walletTransactions={walletTransactions}
              employees={employees}
              employeeAttendance={employeeAttendance}
              attendanceSubmissions={attendanceSubmissions}
              onNavigate={setActiveTab}
              onReprintTransaction={(trx) =>
                setActiveReceipt({ transaction: trx, mode: 'reprint' })
              }
              onUpdateTransaction={handleUpdateTransaction}
              ownerNotes={ownerNotes}
              onCreateOwnerNote={handleCreateOwnerNote}
              onUpdateOwnerNote={handleUpdateOwnerNote}
              onDeleteOwnerNote={handleDeleteOwnerNote}
              approvalRequests={approvalRequests}
              onApproveDeleteRequest={handleApproveDeleteRequest}
              onRejectDeleteRequest={handleRejectDeleteRequest}
              onApproveEditRequest={handleApproveEditRequest}
              onRejectEditRequest={handleRejectEditRequest}
              withdrawRequests={allWithdrawRequests}
              onApproveWithdrawRequest={handleApproveWithdrawRequest}
              onRejectWithdrawRequest={handleRejectWithdrawRequest}
            />
          ) : (
            <OwnerAccessDenied featureName="Dashboard Owner" userProfile={userProfile} />
          ))}

        {activeTab === 'kasir' && (
          <PosView
            menuItems={menuItems}
            categories={categories}
            cart={cart}
            qrisImage={qrisImage}
            userProfile={userProfile}
            kasirNotes={!isOwnerRole ? myKasirNotes : []}
            onAddToCart={handleAddToCart}
            onUpdateQty={handleUpdateQty}
            onRemoveFromCart={handleRemoveFromCart}
            onClearCart={handleClearCart}
            onCompleteTransaction={handleCompleteTransaction}
            onOpenQrisSettings={handleRequestOpenQrisSettings}
            mobileCartOpen={mobileCartOpen}
            setMobileCartOpen={setMobileCartOpen}
            resetSignal={resetSignal}
            onOpenOrders={!isOwnerRole ? () => setActiveTab('pesanan') : undefined}
          />
        )}

        {activeTab === 'pesanan' && (
          <OrdersView
            transactions={transactions}
            menuItems={menuItems}
            userProfile={userProfile}
            approvalRequests={approvalRequests}
            onReprintTransaction={(trx) =>
              setActiveReceipt({ transaction: trx, mode: 'reprint' })
            }
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
            onRequestDeleteTransaction={handleRequestDeleteTransaction}
            onRequestEditTransaction={handleRequestEditTransaction}
          />
        )}

        {activeTab === 'menu' && (
          <MenuManagerView
            menuItems={menuItems}
            categories={categories}
            userProfile={userProfile}
            onAddMenu={handleAddMenu}
            onUpdateMenu={handleUpdateMenu}
            onDeleteMenu={handleDeleteMenu}
            onToggleAvailability={handleToggleAvailability}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onSwapCategoryOrder={handleSwapCategoryOrder}
            onSeedSekopData={handleSeedSekopData}
            seeding={seeding}
          />
        )}

        {activeTab === 'dompet' &&
          (isOwnerRole ? (
            <WalletView
              wallets={wallets}
              walletTransactions={walletTransactions}
              walletNotes={walletNotes}
              expenseCategories={expenseCategories}
              userProfile={userProfile}
              onAddWallet={handleAddWallet}
              onUpdateWallet={handleUpdateWallet}
              onDeleteWallet={handleDeleteWallet}
              onAddWalletTransaction={handleAddWalletTransaction}
              onUpdateWalletTransaction={handleUpdateWalletTransaction}
              onDeleteWalletTransaction={handleDeleteWalletTransaction}
              onTransferBetweenWallets={handleTransferBetweenWallets}
              onTransferToCashierWallet={handleTransferToCashierWallet}
              onAddExpenseCategory={handleAddExpenseCategory}
              onCreateWalletNote={handleCreateWalletNote}
              onUpdateWalletNote={handleUpdateWalletNote}
              onDeleteWalletNote={handleDeleteWalletNote}
              cashierUsers={cashierUsers}
              cashierWallets={allCashierWallets}
              cashierWalletMutations={allCashierWalletMutations}
              withdrawRequests={allWithdrawRequests}
              employees={employees}
              employeeAttendance={employeeAttendance}
              attendanceSubmissions={attendanceSubmissions}
              onRecordCashierWalletMutation={handleRecordCashierWalletMutation}
              onApproveWithdrawRequest={handleApproveWithdrawRequest}
              onRejectWithdrawRequest={handleRejectWithdrawRequest}
            />
          ) : userProfile && userProfile.isActive && userProfile.role === 'kasir' ? (
            <CashierWalletView
              userProfile={userProfile}
              wallet={myCashierWallet}
              mutations={myCashierWalletMutations}
              withdrawRequests={myWithdrawRequests}
              onSubmitWithdrawRequest={handleSubmitWithdrawRequest}
              onOpenBankSettings={handleOpenBankSettings}
            />
          ) : (
            <OwnerAccessDenied featureName="Dompet" userProfile={userProfile} />
          ))}

        {activeTab === 'stok' &&
          (isStaffActive && userProfile ? (
            <StockOpnameView
              stockItems={stockItems}
              stockOpnameLogs={stockOpnameLogs}
              stockOpnameSubmissions={stockOpnameSubmissions}
              userProfile={userProfile}
              onCreateStockItem={handleCreateStockItem}
              onUpdateStockItem={handleUpdateStockItem}
              onDeleteStockItem={handleDeleteStockItem}
              onSubmitStockOpname={handleSubmitStockOpname}
              onSubmitStockOpnameSubmission={handleSubmitStockOpnameSubmission}
              onApproveStockOpnameSubmission={handleApproveStockOpnameSubmission}
              onRejectStockOpnameSubmission={handleRejectStockOpnameSubmission}
              onDeleteStockOpnameSubmission={handleDeleteStockOpnameSubmission}
              onDeleteStockOpnameLog={handleDeleteStockOpnameLog}
              requestedSubTab={stockNavRequest}
              onSubTabChange={setActiveStockSubTab}
              cashierUsers={isOwnerRole ? cashierUsers : undefined}
              onToggleCashierStockOpnamePermission={
                isOwnerRole ? handleToggleCashierStockOpnamePermission : undefined
              }
              stockOpnameSessions={stockOpnameSessions}
              stockItemsError={syncErrors.stockItems?.message ?? null}
              onOpenShiftSession={handleOpenShiftSession}
              onSubmitShiftOpening={handleSubmitShiftOpening}
              onSubmitShiftClosing={handleSubmitShiftClosing}
              onApproveShiftSession={handleApproveShiftSession}
              onRejectShiftSession={handleRejectShiftSession}
              onToggleShiftBypass={handleToggleShiftBypass}
              onDeleteShiftSession={handleDeleteShiftSession}
            />
          ) : (
            <OwnerAccessDenied featureName="Stock Opname" userProfile={userProfile} />
          ))}

        {activeTab === 'laporan' && (
          <ReportView
            transactions={transactions}
            menuItems={menuItems}
            userProfile={userProfile}
            onOpenQrisSettings={() => setQrisModalOpen(true)}
            onReprintTransaction={(trx) =>
              setActiveReceipt({ transaction: trx, mode: 'reprint' })
            }
            onUpdateTransaction={handleUpdateTransaction}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {activeTab === 'karyawan' && (
          <EmployeeView
            employees={employees}
            cashierUsers={cashierUsers}
            attendanceRecords={isOwnerRole ? employeeAttendance : myAttendanceRecords}
            wageSettings={employeeWages}
            attendanceSettings={attendanceSettings}
            attendanceSubmissions={attendanceSubmissions}
            myEmployeeDoc={myEmployeeDoc}
            userProfile={userProfile}
            onRegisterCashier={handleRegisterCashier}
            onUpdateCashierAndWage={handleUpdateCashierAndWage}
            onToggleCashierStockOpnamePermission={
              isOwnerRole ? handleToggleCashierStockOpnamePermission : undefined
            }
            onUpdateEmployee={handleUpdateEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onSaveWageSettings={handleSaveWageSettings}
            onSaveAttendanceSettings={handleSaveAttendanceSettings}
            onSaveAttendance={handleSaveAttendance}
            onDeleteAttendance={handleDeleteAttendance}
            onSubmitSelfAttendance={handleSubmitSelfAttendance}
            onResubmitSelfAttendance={handleResubmitSelfAttendance}
            onApproveSubmission={handleApproveSubmission}
            onRejectSubmission={handleRejectSubmission}
            onDeleteSubmission={handleDeleteSubmission}
          />
        )}

        {activeTab === 'insentif' &&
          (isOwnerRole ? (
            <IncentiveCupView
              transactions={transactions}
              categories={categories}
              menuItems={menuItems}
              cashierUsers={cashierUsers}
              settings={incentiveSettings}
              onSaveSettings={handleSaveIncentiveSettings}
            />
          ) : (
            <OwnerAccessDenied featureName="Insentif Cup" userProfile={userProfile} />
          ))}

        {activeTab === 'pengaturan' &&
          (isOwnerRole ? (
            <SettingsView
              userProfile={userProfile}
              cashierUsers={cashierUsers}
              employees={employees}
              wageSettings={employeeWages}
              kasirNotes={kasirNotes}
              auditLogs={auditLogs}
              onResetCashierPassword={handleResetCashierPassword}
              onCreateKasirNote={handleCreateKasirNote}
              onUpdateKasirNote={handleUpdateKasirNote}
              onDeleteKasirNote={handleDeleteKasirNote}
              securitySettings={securitySettings}
              onSaveSecuritySettings={handleSaveSecuritySettings}
              onLockNow={handleLockOwnerNow}
              onUpdateProfile={handleUpdateMyProfile}
              onChangePassword={handleChangeOwnPassword}
              onCopyRules={() => void handleCopyRules()}
            />
          ) : userProfile && userProfile.isActive && userProfile.role === 'kasir' ? (
            <KasirSettingsView
              userProfile={userProfile}
              onUpdateProfile={handleUpdateMyProfile}
              onChangePassword={handleChangeOwnPassword}
              onUpdateBankInfo={handleUpdateMyBankInfo}
            />
          ) : (
            <OwnerAccessDenied featureName="Pengaturan" userProfile={userProfile} />
          ))}
        </div>
      </main>

      <CelebrationBurst burstId={celebrationId} />

      {/* Mobile Bottom Sheet / Popover for Nav Groups (Owner & Kasir) */}
      {activeMobileNavGroup && (
        <>
          <div
            className="animate-sekop-backdrop no-print fixed inset-0 z-[41] bg-black/30 backdrop-blur-[1px] md:hidden print:hidden"
            onClick={() => setOpenMobileOwnerNavGroup(null)}
            aria-hidden="true"
          />
          <div
            role="menu"
            aria-label={`Menu ${activeMobileNavGroup.label}`}
            className="animate-sekop-modal no-print fixed right-3 bottom-[72px] left-3 z-[42] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-2xl md:hidden print:hidden"
          >
            <div className="flex items-center justify-between border-b border-[#F3F4F6] px-4 py-2.5">
              <div className="flex items-center gap-2">
                {(() => {
                  const GroupIcon = activeMobileNavGroup.icon;
                  return <GroupIcon className="h-4 w-4 text-[#0F766E]" />;
                })()}
                <span className="font-display text-sm font-bold text-[#111827]">
                  {activeMobileNavGroup.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpenMobileOwnerNavGroup(null)}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
                aria-label={`Tutup menu ${activeMobileNavGroup.label}`}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1 p-2">
              {activeMobileNavGroup.items.map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = isNavDropdownItemActive(sub);
                return (
                  <button
                    key={sub.key}
                    type="button"
                    role="menuitem"
                    aria-current={isSubActive ? 'page' : undefined}
                    onClick={() => handleSelectNavDropdownItem(sub, true)}
                    className={`flex min-h-[46px] w-full items-center justify-between rounded-xl px-3.5 text-left text-sm font-semibold transition-all duration-150 active:scale-[0.98] ${
                      isSubActive
                        ? 'bg-[#F0FDFA] text-[#0F766E]'
                        : 'text-[#374151] hover:bg-[#F3F4F6] hover:text-[#111827]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isSubActive
                            ? 'bg-[#CCFBF1] text-[#0F766E]'
                            : 'bg-[#F3F4F6] text-[#4B5563]'
                        }`}
                      >
                        <SubIcon className="h-4 w-4" />
                      </span>
                      <span>{sub.label}</span>
                    </span>
                    {sub.tab === 'stok' && pendingStockOpnameCount > 0 ? (
                      <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10.5px] font-bold text-white tabular-nums">
                        {pendingStockOpnameCount}
                      </span>
                    ) : isSubActive ? (
                      <span className="h-2 w-2 rounded-full bg-[#0F766E]" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className={`no-print fixed right-0 bottom-0 left-0 border-t border-[#E5E7EB] bg-white/95 backdrop-blur-sm md:hidden print:hidden ${
          activeMobileNavGroup ? 'z-[43]' : 'z-40'
        }`}
        aria-label="Navigasi seluler"
      >
        {isOwnerRole ? (
          <div className="grid h-16 grid-cols-4 items-center">
            <button
              type="button"
              aria-current={activeTab === 'dashboard' ? 'page' : undefined}
              onClick={() => {
                setOpenMobileOwnerNavGroup(null);
                setActiveTab('dashboard');
              }}
              className={`relative flex h-full min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors active:scale-[0.97] ${
                activeTab === 'dashboard' ? 'text-[#0F766E]' : 'text-[#6B7280]'
              }`}
            >
              {activeTab === 'dashboard' && (
                <span
                  className="absolute top-0 right-3 left-3 h-[2px] rounded-b-full bg-[#0F766E]"
                  aria-hidden="true"
                />
              )}
              <LayoutDashboard className="h-5 w-5 shrink-0" />
              <span className="truncate text-[10.5px] font-semibold">Dashboard</span>
            </button>

            {ownerNavGroups.map((group) => {
              const GroupIcon = group.icon;
              const isGroupOpen = openMobileOwnerNavGroup === group.id;
              const isGroupActive = group.items.some((sub) => sub.tab === activeTab);
              const highlighted = isGroupActive || isGroupOpen;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-expanded={isGroupOpen}
                  aria-haspopup="menu"
                  onClick={() =>
                    setOpenMobileOwnerNavGroup((prev) =>
                      prev === group.id ? null : group.id
                    )
                  }
                  className={`relative flex h-full min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors active:scale-[0.97] ${
                    highlighted ? 'text-[#0F766E]' : 'text-[#6B7280]'
                  }`}
                >
                  {highlighted && (
                    <span
                      className="absolute top-0 right-3 left-3 h-[2px] rounded-b-full bg-[#0F766E]"
                      aria-hidden="true"
                    />
                  )}
                  <GroupIcon className="h-5 w-5 shrink-0" />
                  <span className="inline-flex max-w-full items-center gap-0.5 text-[10.5px] font-semibold">
                    <span className="truncate">{group.label}</span>
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                        isGroupOpen ? 'rotate-180 text-[#0F766E]' : 'opacity-70'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid h-16 grid-cols-4 items-center">
            {(
              [
                {
                  id: 'kasir' as AppTab,
                  label: 'Kasir',
                  icon: Store,
                  isActive: activeTab === 'kasir' || activeTab === 'pesanan',
                },
                {
                  id: 'dompet' as AppTab,
                  label: 'Dompet',
                  icon: Wallet,
                  isActive: activeTab === 'dompet',
                },
              ]
            ).map((item) => {
              const ItemIcon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={item.isActive ? 'page' : undefined}
                  onClick={() => {
                    setOpenMobileOwnerNavGroup(null);
                    setActiveTab(item.id);
                  }}
                  className={`relative flex h-full min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors active:scale-[0.97] ${
                    item.isActive ? 'text-[#0F766E]' : 'text-[#6B7280]'
                  }`}
                >
                  {item.isActive && (
                    <span
                      className="absolute top-0 right-3 left-3 h-[2px] rounded-b-full bg-[#0F766E]"
                      aria-hidden="true"
                    />
                  )}
                  <ItemIcon className="h-5 w-5 shrink-0" />
                  <span className="truncate text-[10.5px] font-semibold">{item.label}</span>
                </button>
              );
            })}

            {kasirNavGroups.map((group) => {
              const GroupIcon = group.icon;
              const isGroupOpen = openMobileOwnerNavGroup === group.id;
              const isGroupActive = group.items.some((sub) => sub.tab === activeTab);
              const highlighted = isGroupActive || isGroupOpen;
              return (
                <button
                  key={group.id}
                  type="button"
                  aria-expanded={isGroupOpen}
                  aria-haspopup="menu"
                  onClick={() =>
                    setOpenMobileOwnerNavGroup((prev) =>
                      prev === group.id ? null : group.id
                    )
                  }
                  className={`relative flex h-full min-w-0 flex-col items-center justify-center gap-1 px-1 transition-colors active:scale-[0.97] ${
                    highlighted ? 'text-[#0F766E]' : 'text-[#6B7280]'
                  }`}
                >
                  {highlighted && (
                    <span
                      className="absolute top-0 right-3 left-3 h-[2px] rounded-b-full bg-[#0F766E]"
                      aria-hidden="true"
                    />
                  )}
                  <GroupIcon className="h-5 w-5 shrink-0" />
                  <span className="inline-flex max-w-full items-center gap-0.5 text-[10.5px] font-semibold">
                    <span className="truncate">{group.label}</span>
                    <ChevronDown
                      className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                        isGroupOpen ? 'rotate-180 text-[#0F766E]' : 'opacity-70'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </nav>

      {/* Receipt Print Modal */}
      <ReceiptModal
        transaction={activeReceipt?.transaction ?? null}
        mode={activeReceipt?.mode ?? 'checkout'}
        paperSize={paperSize}
        onChangePaperSize={handleChangePaperSize}
        onClose={() => setActiveReceipt(null)}
        onNewOrder={handleNewOrder}
      />

      {/* Owner QRIS Upload/Settings Modal */}
      <QrisSettingsModal
        open={qrisModalOpen}
        qrisImage={qrisImage}
        onSaveQris={handleSaveQris}
        onClose={() => setQrisModalOpen(false)}
      />

      {/* Profile Photo Lightbox (Header Avatar) */}
      <ProfilePhotoLightbox
        open={
          headerAvatarLightboxOpen &&
          Boolean(userProfile?.photoUrl && !headerAvatarBroken) &&
          !lockedOwnerActive
        }
        photoUrl={userProfile?.photoUrl}
        name={userProfile?.name ?? 'Profil Pengguna'}
        statusLabel="Foto Tersimpan"
        statusVariant="saved"
        onClose={() => setHeaderAvatarLightboxOpen(false)}
      />

      {/* Warm Logout Confirmation Modal */}
      <LogoutConfirmModal
        open={logoutConfirmOpen && !lockedOwnerActive}
        userName={userProfile?.name}
        userRole={userProfile?.role}
        loading={loggingOut}
        onCancel={() => {
          if (!loggingOut) setLogoutConfirmOpen(false);
        }}
        onConfirm={() => {
          if (loggingOut) return;
          setLoggingOut(true);
          void handleSignOut().finally(() => {
            setLoggingOut(false);
          });
        }}
      />

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl bg-[#111827] px-4 py-2.5 text-center text-xs font-semibold text-white shadow-lg md:bottom-6 print:hidden"
        >
          {toast}
        </div>
      )}
      </div>

      {/* Full-screen Owner Auto-Lock Overlay (Password Only, never calls signOut on lock) */}
      {lockedOwnerActive && userProfile && (
        <OwnerLockScreen
          userProfile={userProfile}
          autoLockMinutes={securitySettings.autoLockMinutes}
          onUnlock={handleUnlockOwner}
          onLogout={handleSignOut}
        />
      )}
    </>
  );
}
