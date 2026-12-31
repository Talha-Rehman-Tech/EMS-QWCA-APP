import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { formatMonthName } from "@/lib/format";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const run = await prisma.payrollRun.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!run) {
    return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });
  }
  if (run.status !== "DRAFT") {
    return NextResponse.json(
      {
        error: `Only DRAFT runs can be deleted here (this run is ${run.status}). Use Settings → Storage to archive/remove old paid runs.`,
      },
      { status: 409 }
    );
  }

  await prisma.payrollRun.delete({ where: { id: run.id } });

  await writeAuditLog({
    actor,
    action: "PAYROLL_DRAFT_DELETED",
    entityType: "PayrollRun",
    entityId: run.id,
    oldValue: {
      period: formatMonthName(run.year, run.month),
      itemCount: run._count.items,
    },
    reason: `Deleted draft payroll run for ${formatMonthName(run.year, run.month)}.`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
