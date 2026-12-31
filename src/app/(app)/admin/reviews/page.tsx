import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString, getMonthDateRange } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { AdminReviewsClient } from "@/components/AdminReviewsClient";

export default async function AdminReviewsPage() {
  const user = await requirePageUser(["ADMIN", "SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  const todayLocal = getLocalDateString(new Date(), settings.timezone);
  const [curYear, curMonth] = todayLocal.split("-").map(Number);
  const { startDate, endDate } = getMonthDateRange(curYear, curMonth);

  const [reviews, employees] = await Promise.all([
    prisma.performanceReview.findMany({
      include: {
        employee: { select: { name: true, employeeCode: true } },
        reviewer: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, employeeCode: true, name: true, department: true },
      orderBy: { employeeCode: "asc" },
    }),
  ]);

  return (
    <div className="space-y-5">
      <ModuleTabs module="reviews" user={user} />
      <PageHeader
        title="Manage Reviews"
        description="Create, rate, and share employee evaluations"
      />
      <AdminReviewsClient
        employees={employees}
        defaultStart={startDate}
        defaultEnd={endDate}
        defaultLabel={`${curYear}-${String(curMonth).padStart(2, "0")} Review`}
        initialReviews={reviews.map((r) => ({
          id: r.id,
          employeeName: r.employee.name,
          employeeCode: r.employee.employeeCode,
          reviewerName: r.reviewer.name,
          periodLabel: r.periodLabel,
          periodStart: r.periodStart,
          periodEnd: r.periodEnd,
          overallRating: r.overallRating,
          criteriaScoresJson: r.criteriaScoresJson,
          comments: r.comments,
          nextPeriodGoals: r.nextPeriodGoals,
          onTimeRate: r.onTimeRate,
          presentDays: r.presentDays,
          lateDays: r.lateDays,
          absentDays: r.absentDays,
          incompleteDays: r.incompleteDays,
          overtimeHours: r.overtimeHours,
          status: r.status,
        }))}
      />
    </div>
  );
}
