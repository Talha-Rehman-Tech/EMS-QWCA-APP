import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { syncIncompleteAttendanceLogs } from "@/lib/attendance";
import { formatLocalTime, getLocalDateString, isValidDateString } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import {
  AdminAttendanceClient,
  type TeamAttendanceRow,
} from "@/components/AdminAttendanceClient";

function extractLocalHHMM(utcDate: Date | null, timeZone: string): string {
  if (!utcDate) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(utcDate);
  const h = parts.find((p) => p.type === "hour")?.value ?? "00";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h}:${m}`;
}

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  const user = await requirePageUser(["ADMIN", "SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  await syncIncompleteAttendanceLogs(settings);

  const sp = await searchParams;
  const todayLocal = getLocalDateString(new Date(), settings.timezone);
  const selectedDate =
    sp.date && isValidDateString(sp.date) ? sp.date : todayLocal;
  const showIncompleteOnly = sp.view === "incomplete";

  const employees = await prisma.user.findMany({
    where: { isActive: true },
    select: { id: true, employeeCode: true, name: true, department: true },
    orderBy: { employeeCode: "asc" },
  });

  let rows: TeamAttendanceRow[] = [];

  if (showIncompleteOnly) {
    const logs = await prisma.attendanceLog.findMany({
      where: { status: "INCOMPLETE" },
      include: {
        user: { select: { employeeCode: true, name: true, department: true } },
      },
      orderBy: { workDate: "desc" },
    });
    rows = logs.map((l) => ({
      logId: l.id,
      userId: l.userId,
      employeeCode: l.user.employeeCode,
      employeeName: l.user.name,
      department: l.user.department,
      workDate: l.workDate,
      status: l.status,
      checkInDisplay: formatLocalTime(l.checkInUtc, settings.timezone),
      checkOutDisplay: formatLocalTime(l.checkOutUtc, settings.timezone),
      checkInHHMM: extractLocalHHMM(l.checkInUtc, settings.timezone),
      checkOutHHMM: extractLocalHHMM(l.checkOutUtc, settings.timezone),
      lateMinutes: l.lateMinutes,
      workedMinutes: l.workedMinutes,
      overtimeMinutes: l.overtimeMinutes,
      verifiedBy: l.checkInVerifiedBy,
      isManuallyEdited: l.isManuallyEdited,
      wasSimulated: l.wasSimulated,
      notes: l.notes,
    }));
  } else {
    const logs = await prisma.attendanceLog.findMany({
      where: { workDate: selectedDate },
    });
    const byUserId = new Map(logs.map((l) => [l.userId, l]));

    rows = employees.map((emp) => {
      const l = byUserId.get(emp.id);
      return {
        logId: l?.id ?? null,
        userId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.name,
        department: emp.department,
        workDate: selectedDate,
        status: l
          ? l.status
          : selectedDate < todayLocal
            ? "ABSENT"
            : "NOT_PUNCHED",
        checkInDisplay: formatLocalTime(l?.checkInUtc, settings.timezone),
        checkOutDisplay: formatLocalTime(l?.checkOutUtc, settings.timezone),
        checkInHHMM: extractLocalHHMM(l?.checkInUtc ?? null, settings.timezone),
        checkOutHHMM: extractLocalHHMM(l?.checkOutUtc ?? null, settings.timezone),
        lateMinutes: l?.lateMinutes ?? 0,
        workedMinutes: l?.workedMinutes ?? 0,
        overtimeMinutes: l?.overtimeMinutes ?? 0,
        verifiedBy: l?.checkInVerifiedBy ?? null,
        isManuallyEdited: l?.isManuallyEdited ?? false,
        wasSimulated: l?.wasSimulated ?? false,
        notes: l?.notes ?? null,
      };
    });
  }

  return (
    <div className="space-y-5">
      <ModuleTabs module="attendance" user={user} />
      <PageHeader
        title="Team Attendance"
        description={
          showIncompleteOnly
            ? "Missed check-outs marked Incomplete"
            : `Daily review for ${selectedDate}`
        }
      />
      <AdminAttendanceClient
        rows={rows}
        employees={employees}
        selectedDate={selectedDate}
        timezone={settings.timezone}
      />
    </div>
  );
}
