import {
  AttendanceSettings,
  CategoryItem,
  EmployeeWageSettings,
  MenuItem,
  Transaction,
  WalletIconKey,
  WalletItem,
  WalletTransaction,
} from '../types';

export const SEED_VERSION = 'sekop_purwakarta_v2';

export const CATEGORY_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: 'Emerald', hex: '#0F766E' },
  { label: 'Slate', hex: '#1E293B' },
  { label: 'Amber', hex: '#B45309' },
  { label: 'Indigo', hex: '#4338CA' },
  { label: 'Rose', hex: '#BE123C' },
  { label: 'Hijau', hex: '#15803D' },
];

export function buildSeedCategories(): CategoryItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'cat_black_coffee',
      name: 'BLACK COFFEE',
      color: '#1E293B',
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'cat_white_coffee',
      name: 'WHITE COFFEE',
      color: '#B45309',
      sortOrder: 2,
      createdAt: now,
    },
    {
      id: 'cat_non_coffee',
      name: 'NON-COFFEE',
      color: '#0F766E',
      sortOrder: 3,
      createdAt: now,
    },
    {
      id: 'cat_snack',
      name: 'SNACK',
      color: '#4338CA',
      sortOrder: 4,
      createdAt: now,
    },
    {
      id: 'cat_indomie',
      name: 'INDOMIE',
      color: '#BE123C',
      sortOrder: 5,
      createdAt: now,
    },
  ];
}

export function buildSeedMenu(): MenuItem[] {
  const now = new Date().toISOString();
  return [
    // BLACK COFFEE
    {
      id: 'menu_bc_1',
      name: 'Espresso',
      category: 'BLACK COFFEE',
      price: 10000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_bc_2',
      name: 'Americano',
      category: 'BLACK COFFEE',
      price: 14000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_bc_3',
      name: 'Americano Berry',
      category: 'BLACK COFFEE',
      price: 16000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_bc_4',
      name: 'Americano Lemon',
      category: 'BLACK COFFEE',
      price: 16000,
      available: true,
      createdAt: now,
    },

    // WHITE COFFEE
    {
      id: 'menu_wc_1',
      name: 'Caffe Latte Signature Sekop',
      category: 'WHITE COFFEE',
      price: 19000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_2',
      name: 'Hazelnut Latte',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_3',
      name: 'Butterscotch Latte',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_4',
      name: 'Kopi Susu Gula Aren',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_5',
      name: 'Vanilla Latte',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_6',
      name: 'Caramel Latte',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_wc_7',
      name: 'Mochaccino',
      category: 'WHITE COFFEE',
      price: 18000,
      available: true,
      createdAt: now,
    },

    // NON-COFFEE
    {
      id: 'menu_nc_1',
      name: 'Matcha Latte',
      category: 'NON-COFFEE',
      price: 16000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_nc_2',
      name: 'Choco Latte',
      category: 'NON-COFFEE',
      price: 16000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_nc_3',
      name: 'Lemon Tea',
      category: 'NON-COFFEE',
      price: 15000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_nc_4',
      name: 'Lychee Tea',
      category: 'NON-COFFEE',
      price: 15000,
      available: true,
      createdAt: now,
    },

    // SNACK
    {
      id: 'menu_sn_1',
      name: 'Fried Fries',
      category: 'SNACK',
      price: 15000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_sn_2',
      name: 'Chicken Nugget',
      category: 'SNACK',
      price: 15000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_sn_3',
      name: 'Sausage',
      category: 'SNACK',
      price: 15000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_sn_4',
      name: 'Mix Plater',
      category: 'SNACK',
      price: 25000,
      available: true,
      createdAt: now,
    },

    // INDOMIE
    {
      id: 'menu_in_1',
      name: 'Indomie Goreng',
      category: 'INDOMIE',
      price: 9000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_in_2',
      name: 'Indomie Rebus Kari Ayam',
      category: 'INDOMIE',
      price: 9000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_in_3',
      name: 'Indomie Rebus Ayam Bawang',
      category: 'INDOMIE',
      price: 9000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_in_4',
      name: 'Indomie Rebus Soto',
      category: 'INDOMIE',
      price: 9000,
      available: true,
      createdAt: now,
    },
    {
      id: 'menu_in_5',
      name: 'Tambah Telur',
      category: 'INDOMIE',
      price: 3000,
      available: true,
      createdAt: now,
    },
  ];
}

export function buildSeedTransactions(): Transaction[] {
  const now = new Date();
  const makeDate = (daysAgo: number, hours: number, minutes: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  return [
    {
      id: 'trx_seed_v2_1',
      receiptNo: 'SKP-261226-1042',
      customerName: 'Raka',
      paymentMethod: 'cash',
      items: [
        {
          menuId: 'menu_wc_4',
          name: 'Kopi Susu Gula Aren',
          category: 'WHITE COFFEE',
          price: 18000,
          qty: 2,
          subtotal: 36000,
        },
        {
          menuId: 'menu_sn_4',
          name: 'Mix Plater',
          category: 'SNACK',
          price: 25000,
          qty: 1,
          subtotal: 25000,
        },
      ],
      total: 61000,
      paid: 100000,
      change: 39000,
      createdAt: makeDate(0, 10, 15),
    },
    {
      id: 'trx_seed_v2_2',
      receiptNo: 'SKP-261226-1089',
      customerName: 'Nadia',
      paymentMethod: 'qris',
      items: [
        {
          menuId: 'menu_wc_1',
          name: 'Caffe Latte Signature Sekop',
          category: 'WHITE COFFEE',
          price: 19000,
          qty: 1,
          subtotal: 19000,
        },
        {
          menuId: 'menu_nc_1',
          name: 'Matcha Latte',
          category: 'NON-COFFEE',
          price: 16000,
          qty: 1,
          subtotal: 16000,
        },
        {
          menuId: 'menu_sn_1',
          name: 'Fried Fries',
          category: 'SNACK',
          price: 15000,
          qty: 1,
          subtotal: 15000,
        },
      ],
      total: 50000,
      paid: 50000,
      change: 0,
      createdAt: makeDate(0, 13, 40),
    },
    {
      id: 'trx_seed_v2_3',
      receiptNo: 'SKP-261224-0814',
      customerName: 'Budi',
      paymentMethod: 'cash',
      items: [
        {
          menuId: 'menu_in_1',
          name: 'Indomie Goreng',
          category: 'INDOMIE',
          price: 9000,
          qty: 2,
          subtotal: 18000,
        },
        {
          menuId: 'menu_in_5',
          name: 'Tambah Telur',
          category: 'INDOMIE',
          price: 3000,
          qty: 2,
          subtotal: 6000,
        },
        {
          menuId: 'menu_bc_2',
          name: 'Americano',
          category: 'BLACK COFFEE',
          price: 14000,
          qty: 2,
          subtotal: 28000,
        },
      ],
      total: 52000,
      paid: 60000,
      change: 8000,
      createdAt: makeDate(2, 12, 20),
    },
    {
      id: 'trx_seed_v2_4',
      receiptNo: 'SKP-261214-0521',
      customerName: 'Umum',
      paymentMethod: 'qris',
      items: [
        {
          menuId: 'menu_wc_2',
          name: 'Hazelnut Latte',
          category: 'WHITE COFFEE',
          price: 18000,
          qty: 2,
          subtotal: 36000,
        },
        {
          menuId: 'menu_nc_4',
          name: 'Lychee Tea',
          category: 'NON-COFFEE',
          price: 15000,
          qty: 1,
          subtotal: 15000,
        },
      ],
      total: 51000,
      paid: 51000,
      change: 0,
      createdAt: makeDate(12, 16, 5),
    },
  ];
}

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Operasional',
  'Bahan Baku',
  'Listrik/Air',
  'Gaji',
  'Lainnya',
];

export const WALLET_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: 'Teal', hex: '#0F766E' },
  { label: 'Slate', hex: '#1E293B' },
  { label: 'Amber', hex: '#B45309' },
  { label: 'Indigo', hex: '#4338CA' },
  { label: 'Rose', hex: '#BE123C' },
  { label: 'Hijau', hex: '#15803D' },
];

export const WALLET_ICON_OPTIONS: { key: WalletIconKey; label: string }[] = [
  { key: 'wallet', label: 'Dompet' },
  { key: 'banknote', label: 'Tunai' },
  { key: 'landmark', label: 'Bank' },
  { key: 'smartphone', label: 'E-Wallet' },
  { key: 'piggybank', label: 'Tabungan' },
  { key: 'creditcard', label: 'Kartu' },
];

function toDateInputString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildSeedWallets(): WalletItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'wallet_kas_tunai',
      name: 'Kas Tunai',
      initialBalance: 500000,
      description: 'Uang tunai di laci kasir & operasional harian',
      color: '#0F766E',
      icon: 'banknote',
      createdAt: now,
    },
    {
      id: 'wallet_bank_qris',
      name: 'Rekening Bank / QRIS',
      initialBalance: 1500000,
      description: 'Saldo bank settlement QRIS & transfer',
      color: '#1E293B',
      icon: 'landmark',
      createdAt: now,
    },
  ];
}

export function buildSeedWalletTransactions(): WalletTransaction[] {
  const now = new Date();
  const daysAgoDate = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d;
  };

  return [
    {
      id: 'wtrx_seed_1',
      walletId: 'wallet_kas_tunai',
      type: 'income',
      amount: 113000,
      expenseCategory: '',
      incomeSource: 'Setoran Kasir',
      date: toDateInputString(daysAgoDate(2)),
      note: 'Rekap penjualan tunai 2 hari lalu',
      createdAt: daysAgoDate(2).toISOString(),
    },
    {
      id: 'wtrx_seed_2',
      walletId: 'wallet_kas_tunai',
      type: 'expense',
      amount: 85000,
      expenseCategory: 'Bahan Baku',
      incomeSource: '',
      date: toDateInputString(daysAgoDate(1)),
      note: 'Beli susu UHT & es batu',
      createdAt: daysAgoDate(1).toISOString(),
    },
    {
      id: 'wtrx_seed_3',
      walletId: 'wallet_bank_qris',
      type: 'income',
      amount: 101000,
      expenseCategory: '',
      incomeSource: 'Settlement QRIS',
      date: toDateInputString(daysAgoDate(0)),
      note: 'Pencairan transaksi QRIS masuk',
      createdAt: daysAgoDate(0).toISOString(),
    },
  ];
}

export const DEFAULT_EMPLOYEE_WAGES: EmployeeWageSettings = {
  dailyWage: 30000,
  mealAllowance: 15000,
  defaultIncentive: 0,
};

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  enabled: true,
  startTime: '08:00',
  lateToleranceMinutes: 15,
  allowEarlyOverride: false,
  overrideNote: '',
};



