import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { formatMonthName } from "@/lib/format";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const run = await prisma.payrollRun.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!run) {
    return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });
  }
  if (run.status === "DRAFT") {
    return NextResponse.json(
      { error: "Finalize the payroll run before marking it as paid." },
      { status: 400 }
    );
  }
  if (run.status === "PAID") {
    return NextResponse.json(
      { error: "Payroll run is already marked as paid." },
      { status: 409 }
    );
  }

  const paidAt = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    await tx.payrollItem.updateMany({
      where: { payrollRunId: run.id },
      data: { isPaid: true, paidAt },
    });
    return tx.payrollRun.update({
      where: { id: run.id },
      data: { status: "PAID", paidAt, paidById: actor.id },
      include: { items: { orderBy: { employeeCodeSnapshot: "asc" } } },
    });
  });

  await writeAuditLog({
    actor,
    action: "PAYROLL_MARKED_PAID",
    entityType: "PayrollRun",
    entityId: run.id,
    oldValue: { status: "FINALIZED" },
    newValue: {
      status: "PAID",
      period: formatMonthName(run.year, run.month),
      paidAt: paidAt.toISOString(),
    },
    reason: `Marked ${formatMonthName(run.year, run.month)} payroll as paid.`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ run: updated });
}
