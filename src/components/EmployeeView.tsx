import { useEffect, useMemo, useState, FormEvent } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Users,
  Settings2,
  Printer,
  UserPlus,
  Pencil,
  Trash2,
  X,
  Check,
  AlertCircle,
  Calendar,
  RotateCcw,
  Clock,
  Plus,
  Loader2,
  ClipboardCheck,
} from 'lucide-react';
import {
  AttendanceSettings,
  AttendanceStatus,
  AttendanceSubmission,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
  UserProfile,
} from '../types';
import { CashierRegistrationPayload } from '../lib/firestoreService';
import {
  formatDateOnly,
  formatFullDateId,
  formatPlainNumber,
  formatRupiahCompact,
  generateId,
  parseCurrencyDigits,
} from '../utils/format';
import { resolveEmployeeWageRates } from '../utils/attendance';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { ConfirmDialog } from './ConfirmDialog';
import { SekopLogo } from './SekopLogo';
import { AttendanceSettingsModal } from './AttendanceSettingsModal';
import { AttendanceApprovalSection } from './AttendanceApprovalSection';
import { EmployeeSelfAttendanceView } from './EmployeeSelfAttendanceView';
import { MotivationBanner } from './MotivationBanner';
import { RegisterCashierModal } from './RegisterCashierModal';

interface EmployeeViewProps {
  employees: EmployeeItem[];
  cashierUsers: UserProfile[];
  attendanceRecords: EmployeeAttendance[];
  wageSettings: EmployeeWageSettings;
  attendanceSettings: AttendanceSettings;
  attendanceSubmissions: AttendanceSubmission[];
  myEmployeeDoc: EmployeeItem | null;
  userProfile: UserProfile | null;
  onRegisterCashier: (payload: CashierRegistrationPayload) => Promise<void>;
  onUpdateCashierAndWage: (
    cashier: UserProfile,
    employee: EmployeeItem,
    oldName: string
  ) => Promise<void>;
  onToggleCashierStockOpnamePermission?: (
    cashier: UserProfile,
    enabled: boolean
  ) => Promise<void>;
  onUpdateEmployee: (oldName: string, updated: EmployeeItem) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onSaveWageSettings: (settings: EmployeeWageSettings) => void;
  onSaveAttendanceSettings: (settings: AttendanceSettings) => Promise<void>;
  onSaveAttendance: (record: EmployeeAttendance) => Promise<void>;
  onDeleteAttendance: (recordId: string) => void;
  onSubmitSelfAttendance: (submission: AttendanceSubmission) => Promise<void>;
  onResubmitSelfAttendance: (
    existing: AttendanceSubmission,
    nextSubmission: AttendanceSubmission
  ) => Promise<void>;
  onApproveSubmission: (
    submission: AttendanceSubmission,
    attendanceRecord: EmployeeAttendance,
    ownerNote: string
  ) => Promise<void>;
  onRejectSubmission: (submissionId: string, ownerNote: string) => Promise<void>;
  onDeleteSubmission: (submissionId: string) => Promise<void>;
}

function getTodayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentMonthValue(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthValue: string): string {
  const [yStr, mStr] = monthValue.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return monthValue;
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
}

type DateFilterMode = 'month' | 'range' | 'all';

export function EmployeeView({
  employees,
  cashierUsers,
  attendanceRecords,
  wageSettings,
  attendanceSettings,
  attendanceSubmissions,
  myEmployeeDoc,
  userProfile,
  onRegisterCashier,
  onUpdateCashierAndWage,
  onToggleCashierStockOpnamePermission,
  onUpdateEmployee,
  onDeleteEmployee,
  onSaveWageSettings,
  onSaveAttendanceSettings,
  onSaveAttendance,
  onDeleteAttendance,
  onSubmitSelfAttendance,
  onResubmitSelfAttendance,
  onApproveSubmission,
  onRejectSubmission,
  onDeleteSubmission,
}: EmployeeViewProps) {
  // Filters
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthValue());
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Attendance modal & form state
  const [attendanceModalOpen, setAttendanceModalOpen] = useState<boolean>(false);
  const [savingAttendance, setSavingAttendance] = useState<boolean>(false);
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [formEmployeeId, setFormEmployeeId] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(() => getTodayDateInput());
  const [formStatus, setFormStatus] = useState<AttendanceStatus>('hadir');
  const [formDailyWageRaw, setFormDailyWageRaw] = useState<string>(() =>
    String(wageSettings.dailyWage)
  );
  const [formMealRaw, setFormMealRaw] = useState<string>(() =>
    String(wageSettings.mealAllowance)
  );
  const [formIncentiveRaw, setFormIncentiveRaw] = useState<string>(() =>
    String(wageSettings.defaultIncentive)
  );
  const [formNote, setFormNote] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  // Manage Employees & Default Wage Settings Modal
  const [manageModalOpen, setManageModalOpen] = useState(false);
  const [attSettingsModalOpen, setAttSettingsModalOpen] = useState(false);
  const [registerCashierOpen, setRegisterCashierOpen] = useState(false);
  const [editingCashierUid, setEditingCashierUid] = useState<string | null>(null);
  const [editingCashierName, setEditingCashierName] = useState('');
  const [editingCashierActive, setEditingCashierActive] = useState(true);
  const [editingCashierDailyRaw, setEditingCashierDailyRaw] = useState('');
  const [editingCashierMealRaw, setEditingCashierMealRaw] = useState('');
  const [editingCashierIncentiveRaw, setEditingCashierIncentiveRaw] = useState('');
  const [savingCashier, setSavingCashier] = useState(false);
  const [togglingStockPermUid, setTogglingStockPermUid] = useState<string | null>(null);
  const [empModalError, setEmpModalError] = useState<string | null>(null);

  const [wageDailyRaw, setWageDailyRaw] = useState<string>(() =>
    String(wageSettings.dailyWage)
  );
  const [wageMealRaw, setWageMealRaw] = useState<string>(() =>
    String(wageSettings.mealAllowance)
  );
  const [wageIncentiveRaw, setWageIncentiveRaw] = useState<string>(() =>
    String(wageSettings.defaultIncentive)
  );
  const [wageSavedBanner, setWageSavedBanner] = useState(false);

  // Delete confirmations
  const [deleteEmpTarget, setDeleteEmpTarget] = useState<EmployeeItem | null>(null);
  const [deleteAttTarget, setDeleteAttTarget] = useState<EmployeeAttendance | null>(null);

  const [printedAt, setPrintedAt] = useState<string>(() => new Date().toISOString());

  // Print cleanup listener
  useEffect(() => {
    const cleanup = () => {
      if (document.body.getAttribute('data-print-mode') === 'employee-report') {
        document.body.removeAttribute('data-print-mode');
      }
    };
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  // Sync default employee selection when employees list changes
  const activeEmployees = useMemo(
    () => employees.filter((e) => e.isActive),
    [employees]
  );

  useEffect(() => {
    if (
      selectedEmployeeId !== 'all' &&
      !employees.some((e) => e.id === selectedEmployeeId)
    ) {
      setSelectedEmployeeId('all');
    }
    if (!editingRecordId) {
      if (
        (!formEmployeeId || !employees.some((e) => e.id === formEmployeeId)) &&
        activeEmployees.length > 0
      ) {
        setFormEmployeeId(activeEmployees[0].id);
      } else if (employees.length === 0 && formEmployeeId !== '') {
        setFormEmployeeId('');
      }
    }
  }, [employees, activeEmployees, selectedEmployeeId, formEmployeeId, editingRecordId]);

  // Keep modal default wage fields synced when modal opens or settings update
  useEffect(() => {
    if (manageModalOpen) {
      setWageDailyRaw(String(wageSettings.dailyWage));
      setWageMealRaw(String(wageSettings.mealAllowance));
      setWageIncentiveRaw(String(wageSettings.defaultIncentive));
      setWageSavedBanner(false);
    }
  }, [manageModalOpen, wageSettings]);

  // Close attendance modal with Escape when not saving
  useEffect(() => {
    if (!attendanceModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingAttendance) {
        setAttendanceModalOpen(false);
        setEditingRecordId(null);
        setFormError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attendanceModalOpen, savingAttendance]);

  // Apply resolved wage rates for selected employee when toggling Hadir vs Izin/Sakit/Libur
  const handleStatusChange = (nextStatus: AttendanceStatus) => {
    setFormStatus(nextStatus);
    if (nextStatus === 'hadir') {
      const selectedEmp = employees.find((e) => e.id === formEmployeeId);
      const rates = resolveEmployeeWageRates(selectedEmp, wageSettings);
      setFormDailyWageRaw(String(rates.dailyWage));
      setFormMealRaw(String(rates.mealAllowance));
      setFormIncentiveRaw(String(rates.defaultIncentive));
    } else {
      setFormDailyWageRaw('0');
      setFormMealRaw('0');
      setFormIncentiveRaw('0');
    }
  };

  // Auto-sync default rates when picking a different employee in Add mode with status Hadir
  const handleFormEmployeeChange = (nextEmpId: string) => {
    setFormEmployeeId(nextEmpId);
    if (!editingRecordId && formStatus === 'hadir') {
      const selectedEmp = employees.find((e) => e.id === nextEmpId);
      const rates = resolveEmployeeWageRates(selectedEmp, wageSettings);
      setFormDailyWageRaw(String(rates.dailyWage));
      setFormMealRaw(String(rates.mealAllowance));
      setFormIncentiveRaw(String(rates.defaultIncentive));
    }
  };

  // Filtered attendance rows + cumulative totals
  const { filteredRecords, totalAllWage, totalDaily, totalMeal, totalIncentive, periodLabel, employeeFilterLabel } =
    useMemo(() => {
      const empNameMap = new Map(employees.map((e) => [e.id, e.name]));

      let pLabel = 'Semua Tanggal';
      if (dateFilterMode === 'month' && selectedMonth) {
        pLabel = `Bulan ${formatMonthLabel(selectedMonth)}`;
      } else if (dateFilterMode === 'range') {
        if (startDate && endDate) {
          pLabel = `${formatDateOnly(startDate + 'T00:00:00')} – ${formatDateOnly(
            endDate + 'T00:00:00'
          )}`;
        } else if (startDate) {
          pLabel = `Mulai ${formatDateOnly(startDate + 'T00:00:00')}`;
        } else if (endDate) {
          pLabel = `Sampai ${formatDateOnly(endDate + 'T00:00:00')}`;
        } else {
          pLabel = 'Rentang Tanggal (Semua)';
        }
      }

      const filtered = attendanceRecords
        .filter((rec) => {
          if (selectedEmployeeId !== 'all' && rec.employeeId !== selectedEmployeeId) {
            return false;
          }
          if (dateFilterMode === 'month' && selectedMonth) {
            if (!rec.date.startsWith(selectedMonth)) return false;
          } else if (dateFilterMode === 'range') {
            if (startDate && rec.date < startDate) return false;
            if (endDate && rec.date > endDate) return false;
          }
          return true;
        })
        // Sort ascending chronologically like a spreadsheet log
        .sort((a, b) => {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return (empNameMap.get(a.employeeId) || a.employeeName).localeCompare(
            empNameMap.get(b.employeeId) || b.employeeName,
            'id'
          );
        });

      let tDaily = 0;
      let tMeal = 0;
      let tInc = 0;
      let tAll = 0;

      for (const r of filtered) {
        const d = Number(r.dailyWage) || 0;
        const m = Number(r.mealAllowance) || 0;
        const inc = Number(r.incentive) || 0;
        tDaily += d;
        tMeal += m;
        tInc += inc;
        tAll += d + m + inc;
      }

      const empLabel =
        selectedEmployeeId === 'all'
          ? 'Semua Karyawan'
          : empNameMap.get(selectedEmployeeId) || 'Karyawan';

      return {
        filteredRecords: filtered,
        totalAllWage: tAll,
        totalDaily: tDaily,
        totalMeal: tMeal,
        totalIncentive: tInc,
        periodLabel: pLabel,
        employeeFilterLabel: empLabel,
      };
    }, [attendanceRecords, employees, selectedEmployeeId, dateFilterMode, selectedMonth, startDate, endDate]);

  const employeeNameById = useMemo(() => {
    const cashierByUid = new Map<string, string>();
    for (const u of cashierUsers) {
      if (u.name?.trim()) cashierByUid.set(u.uid, u.name.trim());
    }
    const map = new Map<string, string>();
    for (const e of employees) {
      const liveName = e.linkedUid ? cashierByUid.get(e.linkedUid) : undefined;
      map.set(e.id, liveName || e.name);
    }
    return map;
  }, [employees, cashierUsers]);

  if (!userProfile || !userProfile.isActive) {
    return <OwnerAccessDenied featureName="Karyawan & Absensi" userProfile={userProfile} />;
  }

  // Non-Owner (kasir/karyawan) ONLY sees selfie check-in card + personal read-only wage report & history
  if (userProfile.role !== 'owner') {
    return (
      <EmployeeSelfAttendanceView
        userProfile={userProfile}
        myEmployeeDoc={myEmployeeDoc}
        myAttendanceRecords={attendanceRecords}
        attendanceSettings={attendanceSettings}
        wageSettings={wageSettings}
        mySubmissions={attendanceSubmissions}
        onSubmitAttendance={onSubmitSelfAttendance}
        onResubmitAttendance={onResubmitSelfAttendance}
      />
    );
  }

  // Computed form preview total
  const formDailyWage = parseCurrencyDigits(formDailyWageRaw);
  const formMeal = parseCurrencyDigits(formMealRaw);
  const formIncentive = parseCurrencyDigits(formIncentiveRaw);
  const formTotal = formDailyWage + formMeal + formIncentive;

  const resetAttendanceForm = (targetEmployeeId?: string) => {
    const resolvedEmpId =
      targetEmployeeId ??
      (activeEmployees[0]?.id || employees[0]?.id || '');
    const selectedEmp = employees.find((e) => e.id === resolvedEmpId);
    const rates = resolveEmployeeWageRates(selectedEmp, wageSettings);
    setEditingRecordId(null);
    setFormEmployeeId(resolvedEmpId);
    setFormDate(getTodayDateInput());
    setFormStatus('hadir');
    setFormDailyWageRaw(String(rates.dailyWage));
    setFormMealRaw(String(rates.mealAllowance));
    setFormIncentiveRaw(String(rates.defaultIncentive));
    setFormNote('');
    setFormError(null);
  };

  const openAddAttendanceModal = () => {
    const defaultEmpId =
      selectedEmployeeId !== 'all' && employees.some((e) => e.id === selectedEmployeeId)
        ? selectedEmployeeId
        : activeEmployees[0]?.id || employees[0]?.id || '';
    resetAttendanceForm(defaultEmpId);
    setAttendanceModalOpen(true);
  };

  const closeAttendanceModal = () => {
    if (savingAttendance) return;
    setAttendanceModalOpen(false);
    resetAttendanceForm();
  };

  const handleAttendanceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (savingAttendance) return;

    const emp = employees.find((item) => item.id === formEmployeeId);
    if (!emp) {
      setFormError('Pilih karyawan terlebih dahulu. Tambahkan karyawan di menu Kelola Karyawan.');
      return;
    }
    if (!formDate) {
      setFormError('Tanggal masuk kerja wajib diisi.');
      return;
    }

    const nowIso = new Date().toISOString();
    const existing = editingRecordId
      ? attendanceRecords.find((r) => r.id === editingRecordId)
      : null;

    const record: EmployeeAttendance = {
      id: existing ? existing.id : generateId('att'),
      employeeId: emp.id,
      employeeName: employeeNameById.get(emp.id) || emp.name,
      userUid: emp.linkedUid ?? existing?.userUid ?? null,
      date: formDate,
      status: formStatus,
      dailyWage: formDailyWage,
      mealAllowance: formMeal,
      incentive: formIncentive,
      total: formTotal,
      note: formNote.trim(),
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    };

    setSavingAttendance(true);
    setFormError(null);
    try {
      await onSaveAttendance(record);
      setAttendanceModalOpen(false);
      resetAttendanceForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Gagal menyimpan catatan kehadiran.'
      );
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleStartEditRow = (rec: EmployeeAttendance) => {
    setEditingRecordId(rec.id);
    setFormEmployeeId(rec.employeeId);
    setFormDate(rec.date);
    setFormStatus(rec.status);
    setFormDailyWageRaw(String(rec.dailyWage));
    setFormMealRaw(String(rec.mealAllowance));
    setFormIncentiveRaw(String(rec.incentive));
    setFormNote(rec.note || '');
    setFormError(null);
    setAttendanceModalOpen(true);
  };

  // Manage Kasir Account & Wage handlers (bound strictly to Firebase users/{uid} with role === 'kasir')
  const handleSaveCashierAndWage = async (cashier: UserProfile) => {
    const clean = editingCashierName.trim();
    if (!clean) {
      setEmpModalError('Nama kasir tidak boleh kosong.');
      return;
    }
    const existingEmp = employees.find((e) => e.linkedUid === cashier.uid);
    const oldName = existingEmp?.name || cashier.name;
    const cleanDaily = editingCashierDailyRaw.trim();
    const cleanMeal = editingCashierMealRaw.trim();
    const cleanIncentive = editingCashierIncentiveRaw.trim();

    const updatedEmp: EmployeeItem = {
      id: existingEmp ? existingEmp.id : `emp_${cashier.uid}`,
      name: clean,
      isActive: editingCashierActive,
      createdAt: existingEmp ? existingEmp.createdAt : new Date().toISOString(),
      linkedUid: cashier.uid,
      dailyWage: cleanDaily ? parseCurrencyDigits(cleanDaily) : null,
      mealAllowance: cleanMeal ? parseCurrencyDigits(cleanMeal) : null,
      defaultIncentive: cleanIncentive ? parseCurrencyDigits(cleanIncentive) : null,
    };

    setSavingCashier(true);
    setEmpModalError(null);
    try {
      await onUpdateCashierAndWage(
        {
          ...cashier,
          name: clean,
          isActive: editingCashierActive,
        },
        updatedEmp,
        oldName
      );
      setEditingCashierUid(null);
    } catch (err) {
      setEmpModalError(
        err instanceof Error ? err.message : 'Gagal menyimpan tarif kasir.'
      );
    } finally {
      setSavingCashier(false);
    }
  };

  const handleLinkLegacyEmployeeToCashier = (legacyEmp: EmployeeItem, targetUid: string) => {
    const targetUser = cashierUsers.find((u) => u.uid === targetUid);
    if (!targetUser) return;
    onUpdateEmployee(legacyEmp.name, {
      ...legacyEmp,
      name: targetUser.name,
      isActive: targetUser.isActive,
      linkedUid: targetUser.uid,
    });
  };

  const handleSaveDefaultWages = (e: FormEvent) => {
    e.preventDefault();
    const next: EmployeeWageSettings = {
      dailyWage: parseCurrencyDigits(wageDailyRaw),
      mealAllowance: parseCurrencyDigits(wageMealRaw),
      defaultIncentive: parseCurrencyDigits(wageIncentiveRaw),
    };
    onSaveWageSettings(next);
    if (!editingRecordId && formStatus === 'hadir') {
      setFormDailyWageRaw(String(next.dailyWage));
      setFormMealRaw(String(next.mealAllowance));
      setFormIncentiveRaw(String(next.defaultIncentive));
    }
    setWageSavedBanner(true);
    window.setTimeout(() => setWageSavedBanner(false), 2000);
  };

  const handlePrintEmployeeReport = () => {
    setPrintedAt(new Date().toISOString());
    document.body.setAttribute('data-print-mode', 'employee-report');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        if (document.body.getAttribute('data-print-mode') === 'employee-report') {
          document.body.removeAttribute('data-print-mode');
        }
      }, 1500);
    }, 60);
  };

  const handleResetFilters = () => {
    setSelectedEmployeeId('all');
    setDateFilterMode('all');
    setStartDate('');
    setEndDate('');
  };

  const selectableEmployees = useMemo(() => {
    // Show active employees plus currently edited employee if inactive
    return employees.filter(
      (emp) => emp.isActive || (editingRecordId && emp.id === formEmployeeId)
    );
  }, [employees, editingRecordId, formEmployeeId]);

  const deleteEmpRecordCount = deleteEmpTarget
    ? attendanceRecords.filter((r) => r.employeeId === deleteEmpTarget.id).length
    : 0;

  return (
    <>
      {/* Screen UI */}
      <div
        id="sekop-employee-screen"
        className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 pb-28 sm:px-6 lg:pb-10"
      >
        {/* Top Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#111827] sm:text-3xl">
              Karyawan &amp; Rekap Upah Harian
            </h1>
            <p className="mt-1 text-sm text-[#4B5563]">
              Default Hadir: Upah{' '}
              <span className="font-mono font-semibold text-[#111827]">
                {formatRupiahCompact(wageSettings.dailyWage)}
              </span>{' '}
              · Uang Makan{' '}
              <span className="font-mono font-semibold text-[#111827]">
                {formatRupiahCompact(wageSettings.mealAllowance)}
              </span>{' '}
              · Insentif{' '}
              <span className="font-mono font-semibold text-[#111827]">
                {formatRupiahCompact(wageSettings.defaultIncentive)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openAddAttendanceModal}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              <span>Catat Kehadiran</span>
            </button>

            <button
              type="button"
              onClick={() => setAttSettingsModalOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] px-4 text-sm font-semibold text-[#0F766E] transition-colors hover:bg-[#CCFBF1] active:scale-[0.98]"
            >
              <Clock className="h-4 w-4" />
              <span>
                Pengaturan Jam Absen ({attendanceSettings.enabled ? attendanceSettings.startTime : 'Nonaktif'})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setManageModalOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#D1D5DB] bg-white px-4 text-sm font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] active:scale-[0.98]"
            >
              <Settings2 className="h-4 w-4" />
              <span>Kelola Karyawan &amp; Upah</span>
            </button>

            <button
              type="button"
              onClick={handlePrintEmployeeReport}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937] active:scale-[0.98]"
            >
              <Printer className="h-4 w-4" />
              <span>Print Laporan Karyawan</span>
            </button>
          </div>
        </div>

        <MotivationBanner
          name={userProfile.name}
          role={userProfile.role}
          className="mt-4"
        />

        {/* Konfirmasi Pengajuan Absen Selfie (Khusus Owner) */}
        <AttendanceApprovalSection
          submissions={attendanceSubmissions}
          employees={employees}
          wageSettings={wageSettings}
          onApprove={onApproveSubmission}
          onReject={onRejectSubmission}
          onDeleteSubmission={onDeleteSubmission}
        />

        {/* Compact prompt when no employees exist yet */}
        {employees.length === 0 && (
          <section className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-6 text-center">
            <Users className="h-7 w-7 text-[#9CA3AF]" />
            <p className="mt-2 text-sm font-semibold text-[#111827]">
              Belum ada data karyawan
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">
              Tambahkan minimal satu karyawan terlebih dahulu untuk mulai mencatat absensi &amp; upah harian.
            </p>
            <button
              type="button"
              onClick={() => setRegisterCashierOpen(true)}
              className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Daftarkan Profil Kasir</span>
            </button>
          </section>
        )}

        {/* Filters + Spreadsheet Table */}
        <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111827]">
                Laporan Rekap Upah Karyawan
              </h2>
              <p className="text-xs text-[#6B7280]">
                {employeeFilterLabel} · {periodLabel} ({filteredRecords.length} baris)
              </p>
            </div>
            <div className="rounded-xl border border-[#86EFAC] bg-[#BBF7D0] px-4 py-2 text-right">
              <span className="block text-[10px] font-bold tracking-wider text-[#166534] uppercase">
                Total Upah (Filter Aktif)
              </span>
              <span className="font-mono text-lg font-extrabold text-[#14532D] tabular-nums">
                {formatRupiahCompact(totalAllWage)}
              </span>
            </div>
          </div>

          {/* Filter controls */}
          <div className="mt-4 grid gap-3 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 md:grid-cols-2 lg:grid-cols-[200px_180px_1fr_auto] lg:items-end">
            <div>
              <label
                htmlFor="filter-emp"
                className="mb-1 block text-[11px] font-semibold text-[#374151]"
              >
                Pilih Karyawan
              </label>
              <select
                id="filter-emp"
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
              >
                <option value="all">Semua Karyawan</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                    {!emp.isActive ? ' (Nonaktif)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-month"
                className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-[#374151]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                <span>Filter Bulan</span>
              </label>
              <input
                id="filter-month"
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setDateFilterMode('month');
                  setStartDate('');
                  setEndDate('');
                }}
                className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="filter-start"
                  className="mb-1 block text-[11px] font-semibold text-[#374151]"
                >
                  Dari Tanggal
                </label>
                <input
                  id="filter-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDateFilterMode('range');
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="filter-end"
                  className="mb-1 block text-[11px] font-semibold text-[#374151]"
                >
                  Sampai Tanggal
                </label>
                <input
                  id="filter-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDateFilterMode('range');
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-xs font-semibold text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-3.5 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tampilkan Semua</span>
            </button>
          </div>

          {/* Exact Spreadsheet Table */}
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#D1D5DB]">
            <table className="w-full min-w-[920px] border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#111827] text-white">
                  <th className="border-r border-white/15 px-3 py-3 text-center font-bold w-12">
                    No
                  </th>
                  <th className="border-r border-white/15 px-3 py-3 font-bold">Tanggal</th>
                  <th className="border-r border-white/15 px-3 py-3 font-bold">Nama</th>
                  <th className="border-r border-white/15 px-3 py-3 text-right font-bold">
                    Upah Harian
                  </th>
                  <th className="border-r border-white/15 px-3 py-3 text-right font-bold">
                    Uang Makan
                  </th>
                  <th className="border-r border-white/15 px-3 py-3 text-right font-bold">
                    Insentif
                  </th>
                  <th className="border-r border-white/15 px-3 py-3 text-right font-bold">
                    Total
                  </th>
                  <th className="border-r border-white/15 px-3 py-3 font-bold">Keterangan</th>
                  <th className="border-r border-white/15 bg-[#16A34A] px-3 py-3 text-center font-bold text-white">
                    Total Upah
                  </th>
                  <th className="px-3 py-3 text-center font-bold w-24">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-sm text-[#6B7280]">
                      <p>Belum ada catatan kehadiran / upah pada filter ini.</p>
                      {employees.length > 0 && (
                        <button
                          type="button"
                          onClick={openAddAttendanceModal}
                          className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0F766E] px-3.5 text-xs font-semibold text-white hover:bg-[#115E59]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Catat Kehadiran</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec, idx) => {
                    const rowTotal =
                      (Number(rec.dailyWage) || 0) +
                      (Number(rec.mealAllowance) || 0) +
                      (Number(rec.incentive) || 0);
                    const displayName = employeeNameById.get(rec.employeeId) || rec.employeeName;
                    const isIzin = rec.status === 'izin';

                    return (
                      <tr
                        key={rec.id}
                        className={`border-t border-[#E5E7EB] ${
                          isIzin ? 'bg-[#FFFBEB]' : idx % 2 === 1 ? 'bg-[#F9FAFB]' : 'bg-white'
                        }`}
                      >
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-center font-medium text-[#374151] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 font-medium whitespace-nowrap text-[#111827]">
                          {formatFullDateId(rec.date)}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 font-semibold whitespace-nowrap text-[#111827]">
                          {displayName}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-right font-mono font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatRupiahCompact(rec.dailyWage)}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-right font-mono font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatRupiahCompact(rec.mealAllowance)}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-right font-mono font-medium whitespace-nowrap text-[#111827] tabular-nums">
                          {formatRupiahCompact(rec.incentive)}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-right font-mono font-bold whitespace-nowrap text-[#111827] tabular-nums">
                          {formatRupiahCompact(rowTotal)}
                        </td>
                        <td className="border-r border-[#E5E7EB] px-3 py-2.5 text-[#374151]">
                          {rec.note || (isIzin ? 'Izin / Libur' : '')}
                        </td>
                        {idx === 0 && (
                          <td
                            rowSpan={filteredRecords.length}
                            className="border-r border-[#86EFAC] bg-[#86EFAC] px-4 py-3 text-center align-middle font-mono text-base font-extrabold whitespace-nowrap text-[#14532D] tabular-nums"
                          >
                            {formatRupiahCompact(totalAllWage)}
                          </td>
                        )}
                        <td className="px-2 py-2 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEditRow(rec)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#E5E7EB] hover:text-[#111827]"
                              aria-label="Edit baris"
                              title="Edit baris"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteAttTarget(rec)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                              aria-label="Hapus baris"
                              title="Hapus baris"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredRecords.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[#111827] bg-[#F3F4F6] font-bold">
                    <td colSpan={3} className="border-r border-[#D1D5DB] px-3 py-2.5 text-right uppercase">
                      Sub Total
                    </td>
                    <td className="border-r border-[#D1D5DB] px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatRupiahCompact(totalDaily)}
                    </td>
                    <td className="border-r border-[#D1D5DB] px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatRupiahCompact(totalMeal)}
                    </td>
                    <td className="border-r border-[#D1D5DB] px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatRupiahCompact(totalIncentive)}
                    </td>
                    <td className="border-r border-[#D1D5DB] px-3 py-2.5 text-right font-mono tabular-nums">
                      {formatRupiahCompact(totalAllWage)}
                    </td>
                    <td className="border-r border-[#D1D5DB] px-3 py-2.5"></td>
                    <td className="border-r border-[#86EFAC] bg-[#4ADE80] px-3 py-2.5 text-center font-mono text-sm font-extrabold text-[#14532D] tabular-nums">
                      {formatRupiahCompact(totalAllWage)}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
      </div>

      {/* Dedicated A4 Landscape Print View */}
      <div id="sekop-print-employee-report" className="text-black">
        <div className="mb-4 flex items-start justify-between border-b-2 border-black pb-3">
          <div className="flex items-center gap-3">
            <SekopLogo className="h-12 w-12" />
            <div>
              <h1 className="text-lg font-extrabold tracking-tight uppercase">
                LAPORAN REKAP UPAH KARYAWAN SEKOP PURWAKARTA
              </h1>
              <p className="text-xs font-medium text-[#374151]">
                Karyawan: <strong>{employeeFilterLabel}</strong> · Periode:{' '}
                <strong>{periodLabel}</strong>
              </p>
            </div>
          </div>
          <div className="text-right text-[11px] text-[#374151]">
            <p>Dicetak: {formatFullDateId(printedAt)}</p>
            <p className="mt-0.5 font-bold text-black">
              Total Upah: {formatRupiahCompact(totalAllWage)}
            </p>
          </div>
        </div>

        <table className="w-full border-collapse border border-black text-[11px]">
          <thead>
            <tr className="bg-[#E5E7EB]">
              <th className="border border-black px-2 py-2 text-center font-bold">No</th>
              <th className="border border-black px-2 py-2 text-left font-bold">Tanggal</th>
              <th className="border border-black px-2 py-2 text-left font-bold">Nama</th>
              <th className="border border-black px-2 py-2 text-right font-bold">Upah Harian</th>
              <th className="border border-black px-2 py-2 text-right font-bold">Uang Makan</th>
              <th className="border border-black px-2 py-2 text-right font-bold">Insentif</th>
              <th className="border border-black px-2 py-2 text-right font-bold">Total</th>
              <th className="border border-black px-2 py-2 text-left font-bold">Keterangan</th>
              <th className="border border-black bg-[#86EFAC] px-2 py-2 text-center font-bold">
                Total Upah
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={9} className="border border-black px-3 py-6 text-center">
                  Tidak ada data absensi / upah pada periode ini.
                </td>
              </tr>
            ) : (
              filteredRecords.map((rec, idx) => {
                const rowTotal =
                  (Number(rec.dailyWage) || 0) +
                  (Number(rec.mealAllowance) || 0) +
                  (Number(rec.incentive) || 0);
                const displayName = employeeNameById.get(rec.employeeId) || rec.employeeName;
                return (
                  <tr key={rec.id}>
                    <td className="border border-black px-2 py-1.5 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-black px-2 py-1.5 whitespace-nowrap">
                      {formatFullDateId(rec.date)}
                    </td>
                    <td className="border border-black px-2 py-1.5 font-semibold whitespace-nowrap">
                      {displayName}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {formatRupiahCompact(rec.dailyWage)}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {formatRupiahCompact(rec.mealAllowance)}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono whitespace-nowrap tabular-nums">
                      {formatRupiahCompact(rec.incentive)}
                    </td>
                    <td className="border border-black px-2 py-1.5 text-right font-mono font-bold whitespace-nowrap tabular-nums">
                      {formatRupiahCompact(rowTotal)}
                    </td>
                    <td className="border border-black px-2 py-1.5">
                      {rec.note || (rec.status === 'izin' ? 'Izin / Libur' : '')}
                    </td>
                    {idx === 0 && (
                      <td
                        rowSpan={filteredRecords.length}
                        className="border border-black bg-[#86EFAC] px-3 py-2 text-center align-middle font-mono text-sm font-extrabold whitespace-nowrap tabular-nums"
                      >
                        {formatRupiahCompact(totalAllWage)}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          {filteredRecords.length > 0 && (
            <tfoot>
              <tr className="bg-[#F3F4F6] font-bold">
                <td colSpan={3} className="border border-black px-2 py-2 text-right uppercase">
                  Total
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono tabular-nums">
                  {formatRupiahCompact(totalDaily)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono tabular-nums">
                  {formatRupiahCompact(totalMeal)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono tabular-nums">
                  {formatRupiahCompact(totalIncentive)}
                </td>
                <td className="border border-black px-2 py-2 text-right font-mono tabular-nums">
                  {formatRupiahCompact(totalAllWage)}
                </td>
                <td className="border border-black px-2 py-2"></td>
                <td className="border border-black bg-[#4ADE80] px-2 py-2 text-center font-mono text-sm font-extrabold tabular-nums">
                  {formatRupiahCompact(totalAllWage)}
                </td>
              </tr>
            </tfoot>
          )}
        </table>

        <div className="mt-8 flex justify-end text-xs">
          <div className="w-48 text-center">
            <p>Mengetahui, Owner Sekop</p>
            <div className="h-14" />
            <p className="border-t border-black pt-1 font-semibold">Sekop Purwakarta</p>
          </div>
        </div>
      </div>

      {/* Modal: Kelola Karyawan & Pengaturan Upah Default */}
      {manageModalOpen && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="emp-manage-title"
            onClick={() => setManageModalOpen(false)}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div>
                  <h2
                    id="emp-manage-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    Kelola Karyawan &amp; Pengaturan Upah Default
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Perubahan nominal default berlaku otomatis untuk input absensi &quot;Hadir&quot; berikutnya.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManageModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
              {/* Default Wage Settings */}
            <form
              onSubmit={handleSaveDefaultWages}
              className="mt-5 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4"
            >
              <h3 className="text-xs font-bold tracking-wider text-[#374151] uppercase">
                Nominal Upah Tetap Default
              </h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="def-daily"
                    className="mb-1 block text-[11px] font-semibold text-[#374151]"
                  >
                    Upah Harian Tetap (Rp)
                  </label>
                  <input
                    id="def-daily"
                    type="text"
                    inputMode="numeric"
                    value={wageDailyRaw ? formatPlainNumber(parseCurrencyDigits(wageDailyRaw)) : '0'}
                    onChange={(e) => setWageDailyRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="def-meal"
                    className="mb-1 block text-[11px] font-semibold text-[#374151]"
                  >
                    Uang Makan Harian (Rp)
                  </label>
                  <input
                    id="def-meal"
                    type="text"
                    inputMode="numeric"
                    value={wageMealRaw ? formatPlainNumber(parseCurrencyDigits(wageMealRaw)) : '0'}
                    onChange={(e) => setWageMealRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="def-inc"
                    className="mb-1 block text-[11px] font-semibold text-[#374151]"
                  >
                    Insentif Default (Rp)
                  </label>
                  <input
                    id="def-inc"
                    type="text"
                    inputMode="numeric"
                    value={
                      wageIncentiveRaw
                        ? formatPlainNumber(parseCurrencyDigits(wageIncentiveRaw))
                        : '0'
                    }
                    onChange={(e) => setWageIncentiveRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[40px] w-full rounded-lg border border-[#D1D5DB] bg-white px-3 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:outline-none"
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#0F766E]">
                  {wageSavedBanner ? 'Pengaturan upah default disimpan!' : ''}
                </span>
                <button
                  type="submit"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#111827] px-4 text-xs font-semibold text-white hover:bg-[#1F2937]"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Simpan Setting Upah</span>
                </button>
              </div>
            </form>

            {/* Bind New Cashier Profile Action (no free-text unlinked employee add) */}
            <div className="mt-5 flex flex-col gap-3 rounded-xl border border-[#CCFBF1] bg-[#F0FDFA] p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <p className="font-bold text-[#0F766E]">
                  Wajib Terikat Akun Firebase Auth
                </p>
                <p className="mt-0.5 text-[#115E59]">
                  Karyawan hanya dapat ditambahkan dengan menautkan akun <code className="font-mono">users/&#123;uid&#125;</code> ber-role <strong>kasir</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterCashierOpen(true)}
                className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-bold text-white transition-colors hover:bg-[#115E59]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Daftarkan Profil Kasir</span>
              </button>
            </div>

            {empModalError && (
              <p className="mt-3 text-xs font-semibold text-[#B91C1C]">{empModalError}</p>
            )}

            {/* Kasir Accounts from Firestore users/{uid} */}
            <div className="mt-5">
              <h3 className="text-xs font-bold tracking-wider text-[#374151] uppercase">
                Akun Kasir Terdaftar di Firestore ({cashierUsers.length})
              </h3>
              <div className="mt-2 divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB]">
                {cashierUsers.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#6B7280]">
                    Belum ada dokumen <code className="font-mono">users</code> ber-role <strong>kasir</strong>. Klik &ldquo;Daftarkan Profil Kasir&rdquo; untuk mengaitkan UID dari Firebase Auth.
                  </p>
                ) : (
                  cashierUsers.map((cashier) => {
                    const linkedEmp = employees.find((e) => e.linkedUid === cashier.uid);
                    const effRates = resolveEmployeeWageRates(linkedEmp, wageSettings);
                    const hasCustomRate =
                      typeof linkedEmp?.dailyWage === 'number' ||
                      typeof linkedEmp?.mealAllowance === 'number' ||
                      typeof linkedEmp?.defaultIncentive === 'number';
                    const isEditing = editingCashierUid === cashier.uid;

                    return (
                      <div key={cashier.uid} className="px-3.5 py-3">
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={editingCashierName}
                                onChange={(e) => setEditingCashierName(e.target.value)}
                                className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-[#0F766E] px-2.5 text-xs font-semibold"
                              />
                              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                                <input
                                  type="checkbox"
                                  checked={editingCashierActive}
                                  onChange={(e) =>
                                    setEditingCashierActive(e.target.checked)
                                  }
                                  className="h-4 w-4 rounded accent-[#0F766E]"
                                />
                                Aktif
                              </label>
                            </div>
                            <p className="font-mono text-[10px] text-[#6B7280]">
                              {cashier.email} · UID: {cashier.uid}
                            </p>
                            <div className="grid gap-2 sm:grid-cols-3">
                              <div>
                                <label className="mb-0.5 block text-[10px] font-semibold text-[#6B7280]">
                                  Upah Pokok (Kosong = Default)
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder={String(wageSettings.dailyWage)}
                                  value={editingCashierDailyRaw}
                                  onChange={(e) =>
                                    setEditingCashierDailyRaw(
                                      e.target.value.replace(/[^\d]/g, '')
                                    )
                                  }
                                  className="min-h-[34px] w-full rounded-lg border border-[#D1D5DB] px-2.5 font-mono text-xs tabular-nums focus:border-[#0F766E] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[10px] font-semibold text-[#6B7280]">
                                  Uang Makan
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder={String(wageSettings.mealAllowance)}
                                  value={editingCashierMealRaw}
                                  onChange={(e) =>
                                    setEditingCashierMealRaw(
                                      e.target.value.replace(/[^\d]/g, '')
                                    )
                                  }
                                  className="min-h-[34px] w-full rounded-lg border border-[#D1D5DB] px-2.5 font-mono text-xs tabular-nums focus:border-[#0F766E] focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[10px] font-semibold text-[#6B7280]">
                                  Insentif
                                </label>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder={String(wageSettings.defaultIncentive)}
                                  value={editingCashierIncentiveRaw}
                                  onChange={(e) =>
                                    setEditingCashierIncentiveRaw(
                                      e.target.value.replace(/[^\d]/g, '')
                                    )
                                  }
                                  className="min-h-[34px] w-full rounded-lg border border-[#D1D5DB] px-2.5 font-mono text-xs tabular-nums focus:border-[#0F766E] focus:outline-none"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={savingCashier}
                                onClick={() => setEditingCashierUid(null)}
                                className="inline-flex min-h-[34px] items-center rounded-lg border border-[#E5E7EB] px-3 text-xs font-semibold text-[#4B5563]"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                disabled={savingCashier}
                                onClick={() => void handleSaveCashierAndWage(cashier)}
                                className="inline-flex min-h-[34px] items-center rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white disabled:opacity-60"
                              >
                                {savingCashier ? 'Menyimpan...' : 'Simpan Tarif'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-[#111827]">
                                  {cashier.name}
                                </span>
                                <span
                                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                    cashier.isActive
                                      ? 'bg-[#DCFCE7] text-[#166534]'
                                      : 'bg-[#F3F4F6] text-[#6B7280]'
                                  }`}
                                >
                                  {cashier.isActive ? 'Aktif' : 'Nonaktif'}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate font-mono text-[10px] text-[#6B7280]">
                                {cashier.email} · UID: {cashier.uid}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#374151] tabular-nums">
                                {hasCustomRate ? 'Tarif khusus: ' : 'Default: '}
                                {formatRupiahCompact(effRates.dailyWage)} + Makan{' '}
                                {formatRupiahCompact(effRates.mealAllowance)} + Ins{' '}
                                {formatRupiahCompact(effRates.defaultIncentive)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCashierUid(cashier.uid);
                                  setEditingCashierName(cashier.name);
                                  setEditingCashierActive(cashier.isActive);
                                  setEditingCashierDailyRaw(
                                    typeof linkedEmp?.dailyWage === 'number'
                                      ? String(linkedEmp.dailyWage)
                                      : ''
                                  );
                                  setEditingCashierMealRaw(
                                    typeof linkedEmp?.mealAllowance === 'number'
                                      ? String(linkedEmp.mealAllowance)
                                      : ''
                                  );
                                  setEditingCashierIncentiveRaw(
                                    typeof linkedEmp?.defaultIncentive === 'number'
                                      ? String(linkedEmp.defaultIncentive)
                                      : ''
                                  );
                                  setEmpModalError(null);
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D1D5DB] bg-white px-2.5 text-[11px] font-semibold text-[#374151] hover:bg-[#F3F4F6]"
                              >
                                <Pencil className="h-3 w-3" />
                                <span>Atur Tarif</span>
                              </button>
                            </div>
                          </div>
                        )}
                        {onToggleCashierStockOpnamePermission && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2.5 py-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <ClipboardCheck
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  cashier.canInputStockOpname
                                    ? 'text-[#0F766E]'
                                    : 'text-[#9CA3AF]'
                                }`}
                              />
                              <span className="truncate text-[11px] font-semibold text-[#374151]">
                                Izinkan Input Stock Opname
                              </span>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(cashier.canInputStockOpname)}
                              aria-label={`Izinkan Input Stock Opname untuk ${cashier.name}`}
                              disabled={togglingStockPermUid === cashier.uid}
                              onClick={() => {
                                const nextVal = !cashier.canInputStockOpname;
                                setTogglingStockPermUid(cashier.uid);
                                setEmpModalError(null);
                                void onToggleCashierStockOpnamePermission(cashier, nextVal)
                                  .catch((err) => {
                                    setEmpModalError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Gagal memperbarui izin Stock Opname.'
                                    );
                                  })
                                  .finally(() => setTogglingStockPermUid(null));
                              }}
                              className="inline-flex items-center gap-2 disabled:opacity-60"
                            >
                              {togglingStockPermUid === cashier.uid && (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F766E]" />
                              )}
                              <span
                                className={`text-[10.5px] font-bold ${
                                  cashier.canInputStockOpname
                                    ? 'text-[#0F766E]'
                                    : 'text-[#6B7280]'
                                }`}
                              >
                                {cashier.canInputStockOpname ? 'Aktif' : 'Nonaktif'}
                              </span>
                              <span
                                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                                  cashier.canInputStockOpname
                                    ? 'bg-[#0F766E]'
                                    : 'bg-[#D1D5DB]'
                                }`}
                              >
                                <span
                                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                    cashier.canInputStockOpname
                                      ? 'translate-x-4'
                                      : 'translate-x-0'
                                  }`}
                                />
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Legacy unlinked employees warning section (read/link/delete only — cannot add new) */}
            {employees.some(
              (emp) => !cashierUsers.some((u) => u.uid === emp.linkedUid)
            ) && (
              <div className="mt-5">
                <h3 className="text-xs font-bold tracking-wider text-[#B45309] uppercase">
                  Data Karyawan Lama Belum Tertaut Akun Kasir
                </h3>
                <div className="mt-2 divide-y divide-[#FDE68A]/50 rounded-xl border border-[#FDE68A] bg-[#FFFBEB]">
                  {employees
                    .filter((emp) => !cashierUsers.some((u) => u.uid === emp.linkedUid))
                    .map((emp) => (
                      <div
                        key={emp.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-[#92400E]">
                            {emp.name}
                          </span>
                          <p className="text-[10px] text-[#B45309]">
                            Belum terikat ke akun <code className="font-mono">users/&#123;uid&#125;</code> ber-role kasir.
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {cashierUsers.length > 0 && (
                            <select
                              defaultValue=""
                              onChange={(e) => {
                                if (e.target.value) {
                                  handleLinkLegacyEmployeeToCashier(emp, e.target.value);
                                }
                              }}
                              className="min-h-[32px] rounded-lg border border-[#FCD34D] bg-white px-2 text-[11px] font-semibold text-[#92400E]"
                            >
                              <option value="">Tautkan ke...</option>
                              {cashierUsers.map((u) => (
                                <option key={u.uid} value={u.uid}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            onClick={() => setDeleteEmpTarget(emp)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#B45309] hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                            aria-label={`Hapus ${emp.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
              </div>

              <div className="flex shrink-0 items-center justify-end border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setManageModalOpen(false)}
                  className="min-h-[40px] rounded-xl border border-[#D1D5DB] bg-white px-5 text-xs font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Employee */}
      <ConfirmDialog
        open={deleteEmpTarget !== null}
        title="Hapus Karyawan?"
        description={
          deleteEmpTarget
            ? deleteEmpRecordCount > 0
              ? `Karyawan "${deleteEmpTarget.name}" memiliki ${deleteEmpRecordCount} catatan absensi. Menghapus karyawan ini juga akan menghapus seluruh catatan upahnya.`
              : `Data karyawan "${deleteEmpTarget.name}" akan dihapus permanen.`
            : ''
        }
        confirmLabel="Ya, Hapus Karyawan"
        onCancel={() => setDeleteEmpTarget(null)}
        onConfirm={() => {
          if (deleteEmpTarget) onDeleteEmployee(deleteEmpTarget.id);
          setDeleteEmpTarget(null);
        }}
      />

      {/* Modal: Pengaturan Jam Absen (Khusus Owner) */}
      <AttendanceSettingsModal
        open={attSettingsModalOpen}
        settings={attendanceSettings}
        onSave={onSaveAttendanceSettings}
        onClose={() => setAttSettingsModalOpen(false)}
      />

      {/* Modal: Daftarkan Profil Kasir (Khusus Owner) */}
      <RegisterCashierModal
        open={registerCashierOpen}
        defaultWages={wageSettings}
        onRegister={onRegisterCashier}
        onClose={() => setRegisterCashierOpen(false)}
      />

      {/* Modal: Catat / Edit Kehadiran & Upah Harian */}
      {attendanceModalOpen && (
        <ModalPortal>
          <div
            className="no-print fixed inset-0 z-[999] flex items-end justify-center bg-black/50 p-2 backdrop-blur-[2px] sm:items-center sm:p-4 print:hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="att-modal-title"
            onClick={closeAttendanceModal}
          >
            <div
              className="flex max-h-[85dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4">
                <div className="min-w-0">
                  <h2
                    id="att-modal-title"
                    className="font-display text-lg font-bold text-[#111827]"
                  >
                    {editingRecordId
                      ? 'Edit Kehadiran / Upah Harian'
                      : 'Catat Kehadiran / Upah Harian'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#6B7280]">
                    Pilih status Hadir untuk mengisi nominal default otomatis, atau ubah manual per tanggal sesuai kebutuhan.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={savingAttendance}
                  onClick={closeAttendanceModal}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] disabled:opacity-50"
                  aria-label="Tutup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="pos-scroll flex-1 overflow-y-auto px-5 py-4">
                {employees.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-6 text-center">
                    <Users className="h-7 w-7 text-[#9CA3AF]" />
                    <p className="mt-2 text-sm font-semibold text-[#111827]">
                      Belum ada data karyawan
                    </p>
                    <p className="mt-1 text-xs text-[#6B7280]">
                      Tambahkan minimal satu profil kasir terlebih dahulu untuk mencatat kehadiran.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        closeAttendanceModal();
                        setRegisterCashierOpen(true);
                      }}
                      className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
                    >
                      <UserPlus className="h-4 w-4" />
                      <span>Daftarkan Profil Kasir</span>
                    </button>
                  </div>
                ) : (
                  <form
                    id="attendance-modal-form"
                    onSubmit={(e) => void handleAttendanceSubmit(e)}
                    className="space-y-4"
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      {/* Employee Select */}
                      <div>
                        <label
                          htmlFor="att-employee"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Nama Karyawan
                        </label>
                        <select
                          id="att-employee"
                          value={formEmployeeId}
                          disabled={savingAttendance}
                          onChange={(e) => handleFormEmployeeChange(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                        >
                          {selectableEmployees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {employeeNameById.get(emp.id) || emp.name}
                              {!emp.isActive ? ' (Nonaktif)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Date Picker */}
                      <div>
                        <label
                          htmlFor="att-date"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Tanggal Masuk Kerja
                        </label>
                        <input
                          id="att-date"
                          type="date"
                          value={formDate}
                          disabled={savingAttendance}
                          onChange={(e) => setFormDate(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                        />
                        {formDate && (
                          <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                            {formatFullDateId(formDate)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Status Toggle */}
                    <div>
                      <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                        Status Kehadiran
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F4F6] p-1">
                        <button
                          type="button"
                          disabled={savingAttendance}
                          onClick={() => handleStatusChange('hadir')}
                          className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            formStatus === 'hadir'
                              ? 'bg-[#0F766E] text-white shadow-xs'
                              : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          Hadir
                        </button>
                        <button
                          type="button"
                          disabled={savingAttendance}
                          onClick={() => handleStatusChange('izin')}
                          className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
                            formStatus === 'izin'
                              ? 'bg-[#B45309] text-white shadow-xs'
                              : 'text-[#4B5563] hover:text-[#111827]'
                          }`}
                        >
                          Izin / Sakit / Libur
                        </button>
                      </div>
                    </div>

                    {/* Wage fields + Auto Total */}
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="att-daily-wage"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Upah Harian (Rp)
                        </label>
                        <input
                          id="att-daily-wage"
                          type="text"
                          inputMode="numeric"
                          disabled={savingAttendance}
                          value={formDailyWageRaw ? formatPlainNumber(formDailyWage) : '0'}
                          onChange={(e) => setFormDailyWageRaw(e.target.value.replace(/[^\d]/g, ''))}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="att-meal"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Uang Makan (Rp)
                        </label>
                        <input
                          id="att-meal"
                          type="text"
                          inputMode="numeric"
                          disabled={savingAttendance}
                          value={formMealRaw ? formatPlainNumber(formMeal) : '0'}
                          onChange={(e) => setFormMealRaw(e.target.value.replace(/[^\d]/g, ''))}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="att-incentive"
                          className="mb-1.5 block text-xs font-semibold text-[#374151]"
                        >
                          Insentif (Rp)
                        </label>
                        <input
                          id="att-incentive"
                          type="text"
                          inputMode="numeric"
                          disabled={savingAttendance}
                          value={formIncentiveRaw ? formatPlainNumber(formIncentive) : '0'}
                          onChange={(e) => setFormIncentiveRaw(e.target.value.replace(/[^\d]/g, ''))}
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                        />
                      </div>

                      <div>
                        <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                          Total Baris (Otomatis)
                        </span>
                        <div className="flex min-h-[44px] items-center justify-between rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] px-3.5">
                          <span className="text-[11px] font-semibold text-[#166534]">Total</span>
                          <span className="font-mono text-base font-bold text-[#14532D] tabular-nums">
                            {formatRupiahCompact(formTotal)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Note */}
                    <div>
                      <label
                        htmlFor="att-note"
                        className="mb-1.5 block text-xs font-semibold text-[#374151]"
                      >
                        Keterangan (Opsional)
                      </label>
                      <input
                        id="att-note"
                        type="text"
                        disabled={savingAttendance}
                        value={formNote}
                        onChange={(e) => setFormNote(e.target.value)}
                        placeholder={
                          formStatus === 'izin'
                            ? 'Contoh: izin sakit'
                            : 'Contoh: lembur shift malam, bonus ramai'
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none disabled:bg-[#F9FAFB]"
                      />
                    </div>

                    {formError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2.5 text-xs font-semibold text-[#B91C1C]"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0" />
                        <span>{formError}</span>
                      </div>
                    )}
                  </form>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#E5E7EB] bg-white px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  disabled={savingAttendance}
                  onClick={closeAttendanceModal}
                  className="min-h-[42px] rounded-xl border border-[#D1D5DB] bg-white px-4 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] disabled:opacity-50"
                >
                  Batal
                </button>
                {employees.length > 0 && (
                  <button
                    type="submit"
                    form="attendance-modal-form"
                    disabled={savingAttendance}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-xs font-bold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98] disabled:opacity-60"
                  >
                    {savingAttendance ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4 w-4" />
                        <span>
                          {editingRecordId ? 'Simpan Perubahan' : 'Simpan Kehadiran'}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirm Delete Attendance Row */}
      <ConfirmDialog
        open={deleteAttTarget !== null}
        title="Hapus Catatan Kehadiran?"
        description={
          deleteAttTarget
            ? `Catatan ${deleteAttTarget.employeeName} tanggal ${formatFullDateId(
                deleteAttTarget.date
              )} akan dihapus dan Total Upah otomatis diperbarui.`
            : ''
        }
        confirmLabel="Ya, Hapus"
        onCancel={() => setDeleteAttTarget(null)}
        onConfirm={() => {
          if (deleteAttTarget) onDeleteAttendance(deleteAttTarget.id);
          setDeleteAttTarget(null);
        }}
      />
    </>
  );
}
