import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export async function GET() {
  const { error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  // Exclude passwordHash and Session token hashes from exported JSON backups
  const [
    settings,
    users,
    salaries,
    attendanceLogs,
    leaveRequests,
    payrollRuns,
    performanceReviews,
    simulatedEmails,
    auditLogs,
  ] = await Promise.all([
    prisma.companySettings.findMany(),
    prisma.user.findMany({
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
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { employeeCode: "asc" },
    }),
    prisma.salaryStructure.findMany(),
    prisma.attendanceLog.findMany({ orderBy: { workDate: "desc" } }),
    prisma.leaveRequest.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.payrollRun.findMany({
      include: { items: true },
      orderBy: [{ year: "desc" }, { month: "desc" }],
    }),
    prisma.performanceReview.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.simulatedEmail.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" } }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    app: "QWCA EMS",
    note: "Password hashes and session tokens are excluded for security.",
    settings,
    users,
    salaries,
    attendanceLogs,
    leaveRequests,
    payrollRuns,
    performanceReviews,
    simulatedEmails,
    auditLogs,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="qwca-ems-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
