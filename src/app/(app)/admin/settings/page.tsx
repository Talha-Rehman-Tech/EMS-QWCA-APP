import { headers } from "next/headers";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { extractClientIpFromHeaders } from "@/lib/verification";
import type { VerificationMode } from "@/lib/constants";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { SettingsClient } from "@/components/SettingsClient";
import { ModuleTabs } from "@/components/ModuleTabs";

export default async function AdminSettingsPage() {
  const user = await requirePageUser(["SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  const detectedIp = extractClientIpFromHeaders(await headers());

  return (
    <div className="space-y-5">
      <ModuleTabs module="settings" user={user} />
      <PageHeader
        title="Settings"
        description="Shift rules, office verification, and localhost Test Mode"
      />
      <SettingsClient
        detectedIp={detectedIp}
        initialSettings={{
          companyName: settings.companyName,
          officeAddress: settings.officeAddress,
          timezone: settings.timezone,
          currency: settings.currency,
          shiftStartTime: settings.shiftStartTime,
          shiftEndTime: settings.shiftEndTime,
          weekendDays: settings.weekendDays,
          gracePeriodMinutes: settings.gracePeriodMinutes,
          overtimeThresholdMins: settings.overtimeThresholdMins,
          verificationMode: settings.verificationMode as VerificationMode,
          officeIps: settings.officeIps,
          officeLat: settings.officeLat,
          officeLng: settings.officeLng,
          officeRadiusMeters: settings.officeRadiusMeters,
          maxGpsAccuracyMeters: settings.maxGpsAccuracyMeters,
          testModeEnabled: settings.testModeEnabled,
          testSimulatedIp: settings.testSimulatedIp,
          testSimulatedLat: settings.testSimulatedLat,
          testSimulatedLng: settings.testSimulatedLng,
          testSimulatedAccuracyM: settings.testSimulatedAccuracyM,
        }}
      />
    </div>
  );
}
