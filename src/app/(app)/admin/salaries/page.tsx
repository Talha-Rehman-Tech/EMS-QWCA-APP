import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { AdminSalariesClient } from "@/components/AdminSalariesClient";

export default async function AdminSalariesPage() {
  const user = await requirePageUser(["ADMIN", "SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  const todayLocal = getLocalDateString(new Date(), settings.timezone);

  const users = await prisma.user.findMany({
    include: { salaryStructure: true },
    orderBy: { employeeCode: "asc" },
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="payroll" user={user} />
      <PageHeader
        title="Salaries"
        description={`Base salary, allowances, and OT rates (${settings.currency})`}
      />
      <AdminSalariesClient
        currency={settings.currency}
        initialRows={users.map((u) => ({
          userId: u.id,
          employeeCode: u.employeeCode,
          name: u.name,
          department: u.department,
          jobTitle: u.jobTitle,
          baseSalary: u.salaryStructure?.baseSalary ?? 0,
          allowances: u.salaryStructure?.allowances ?? 0,
          overtimeHourlyRate: u.salaryStructure?.overtimeHourlyRate ?? 0,
          effectiveFrom: u.salaryStructure?.effectiveFrom ?? todayLocal,
        }))}
      />
    </div>
  );
}
