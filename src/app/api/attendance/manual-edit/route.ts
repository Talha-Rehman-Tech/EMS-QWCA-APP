import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import {
  computeAttendanceMetrics,
  getLocalDateString,
  isValidDateString,
  isValidTimeString,
  localDateTimeToUtc,
} from "@/lib/time";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const manualEditSchema = z.object({
  userId: z.string().min(1),
  workDate: z.string().refine(isValidDateString, "Invalid date (YYYY-MM-DD)."),
  checkInTime: z
    .string()
    .optional()
    .nullable()
    .refine(
      (v) => !v || isValidTimeString(v),
      "Check-in time must be HH:MM (24-hour)."
    ),
  checkOutTime: z
    .string()
    .optional()
    .nullable()
    .refine(
      (v) => !v || isValidTimeString(v),
      "Check-out time must be HH:MM (24-hour)."
    ),
  overrideStatus: z.enum(["AUTO", "ON_LEAVE", "ABSENT"]).default("AUTO"),
  reason: z
    .string()
    .trim()
    .min(5, "A mandatory reason (at least 5 characters) is required for manual edits."),
  notes: z.string().trim().max(300).optional().nullable(),
});

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = manualEditSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid manual edit input." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const targetUser = await prisma.user.findUnique({
    where: { id: data.userId },
    select: { id: true, name: true, email: true, employeeCode: true },
  });
  if (!targetUser) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }

  const settings = await getCompanySettings();
  const todayLocal = getLocalDateString(new Date(), settings.timezone);

  const existing = await prisma.attendanceLog.findUnique({
    where: { userId_workDate: { userId: data.userId, workDate: data.workDate } },
  });

  let checkInUtc: Date | null = null;
  let checkOutUtc: Date | null = null;
  let status = "ABSENT";
  let lateMinutes = 0;
  let overtimeMinutes = 0;
  let workedMinutes = 0;

  if (data.overrideStatus === "ON_LEAVE") {
    status = "ON_LEAVE";
  } else if (data.overrideStatus === "ABSENT") {
    status = "ABSENT";
  } else {
    if (data.checkInTime) {
      checkInUtc = localDateTimeToUtc(
        data.workDate,
        data.checkInTime,
        settings.timezone
      );
    }
    if (data.checkOutTime) {
      checkOutUtc = localDateTimeToUtc(
        data.workDate,
        data.checkOutTime,
        settings.timezone
      );
    }
    if (checkOutUtc && !checkInUtc) {
      return NextResponse.json(
        { error: "Cannot set check-out time without a check-in time." },
        { status: 400 }
      );
    }
    if (checkInUtc && checkOutUtc && checkOutUtc <= checkInUtc) {
      return NextResponse.json(
        { error: "Check-out time must be after check-in time." },
        { status: 400 }
      );
    }

    const metrics = computeAttendanceMetrics({
      workDate: data.workDate,
      checkInUtc,
      checkOutUtc,
      timezone: settings.timezone,
      shiftStartTime: settings.shiftStartTime,
      shiftEndTime: settings.shiftEndTime,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      overtimeThresholdMins: settings.overtimeThresholdMins,
      todayLocalDate: todayLocal,
    });
    status = metrics.status;
    lateMinutes = metrics.lateMinutes;
    overtimeMinutes = metrics.overtimeMinutes;
    workedMinutes = metrics.workedMinutes;
  }

  const oldSnapshot = existing
    ? {
        workDate: existing.workDate,
        status: existing.status,
        checkInUtc: existing.checkInUtc?.toISOString() ?? null,
        checkOutUtc: existing.checkOutUtc?.toISOString() ?? null,
        lateMinutes: existing.lateMinutes,
        overtimeMinutes: existing.overtimeMinutes,
        workedMinutes: existing.workedMinutes,
        notes: existing.notes,
      }
    : null;

  const updated = await prisma.attendanceLog.upsert({
    where: { userId_workDate: { userId: data.userId, workDate: data.workDate } },
    create: {
      userId: data.userId,
      workDate: data.workDate,
      checkInUtc,
      checkOutUtc,
      status,
      lateMinutes,
      overtimeMinutes,
      workedMinutes,
      checkInVerifiedBy: checkInUtc ? "MANUAL" : null,
      checkOutVerifiedBy: checkOutUtc ? "MANUAL" : null,
      isManuallyEdited: true,
      notes: data.notes || data.reason,
    },
    update: {
      checkInUtc,
      checkOutUtc,
      status,
      lateMinutes,
      overtimeMinutes,
      workedMinutes,
      checkInVerifiedBy: checkInUtc ? existing?.checkInVerifiedBy ?? "MANUAL" : null,
      checkOutVerifiedBy: checkOutUtc ? "MANUAL" : null,
      isManuallyEdited: true,
      notes: data.notes || data.reason,
    },
  });

  await writeAuditLog({
    actor,
    action: "ATTENDANCE_MANUAL_EDIT",
    entityType: "AttendanceLog",
    entityId: updated.id,
    oldValue: oldSnapshot,
    newValue: {
      employee: `${targetUser.employeeCode} ${targetUser.name}`,
      workDate: updated.workDate,
      status: updated.status,
      checkInUtc: updated.checkInUtc?.toISOString() ?? null,
      checkOutUtc: updated.checkOutUtc?.toISOString() ?? null,
      lateMinutes: updated.lateMinutes,
      overtimeMinutes: updated.overtimeMinutes,
      workedMinutes: updated.workedMinutes,
      notes: updated.notes,
    },
    reason: data.reason,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ log: updated });
}
