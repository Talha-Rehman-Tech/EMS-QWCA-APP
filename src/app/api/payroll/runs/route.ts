import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { generateOrRefreshDraftPayroll } from "@/lib/payroll";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const createRunSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  month: z.number().int().min(1).max(12),
});

export async function GET() {
  const { error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const runs = await prisma.payrollRun.findMany({
    include: {
      items: {
        orderBy: { employeeCodeSnapshot: "asc" },
      },
    },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });

  return NextResponse.json({ runs });
}

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = createRunSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid year/month." },
      { status: 400 }
    );
  }

  try {
    const settings = await getCompanySettings();
    const run = await generateOrRefreshDraftPayroll({
      year: parsed.data.year,
      month: parsed.data.month,
      settings,
    });

    await writeAuditLog({
      actor,
      action: "PAYROLL_DRAFT_GENERATED",
      entityType: "PayrollRun",
      entityId: run.id,
      newValue: {
        year: run.year,
        month: run.month,
        employeeCount: run.items.length,
        totalNetPay: run.items.reduce((acc, i) => acc + i.netPay, 0),
      },
      reason: `Generated/refreshed draft payroll for ${run.year}-${String(run.month).padStart(2, "0")}.`,
      ipAddress: extractClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ run });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to generate payroll draft.";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
