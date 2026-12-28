export type AppTab = 'kasir' | 'pesanan' | 'menu' | 'dompet' | 'laporan' | 'karyawan';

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

export type WalletTransactionType = 'income' | 'expense';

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
  createdAt: string;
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
  qty: number;
  subtotal: number;
  fee?: number;
  priceOverride?: boolean;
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

export interface UserProfile {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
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
}

