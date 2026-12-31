import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { computePayrollMoney } from "@/lib/payroll";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const patchItemSchema = z.object({
  bonus: z.number().min(0).max(100_000_000),
  bonusNote: z.string().trim().max(250).optional().nullable(),
  deduction: z.number().min(0).max(100_000_000),
  deductionNote: z.string().trim().max(250).optional().nullable(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid adjustment values." },
      { status: 400 }
    );
  }

  const item = await prisma.payrollItem.findUnique({
    where: { id },
    include: { payrollRun: true },
  });
  if (!item) {
    return NextResponse.json({ error: "Payroll item not found." }, { status: 404 });
  }
  if (item.payrollRun.status !== "DRAFT") {
    return NextResponse.json(
      {
        error: `Cannot edit adjustments because this payroll run is ${item.payrollRun.status} and frozen.`,
      },
      { status: 409 }
    );
  }

  // Recompute grossPay & netPay strictly on the server
  const money = computePayrollMoney({
    baseSalary: item.baseSalarySnapshot,
    allowances: item.allowancesSnapshot,
    overtimeHourlyRate: item.overtimeHourlyRateSnapshot,
    workingDaysInMonth: item.workingDaysInMonth,
    overtimeMinutes: item.overtimeMinutes,
    unpaidLeaveDays: item.unpaidLeaveDays,
    absentDays: item.absentDays,
    bonus: parsed.data.bonus,
    deduction: parsed.data.deduction,
  });

  const updated = await prisma.payrollItem.update({
    where: { id: item.id },
    data: {
      bonus: parsed.data.bonus,
      bonusNote: parsed.data.bonusNote?.trim() || null,
      deduction: parsed.data.deduction,
      deductionNote: parsed.data.deductionNote?.trim() || null,
      ...money,
    },
  });

  await writeAuditLog({
    actor,
    action: "PAYROLL_ITEM_ADJUSTED",
    entityType: "PayrollItem",
    entityId: updated.id,
    oldValue: {
      bonus: item.bonus,
      deduction: item.deduction,
      netPay: item.netPay,
    },
    newValue: {
      employee: updated.employeeNameSnapshot,
      bonus: updated.bonus,
      bonusNote: updated.bonusNote,
      deduction: updated.deduction,
      deductionNote: updated.deductionNote,
      netPay: updated.netPay,
    },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ item: updated });
}
