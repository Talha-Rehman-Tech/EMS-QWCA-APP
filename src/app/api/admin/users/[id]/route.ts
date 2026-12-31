import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";

const updateUserSchema = z.object({
  role: z.enum(ROLES).optional(),
  isActive: z.boolean().optional(),
  department: z.string().trim().min(1).max(60).optional(),
  jobTitle: z.string().trim().min(1).max(60).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user update." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (target.id === actor.id) {
    if (parsed.data.role && parsed.data.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "You cannot demote your own Super Admin account." },
        { status: 400 }
      );
    }
    if (parsed.data.isActive === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own account." },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: {
      role: parsed.data.role ?? target.role,
      isActive: parsed.data.isActive ?? target.isActive,
      department: parsed.data.department ?? target.department,
      jobTitle: parsed.data.jobTitle ?? target.jobTitle,
    },
    select: {
      id: true,
      employeeCode: true,
      name: true,
      email: true,
      role: true,
      department: true,
      jobTitle: true,
      joinedDate: true,
      isActive: true,
    },
  });

  if (parsed.data.isActive === false) {
    await prisma.session.deleteMany({ where: { userId: target.id } });
  }

  await writeAuditLog({
    actor,
    action: "USER_ROLE_OR_STATUS_CHANGED",
    entityType: "User",
    entityId: updated.id,
    oldValue: {
      role: target.role,
      isActive: target.isActive,
      department: target.department,
      jobTitle: target.jobTitle,
    },
    newValue: {
      role: updated.role,
      isActive: updated.isActive,
      department: updated.department,
      jobTitle: updated.jobTitle,
    },
    reason: `Updated ${updated.name} (${updated.employeeCode})`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ user: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { user: actor, error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          attendanceLogs: true,
          leaveRequests: true,
          payrollItems: true,
          reviewsReceived: true,
        },
      },
    },
  });

  if (!target) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }

  if (target.id === actor.id) {
    return NextResponse.json(
      { error: "You cannot delete your own account." },
      { status: 400 }
    );
  }

  if (target.role === "SUPER_ADMIN") {
    const superAdminCount = await prisma.user.count({
      where: { role: "SUPER_ADMIN" },
    });
    if (superAdminCount <= 1) {
      return NextResponse.json(
        { error: "Cannot delete the last Super Admin account." },
        { status: 400 }
      );
    }
  }

  // Cascade deletes sessions, attendanceLogs, leaveRequests, salaryStructure,
  // payrollItems, and performanceReviews tied to this user (AuditLog stays intact).
  await prisma.user.delete({ where: { id: target.id } });

  await writeAuditLog({
    actor,
    action: "USER_DELETED",
    entityType: "User",
    entityId: target.id,
    oldValue: {
      employeeCode: target.employeeCode,
      name: target.name,
      email: target.email,
      role: target.role,
      removedCounts: target._count,
    },
    reason: `Permanently removed ${target.name} (${target.email}) and related records.`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true, deletedId: target.id });
}
