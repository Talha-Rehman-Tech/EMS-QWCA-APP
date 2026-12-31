import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { enumerateDates, isWeekendDate, parseWeekendDays } from "@/lib/time";
import { sendSimulatedEmail } from "@/lib/email";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { LEAVE_TYPE_LABELS, type LeaveType } from "@/lib/constants";

const reviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  adminNote: z.string().trim().max(400).optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid decision." },
      { status: 400 }
    );
  }

  const leave = await prisma.leaveRequest.findUnique({
    where: { id },
    include: {
      user: { select: { id: true, name: true, email: true, employeeCode: true } },
    },
  });
  if (!leave) {
    return NextResponse.json({ error: "Leave request not found." }, { status: 404 });
  }
  if (leave.status !== "PENDING") {
    return NextResponse.json(
      { error: `This leave request has already been ${leave.status.toLowerCase()}.` },
      { status: 409 }
    );
  }

  const settings = await getCompanySettings();
  const weekendDays = parseWeekendDays(settings.weekendDays);
  const { decision, adminNote } = parsed.data;
  const label = LEAVE_TYPE_LABELS[leave.leaveType as LeaveType] ?? leave.leaveType;

  // Atomic claim prevents duplicate approval/rejection emails on double click
  const claimed = await prisma.leaveRequest.updateMany({
    where: { id: leave.id, status: "PENDING" },
    data: {
      status: decision,
      adminNote: adminNote?.trim() || null,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });
  if (claimed.count === 0) {
    return NextResponse.json(
      { error: "This leave request has already been reviewed." },
      { status: 409 }
    );
  }
  const updated = await prisma.leaveRequest.findUniqueOrThrow({
    where: { id: leave.id },
  });

  // Reflect approved leaves on the attendance board (skip days that already have punches)
  const skippedPunchDates: string[] = [];
  if (decision === "APPROVED") {
    const dates = enumerateDates(leave.startDate, leave.endDate).filter(
      (d) => !isWeekendDate(d, weekendDays)
    );
    for (const workDate of dates) {
      const existingLog = await prisma.attendanceLog.findUnique({
        where: { userId_workDate: { userId: leave.userId, workDate } },
      });
      if (existingLog?.checkInUtc) {
        skippedPunchDates.push(workDate);
        continue;
      }
      await prisma.attendanceLog.upsert({
        where: { userId_workDate: { userId: leave.userId, workDate } },
        create: {
          userId: leave.userId,
          workDate,
          status: "ON_LEAVE",
          checkInVerifiedBy: "LEAVE",
          notes: `Approved ${label}${adminNote ? `: ${adminNote}` : ""}`,
        },
        update: {
          status: "ON_LEAVE",
          checkInVerifiedBy: "LEAVE",
          notes: `Approved ${label}${adminNote ? `: ${adminNote}` : ""}`,
        },
      });
    }
  }

  await sendSimulatedEmail({
    toEmail: leave.user.email,
    toName: leave.user.name,
    subject: `Leave Request ${decision === "APPROVED" ? "Approved" : "Rejected"} — ${label}`,
    body: [
      `Hi ${leave.user.name},`,
      "",
      `Your ${label} request (${leave.startDate} to ${leave.endDate}, ${leave.totalDays} day(s)) has been ${decision} by ${actor.name}.`,
      adminNote?.trim() ? `Admin note: ${adminNote.trim()}` : "",
      skippedPunchDates.length > 0
        ? `Note: Existing punch records on ${skippedPunchDates.join(", ")} were preserved.`
        : "",
      "",
      `Regards,\n${settings.companyName} EMS`,
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n"),
    category: decision === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
    relatedEntityType: "LeaveRequest",
    relatedEntityId: leave.id,
  });

  await writeAuditLog({
    actor,
    action: decision === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
    entityType: "LeaveRequest",
    entityId: leave.id,
    oldValue: { status: "PENDING" },
    newValue: { status: decision, adminNote: updated.adminNote, skippedPunchDates },
    reason: adminNote?.trim() || `${decision} by ${actor.name}`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ leave: updated, skippedPunchDates });
}
