import {
  AttendanceSettings,
  EmployeeItem,
  EmployeeWageSettings,
  UserProfile,
} from '../types';

export function getTodayLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseTimeToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return 8 * 60;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatMinutesAsHHMM(totalMinutes: number): string {
  const clamped = ((totalMinutes % (24 * 60)) + 24 * 60) % (24 * 60);
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface AttendanceWindowEvaluation {
  canSubmitNow: boolean;
  isBeforeStart: boolean;
  isLate: boolean;
  lateMinutes: number;
  startTime: string;
  onTimeDeadline: string;
  currentTimeLabel: string;
  remainingMinutesUntilOpen: number;
  usedOverride: boolean;
  blockReason: string | null;
}

/**
 * Evaluates whether an employee may submit selfie attendance at the given moment
 * based on Owner's AttendanceSettings (enabled, startTime, tolerance, early override).
 */
export function evaluateAttendanceWindow(
  settings: AttendanceSettings,
  now = new Date()
): AttendanceWindowEvaluation {
  const startMinutes = parseTimeToMinutes(settings.startTime);
  const tolerance = Math.max(0, Math.round(Number(settings.lateToleranceMinutes) || 0));
  const deadlineMinutes = startMinutes + tolerance;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const currentTimeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
  const onTimeDeadline = formatMinutesAsHHMM(deadlineMinutes);

  if (!settings.enabled) {
    return {
      canSubmitNow: false,
      isBeforeStart: false,
      isLate: false,
      lateMinutes: 0,
      startTime: settings.startTime,
      onTimeDeadline,
      currentTimeLabel,
      remainingMinutesUntilOpen: 0,
      usedOverride: false,
      blockReason:
        'Fitur absen mandiri sedang dinonaktifkan oleh Owner. Hubungi Owner jika perlu mencatat kehadiran.',
    };
  }

  const isBeforeStart = nowMinutes < startMinutes;
  const remainingMinutesUntilOpen = isBeforeStart ? startMinutes - nowMinutes : 0;

  if (isBeforeStart && !settings.allowEarlyOverride) {
    const hrs = Math.floor(remainingMinutesUntilOpen / 60);
    const mins = remainingMinutesUntilOpen % 60;
    const waitText = hrs > 0 ? `${hrs} jam ${mins} menit` : `${mins} menit`;
    return {
      canSubmitNow: false,
      isBeforeStart: true,
      isLate: false,
      lateMinutes: 0,
      startTime: settings.startTime,
      onTimeDeadline,
      currentTimeLabel,
      remainingMinutesUntilOpen,
      usedOverride: false,
      blockReason: `Absen belum dibuka. Jam mulai absen pukul ${settings.startTime} (sekitar ${waitText} lagi).`,
    };
  }

  const isLate = !isBeforeStart && nowMinutes > deadlineMinutes;
  const lateMinutes = isLate ? nowMinutes - deadlineMinutes : 0;

  return {
    canSubmitNow: true,
    isBeforeStart,
    isLate,
    lateMinutes,
    startTime: settings.startTime,
    onTimeDeadline,
    currentTimeLabel,
    remainingMinutesUntilOpen,
    usedOverride: isBeforeStart && settings.allowEarlyOverride,
    blockReason: null,
  };
}

/**
 * Resolves effective daily wage tariff for an employee (custom employee rate
 * if explicitly set by Owner, otherwise falls back to global default wages).
 */
export function resolveEmployeeWageRates(
  employee: EmployeeItem | null | undefined,
  defaults: EmployeeWageSettings
): EmployeeWageSettings {
  const dailyWage =
    typeof employee?.dailyWage === 'number' && Number.isFinite(employee.dailyWage) && employee.dailyWage >= 0
      ? Math.round(employee.dailyWage)
      : defaults.dailyWage;
  const mealAllowance =
    typeof employee?.mealAllowance === 'number' &&
    Number.isFinite(employee.mealAllowance) &&
    employee.mealAllowance >= 0
      ? Math.round(employee.mealAllowance)
      : defaults.mealAllowance;
  const defaultIncentive =
    typeof employee?.defaultIncentive === 'number' &&
    Number.isFinite(employee.defaultIncentive) &&
    employee.defaultIncentive >= 0
      ? Math.round(employee.defaultIncentive)
      : defaults.defaultIncentive;

  return { dailyWage, mealAllowance, defaultIncentive };
}

/**
 * Attempts to match an attendance submission to an Employee record by linkedUid
 * first, then exact case-insensitive name.
 */
export function findMatchingEmployeeForUser(
  employees: EmployeeItem[],
  userUid: string | null | undefined,
  displayName: string | null | undefined
): EmployeeItem | null {
  if (userUid) {
    const byUid = employees.find((e) => e.linkedUid && e.linkedUid.trim() === userUid);
    if (byUid) return byUid;
  }
  const cleanName = (displayName ?? '').trim().toLowerCase();
  if (cleanName) {
    const byName = employees.find((e) => e.name.trim().toLowerCase() === cleanName);
    if (byName) return byName;
  }
  return null;
}

export function buildAttendanceSubmissionId(date: string, userUid: string): string {
  return `${date}__${userUid}`;
}

export function buildAttendanceIdFromSubmission(submissionId: string): string {
  return `att_sub_${submissionId}`;
}

export function isOwnerProfile(profile: UserProfile | null | undefined): boolean {
  return Boolean(profile && profile.isActive && profile.role === 'owner');
}
