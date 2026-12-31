import { prisma } from "@/lib/prisma";

export const FREE_TIER_BUDGET_BYTES = 500 * 1024 * 1024; // 500 MB free-tier target

export async function getStorageStats() {
  let dbSizeBytes: number | null = null;
  try {
    const rows = await prisma.$queryRaw<Array<{ size_bytes: bigint | number }>>`
      SELECT pg_database_size(current_database()) AS size_bytes
    `;
    const raw = rows[0]?.size_bytes;
    dbSizeBytes = raw !== undefined ? Number(raw) : null;
  } catch {
    dbSizeBytes = null;
  }

  const now = new Date();
  const [
    users,
    inactiveUsers,
    sessions,
    expiredSessions,
    attendanceLogs,
    leaveRequests,
    payrollRuns,
    payrollItems,
    performanceReviews,
    simulatedEmails,
    auditLogs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: false } }),
    prisma.session.count(),
    prisma.session.count({ where: { expiresAt: { lt: now } } }),
    prisma.attendanceLog.count(),
    prisma.leaveRequest.count(),
    prisma.payrollRun.count(),
    prisma.payrollItem.count(),
    prisma.performanceReview.count(),
    prisma.simulatedEmail.count(),
    prisma.auditLog.count(),
  ]);

  return {
    dbSizeBytes,
    budgetBytes: FREE_TIER_BUDGET_BYTES,
    counts: {
      users,
      inactiveUsers,
      sessions,
      expiredSessions,
      attendanceLogs,
      leaveRequests,
      payrollRuns,
      payrollItems,
      performanceReviews,
      simulatedEmails,
      auditLogs,
    },
  };
}
