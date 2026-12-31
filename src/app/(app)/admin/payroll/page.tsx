import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { getLocalDateString } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { AdminPayrollClient } from "@/components/AdminPayrollClient";

export default async function AdminPayrollPage() {
  const user = await requirePageUser(["ADMIN", "SUPER_ADMIN"]);
  const settings = await getCompanySettings();
  const todayLocal = getLocalDateString(new Date(), settings.timezone);
  const [defaultYear, defaultMonth] = todayLocal.split("-").map(Number);

  const runs = await prisma.payrollRun.findMany({
    include: {
      items: { orderBy: { employeeCodeSnapshot: "asc" } },
    },
    orderBy: [{ year: "desc" }, { month: "desc" }],
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="payroll" user={user} />
      <PageHeader
        title="Payroll Runs"
        description="Draft, adjust, freeze, and mark payroll paid"
      />
      <AdminPayrollClient
        initialRuns={runs}
        defaultYear={defaultYear}
        defaultMonth={defaultMonth}
      />
    </div>
  );
}
