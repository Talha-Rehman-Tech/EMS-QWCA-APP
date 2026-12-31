/**
 * Pure timezone-safe date/time helpers using built-in Intl.DateTimeFormat.
 * All DB timestamps are stored in UTC; daily rules (workDate, late, overtime,
 * weekend days) are evaluated strictly in the configured company timezone.
 */

export function parseWeekendDays(weekendDaysStr: string): number[] {
  const parsed = weekendDaysStr
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return parsed.length > 0 ? Array.from(new Set(parsed)) : [0];
}

function getDateParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

/** Format a UTC Date into YYYY-MM-DD in the company local timezone. */
export function getLocalDateString(utcDate: Date, timeZone: string): string {
  const p = getDateParts(utcDate, timeZone);
  return `${String(p.year).padStart(4, "0")}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Parse YYYY-MM-DD and return weekday index: 0=Sunday .. 6=Saturday. */
export function getDayOfWeek(workDate: string): number {
  const [y, m, d] = workDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isWeekendDate(workDate: string, weekendDays: number[]): boolean {
  return weekendDays.includes(getDayOfWeek(workDate));
}

/**
 * Convert a local wall-clock date ("YYYY-MM-DD") and time ("HH:MM") in an IANA
 * timezone into the corresponding UTC Date. Runs a two-pass offset calculation
 * so it remains accurate across DST transitions too.
 */
export function localDateTimeToUtc(
  workDate: string,
  hhmm: string,
  timeZone: string
): Date {
  const [year, month, day] = workDate.split("-").map(Number);
  const [hour, minute] = hhmm.split(":").map(Number);

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  const offsetAt = (utcMs: number): number => {
    const p = getDateParts(new Date(utcMs), timeZone);
    const localAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
    return localAsUtcMs - utcMs;
  };

  const firstGuess = naiveUtcMs - offsetAt(naiveUtcMs);
  const refined = naiveUtcMs - offsetAt(firstGuess);
  return new Date(refined);
}

export function formatLocalTime(
  utcDate: Date | string | null | undefined,
  timeZone: string
): string {
  if (!utcDate) return "—";
  const d = typeof utcDate === "string" ? new Date(utcDate) : utcDate;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function formatLocalDateTime(
  utcDate: Date | string | null | undefined,
  timeZone: string
): string {
  if (!utcDate) return "—";
  const d = typeof utcDate === "string" ? new Date(utcDate) : utcDate;
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
}

export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

export function isValidTimeString(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(":").map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Enumerate all YYYY-MM-DD strings between startDate and endDate inclusive. */
export function enumerateDates(startDate: string, endDate: string): string[] {
  const result: string[] = [];
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const cursor = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));

  while (cursor <= end) {
    result.push(
      `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}-${String(cursor.getUTCDate()).padStart(2, "0")}`
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return result;
}

export function getMonthDateRange(year: number, month: number): {
  startDate: string;
  endDate: string;
} {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function countWorkingDays(
  startDate: string,
  endDate: string,
  weekendDays: number[]
): number {
  return enumerateDates(startDate, endDate).filter(
    (d) => !isWeekendDate(d, weekendDays)
  ).length;
}

export interface AttendanceComputeInput {
  workDate: string;
  checkInUtc: Date | null;
  checkOutUtc: Date | null;
  timezone: string;
  shiftStartTime: string;
  shiftEndTime: string;
  gracePeriodMinutes: number;
  overtimeThresholdMins: number;
  todayLocalDate: string;
}

export interface AttendanceComputeResult {
  status: "ON_TIME" | "LATE" | "INCOMPLETE" | "ABSENT";
  lateMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
}

/**
 * Compute daily status, late minutes, overtime minutes, and worked minutes.
 * Rules:
 * - Grace cutoff = shiftStart + gracePeriodMinutes.
 * - Checking in strictly after grace cutoff marks the day LATE and stores
 *   minutes past shift start (e.g. 09:30 shift + 30m grace, 10:05 in => 35m late).
 * - Past dates with check-in but no check-out become INCOMPLETE (never auto-filled).
 * - Time past shiftEnd >= overtimeThresholdMins counts toward overtimeMinutes.
 */
export function computeAttendanceMetrics(
  input: AttendanceComputeInput
): AttendanceComputeResult {
  if (!input.checkInUtc) {
    return {
      status: "ABSENT",
      lateMinutes: 0,
      overtimeMinutes: 0,
      workedMinutes: 0,
    };
  }

  const shiftStartUtc = localDateTimeToUtc(
    input.workDate,
    input.shiftStartTime,
    input.timezone
  );
  const shiftEndUtc = localDateTimeToUtc(
    input.workDate,
    input.shiftEndTime,
    input.timezone
  );
  const graceCutoffMs =
    shiftStartUtc.getTime() + input.gracePeriodMinutes * 60_000;

  const isLate = input.checkInUtc.getTime() > graceCutoffMs;
  const lateMinutes = isLate
    ? Math.max(0, Math.floor((input.checkInUtc.getTime() - shiftStartUtc.getTime()) / 60_000))
    : 0;

  if (!input.checkOutUtc) {
    const isPastDay = input.workDate < input.todayLocalDate;
    return {
      status: isPastDay ? "INCOMPLETE" : isLate ? "LATE" : "ON_TIME",
      lateMinutes,
      overtimeMinutes: 0,
      workedMinutes: 0,
    };
  }

  const workedMinutes = Math.max(
    0,
    Math.floor((input.checkOutUtc.getTime() - input.checkInUtc.getTime()) / 60_000)
  );
  const rawOvertimeMins = Math.floor(
    (input.checkOutUtc.getTime() - shiftEndUtc.getTime()) / 60_000
  );
  const overtimeMinutes =
    rawOvertimeMins >= input.overtimeThresholdMins ? rawOvertimeMins : 0;

  return {
    status: isLate ? "LATE" : "ON_TIME",
    lateMinutes,
    overtimeMinutes,
    workedMinutes,
  };
}

/** Add or subtract days from a YYYY-MM-DD date string. */
export function shiftDateString(workDate: string, deltaDays: number): string {
  const [y, m, d] = workDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}
