import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isAdminOrAbove, requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { computeAttendanceSummary, syncIncompleteAttendanceLogs } from "@/lib/attendance";
import { isValidDateString } from "@/lib/time";
import { sendSimulatedEmail } from "@/lib/email";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const createReviewSchema = z.object({
  employeeId: z.string().min(1),
  periodLabel: z.string().trim().min(2, "Period label is required.").max(60),
  periodStart: z.string().refine(isValidDateString, "Invalid start date."),
  periodEnd: z.string().refine(isValidDateString, "Invalid end date."),
  overallRating: z.number().int().min(1).max(5),
  criteriaScores: z.record(z.string(), z.number().int().min(1).max(5)),
  comments: z.string().trim().min(5, "Comments are required.").max(2000),
  nextPeriodGoals: z.string().trim().min(5, "Next-period goals are required.").max(2000),
  status: z.enum(["DRAFT", "SHARED"]).default("DRAFT"),
});

export async function GET(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");
  const canViewAll = scope === "all" && isAdminOrAbove(user.role);

  const reviews = await prisma.performanceReview.findMany({
    where: canViewAll
      ? undefined
      : {
          employeeId: user.id,
          status: "SHARED",
        },
    include: {
      employee: {
        select: { id: true, name: true, email: true, employeeCode: true, department: true, jobTitle: true },
      },
      reviewer: {
        select: { id: true, name: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ reviews });
}

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = createReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review input." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.periodEnd < data.periodStart) {
    return NextResponse.json(
      { error: "Review period end date must be on or after start date." },
      { status: 400 }
    );
  }

  const employee = await prisma.user.findUnique({
    where: { id: data.employeeId },
    select: { id: true, name: true, email: true, employeeCode: true },
  });
  if (!employee) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }

  const settings = await getCompanySettings();
  await syncIncompleteAttendanceLogs(settings);

  // Compute attendance metrics strictly on the server for the review window
  const summary = await computeAttendanceSummary({
    userId: employee.id,
    startDate: data.periodStart,
    endDate: data.periodEnd,
    settings,
  });

  const review = await prisma.performanceReview.create({
    data: {
      employeeId: employee.id,
      reviewerId: actor.id,
      periodLabel: data.periodLabel,
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      overallRating: data.overallRating,
      criteriaScoresJson: JSON.stringify(data.criteriaScores),
      comments: data.comments,
      nextPeriodGoals: data.nextPeriodGoals,
      onTimeRate: summary.onTimeRate,
      presentDays: summary.presentDays,
      lateDays: summary.lateDays,
      absentDays: summary.absentDays,
      incompleteDays: summary.incompleteDays,
      overtimeHours: summary.overtimeHours,
      status: data.status,
      sharedAt: data.status === "SHARED" ? new Date() : null,
    },
    include: {
      employee: {
        select: { id: true, name: true, email: true, employeeCode: true, department: true, jobTitle: true },
      },
      reviewer: { select: { id: true, name: true } },
    },
  });

  if (review.status === "SHARED") {
    await sendSimulatedEmail({
      toEmail: employee.email,
      toName: employee.name,
      subject: `Performance Review Shared — ${review.periodLabel}`,
      body: [
        `Hi ${employee.name},`,
        "",
        `${actor.name} has shared your ${review.periodLabel} performance review.`,
        `Overall Rating: ${review.overallRating} / 5`,
        "",
        "Log in to QWCA EMS and open My Reviews to read feedback and next-period goals.",
        "",
        `Regards,\n${settings.companyName} EMS`,
      ].join("\n"),
      category: "REVIEW_SHARED",
      relatedEntityType: "PerformanceReview",
      relatedEntityId: review.id,
    });
  }

  await writeAuditLog({
    actor,
    action: "PERFORMANCE_REVIEW_CREATED",
    entityType: "PerformanceReview",
    entityId: review.id,
    newValue: {
      employee: employee.name,
      periodLabel: review.periodLabel,
      overallRating: review.overallRating,
      status: review.status,
    },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ review }, { status: 201 });
}
