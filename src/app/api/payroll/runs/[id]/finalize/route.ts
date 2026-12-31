import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { sendSimulatedEmail } from "@/lib/email";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { formatCurrency, formatMonthName } from "@/lib/format";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const run = await prisma.payrollRun.findUnique({
    where: { id },
    include: {
      items: {
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { employeeCodeSnapshot: "asc" },
      },
    },
  });

  if (!run) {
    return NextResponse.json({ error: "Payroll run not found." }, { status: 404 });
  }
  if (run.status !== "DRAFT") {
    return NextResponse.json(
      { error: `Payroll run is already ${run.status}.` },
      { status: 409 }
    );
  }
  if (run.items.length === 0) {
    return NextResponse.json(
      { error: "Cannot finalize an empty payroll run." },
      { status: 400 }
    );
  }

  // Atomic transition prevents duplicate finalization emails on double click
  const claimed = await prisma.payrollRun.updateMany({
    where: { id: run.id, status: "DRAFT" },
    data: {
      status: "FINALIZED",
      finalizedAt: new Date(),
      finalizedById: actor.id,
    },
  });
  if (claimed.count === 0) {
    return NextResponse.json(
      { error: "Payroll run has already been finalized." },
      { status: 409 }
    );
  }
  const finalized = await prisma.payrollRun.findUniqueOrThrow({
    where: { id: run.id },
    include: { items: { orderBy: { employeeCodeSnapshot: "asc" } } },
  });

  const settings = await getCompanySettings();
  const label = formatMonthName(run.year, run.month);

  for (const item of run.items) {
    await sendSimulatedEmail({
      toEmail: item.user.email,
      toName: item.user.name,
      subject: `Payslip Ready — ${label}`,
      body: [
        `Hi ${item.user.name},`,
        "",
        `Your payslip for ${label} has been finalized by ${actor.name}.`,
        `Net Pay: ${formatCurrency(item.netPay, item.currencySnapshot)}`,
        "",
        "Log in to QWCA EMS and open My Payslips to view or print your payslip.",
        "",
        `Regards,\n${settings.companyName} EMS`,
      ].join("\n"),
      category: "PAYROLL_FINALIZED",
      relatedEntityType: "PayrollItem",
      relatedEntityId: item.id,
    });
  }

  await writeAuditLog({
    actor,
    action: "PAYROLL_FINALIZED",
    entityType: "PayrollRun",
    entityId: run.id,
    oldValue: { status: "DRAFT" },
    newValue: {
      status: "FINALIZED",
      period: label,
      totalNetPay: finalized.items.reduce((s, i) => s + i.netPay, 0),
    },
    reason: `Payroll run for ${label} frozen as final snapshot.`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ run: finalized });
}
