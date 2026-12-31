import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceMetrics, getLocalDateString } from "@/lib/time";
import { verifyOfficeLocation } from "@/lib/verification";
import { writeAuditLog } from "@/lib/audit";

const checkOutSchema = z.object({
  gps: z
    .object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(100000),
    })
    .optional()
    .nullable(),
});

export async function POST(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const parsed = checkOutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid GPS payload." },
      { status: 400 }
    );
  }

  const settings = await getCompanySettings();

  // Strictly enforce Wi-Fi IP and/or GPS geofence verification on the server
  const verification = verifyOfficeLocation({
    headers: request.headers,
    gps: parsed.data.gps ?? null,
    settings,
  });

  if (!verification.allowed) {
    return NextResponse.json(
      {
        error: `Check-Out blocked: ${verification.reason}`,
        verification,
      },
      { status: 403 }
    );
  }

  // Strictly use server UTC timestamp
  const nowUtc = new Date();
  const workDate = getLocalDateString(nowUtc, settings.timezone);

  const existing = await prisma.attendanceLog.findUnique({
    where: { userId_workDate: { userId: user.id, workDate } },
  });

  if (!existing || !existing.checkInUtc) {
    return NextResponse.json(
      { error: "No check-in record found for today. Please check in first." },
      { status: 400 }
    );
  }

  if (existing.checkOutUtc) {
    return NextResponse.json(
      { error: "You have already checked out today." },
      { status: 409 }
    );
  }

  const metrics = computeAttendanceMetrics({
    workDate,
    checkInUtc: existing.checkInUtc,
    checkOutUtc: nowUtc,
    timezone: settings.timezone,
    shiftStartTime: settings.shiftStartTime,
    shiftEndTime: settings.shiftEndTime,
    gracePeriodMinutes: settings.gracePeriodMinutes,
    overtimeThresholdMins: settings.overtimeThresholdMins,
    todayLocalDate: workDate,
  });

  // Atomic update prevents double-tap race conditions on slow mobile networks
  const claimed = await prisma.attendanceLog.updateMany({
    where: { id: existing.id, checkOutUtc: null },
    data: {
      checkOutUtc: nowUtc,
      status: metrics.status,
      lateMinutes: metrics.lateMinutes,
      overtimeMinutes: metrics.overtimeMinutes,
      workedMinutes: metrics.workedMinutes,
      checkOutIp: verification.effectiveIp,
      checkOutLat: verification.gpsLat,
      checkOutLng: verification.gpsLng,
      checkOutAccuracyM: verification.gpsAccuracyM,
      checkOutDistanceM: verification.gpsDistanceM,
      checkOutVerifiedBy: verification.verifiedBy,
      wasSimulated: existing.wasSimulated || verification.wasSimulated,
    },
  });
  if (claimed.count === 0) {
    return NextResponse.json(
      { error: "You have already checked out today." },
      { status: 409 }
    );
  }
  const updated = await prisma.attendanceLog.findUniqueOrThrow({
    where: { id: existing.id },
  });

  await writeAuditLog({
    actor: user,
    action: "ATTENDANCE_CHECK_OUT",
    entityType: "AttendanceLog",
    entityId: updated.id,
    oldValue: { checkOutUtc: null, status: existing.status },
    newValue: {
      checkOutUtc: nowUtc.toISOString(),
      status: updated.status,
      workedMinutes: updated.workedMinutes,
      overtimeMinutes: updated.overtimeMinutes,
      verifiedBy: updated.checkOutVerifiedBy,
      wasSimulated: updated.wasSimulated,
    },
    reason: verification.wasSimulated
      ? "Check-out performed with Super Admin Test Mode simulation active."
      : "Self check-out verified.",
    ipAddress: verification.detectedIp,
  });

  return NextResponse.json({ log: updated, verification });
}
