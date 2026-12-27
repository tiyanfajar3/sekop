import { useEffect, useMemo, useState, FormEvent } from 'react';
import {
  Users,
  Settings2,
  Printer,
  Plus,
  Pencil,
  Trash2,
  X,
  Check,
  AlertCircle,
  Calendar,
  RotateCcw,
} from 'lucide-react';
import {
  AttendanceStatus,
  EmployeeAttendance,
  EmployeeItem,
  EmployeeWageSettings,
  UserProfile,
} from '../types';
import {
  formatDateOnly,
  formatFullDateId,
  formatPlainNumber,
  formatRupiahCompact,
  generateId,
  parseCurrencyDigits,
} from '../utils/format';
import { OwnerAccessDenied } from './OwnerAccessDenied';
import { ConfirmDialog } from './ConfirmDialog';
import { SekopLogo } from './SekopLogo';

interface EmployeeViewProps {
  employees: EmployeeItem[];
  attendanceRecords: EmployeeAttendance[];
  wageSettings: EmployeeWageSettings;
  userProfile: UserProfile | null;
  onAddEmployee: (employee: EmployeeItem) => void;
  onUpdateEmployee: (oldName: string, updated: EmployeeItem) => void;
  onDeleteEmployee: (employeeId: string) => void;
  onSaveWageSettings: (settings: EmployeeWageSettings) => void;
  onSaveAttendance: (record: EmployeeAttendance) => void;
  onDeleteAttendance: (recordId: string) => void;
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
  attendanceRecords,
  wageSettings,
  userProfile,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onSaveWageSettings,
  onSaveAttendance,
  onDeleteAttendance,
}: EmployeeViewProps) {
  // Filters
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentMonthValue());
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Attendance form state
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
  const [newEmpName, setNewEmpName] = useState('');
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [editingEmpName, setEditingEmpName] = useState('');
  const [editingEmpActive, setEditingEmpActive] = useState(true);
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

  // When default wage settings change and user is adding a new "Hadir" row, sync defaults
  const handleStatusChange = (nextStatus: AttendanceStatus) => {
    setFormStatus(nextStatus);
    if (nextStatus === 'hadir') {
      setFormDailyWageRaw(String(wageSettings.dailyWage));
      setFormMealRaw(String(wageSettings.mealAllowance));
      setFormIncentiveRaw(String(wageSettings.defaultIncentive));
    } else {
      setFormDailyWageRaw('0');
      setFormMealRaw('0');
      setFormIncentiveRaw('0');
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
    const map = new Map<string, string>();
    for (const e of employees) map.set(e.id, e.name);
    return map;
  }, [employees]);

  if (!userProfile || userProfile.role !== 'owner' || !userProfile.isActive) {
    return <OwnerAccessDenied featureName="Karyawan & Rekap Upah" userProfile={userProfile} />;
  }

  // Computed form preview total
  const formDailyWage = parseCurrencyDigits(formDailyWageRaw);
  const formMeal = parseCurrencyDigits(formMealRaw);
  const formIncentive = parseCurrencyDigits(formIncentiveRaw);
  const formTotal = formDailyWage + formMeal + formIncentive;

  const resetAttendanceForm = () => {
    setEditingRecordId(null);
    setFormDate(getTodayDateInput());
    setFormStatus('hadir');
    setFormDailyWageRaw(String(wageSettings.dailyWage));
    setFormMealRaw(String(wageSettings.mealAllowance));
    setFormIncentiveRaw(String(wageSettings.defaultIncentive));
    setFormNote('');
    setFormError(null);
  };

  const handleAttendanceSubmit = (e: FormEvent) => {
    e.preventDefault();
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
      employeeName: emp.name,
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

    onSaveAttendance(record);
    resetAttendanceForm();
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Manage Employees handlers
  const handleAddEmployeeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = newEmpName.trim();
    if (!clean) {
      setEmpModalError('Nama karyawan wajib diisi.');
      return;
    }
    if (employees.some((emp) => emp.name.toLowerCase() === clean.toLowerCase())) {
      setEmpModalError('Nama karyawan sudah terdaftar.');
      return;
    }
    const created: EmployeeItem = {
      id: generateId('emp'),
      name: clean,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    onAddEmployee(created);
    if (!formEmployeeId) setFormEmployeeId(created.id);
    setNewEmpName('');
    setEmpModalError(null);
  };

  const handleSaveEditEmployee = (emp: EmployeeItem) => {
    const clean = editingEmpName.trim();
    if (!clean) {
      setEmpModalError('Nama karyawan tidak boleh kosong.');
      return;
    }
    if (
      employees.some(
        (other) => other.id !== emp.id && other.name.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setEmpModalError('Nama karyawan sudah digunakan.');
      return;
    }
    onUpdateEmployee(emp.name, {
      ...emp,
      name: clean,
      isActive: editingEmpActive,
    });
    setEditingEmpId(null);
    setEmpModalError(null);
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
              onClick={() => setManageModalOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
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

        {/* Form Input Kehadiran / Catatan Upah Harian */}
        <section className="mt-6 rounded-2xl border border-[#E5E7EB] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#111827]">
                {editingRecordId ? 'Edit Catatan Kehadiran & Upah' : 'Catat Kehadiran / Upah Harian'}
              </h2>
              <p className="text-xs text-[#6B7280]">
                Pilih status Hadir untuk mengisi nominal default otomatis, atau ubah manual per tanggal sesuai kebutuhan.
              </p>
            </div>
            {editingRecordId && (
              <button
                type="button"
                onClick={resetAttendanceForm}
                className="inline-flex min-h-[36px] items-center gap-1.5 self-start rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 text-xs font-semibold text-[#374151] hover:bg-[#F3F4F6]"
              >
                <X className="h-3.5 w-3.5" />
                <span>Batal Edit</span>
              </button>
            )}
          </div>

          {employees.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D1D5DB] bg-[#F9FAFB] p-6 text-center">
              <Users className="h-7 w-7 text-[#9CA3AF]" />
              <p className="mt-2 text-sm font-semibold text-[#111827]">
                Belum ada data karyawan
              </p>
              <p className="mt-1 text-xs text-[#6B7280]">
                Tambahkan minimal satu karyawan terlebih dahulu untuk mulai mencatat absensi &amp; upah harian.
              </p>
              <button
                type="button"
                onClick={() => setManageModalOpen(true)}
                className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-xs font-semibold text-white hover:bg-[#115E59]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Karyawan</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleAttendanceSubmit} className="mt-5 space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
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
                    onChange={(e) => setFormEmployeeId(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  >
                    {selectableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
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
                    onChange={(e) => setFormDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] font-medium text-[#0F766E]">
                    {formatFullDateId(formDate)}
                  </p>
                </div>

                {/* Status Toggle */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#374151]">
                    Status Kehadiran
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F3F4F6] p-1">
                    <button
                      type="button"
                      onClick={() => handleStatusChange('hadir')}
                      className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                        formStatus === 'hadir'
                          ? 'bg-[#0F766E] text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      Hadir
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusChange('izin')}
                      className={`min-h-[36px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                        formStatus === 'izin'
                          ? 'bg-[#B45309] text-white shadow-xs'
                          : 'text-[#4B5563] hover:text-[#111827]'
                      }`}
                    >
                      Izin / Sakit / Libur
                    </button>
                  </div>
                </div>
              </div>

              {/* Wage override fields */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                    value={formDailyWageRaw ? formatPlainNumber(formDailyWage) : '0'}
                    onChange={(e) => setFormDailyWageRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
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
                    value={formMealRaw ? formatPlainNumber(formMeal) : '0'}
                    onChange={(e) => setFormMealRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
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
                    value={formIncentiveRaw ? formatPlainNumber(formIncentive) : '0'}
                    onChange={(e) => setFormIncentiveRaw(e.target.value.replace(/[^\d]/g, ''))}
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 font-mono text-sm font-bold text-[#111827] tabular-nums focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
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

              <div className="grid gap-4 lg:grid-cols-[1fr_220px] lg:items-end">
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
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder={
                      formStatus === 'izin'
                        ? 'Contoh: izin sakit'
                        : 'Contoh: lembur shift malam, bonus ramai'
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 text-sm font-bold text-white transition-colors hover:bg-[#115E59] active:scale-[0.98]"
                >
                  <Check className="h-4 w-4" />
                  <span>{editingRecordId ? 'Simpan Perubahan' : 'Simpan Kehadiran'}</span>
                </button>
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
        </section>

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
                      Belum ada catatan kehadiran / upah pada filter ini.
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="emp-manage-title"
          onClick={() => setManageModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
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
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6]"
                aria-label="Tutup"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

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

            {/* Add New Employee */}
            <form onSubmit={handleAddEmployeeSubmit} className="mt-5">
              <label
                htmlFor="new-emp-name"
                className="mb-1.5 block text-xs font-semibold text-[#374151]"
              >
                Tambah Karyawan Baru
              </label>
              <div className="flex gap-2">
                <input
                  id="new-emp-name"
                  type="text"
                  value={newEmpName}
                  onChange={(e) => {
                    setNewEmpName(e.target.value);
                    if (empModalError) setEmpModalError(null);
                  }}
                  placeholder="Contoh: Dika, Sinta, Aldi"
                  className="min-h-[42px] flex-1 rounded-xl border border-[#D1D5DB] bg-white px-3.5 text-sm font-medium text-[#111827] focus:border-[#0F766E] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah</span>
                </button>
              </div>
              {empModalError && (
                <p className="mt-1.5 text-xs font-semibold text-[#B91C1C]">{empModalError}</p>
              )}
            </form>

            {/* Employee List */}
            <div className="mt-5">
              <h3 className="text-xs font-bold tracking-wider text-[#374151] uppercase">
                Daftar Karyawan ({employees.length})
              </h3>
              <div className="mt-2 divide-y divide-[#F3F4F6] rounded-xl border border-[#E5E7EB]">
                {employees.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-[#6B7280]">
                    Belum ada karyawan terdaftar.
                  </p>
                ) : (
                  employees.map((emp) => {
                    const isEditing = editingEmpId === emp.id;
                    return (
                      <div
                        key={emp.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={editingEmpName}
                              onChange={(e) => setEditingEmpName(e.target.value)}
                              className="min-h-[36px] min-w-[140px] flex-1 rounded-lg border border-[#0F766E] px-2.5 text-xs font-semibold"
                            />
                            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#374151]">
                              <input
                                type="checkbox"
                                checked={editingEmpActive}
                                onChange={(e) => setEditingEmpActive(e.target.checked)}
                                className="h-4 w-4 rounded accent-[#0F766E]"
                              />
                              Aktif
                            </label>
                            <button
                              type="button"
                              onClick={() => handleSaveEditEmployee(emp)}
                              className="inline-flex min-h-[34px] items-center rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingEmpId(null)}
                              className="inline-flex min-h-[34px] items-center rounded-lg border border-[#E5E7EB] px-2.5 text-xs font-semibold text-[#4B5563]"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5">
                              <span className="text-sm font-semibold text-[#111827]">
                                {emp.name}
                              </span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  emp.isActive ? 'text-[#0F766E]' : 'text-[#9CA3AF]'
                                }`}
                              >
                                {emp.isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEmpId(emp.id);
                                  setEditingEmpName(emp.name);
                                  setEditingEmpActive(emp.isActive);
                                  setEmpModalError(null);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#4B5563] hover:bg-[#F3F4F6] hover:text-[#111827]"
                                aria-label={`Edit ${emp.name}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteEmpTarget(emp)}
                                className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                                aria-label={`Hapus ${emp.name}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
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
