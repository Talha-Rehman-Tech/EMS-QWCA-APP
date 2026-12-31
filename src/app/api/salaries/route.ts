import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { isValidDateString } from "@/lib/time";

const upsertSalarySchema = z.object({
  userId: z.string().min(1),
  baseSalary: z.number().min(0, "Base salary cannot be negative.").max(100_000_000),
  allowances: z.number().min(0, "Allowances cannot be negative.").max(100_000_000),
  overtimeHourlyRate: z
    .number()
    .min(0, "Overtime hourly rate cannot be negative.")
    .max(1_000_000),
  effectiveFrom: z.string().refine(isValidDateString, "Invalid effective date."),
});

export async function GET() {
  const { error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const users = await prisma.user.findMany({
    include: { salaryStructure: true },
    orderBy: { employeeCode: "asc" },
  });

  return NextResponse.json({
    employees: users.map((u) => ({
      id: u.id,
      employeeCode: u.employeeCode,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      jobTitle: u.jobTitle,
      isActive: u.isActive,
      salaryStructure: u.salaryStructure,
    })),
  });
}

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = upsertSalarySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid salary data." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    include: { salaryStructure: true },
  });
  if (!target) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }

  const oldVal = target.salaryStructure
    ? {
        baseSalary: target.salaryStructure.baseSalary,
        allowances: target.salaryStructure.allowances,
        overtimeHourlyRate: target.salaryStructure.overtimeHourlyRate,
        effectiveFrom: target.salaryStructure.effectiveFrom,
      }
    : null;

  const updated = await prisma.salaryStructure.upsert({
    where: { userId: target.id },
    create: {
      userId: target.id,
      baseSalary: parsed.data.baseSalary,
      allowances: parsed.data.allowances,
      overtimeHourlyRate: parsed.data.overtimeHourlyRate,
      effectiveFrom: parsed.data.effectiveFrom,
    },
    update: {
      baseSalary: parsed.data.baseSalary,
      allowances: parsed.data.allowances,
      overtimeHourlyRate: parsed.data.overtimeHourlyRate,
      effectiveFrom: parsed.data.effectiveFrom,
    },
  });

  await writeAuditLog({
    actor,
    action: "SALARY_UPDATED",
    entityType: "SalaryStructure",
    entityId: updated.id,
    oldValue: oldVal,
    newValue: {
      employee: `${target.employeeCode} ${target.name}`,
      baseSalary: updated.baseSalary,
      allowances: updated.allowances,
      overtimeHourlyRate: updated.overtimeHourlyRate,
      effectiveFrom: updated.effectiveFrom,
    },
    reason: `Salary structure updated for ${target.name}`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ salaryStructure: updated });
}
