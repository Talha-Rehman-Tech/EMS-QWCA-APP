import { isAdminOrAbove, type AuthUser } from "@/lib/auth";
import { getPendingLeavesCount } from "@/lib/settings";
import { SectionTabs, type SectionTab } from "@/components/ui/SectionTabs";

export type AppModule =
  | "attendance"
  | "leaves"
  | "payroll"
  | "reviews"
  | "settings";

export async function ModuleTabs({
  module,
  user,
}: {
  module: AppModule;
  user: AuthUser;
}) {
  const isAdmin = isAdminOrAbove(user.role);
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  let tabs: SectionTab[] = [];

  if (module === "attendance" && isAdmin) {
    tabs = [
      { label: "My Attendance", href: "/attendance" },
      { label: "Team Review", href: "/admin/attendance" },
    ];
  } else if (module === "leaves" && isAdmin) {
    const pendingCount = await getPendingLeavesCount();
    tabs = [
      { label: "My Leaves", href: "/leave" },
      { label: "Approvals", href: "/admin/leaves", badge: pendingCount },
    ];
  } else if (module === "payroll" && isAdmin) {
    tabs = [
      { label: "My Payslips", href: "/payroll/my" },
      { label: "Payroll Runs", href: "/admin/payroll" },
      { label: "Salaries", href: "/admin/salaries" },
    ];
  } else if (module === "reviews" && isAdmin) {
    tabs = [
      { label: "My Reviews", href: "/reviews/my" },
      { label: "Manage Reviews", href: "/admin/reviews" },
    ];
  } else if (module === "settings" && isSuperAdmin) {
    tabs = [
      { label: "Company & Test Mode", href: "/admin/settings" },
      { label: "Users & Roles", href: "/admin/users" },
      { label: "Storage", href: "/admin/storage" },
      { label: "Audit Logs", href: "/admin/audit-logs" },
    ];
  }

  return <SectionTabs tabs={tabs} />;
}
