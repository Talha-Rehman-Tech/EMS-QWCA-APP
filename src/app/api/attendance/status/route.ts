import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString, isWeekendDate, parseWeekendDays } from "@/lib/time";
import { verifyOfficeLocation } from "@/lib/verification";
import { syncIncompleteAttendanceLogs } from "@/lib/attendance";

const gpsSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000),
  })
  .optional()
  .nullable();

async function buildStatusResponse(
  userId: string,
  headers: Headers,
  gps?: { latitude: number; longitude: number; accuracy: number } | null
) {
  const settings = await getCompanySettings();
  await syncIncompleteAttendanceLogs(settings);

  const nowUtc = new Date();
  const todayLocalDate = getLocalDateString(nowUtc, settings.timezone);
  const weekendDays = parseWeekendDays(settings.weekendDays);

  const todayLog = await prisma.attendanceLog.findUnique({
    where: {
      userId_workDate: { userId, workDate: todayLocalDate },
    },
  });

  const verification = verifyOfficeLocation({
    headers,
    gps: gps ?? null,
    settings,
  });

  return {
    serverNowUtc: nowUtc.toISOString(),
    todayLocalDate,
    isWeekend: isWeekendDate(todayLocalDate, weekendDays),
    todayLog,
    verification,
    policy: {
      companyName: settings.companyName,
      timezone: settings.timezone,
      shiftStartTime: settings.shiftStartTime,
      shiftEndTime: settings.shiftEndTime,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      overtimeThresholdMins: settings.overtimeThresholdMins,
      verificationMode: settings.verificationMode,
      officeRadiusMeters: settings.officeRadiusMeters,
      maxGpsAccuracyMeters: settings.maxGpsAccuracyMeters,
      testModeEnabled: settings.testModeEnabled,
    },
  };
}

export async function GET(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const data = await buildStatusResponse(user.id, request.headers, null);
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const body = await request.json().catch(() => ({}));
  const parsed = gpsSchema.safeParse(body?.gps ?? null);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid GPS coordinates provided." },
      { status: 400 }
    );
  }

  const data = await buildStatusResponse(user.id, request.headers, parsed.data);
  return NextResponse.json(data);
}
