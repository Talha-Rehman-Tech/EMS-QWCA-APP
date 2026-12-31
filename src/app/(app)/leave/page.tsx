import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString, parseWeekendDays } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { LeavePortal } from "@/components/LeavePortal";

export default async function MyLeavesPage() {
  const user = await requirePageUser();
  const settings = await getCompanySettings();
  const todayLocalDate = getLocalDateString(new Date(), settings.timezone);
  const weekendDays = parseWeekendDays(settings.weekendDays);

  const leaves = await prisma.leaveRequest.findMany({
    where: { userId: user.id },
    include: { reviewedBy: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="leaves" user={user} />
      <PageHeader
        title="My Leaves"
        description="Submit requests and track approval status"
      />
      <LeavePortal
        todayLocalDate={todayLocalDate}
        weekendDays={weekendDays}
        initialLeaves={leaves.map((l) => ({
          id: l.id,
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          totalDays: l.totalDays,
          reason: l.reason,
          status: l.status,
          adminNote: l.adminNote,
          reviewedByName: l.reviewedBy?.name ?? null,
          createdAt: l.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
