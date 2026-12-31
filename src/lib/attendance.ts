import type { CompanySettings } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  enumerateDates,
  getLocalDateString,
  isWeekendDate,
  parseWeekendDays,
} from "@/lib/time";
import { round2 } from "@/lib/format";

const SYNC_THROTTLE_MS = 10 * 60 * 1000; // 10 minutes
let lastSyncState: { day: string; atMs: number } | null = null;

/**
 * Ensure any past day that has a check-in but no check-out is marked INCOMPLETE
 * instead of auto-filling a check-out timestamp. Throttled to avoid an extra
 * Postgres UPDATE round trip on every page navigation; pass `force: true` for
 * authoritative batch runs (e.g. payroll generation).
 */
export async function syncIncompleteAttendanceLogs(
  settings: CompanySettings,
  force = false
): Promise<void> {
  const todayLocal = getLocalDateString(new Date(), settings.timezone);
  const nowMs = Date.now();
  if (
    !force &&
    lastSyncState &&
    lastSyncState.day === todayLocal &&
    nowMs - lastSyncState.atMs < SYNC_THROTTLE_MS
  ) {
    return;
  }

  await prisma.attendanceLog.updateMany({
    where: {
      workDate: { lt: todayLocal },
      checkInUtc: { not: null },
      checkOutUtc: null,
      status: { notIn: ["INCOMPLETE", "ON_LEAVE"] },
    },
    data: {
      status: "INCOMPLETE",
    },
  });
  lastSyncState = { day: todayLocal, atMs: nowMs };
}

export interface AttendanceSummary {
  startDate: string;
  endDate: string;
  workingDaysElapsed: number;
  workingDaysTotal: number;
  presentDays: number; // ON_TIME + LATE + INCOMPLETE with check-in
  onTimeDays: number;
  lateDays: number;
  incompleteDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  overtimeMinutes: number;
  overtimeHours: number;
  onTimeRate: number; // percentage of attended days that were ON_TIME
}

/**
 * Compute an employee's attendance summary across [startDate, endDate].
 * Only elapsed working days strictly before todayLocal count as ABSENT when
 * neither punched nor on approved leave, so today's unfinished shift is never
 * penalized prematurely.
 */
export async function computeAttendanceSummary(params: {
  userId: string;
  startDate: string;
  endDate: string;
  settings: CompanySettings;
  todayLocal?: string;
}): Promise<AttendanceSummary> {
  const { userId, startDate, endDate, settings } = params;
  const todayLocal =
    params.todayLocal ?? getLocalDateString(new Date(), settings.timezone);
  const weekendDays = parseWeekendDays(settings.weekendDays);

  const [logs, approvedLeaves] = await Promise.all([
    prisma.attendanceLog.findMany({
      where: {
        userId,
        workDate: { gte: startDate, lte: endDate },
      },
    }),
    prisma.leaveRequest.findMany({
      where: {
        userId,
        status: "APPROVED",
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    }),
  ]);

  const logByDate = new Map(logs.map((l) => [l.workDate, l]));
  const leaveTypeByDate = new Map<string, string>();

  for (const leave of approvedLeaves) {
    const leaveDates = enumerateDates(leave.startDate, leave.endDate);
    for (const d of leaveDates) {
      if (d >= startDate && d <= endDate && !isWeekendDate(d, weekendDays)) {
        leaveTypeByDate.set(d, leave.leaveType);
      }
    }
  }

  const allDates = enumerateDates(startDate, endDate);
  let workingDaysTotal = 0;
  let workingDaysElapsed = 0;
  let onTimeDays = 0;
  let lateDays = 0;
  let incompleteDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let absentDays = 0;
  let overtimeMinutes = 0;

  for (const d of allDates) {
    if (isWeekendDate(d, weekendDays)) continue;
    workingDaysTotal++;

    const log = logByDate.get(d);
    const approvedLeaveType = leaveTypeByDate.get(d);

    if (d < todayLocal) {
      workingDaysElapsed++;
    }

    if (log && log.checkInUtc) {
      const effectiveStatus =
        !log.checkOutUtc && d < todayLocal ? "INCOMPLETE" : log.status;
      if (effectiveStatus === "INCOMPLETE") {
        incompleteDays++;
      } else if (effectiveStatus === "LATE") {
        lateDays++;
      } else {
        onTimeDays++;
      }
      overtimeMinutes += log.overtimeMinutes || 0;
    } else if (approvedLeaveType || log?.status === "ON_LEAVE") {
      if (approvedLeaveType === "UNPAID") {
        unpaidLeaveDays++;
      } else {
        paidLeaveDays++;
      }
    } else if (log?.status === "ABSENT" || d < todayLocal) {
      absentDays++;
    }
  }

  const presentDays = onTimeDays + lateDays + incompleteDays;
  const onTimeRate =
    presentDays > 0 ? round2((onTimeDays / presentDays) * 100) : 0;

  return {
    startDate,
    endDate,
    workingDaysElapsed,
    workingDaysTotal,
    presentDays,
    onTimeDays,
    lateDays,
    incompleteDays,
    paidLeaveDays,
    unpaidLeaveDays,
    absentDays,
    overtimeMinutes,
    overtimeHours: round2(overtimeMinutes / 60),
    onTimeRate,
  };
}
