import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { sendSimulatedEmail } from "@/lib/email";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const patchReviewSchema = z.object({
  overallRating: z.number().int().min(1).max(5).optional(),
  criteriaScores: z.record(z.string(), z.number().int().min(1).max(5)).optional(),
  comments: z.string().trim().min(5).max(2000).optional(),
  nextPeriodGoals: z.string().trim().min(5).max(2000).optional(),
  status: z.enum(["DRAFT", "SHARED"]).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = patchReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review update." },
      { status: 400 }
    );
  }

  const existing = await prisma.performanceReview.findUnique({
    where: { id },
    include: {
      employee: { select: { id: true, name: true, email: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  const becomingShared =
    parsed.data.status === "SHARED" && existing.status !== "SHARED";

  const updated = await prisma.performanceReview.update({
    where: { id: existing.id },
    data: {
      overallRating: parsed.data.overallRating ?? existing.overallRating,
      criteriaScoresJson: parsed.data.criteriaScores
        ? JSON.stringify(parsed.data.criteriaScores)
        : existing.criteriaScoresJson,
      comments: parsed.data.comments ?? existing.comments,
      nextPeriodGoals: parsed.data.nextPeriodGoals ?? existing.nextPeriodGoals,
      status: parsed.data.status ?? existing.status,
      sharedAt: becomingShared
        ? new Date()
        : parsed.data.status === "DRAFT"
          ? null
          : existing.sharedAt,
    },
    include: {
      employee: {
        select: { id: true, name: true, email: true, employeeCode: true, department: true, jobTitle: true },
      },
      reviewer: { select: { id: true, name: true } },
    },
  });

  if (becomingShared) {
    const settings = await getCompanySettings();
    await sendSimulatedEmail({
      toEmail: existing.employee.email,
      toName: existing.employee.name,
      subject: `Performance Review Shared — ${updated.periodLabel}`,
      body: [
        `Hi ${existing.employee.name},`,
        "",
        `${actor.name} has shared your ${updated.periodLabel} performance review.`,
        `Overall Rating: ${updated.overallRating} / 5`,
        "",
        "Log in to QWCA EMS and open My Reviews to read feedback and next-period goals.",
        "",
        `Regards,\n${settings.companyName} EMS`,
      ].join("\n"),
      category: "REVIEW_SHARED",
      relatedEntityType: "PerformanceReview",
      relatedEntityId: updated.id,
    });
  }

  await writeAuditLog({
    actor,
    action: becomingShared
      ? "PERFORMANCE_REVIEW_SHARED"
      : "PERFORMANCE_REVIEW_UPDATED",
    entityType: "PerformanceReview",
    entityId: updated.id,
    oldValue: { status: existing.status, overallRating: existing.overallRating },
    newValue: { status: updated.status, overallRating: updated.overallRating },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ review: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const existing = await prisma.performanceReview.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Review not found." }, { status: 404 });
  }

  await prisma.performanceReview.delete({ where: { id } });
  await writeAuditLog({
    actor,
    action: "PERFORMANCE_REVIEW_DELETED",
    entityType: "PerformanceReview",
    entityId: id,
    oldValue: { periodLabel: existing.periodLabel, status: existing.status },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
