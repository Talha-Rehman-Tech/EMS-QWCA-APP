import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { VERIFICATION_MODES } from "@/lib/constants";
import { isValidTimeString, isValidTimezone } from "@/lib/time";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const settingsPatchSchema = z.object({
  companyName: z.string().trim().min(2).max(100).optional(),
  officeAddress: z.string().trim().min(2).max(200).optional(),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimezone, "Invalid IANA timezone (e.g. Asia/Karachi).")
    .optional(),
  currency: z.string().trim().min(2).max(10).optional(),
  shiftStartTime: z
    .string()
    .refine(isValidTimeString, "Shift start time must be HH:MM.")
    .optional(),
  shiftEndTime: z
    .string()
    .refine(isValidTimeString, "Shift end time must be HH:MM.")
    .optional(),
  weekendDays: z.string().trim().min(1).max(20).optional(),
  gracePeriodMinutes: z.number().int().min(0).max(180).optional(),
  overtimeThresholdMins: z.number().int().min(0).max(240).optional(),
  verificationMode: z.enum(VERIFICATION_MODES).optional(),
  officeIps: z.string().max(1000).optional(),
  officeLat: z.number().min(-90).max(90).optional(),
  officeLng: z.number().min(-180).max(180).optional(),
  officeRadiusMeters: z.number().int().min(10).max(10000).optional(),
  maxGpsAccuracyMeters: z.number().int().min(5).max(5000).optional(),
  testModeEnabled: z.boolean().optional(),
  testSimulatedIp: z.string().trim().max(80).nullable().optional(),
  testSimulatedLat: z.number().min(-90).max(90).nullable().optional(),
  testSimulatedLng: z.number().min(-180).max(180).nullable().optional(),
  testSimulatedAccuracyM: z.number().min(0).max(5000).nullable().optional(),
});

export async function GET(request: Request) {
  const { error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const settings = await getCompanySettings();
  const detectedIp = extractClientIpFromHeaders(request.headers);
  return NextResponse.json({ settings, detectedIp });
}

export async function PATCH(request: Request) {
  const { user: actor, error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings values." },
      { status: 400 }
    );
  }

  const current = await getCompanySettings();
  const updateData = {
    ...parsed.data,
    testSimulatedIp:
      parsed.data.testSimulatedIp === undefined
        ? current.testSimulatedIp
        : parsed.data.testSimulatedIp || null,
  };

  const updated = await prisma.companySettings.update({
    where: { id: "default" },
    data: updateData,
  });

  await writeAuditLog({
    actor,
    action: "SETTINGS_UPDATED",
    entityType: "CompanySettings",
    entityId: "default",
    oldValue: {
      shiftStartTime: current.shiftStartTime,
      shiftEndTime: current.shiftEndTime,
      weekendDays: current.weekendDays,
      gracePeriodMinutes: current.gracePeriodMinutes,
      overtimeThresholdMins: current.overtimeThresholdMins,
      verificationMode: current.verificationMode,
      officeIps: current.officeIps,
      officeLat: current.officeLat,
      officeLng: current.officeLng,
      officeRadiusMeters: current.officeRadiusMeters,
      testModeEnabled: current.testModeEnabled,
      testSimulatedIp: current.testSimulatedIp,
      testSimulatedLat: current.testSimulatedLat,
      testSimulatedLng: current.testSimulatedLng,
    },
    newValue: {
      shiftStartTime: updated.shiftStartTime,
      shiftEndTime: updated.shiftEndTime,
      weekendDays: updated.weekendDays,
      gracePeriodMinutes: updated.gracePeriodMinutes,
      overtimeThresholdMins: updated.overtimeThresholdMins,
      verificationMode: updated.verificationMode,
      officeIps: updated.officeIps,
      officeLat: updated.officeLat,
      officeLng: updated.officeLng,
      officeRadiusMeters: updated.officeRadiusMeters,
      testModeEnabled: updated.testModeEnabled,
      testSimulatedIp: updated.testSimulatedIp,
      testSimulatedLat: updated.testSimulatedLat,
      testSimulatedLng: updated.testSimulatedLng,
    },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({
    settings: updated,
    detectedIp: extractClientIpFromHeaders(request.headers),
  });
}
