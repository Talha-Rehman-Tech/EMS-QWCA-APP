import type { CompanySettings } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function getCompanySettings(): Promise<CompanySettings> {
  const existing = await prisma.companySettings.findUnique({
    where: { id: "default" },
  });
  if (existing) return existing;

  return prisma.companySettings.create({
    data: {
      id: "default",
      companyName: "QWCA Office",
      officeAddress: "Clifton Block 4, Karachi, Pakistan",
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
}
