import Link from "next/link";
import { headers } from "next/headers";
import {
  CheckCircle2,
  AlertTriangle,
  Timer,
  CalendarDays,
  ArrowRight,
  FlaskConical,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { isAdminOrAbove, requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import {
  computeAttendanceSummary,
  syncIncompleteAttendanceLogs,
} from "@/lib/attendance";
import {
  formatLocalTime,
  getLocalDateString,
  getMonthDateRange,
  isWeekendDate,
  parseWeekendDays,
} from "@/lib/time";
import { verifyOfficeLocation } from "@/lib/verification";
import { formatHoursFromMinutes, formatMonthName } from "@/lib/format";
import { CheckInOutCard } from "@/components/CheckInOutCard";
import { PageHeader, StatCard } from "@/components/ui/LayoutHelpers";
import { Card, CardHeader } from "@/components/ui/Card";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import type { VerificationMode } from "@/lib/constants";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requirePageUser();
  const settings = await getCompanySettings();
  await syncIncompleteAttendanceLogs(settings);

  const sp = await searchParams;
  const hdrs = await headers();
  const nowUtc = new Date();
  const todayLocalDate = getLocalDateString(nowUtc, settings.timezone);
  const [year, month] = todayLocalDate.split("-").map(Number);
  const { startDate, endDate } = getMonthDateRange(year, month);
  const weekendDays = parseWeekendDays(settings.weekendDays);

  const [todayLog, mySummary, myPendingLeaves] = await Promise.all([
    prisma.attendanceLog.findUnique({
      where: { userId_workDate: { userId: user.id, workDate: todayLocalDate } },
    }),
    computeAttendanceSummary({
      userId: user.id,
      startDate,
      endDate,
      settings,
      todayLocal: todayLocalDate,
    }),
    prisma.leaveRequest.count({
      where: { userId: user.id, status: "PENDING" },
    }),
  ]);

  const verification = verifyOfficeLocation({
    headers: hdrs,
    gps: null,
    settings,
  });

  const isAdmin = isAdminOrAbove(user.role);
  const teamUsers = isAdmin
    ? await prisma.user.findMany({
        where: { isActive: true },
        include: {
          attendanceLogs: { where: { workDate: todayLocalDate } },
        },
        orderBy: { employeeCode: "asc" },
      })
    : [];

  const serializedInitialStatus = {
    serverNowUtc: nowUtc.toISOString(),
    todayLocalDate,
    isWeekend: isWeekendDate(todayLocalDate, weekendDays),
    todayLog: todayLog
      ? {
          id: todayLog.id,
          workDate: todayLog.workDate,
          checkInUtc: todayLog.checkInUtc?.toISOString() ?? null,
          checkOutUtc: todayLog.checkOutUtc?.toISOString() ?? null,
          status: todayLog.status,
          lateMinutes: todayLog.lateMinutes,
          overtimeMinutes: todayLog.overtimeMinutes,
          workedMinutes: todayLog.workedMinutes,
          checkInVerifiedBy: todayLog.checkInVerifiedBy,
          checkOutVerifiedBy: todayLog.checkOutVerifiedBy,
          wasSimulated: todayLog.wasSimulated,
        }
      : null,
    verification,
    policy: {
      companyName: settings.companyName,
      timezone: settings.timezone,
      shiftStartTime: settings.shiftStartTime,
      shiftEndTime: settings.shiftEndTime,
      gracePeriodMinutes: settings.gracePeriodMinutes,
      overtimeThresholdMins: settings.overtimeThresholdMins,
      verificationMode: settings.verificationMode as VerificationMode,
      officeRadiusMeters: settings.officeRadiusMeters,
      maxGpsAccuracyMeters: settings.maxGpsAccuracyMeters,
      testModeEnabled: settings.testModeEnabled,
    },
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Hi, ${user.name.split(" ")[0]}`}
        description={formatMonthName(year, month)}
      />

      {sp.error === "forbidden" ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
          You don&apos;t have access to that page.
        </div>
      ) : null}

      <CheckInOutCard initialStatus={serializedInitialStatus} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="On-Time"
          value={`${mySummary.onTimeRate}%`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Late / Incomplete"
          value={`${mySummary.lateDays} / ${mySummary.incompleteDays}`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="amber"
        />
        <StatCard
          label="Overtime"
          value={formatHoursFromMinutes(mySummary.overtimeMinutes)}
          icon={<Timer className="h-4 w-4" />}
          tone="indigo"
        />
        <StatCard
          label="Pending Leaves"
          value={myPendingLeaves}
          icon={<CalendarDays className="h-4 w-4" />}
          tone="sky"
        />
      </div>

      {isAdmin ? (
        <Card className="overflow-hidden">
          <CardHeader>
            <h2 className="text-sm font-semibold text-slate-900">
              Today&apos;s Team ({todayLocalDate})
            </h2>
            <Link
              href="/admin/attendance"
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          {/* Mobile cards */}
          <div className="divide-y divide-slate-100 md:hidden">
            {teamUsers.map((emp) => {
              const l = emp.attendanceLogs[0];
              return (
                <div key={emp.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{emp.name}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      In {formatLocalTime(l?.checkInUtc, settings.timezone)} · Out{" "}
                      {formatLocalTime(l?.checkOutUtc, settings.timezone)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {l ? (
                      <>
                        <StatusBadge status={l.status} />
                        {l.wasSimulated ? (
                          <Badge tone="amber" className="gap-0.5">
                            <FlaskConical className="h-3 w-3" /> Sim
                          </Badge>
                        ) : null}
                      </>
                    ) : (
                      <Badge tone="slate">Not in</Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">In</th>
                  <th className="px-4 py-2.5">Out</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamUsers.map((emp) => {
                  const l = emp.attendanceLogs[0];
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-2.5 font-medium text-slate-900">
                        {emp.name}
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          {emp.department}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {l ? (
                          <div className="flex items-center gap-1">
                            <StatusBadge status={l.status} />
                            {l.wasSimulated ? (
                              <Badge tone="amber" className="gap-0.5">
                                <FlaskConical className="h-3 w-3" /> Sim
                              </Badge>
                            ) : null}
                          </div>
                        ) : (
                          <Badge tone="slate">Not in</Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600">
                        {formatLocalTime(l?.checkInUtc, settings.timezone)}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums text-slate-600">
                        {formatLocalTime(l?.checkOutUtc, settings.timezone)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}
    </div>
  );
}
