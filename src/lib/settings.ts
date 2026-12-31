import { cache } from "react";
import type { CompanySettings } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Per-request cached company settings lookup so layout, page, and helpers
 * share a single Neon Postgres round trip per render.
 */
export const getCompanySettings = cache(async (): Promise<CompanySettings> => {
  const existing = await prisma.companySettings.findUnique({
    where: { id: "default" },
  });
  if (existing) return existing;

  return prisma.companySettings.create({
    data: {
      id: "default",
      companyName: "QWCA Office",
      officeAddress: "",
      timezone: "Asia/Karachi",
      currency: "PKR",
      shiftStartTime: "09:30",
      shiftEndTime: "17:30",
      weekendDays: "0",
      gracePeriodMinutes: 30,
      overtimeThresholdMins: 15,
      verificationMode: "WIFI_OR_GPS",
      officeIps: "127.0.0.1, ::1",
      officeLat: 24.8607,
      officeLng: 67.0011,
      officeRadiusMeters: 150,
      maxGpsAccuracyMeters: 100,
      testModeEnabled: false,
    },
  });
});

/** Per-request cached count of pending leaves (shared by AppShell and ModuleTabs). */
export const getPendingLeavesCount = cache(async (): Promise<number> => {
  return prisma.leaveRequest.count({ where: { status: "PENDING" } });
});
