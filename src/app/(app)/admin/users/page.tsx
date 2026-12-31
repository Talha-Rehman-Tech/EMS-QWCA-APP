import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString } from "@/lib/time";
import type { UserRole } from "@/lib/constants";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { AdminUsersClient } from "@/components/AdminUsersClient";
import { ModuleTabs } from "@/components/ModuleTabs";

export default async function AdminUsersPage() {
  const actor = await requirePageUser(["SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  const todayLocalDate = getLocalDateString(new Date(), settings.timezone);

  const users = await prisma.user.findMany({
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
    orderBy: { employeeCode: "asc" },
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="settings" user={actor} />
      <PageHeader
        title="Users & Roles"
        description="Manage RBAC roles, active status, and employee accounts"
      />
      <AdminUsersClient
        currentUserId={actor.id}
        todayLocalDate={todayLocalDate}
        initialUsers={users.map((u) => ({ ...u, role: u.role as UserRole }))}
      />
    </div>
  );
}
