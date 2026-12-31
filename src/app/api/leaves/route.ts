import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { isAdminOrAbove, requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { countWorkingDays, isValidDateString, parseWeekendDays } from "@/lib/time";
import { sendSimulatedEmail } from "@/lib/email";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { LEAVE_TYPES, LEAVE_TYPE_LABELS, type LeaveType } from "@/lib/constants";

const createLeaveSchema = z.object({
  leaveType: z.enum(LEAVE_TYPES),
  startDate: z.string().refine(isValidDateString, "Invalid start date."),
  endDate: z.string().refine(isValidDateString, "Invalid end date."),
  reason: z.string().trim().min(5, "Please explain your leave reason (min 5 characters).").max(500),
});

export async function GET(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");
  const canViewAll = scope === "all" && isAdminOrAbove(user.role);

  const leaves = await prisma.leaveRequest.findMany({
    where: canViewAll ? undefined : { userId: user.id },
    include: {
      user: {
        select: { id: true, name: true, email: true, employeeCode: true, department: true },
      },
      reviewedBy: {
        select: { id: true, name: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ leaves });
}

export async function POST(request: Request) {
  const { user, error } = await requireApiUser();
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = createLeaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid leave request." },
      { status: 400 }
    );
  }

  const { leaveType, startDate, endDate, reason } = parsed.data;
  if (endDate < startDate) {
    return NextResponse.json(
      { error: "End date cannot be earlier than start date." },
      { status: 400 }
    );
  }

  const settings = await getCompanySettings();
  const weekendDays = parseWeekendDays(settings.weekendDays);
  const totalDays = countWorkingDays(startDate, endDate, weekendDays);
  if (totalDays <= 0) {
    return NextResponse.json(
      { error: "Selected range contains only configured weekend day(s)." },
      { status: 400 }
    );
  }

  // Prevent overlapping pending or approved requests
  const overlap = await prisma.leaveRequest.findFirst({
    where: {
      userId: user.id,
      status: { in: ["PENDING", "APPROVED"] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });
  if (overlap) {
    return NextResponse.json(
      {
        error: `You already have a ${overlap.status.toLowerCase()} leave overlapping ${overlap.startDate} to ${overlap.endDate}.`,
      },
      { status: 409 }
    );
  }

  const leave = await prisma.leaveRequest.create({
    data: {
      userId: user.id,
      leaveType,
      startDate,
      endDate,
      totalDays,
      reason,
      status: "PENDING",
    },
  });

  // Notify all active Admins & Super Admins via Simulated Email Outbox
  const admins = await prisma.user.findMany({
    where: {
      isActive: true,
      role: { in: ["ADMIN", "SUPER_ADMIN"] },
      id: { not: user.id },
    },
    select: { id: true, name: true, email: true },
  });

  const label = LEAVE_TYPE_LABELS[leaveType as LeaveType] ?? leaveType;
  for (const admin of admins) {
    await sendSimulatedEmail({
      toEmail: admin.email,
      toName: admin.name,
      subject: `New ${label} Request from ${user.name} (${startDate}${endDate !== startDate ? ` to ${endDate}` : ""})`,
      body: [
        `Hi ${admin.name},`,
        "",
        `${user.name} (${user.employeeCode}) has submitted a ${label} request.`,
        `Dates: ${startDate} to ${endDate} (${totalDays} working day${totalDays === 1 ? "" : "s"})`,
        `Reason: ${reason}`,
        "",
        "Please open Leave Approvals in QWCA EMS to approve or reject this request.",
        "",
        `Regards,\n${settings.companyName} EMS`,
      ].join("\n"),
      category: "LEAVE_SUBMITTED",
      relatedEntityType: "LeaveRequest",
      relatedEntityId: leave.id,
    });
  }

  await writeAuditLog({
    actor: user,
    action: "LEAVE_SUBMITTED",
    entityType: "LeaveRequest",
    entityId: leave.id,
    newValue: { leaveType, startDate, endDate, totalDays, reason },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ leave }, { status: 201 });
}
