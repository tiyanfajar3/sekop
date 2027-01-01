export type AppTab =
  | 'dashboard'
  | 'kasir'
  | 'pesanan'
  | 'menu'
  | 'dompet'
  | 'stok'
  | 'laporan'
  | 'karyawan'
  | 'insentif'
  | 'pengaturan';

export type PaymentMethod = 'cash' | 'qris' | 'transfer';

export type ThermalPaperSize = '58mm' | '80mm';

export type WalletIconKey =
  | 'wallet'
  | 'banknote'
  | 'landmark'
  | 'smartphone'
  | 'piggybank'
  | 'creditcard';

export interface WalletItem {
  id: string;
  name: string;
  initialBalance: number;
  description: string;
  color: string;
  icon: WalletIconKey;
  createdAt: string;
}

export type WalletTransactionType =
  | 'income'
  | 'expense'
  | 'transfer_in'
  | 'transfer_out';

export interface WalletTransaction {
  id: string;
  walletId: string;
  type: WalletTransactionType;
  amount: number;
  expenseCategory: string;
  incomeSource: string;
  date: string; // YYYY-MM-DD
  note: string;
  proofUrl?: string | null;
  transferGroupId?: string | null;
  counterpartWalletId?: string | null;
  counterpartWalletName?: string | null;
  createdAt: string;
  createdByUid?: string;
  createdByName?: string;
}

export type CashierWalletMutationType = 'in' | 'out';

export interface CashierWallet {
  cashierUid: string;
  cashierName: string;
  balance: number;
  totalEarned: number;
  totalWithdrawn: number;
  updatedAt: string;
}

export interface CashierWalletMutation {
  id: string;
  cashierUid: string;
  cashierName: string;
  type: CashierWalletMutationType;
  amount: number;
  note: string;
  createdBy: string;
  createdByUid?: string;
  createdAt: string;
}

export interface BankInfo {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export type WithdrawMethod = 'cash' | 'transfer';

export type WithdrawRequestStatus = 'pending' | 'approved' | 'rejected';

export interface WalletWithdrawRequest {
  id: string;
  cashierUid: string;
  cashierName: string;
  amount: number;
  method: WithdrawMethod;
  bankInfo?: BankInfo | null;
  note: string;
  status: WithdrawRequestStatus;
  requestedAt: string;
  ownerNote?: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  reviewedByUid?: string | null;
}

export interface CategoryItem {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  fee?: number;
  available: boolean;
  createdAt: string;
}

export interface CartItem {
  menuId: string;
  name: string;
  category: string;
  price: number;
  qty: number;
}

export interface TransactionItem {
  menuId: string;
  name: string;
  category: string;
  price: number;
  unitPrice?: number;
  originalPrice?: number;
  masterPrice?: number;
  qty: number;
  subtotal: number;
  fee?: number;
  priceOverride?: boolean;
  priceOverridden?: boolean;
  priceOverrideReason?: string | null;
}

export interface Transaction {
  id: string;
  receiptNo: string;
  customerName: string;
  note?: string | null;
  paymentMethod: PaymentMethod;
  items: TransactionItem[];
  total: number;
  paid: number;
  change: number;
  createdAt: string;
  isBackdated?: boolean;
  recordedAt?: string | null;
  cashierUid?: string | null;
  cashierName?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export type DateRangeFilter =
  | 'today'
  | '7d'
  | '30d'
  | 'this_month'
  | 'custom_month'
  | 'custom_range'
  | 'all';

export type UserRole = 'owner' | 'kasir';

export type SocialPlatform =
  | 'Instagram'
  | 'TikTok'
  | 'WhatsApp'
  | 'X'
  | 'Facebook'
  | 'LinkedIn'
  | 'Lainnya';

export interface SocialLinkItem {
  id: string;
  platform: SocialPlatform;
  value: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  photoUrl?: string | null;
  socialLinks?: SocialLinkItem[];
  mustChangePassword?: boolean;
  resetRequestedAt?: string | null;
  resetRequestedBy?: string | null;
  resetCompletedAt?: string | null;
  lastSeenAnnouncementAt?: string | null;
  bankInfo?: BankInfo | null;
  canInputStockOpname?: boolean;
}

export interface AppSettingsDoc {
  storeName: string;
  tagline: string;
  paperSize: ThermalPaperSize;
  qrisImage: string | null;
  expenseCategories: string[];
  employeeWages?: EmployeeWageSettings;
  updatedAt?: string;
  updatedBy?: string;
}

export type ConnectionStatus = 'online' | 'offline' | 'connecting' | 'error';

export type AttendanceStatus = 'hadir' | 'izin';

export type AttendanceSubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface AttendanceSettings {
  enabled: boolean;
  startTime: string; // HH:mm (e.g. "08:00")
  lateToleranceMinutes: number; // optional tolerance in minutes
  allowEarlyOverride: boolean;
  overrideNote: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface SecuritySettings {
  autoLockEnabled: boolean;
  autoLockMinutes: number; // minimum 3 minutes
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface IncentiveSettings {
  enabled: boolean;
  startTime: string; // HH:mm WIB (default "12:00")
  endTime: string; // HH:mm WIB (default "19:00")
  ratePerCup: number; // default 1000
  excludedCategories: string[];
  hasCustomExclusions?: boolean;
  updatedAt?: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface EmployeeItem {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  linkedUid?: string | null;
  dailyWage?: number | null;
  mealAllowance?: number | null;
  defaultIncentive?: number | null;
}

export interface EmployeeWageSettings {
  dailyWage: number;
  mealAllowance: number;
  defaultIncentive: number;
}

export interface EmployeeAttendance {
  id: string;
  employeeId: string;
  employeeName: string;
  userUid?: string | null;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  dailyWage: number;
  mealAllowance: number;
  incentive: number;
  total: number;
  note: string;
  createdAt: string;
  updatedAt?: string;
  submissionId?: string | null;
}

export interface AttendanceRejectionHistoryItem {
  attempt: number;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  ownerNote: string;
}

export interface AttendanceSubmission {
  id: string; // `${date}__${userUid}`
  date: string; // YYYY-MM-DD
  submittedAt: string; // ISO string
  userUid: string;
  userEmail?: string;
  employeeId?: string | null;
  employeeName: string;
  status: AttendanceSubmissionStatus;
  isLate: boolean;
  lateMinutes: number;
  selfieUrl: string; // lightweight compressed JPEG data URL
  dailyWage: number;
  mealAllowance: number;
  incentive: number;
  total: number;
  employeeNote: string;
  ownerNote: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  attendanceRecordId?: string | null;
  attemptCount?: number;
  previousRejections?: AttendanceRejectionHistoryItem[];
}

export type KasirNoteTarget = 'all' | 'specific';

export type KasirNotePriority = 'info' | 'important' | 'urgent';

export interface KasirNote {
  id: string;
  title: string;
  content: string;
  priority: KasirNotePriority;
  targetType: KasirNoteTarget;
  targetUid: string | null;
  targetName: string | null;
  isActive: boolean;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export interface WalletNote {
  id: string;
  note: string;
  walletId: string | null;
  walletName: string | null;
  amount: number | null;
  deductedFromWallet?: boolean;
  linkedMutationId?: string | null;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export type OwnerNoteStatus = 'open' | 'done';

export interface OwnerNote {
  id: string;
  content: string;
  status: OwnerNoteStatus;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt: string;
  updatedByUid: string;
  updatedByName: string;
}

export type AnnouncementType = 'info' | 'shift' | 'holiday' | 'menu_update';

export type AnnouncementMenuAction = 'create' | 'update' | 'delete' | 'toggle';

export interface AnnouncementItem {
  id: string;
  type: AnnouncementType;
  title: string;
  content: string;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
  updatedAt?: string;
  menuId?: string | null;
  menuAction?: AnnouncementMenuAction | null;
}

export type StockUnit = 'pcs' | 'gr' | 'pack' | 'box' | 'ml' | 'liter';

export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: StockUnit;
  currentStock: number;
  minStock: number | null;
  note: string;
  createdAt: string;
  updatedAt: string;
  updatedByUid?: string;
  updatedByName?: string;
}

export interface StockOpnameEntry {
  itemId: string;
  itemName: string;
  unit: StockUnit;
  systemStock: number;
  physicalStock: number;
  diff: number;
  note?: string;
}

export interface StockOpnameLog {
  id: string;
  date: string; // YYYY-MM-DD
  note: string;
  entries: StockOpnameEntry[];
  itemCount: number;
  shortageCount: number;
  surplusCount: number;
  matchedCount: number;
  createdAt: string;
  createdByUid: string;
  createdByName: string;
}

export type StockOpnameSubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface StockOpnameSubmission {
  id: string;
  date: string; // YYYY-MM-DD
  note: string;
  entries: StockOpnameEntry[];
  itemCount: number;
  shortageCount: number;
  surplusCount: number;
  matchedCount: number;
  status: StockOpnameSubmissionStatus;
  submittedByUid: string;
  submittedByName: string;
  submittedAt: string;
  reviewedByUid?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  ownerNote?: string;
  appliedLogId?: string | null;
}

export type StockOpnameSessionStatus =
  | 'open_needs_opening'
  | 'opening_submitted'
  | 'pending_approval'
  | 'approved'
  | 'rejected';

export interface StockOpnameSessionItem {
  itemId: string;
  itemName: string;
  unit: StockUnit;
  systemAtOpening: number;
  openingQty: number | null;
  openingNote?: string;
  systemAtClosing: number | null;
  closingQty: number | null;
  closingNote?: string;
  diff: number | null;
}

export interface StockOpnameSession {
  id: string; // `${date}__${cashierUid}`
  date: string; // YYYY-MM-DD
  cashierUid: string;
  cashierName: string;
  status: StockOpnameSessionStatus;
  items: StockOpnameSessionItem[];
  itemCount: number;
  shortageCount: number;
  surplusCount: number;
  matchedCount: number;
  openingSubmittedAt?: string | null;
  openingNote?: string;
  closingSubmittedAt?: string | null;
  closingNote?: string;
  allowBypassOpening?: boolean;
  bypassApprovedByUid?: string | null;
  bypassApprovedByName?: string | null;
  bypassApprovedAt?: string | null;
  reviewedByUid?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  ownerNote?: string;
  appliedLogId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ApprovalRequestType = 'delete_transaction' | 'edit_transaction';

export type ApprovalRequestStatus = 'pending' | 'approved' | 'rejected';

export interface ApprovalRequestSnapshot {
  total: number;
  paymentMethod: PaymentMethod;
  customerName: string;
  createdAt: string;
  itemCount?: number;
}

export interface ApprovalRequestTransactionState {
  customerName: string;
  note: string;
  paymentMethod: PaymentMethod;
  items: TransactionItem[];
  total: number;
  paid: number;
  change: number;
  createdAt: string;
  isBackdated?: boolean;
  recordedAt?: string | null;
}

export interface ApprovalRequest {
  id: string;
  type: ApprovalRequestType;
  status: ApprovalRequestStatus;
  targetId: string;
  receiptNo: string;
  snapshot: ApprovalRequestSnapshot;
  beforeSnapshot?: ApprovalRequestTransactionState | null;
  proposedChanges?: ApprovalRequestTransactionState | null;
  reason: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole?: UserRole;
  requestedAt: string;
  ownerNote?: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  reviewedByUid?: string | null;
}

export type AuditAction =
  | 'auth.login'
  | 'auth.logout'
  | 'transaction.create'
  | 'transaction.update'
  | 'transaction_price_overridden'
  | 'transaction.delete'
  | 'transaction_delete.request'
  | 'transaction_delete.approve'
  | 'transaction_delete.reject'
  | 'transaction_edit.request'
  | 'transaction_edit.approve'
  | 'transaction_edit.reject'
  | 'menu.create'
  | 'menu.update'
  | 'menu.delete'
  | 'menu.toggle'
  | 'category.create'
  | 'category.update'
  | 'category.delete'
  | 'category.reorder'
  | 'wallet.create'
  | 'wallet.update'
  | 'wallet.delete'
  | 'wallet_mutation.create'
  | 'wallet_mutation.update'
  | 'wallet_mutation.delete'
  | 'wallet_transfer.create'
  | 'wallet_transfer.delete'
  | 'wallet_note.create'
  | 'wallet_note.update'
  | 'wallet_note.delete'
  | 'cashier_wallet.in'
  | 'cashier_wallet.out'
  | 'wallet_withdraw.request'
  | 'wallet_withdraw.approve'
  | 'wallet_withdraw.reject'
  | 'owner_note.create'
  | 'owner_note.update'
  | 'owner_note.delete'
  | 'stock_item.create'
  | 'stock_item.update'
  | 'stock_item.delete'
  | 'stock_opname.create'
  | 'stock_opname.submit'
  | 'stock_opname.approve'
  | 'stock_opname.reject'
  | 'stock_opname_session.open'
  | 'stock_opname_session.opening'
  | 'stock_opname_session.submit'
  | 'stock_opname_session.approve'
  | 'stock_opname_session.reject'
  | 'stock_opname_session.bypass'
  | 'attendance.submit'
  | 'attendance_resubmitted'
  | 'attendance.approve'
  | 'attendance.reject'
  | 'attendance.delete'
  | 'attendance_record.save'
  | 'attendance_record.delete'
  | 'settings.attendance'
  | 'settings.security'
  | 'settings.incentive'
  | 'settings.wages'
  | 'settings.qris'
  | 'settings.paper'
  | 'settings.expense_category'
  | 'owner.lock'
  | 'owner.unlock'
  | 'cashier.register'
  | 'cashier.update'
  | 'cashier.stock_opname_permission'
  | 'cashier.reset_password'
  | 'cashier.reset_password_request'
  | 'kasir_note.create'
  | 'kasir_note.update'
  | 'kasir_note.delete'
  | 'announcement.create'
  | 'announcement.update'
  | 'announcement.delete'
  | 'password_changed'
  | 'profile_updated'
  | 'seed.catalog';

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt: string;
}

