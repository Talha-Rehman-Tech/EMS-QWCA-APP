import type { CompanySettings, PayrollItem, PayrollRun } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { computeAttendanceSummary, syncIncompleteAttendanceLogs } from "@/lib/attendance";
import { getMonthDateRange } from "@/lib/time";
import { round2 } from "@/lib/format";

export function computePayrollMoney(params: {
  baseSalary: number;
  allowances: number;
  overtimeHourlyRate: number;
  workingDaysInMonth: number;
  overtimeMinutes: number;
  unpaidLeaveDays: number;
  absentDays: number;
  bonus: number;
  deduction: number;
}) {
  const safeWorkingDays = Math.max(1, params.workingDaysInMonth);
  const dailyRate = round2(params.baseSalary / safeWorkingDays);
  const overtimePay = round2(
    (params.overtimeMinutes / 60) * params.overtimeHourlyRate
  );
  const unpaidLeaveDeduction = round2(params.unpaidLeaveDays * dailyRate);
  const absenceDeduction = round2(params.absentDays * dailyRate);
  const grossPay = round2(
    params.baseSalary + params.allowances + overtimePay + params.bonus
  );
  const netPay = round2(
    Math.max(
      0,
      grossPay - unpaidLeaveDeduction - absenceDeduction - params.deduction
    )
  );

  return {
    dailyRate,
    overtimePay,
    unpaidLeaveDeduction,
    absenceDeduction,
    grossPay,
    netPay,
  };
}

/**
 * Create or refresh a DRAFT payroll run for (year, month) strictly on the server.
 * Existing bonus/deduction adjustments on items are preserved during refresh.
 * Refuses to overwrite FINALIZED or PAID runs (frozen snapshots).
 */
export async function generateOrRefreshDraftPayroll(params: {
  year: number;
  month: number;
  settings: CompanySettings;
}): Promise<PayrollRun & { items: PayrollItem[] }> {
  const { year, month, settings } = params;
  await syncIncompleteAttendanceLogs(settings, true);

  const existingRun = await prisma.payrollRun.findUnique({
    where: { year_month: { year, month } },
    include: { items: true },
  });

  if (existingRun && existingRun.status !== "DRAFT") {
    throw new Error(
      `Payroll for ${year}-${String(month).padStart(2, "0")} is already ${existingRun.status} and frozen.`
    );
  }

  const run =
    existingRun ??
    (await prisma.payrollRun.create({
      data: { year, month, status: "DRAFT" },
      include: { items: true },
    }));

  const existingItemByUserId = new Map(run.items.map((i) => [i.userId, i]));

  const users = await prisma.user.findMany({
    where: { isActive: true },
    include: { salaryStructure: true },
    orderBy: { employeeCode: "asc" },
  });

  const { startDate, endDate } = getMonthDateRange(year, month);

  const summaries = await Promise.all(
    users.map((user) =>
      computeAttendanceSummary({
        userId: user.id,
        startDate,
        endDate,
        settings,
      })
    )
  );

  for (let idx = 0; idx < users.length; idx++) {
    const user = users[idx];
    const summary = summaries[idx];

    const salary = user.salaryStructure;
    const baseSalary = salary?.baseSalary ?? 0;
    const allowances = salary?.allowances ?? 0;
    const overtimeHourlyRate = salary?.overtimeHourlyRate ?? 0;

    const existingItem = existingItemByUserId.get(user.id);
    const bonus = existingItem?.bonus ?? 0;
    const bonusNote = existingItem?.bonusNote ?? null;
    const deduction = existingItem?.deduction ?? 0;
    const deductionNote = existingItem?.deductionNote ?? null;

    const money = computePayrollMoney({
      baseSalary,
      allowances,
      overtimeHourlyRate,
      workingDaysInMonth: summary.workingDaysTotal,
      overtimeMinutes: summary.overtimeMinutes,
      unpaidLeaveDays: summary.unpaidLeaveDays,
      absentDays: summary.absentDays,
      bonus,
      deduction,
    });

    await prisma.payrollItem.upsert({
      where: {
        payrollRunId_userId: {
          payrollRunId: run.id,
          userId: user.id,
        },
      },
      create: {
        payrollRunId: run.id,
        userId: user.id,
        employeeNameSnapshot: user.name,
        employeeCodeSnapshot: user.employeeCode,
        departmentSnapshot: user.department,
        jobTitleSnapshot: user.jobTitle,
        currencySnapshot: settings.currency,
        baseSalarySnapshot: baseSalary,
        allowancesSnapshot: allowances,
        overtimeHourlyRateSnapshot: overtimeHourlyRate,
        workingDaysInMonth: summary.workingDaysTotal,
        presentDays: summary.presentDays,
        lateDays: summary.lateDays,
        incompleteDays: summary.incompleteDays,
        paidLeaveDays: summary.paidLeaveDays,
        unpaidLeaveDays: summary.unpaidLeaveDays,
        absentDays: summary.absentDays,
        overtimeMinutes: summary.overtimeMinutes,
        bonus,
        bonusNote,
        deduction,
        deductionNote,
        ...money,
      },
      update: {
        employeeNameSnapshot: user.name,
        employeeCodeSnapshot: user.employeeCode,
        departmentSnapshot: user.department,
        jobTitleSnapshot: user.jobTitle,
        currencySnapshot: settings.currency,
        baseSalarySnapshot: baseSalary,
        allowancesSnapshot: allowances,
        overtimeHourlyRateSnapshot: overtimeHourlyRate,
        workingDaysInMonth: summary.workingDaysTotal,
        presentDays: summary.presentDays,
        lateDays: summary.lateDays,
        incompleteDays: summary.incompleteDays,
        paidLeaveDays: summary.paidLeaveDays,
        unpaidLeaveDays: summary.unpaidLeaveDays,
        absentDays: summary.absentDays,
        overtimeMinutes: summary.overtimeMinutes,
        ...money,
      },
    });
  }

  return prisma.payrollRun.findUniqueOrThrow({
    where: { id: run.id },
    include: {
      items: {
        orderBy: { employeeCodeSnapshot: "asc" },
      },
    },
  });
}
