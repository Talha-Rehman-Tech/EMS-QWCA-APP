import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { shiftDateString, getLocalDateString } from "@/lib/time";
import { getCompanySettings } from "@/lib/settings";
import { getStorageStats } from "@/lib/storage";

const cleanupSchema = z.object({
  target: z.enum([
    "EXPIRED_SESSIONS",
    "SIMULATED_EMAILS",
    "AUDIT_LOGS",
    "ATTENDANCE_LOGS",
    "LEAVE_REQUESTS",
    "OLD_PAYROLL_RUNS",
    "OLD_REVIEWS",
  ]),
  olderThanDays: z.number().int().min(0).max(3650).default(90),
});

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = cleanupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid cleanup request." },
      { status: 400 }
    );
  }

  const { target, olderThanDays } = parsed.data;
  const settings = await getCompanySettings();
  const cutoffDate =
    olderThanDays === 0
      ? new Date()
      : new Date(Date.now() - olderThanDays * 86_400_000);
  const cutoffDateStr = shiftDateString(
    getLocalDateString(new Date(), settings.timezone),
    -olderThanDays
  );

  let deletedCount = 0;

  switch (target) {
    case "EXPIRED_SESSIONS": {
      const res = await prisma.session.deleteMany({
        where: { expiresAt: { lt: new Date() } },
      });
      deletedCount = res.count;
      break;
    }
    case "SIMULATED_EMAILS": {
      const res = await prisma.simulatedEmail.deleteMany({
        where: olderThanDays === 0 ? undefined : { createdAt: { lt: cutoffDate } },
      });
      deletedCount = res.count;
      break;
    }
    case "AUDIT_LOGS": {
      const res = await prisma.auditLog.deleteMany({
        where: olderThanDays === 0 ? undefined : { createdAt: { lt: cutoffDate } },
      });
      deletedCount = res.count;
      break;
    }
    case "ATTENDANCE_LOGS": {
      const res = await prisma.attendanceLog.deleteMany({
        where: { workDate: { lt: cutoffDateStr } },
      });
      deletedCount = res.count;
      break;
    }
    case "LEAVE_REQUESTS": {
      const res = await prisma.leaveRequest.deleteMany({
        where: {
          status: { in: ["APPROVED", "REJECTED"] },
          endDate: { lt: cutoffDateStr },
        },
      });
      deletedCount = res.count;
      break;
    }
    case "OLD_PAYROLL_RUNS": {
      // Only remove PAID or DRAFT runs older than cutoff (preserves unpaid FINALIZED runs)
      const runs = await prisma.payrollRun.findMany({
        where: {
          status: { in: ["PAID", "DRAFT"] },
          createdAt: { lt: cutoffDate },
        },
        select: { id: true },
      });
      if (runs.length > 0) {
        const res = await prisma.payrollRun.deleteMany({
          where: { id: { in: runs.map((r) => r.id) } },
        });
        deletedCount = res.count;
      }
      break;
    }
    case "OLD_REVIEWS": {
      const res = await prisma.performanceReview.deleteMany({
        where: {
          periodEnd: { lt: cutoffDateStr },
        },
      });
      deletedCount = res.count;
      break;
    }
  }

  await writeAuditLog({
    actor,
    action: "DATA_CLEANUP",
    entityType: "Database",
    entityId: target,
    newValue: {
      target,
      olderThanDays,
      deletedCount,
    },
    reason:
      olderThanDays === 0
        ? `Cleared all records in ${target} to free database space.`
        : `Cleared ${target} older than ${olderThanDays} day(s) to free database space.`,
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  const stats = await getStorageStats();
  return NextResponse.json({ deletedCount, stats });
}
