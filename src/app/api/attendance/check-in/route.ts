import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceMetrics, getLocalDateString } from "@/lib/time";
import { verifyOfficeLocation } from "@/lib/verification";
import { writeAuditLog } from "@/lib/audit";

const checkInSchema = z.object({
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
  const parsed = checkInSchema.safeParse(body);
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
        error: `Check-In blocked: ${verification.reason}`,
        verification,
      },
      { status: 403 }
    );
  }

  // Strictly use server UTC timestamp — never trust client clock
  const nowUtc = new Date();
  const workDate = getLocalDateString(nowUtc, settings.timezone);

  const existing = await prisma.attendanceLog.findUnique({
    where: { userId_workDate: { userId: user.id, workDate } },
  });

  if (existing?.checkInUtc) {
    return NextResponse.json(
      { error: `You have already checked in today (${workDate}).` },
      { status: 409 }
    );
  }

  if (existing?.status === "ON_LEAVE") {
    return NextResponse.json(
      {
        error:
          "You have an approved leave recorded for today. Contact an Admin to adjust it before checking in.",
      },
      { status: 409 }
    );
  }

  const metrics = computeAttendanceMetrics({
    workDate,
    checkInUtc: nowUtc,
    checkOutUtc: null,
    timezone: settings.timezone,
    shiftStartTime: settings.shiftStartTime,
    shiftEndTime: settings.shiftEndTime,
    gracePeriodMinutes: settings.gracePeriodMinutes,
    overtimeThresholdMins: settings.overtimeThresholdMins,
    todayLocalDate: workDate,
  });

  try {
    const log = await prisma.attendanceLog.create({
      data: {
        userId: user.id,
        workDate,
        checkInUtc: nowUtc,
        status: metrics.status,
        lateMinutes: metrics.lateMinutes,
        overtimeMinutes: 0,
        workedMinutes: 0,
        checkInIp: verification.effectiveIp,
        checkInLat: verification.gpsLat,
        checkInLng: verification.gpsLng,
        checkInAccuracyM: verification.gpsAccuracyM,
        checkInDistanceM: verification.gpsDistanceM,
        checkInVerifiedBy: verification.verifiedBy,
        wasSimulated: verification.wasSimulated,
      },
    });

    await writeAuditLog({
      actor: user,
      action: "ATTENDANCE_CHECK_IN",
      entityType: "AttendanceLog",
      entityId: log.id,
      newValue: {
        workDate,
        checkInUtc: nowUtc.toISOString(),
        status: log.status,
        lateMinutes: log.lateMinutes,
        verifiedBy: log.checkInVerifiedBy,
        wasSimulated: log.wasSimulated,
      },
      reason: verification.wasSimulated
        ? "Check-in performed with Super Admin Test Mode simulation active."
        : "Self check-in verified.",
      ipAddress: verification.detectedIp,
    });

    return NextResponse.json({ log, verification }, { status: 201 });
  } catch (err: unknown) {
    // Handles race conditions hitting @@unique([userId, workDate])
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Duplicate check-in prevented for today." },
        { status: 409 }
      );
    }
    console.error("Check-in error:", err);
    return NextResponse.json(
      { error: "Failed to record check-in." },
      { status: 500 }
    );
  }
}
