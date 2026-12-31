import Link from "next/link";
import { Printer } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { formatCurrency, formatMonthName } from "@/lib/format";
import { PageHeader, EmptyState } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { Card } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";

export default async function MyPayslipsPage() {
  const user = await requirePageUser();

  // Only show finalized or paid payslips to employees (never drafts)
  const items = await prisma.payrollItem.findMany({
    where: {
      userId: user.id,
      payrollRun: {
        status: { in: ["FINALIZED", "PAID"] },
      },
    },
    include: { payrollRun: true },
    orderBy: [
      { payrollRun: { year: "desc" } },
      { payrollRun: { month: "desc" } },
    ],
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="payroll" user={user} />
      <PageHeader
        title="My Payslips"
        description="Finalized and paid monthly payslips"
      />

      {items.length === 0 ? (
        <EmptyState
          title="No finalized payslips yet"
          description="Draft payroll runs stay hidden until an Admin finalizes them."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Period</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Gross Pay</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Pay</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const totalDeductions =
                    item.unpaidLeaveDeduction +
                    item.absenceDeduction +
                    item.deduction;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {formatMonthName(item.payrollRun.year, item.payrollRun.month)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={item.payrollRun.status} />
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">
                        {formatCurrency(item.grossPay, item.currencySnapshot)}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-rose-600">
                        -{formatCurrency(totalDeductions, item.currencySnapshot)}
                      </td>
                      <td className="px-4 py-3 tabular-nums font-semibold text-slate-900">
                        {formatCurrency(item.netPay, item.currencySnapshot)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/payroll/payslip/${item.id}`}
                          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          View / Print
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
