import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { AdminLeavesClient } from "@/components/AdminLeavesClient";

export default async function AdminLeavesPage() {
  const user = await requirePageUser(["ADMIN", "SUPER_ADMIN"]);

  const leaves = await prisma.leaveRequest.findMany({
    include: {
      user: { select: { name: true, employeeCode: true, department: true } },
      reviewedBy: { select: { name: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="leaves" user={user} />
      <PageHeader
        title="Leave Approvals"
        description="Review pending requests and update attendance"
      />
      <AdminLeavesClient
        initialLeaves={leaves.map((l) => ({
          id: l.id,
          employeeName: l.user.name,
          employeeCode: l.user.employeeCode,
          department: l.user.department,
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          totalDays: l.totalDays,
          reason: l.reason,
          status: l.status,
          adminNote: l.adminNote,
          reviewedByName: l.reviewedBy?.name ?? null,
        }))}
      />
    </div>
  );
}
