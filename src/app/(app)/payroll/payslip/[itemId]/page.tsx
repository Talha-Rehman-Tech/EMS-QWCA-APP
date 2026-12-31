import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { isAdminOrAbove, requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { formatCurrency, formatMinutes, formatMonthName } from "@/lib/format";
import { formatLocalDateTime } from "@/lib/time";
import { StatusBadge } from "@/components/ui/Badge";
import { PrintPayslipButton } from "@/components/PrintPayslipButton";
import { BrandLogo } from "@/components/BrandLogo";

export default async function PayslipDetailPage({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const user = await requirePageUser();
  const { itemId } = await params;

  const item = await prisma.payrollItem.findUnique({
    where: { id: itemId },
    include: { payrollRun: true },
  });
  if (!item) {
    notFound();
  }

  const isAdmin = isAdminOrAbove(user.role);
  if (!isAdmin && (item.userId !== user.id || item.payrollRun.status === "DRAFT")) {
    redirect("/?error=forbidden");
  }

  const settings = await getCompanySettings();
  const periodLabel = formatMonthName(item.payrollRun.year, item.payrollRun.month);
  const totalDeductions =
    item.unpaidLeaveDeduction + item.absenceDeduction + item.deduction;

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={isAdmin ? "/admin/payroll" : "/payroll/my"}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {isAdmin ? "Payroll Runs" : "My Payslips"}
        </Link>
        <PrintPayslipButton />
      </div>

      {/* A4 Printable Payslip Sheet */}
      <article className="payslip-sheet mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-5">
          <div>
            <div className="flex items-center gap-3">
              <BrandLogo size="md" alt={`${settings.companyName} logo`} />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {settings.companyName}
                </h1>
                <p className="text-xs text-slate-500">{settings.officeAddress}</p>
              </div>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Salary Payslip
            </p>
            <p className="text-lg font-bold text-slate-900">{periodLabel}</p>
            <div className="mt-1">
              <StatusBadge status={item.payrollRun.status} />
            </div>
          </div>
        </header>

        {/* Employee Snapshot */}
        <section className="grid grid-cols-2 gap-4 border-b border-slate-200 py-5 text-sm sm:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Employee</p>
            <p className="font-semibold text-slate-900">{item.employeeNameSnapshot}</p>
            <p className="text-xs text-slate-500">{item.employeeCodeSnapshot}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Department</p>
            <p className="font-medium text-slate-900">{item.departmentSnapshot}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Job Title</p>
            <p className="font-medium text-slate-900">{item.jobTitleSnapshot}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Working Days</p>
            <p className="font-medium text-slate-900 tabular-nums">
              {item.workingDaysInMonth} days
            </p>
          </div>
        </section>

        {/* Attendance Breakdown */}
        <section className="border-b border-slate-200 py-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Attendance Summary
          </h2>
          <div className="grid grid-cols-3 gap-3 text-xs sm:grid-cols-6">
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Present</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-slate-900">
                {item.presentDays}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Late</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-amber-700">
                {item.lateDays}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Paid Leave</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-sky-700">
                {item.paidLeaveDays}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Unpaid</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-rose-700">
                {item.unpaidLeaveDays}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Absent</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-rose-700">
                {item.absentDays}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <p className="text-slate-500">Overtime</p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-emerald-700">
                {formatMinutes(item.overtimeMinutes)}
              </p>
            </div>
          </div>
        </section>

        {/* Earnings & Deductions */}
        <section className="grid gap-6 border-b border-slate-200 py-5 sm:grid-cols-2">
          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-emerald-700">
              Earnings
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Base Salary</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(item.baseSalarySnapshot, item.currencySnapshot)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Allowances</dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(item.allowancesSnapshot, item.currencySnapshot)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  Overtime Pay ({formatMinutes(item.overtimeMinutes)} @{" "}
                  {item.overtimeHourlyRateSnapshot}/hr)
                </dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(item.overtimePay, item.currencySnapshot)}
                </dd>
              </div>
              {item.bonus > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-slate-600">
                    Bonus{item.bonusNote ? ` (${item.bonusNote})` : ""}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatCurrency(item.bonus, item.currencySnapshot)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                <dt>Gross Earnings</dt>
                <dd className="tabular-nums">
                  {formatCurrency(item.grossPay, item.currencySnapshot)}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-rose-700">
              Deductions
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  Unpaid Leave ({item.unpaidLeaveDays} day × {item.dailyRate})
                </dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(item.unpaidLeaveDeduction, item.currencySnapshot)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">
                  Absence Deduction ({item.absentDays} day × {item.dailyRate})
                </dt>
                <dd className="font-medium tabular-nums">
                  {formatCurrency(item.absenceDeduction, item.currencySnapshot)}
                </dd>
              </div>
              {item.deduction > 0 ? (
                <div className="flex justify-between">
                  <dt className="text-slate-600">
                    Other{item.deductionNote ? ` (${item.deductionNote})` : ""}
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatCurrency(item.deduction, item.currencySnapshot)}
                  </dd>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-rose-700">
                <dt>Total Deductions</dt>
                <dd className="tabular-nums">
                  -{formatCurrency(totalDeductions, item.currencySnapshot)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Net Pay Banner */}
        <section className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-900 px-6 py-4 text-white">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-300">
              Net Pay
            </p>
            <p className="text-xs text-slate-400">
              {item.payrollRun.finalizedAt
                ? `Finalized ${formatLocalDateTime(item.payrollRun.finalizedAt, settings.timezone)}`
                : "Draft preview — not finalized yet"}
              {item.isPaid && item.paidAt
                ? ` · Paid ${formatLocalDateTime(item.paidAt, settings.timezone)}`
                : ""}
            </p>
          </div>
          <p className="text-2xl font-bold tabular-nums sm:text-3xl">
            {formatCurrency(item.netPay, item.currencySnapshot)}
          </p>
        </section>

        <footer className="mt-10 grid grid-cols-1 gap-6 pt-6 text-xs text-slate-500 sm:grid-cols-2 sm:gap-8 print:grid-cols-2">
          <div className="border-t border-slate-300 pt-2">
            Authorized Signatory ({settings.companyName})
          </div>
          <div className="border-t border-slate-300 pt-2 text-right">
            Employee Signature ({item.employeeNameSnapshot})
          </div>
        </footer>
      </article>
    </div>
  );
}
