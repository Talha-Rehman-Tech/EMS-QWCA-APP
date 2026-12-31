import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString } from "@/lib/time";

export async function GET() {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const settings = await getCompanySettings();
  return NextResponse.json({
    user,
    company: {
      companyName: settings.companyName,
      timezone: settings.timezone,
      currency: settings.currency,
      shiftStartTime: settings.shiftStartTime,
      shiftEndTime: settings.shiftEndTime,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      overtimeThresholdMins: settings.overtimeThresholdMins,
      verificationMode: settings.verificationMode,
      testModeEnabled: settings.testModeEnabled,
      todayLocalDate: getLocalDateString(new Date(), settings.timezone),
    },
  });
}
