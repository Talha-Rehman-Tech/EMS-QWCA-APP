import Link from "next/link";
import {
  FlaskConical,
  PenLine,
  CheckCircle2,
  AlertTriangle,
  Clock3,
  Timer,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import {
  computeAttendanceSummary,
  syncIncompleteAttendanceLogs,
} from "@/lib/attendance";
import {
  enumerateDates,
  formatLocalTime,
  getDayOfWeek,
  getLocalDateString,
  getMonthDateRange,
  isWeekendDate,
  parseWeekendDays,
} from "@/lib/time";
import { formatHoursFromMinutes, formatMinutes, formatMonthName } from "@/lib/format";
import { DAY_NAMES } from "@/lib/constants";
import { PageHeader, StatCard } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { Card } from "@/components/ui/Card";
import { Badge, StatusBadge } from "@/components/ui/Badge";

export default async function MyAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const user = await requirePageUser();
  const settings = await getCompanySettings();
  await syncIncompleteAttendanceLogs(settings);

  const sp = await searchParams;
  const todayLocal = getLocalDateString(new Date(), settings.timezone);
  const defaultYM = todayLocal.slice(0, 7);
  const selectedYM =
    sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : defaultYM;

  const [year, month] = selectedYM.split("-").map(Number);
  const { startDate, endDate } = getMonthDateRange(year, month);
  const weekendDays = parseWeekendDays(settings.weekendDays);

  const [logs, summary] = await Promise.all([
    prisma.attendanceLog.findMany({
      where: {
        userId: user.id,
        workDate: { gte: startDate, lte: endDate },
      },
      orderBy: { workDate: "desc" },
    }),
    computeAttendanceSummary({
      userId: user.id,
      startDate,
      endDate,
      settings,
      todayLocal,
    }),
  ]);

  const logByDate = new Map(logs.map((l) => [l.workDate, l]));
  const allDatesDesc = enumerateDates(startDate, endDate)
    .filter((d) => d <= todayLocal)
    .reverse();

  // Month switcher options (last 6 months)
  const monthOptions: Array<{ value: string; label: string }> = [];
  const [curY, curM] = defaultYM.split("-").map(Number);
  for (let i = 0; i < 6; i++) {
    const dt = new Date(Date.UTC(curY, curM - 1 - i, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth() + 1;
    monthOptions.push({
      value: `${y}-${String(m).padStart(2, "0")}`,
      label: formatMonthName(y, m),
    });
  }

  return (
    <div className="space-y-5">
      <ModuleTabs module="attendance" user={user} />
      <PageHeader
        title="My Attendance"
        description={`${formatMonthName(year, month)} · ${settings.timezone}`}
        actions={
          <div className="flex flex-wrap gap-1.5">
            {monthOptions.slice(0, 4).map((opt) => (
              <Link
                key={opt.value}
                href={`/attendance?month=${opt.value}`}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  opt.value === selectedYM
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {opt.label}
              </Link>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          label="On-Time Rate"
          value={`${summary.onTimeRate}%`}
          hint={`${summary.onTimeDays} on-time / ${summary.presentDays} present`}
          icon={<CheckCircle2 className="h-5 w-5" />}
          tone="emerald"
        />
        <StatCard
          label="Late Days"
          value={summary.lateDays}
          hint={`After ${settings.gracePeriodMinutes}m grace`}
          icon={<AlertTriangle className="h-5 w-5" />}
          tone="amber"
        />
        <StatCard
          label="Incomplete / Absent"
          value={`${summary.incompleteDays} / ${summary.absentDays}`}
          hint={`${summary.paidLeaveDays + summary.unpaidLeaveDays} approved leave day(s)`}
          icon={<Clock3 className="h-5 w-5" />}
          tone="rose"
        />
        <StatCard
          label="Overtime Hours"
          value={formatHoursFromMinutes(summary.overtimeMinutes)}
          hint={`${summary.overtimeMinutes} total OT mins`}
          icon={<Timer className="h-5 w-5" />}
          tone="indigo"
        />
      </div>

      <Card className="overflow-hidden">
        {/* Mobile daily cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {allDatesDesc.map((workDate) => {
            const weekend = isWeekendDate(workDate, weekendDays);
            const log = logByDate.get(workDate);
            const dayLabel = DAY_NAMES[getDayOfWeek(workDate)].slice(0, 3);
            return (
              <div
                key={workDate}
                className={`px-4 py-3 ${weekend ? "bg-slate-50/70" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-medium text-slate-900 tabular-nums">
                    {workDate}{" "}
                    <span className="text-xs font-normal text-slate-500">{dayLabel}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {log ? (
                      <StatusBadge status={log.status} />
                    ) : weekend ? (
                      <Badge tone="slate">Weekend</Badge>
                    ) : workDate === todayLocal ? (
                      <Badge tone="slate">Pending</Badge>
                    ) : (
                      <StatusBadge status="ABSENT" />
                    )}
                    {log?.isManuallyEdited ? <Badge tone="indigo">Edited</Badge> : null}
                    {log?.wasSimulated ? <Badge tone="amber">Sim</Badge> : null}
                  </div>
                </div>
                {log ? (
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                    <span>In {formatLocalTime(log.checkInUtc, settings.timezone)}</span>
                    <span>Out {formatLocalTime(log.checkOutUtc, settings.timezone)}</span>
                    {log.lateMinutes > 0 ? (
                      <span className="text-amber-700">{log.lateMinutes}m late</span>
                    ) : null}
                    {log.overtimeMinutes > 0 ? (
                      <span className="font-medium text-emerald-700">
                        +{formatMinutes(log.overtimeMinutes)} OT
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Desktop table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Check-In</th>
                <th className="px-4 py-3">Check-Out</th>
                <th className="px-4 py-3">Late</th>
                <th className="px-4 py-3">Worked</th>
                <th className="px-4 py-3">Overtime</th>
                <th className="px-4 py-3">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allDatesDesc.map((workDate) => {
                const weekend = isWeekendDate(workDate, weekendDays);
                const log = logByDate.get(workDate);
                const dayLabel = DAY_NAMES[getDayOfWeek(workDate)].slice(0, 3);

                return (
                  <tr
                    key={workDate}
                    className={weekend ? "bg-slate-50/70 text-slate-400" : "hover:bg-slate-50/60"}
                  >
                    <td className="px-5 py-3 whitespace-nowrap">
                      <span className="font-medium text-slate-900 tabular-nums">
                        {workDate}
                      </span>
                      <span className="ml-1.5 text-xs text-slate-500">{dayLabel}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {log ? (
                          <StatusBadge status={log.status} />
                        ) : weekend ? (
                          <Badge tone="slate">Weekend</Badge>
                        ) : workDate === todayLocal ? (
                          <Badge tone="slate">Pending</Badge>
                        ) : (
                          <StatusBadge status="ABSENT" />
                        )}
                        {log?.isManuallyEdited ? (
                          <Badge tone="indigo" className="gap-0.5">
                            <PenLine className="h-3 w-3" /> Edited
                          </Badge>
                        ) : null}
                        {log?.wasSimulated ? (
                          <Badge tone="amber" className="gap-0.5">
                            <FlaskConical className="h-3 w-3" /> Sim
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {formatLocalTime(log?.checkInUtc, settings.timezone)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {formatLocalTime(log?.checkOutUtc, settings.timezone)}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-amber-700">
                      {log && log.lateMinutes > 0 ? `${log.lateMinutes}m` : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {log && log.workedMinutes > 0
                        ? formatMinutes(log.workedMinutes)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-medium text-emerald-700">
                      {log && log.overtimeMinutes > 0
                        ? `+${formatMinutes(log.overtimeMinutes)}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {log?.checkInVerifiedBy ?? "—"}
                      {log?.checkInDistanceM !== null &&
                      log?.checkInDistanceM !== undefined
                        ? ` (${Math.round(log.checkInDistanceM)}m)`
                        : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
