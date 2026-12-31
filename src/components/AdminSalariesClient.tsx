"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/FormControls";
import { formatCurrency } from "@/lib/format";

interface SalaryRow {
  userId: string;
  employeeCode: string;
  name: string;
  department: string;
  jobTitle: string;
  baseSalary: number;
  allowances: number;
  overtimeHourlyRate: number;
  effectiveFrom: string;
}

export function AdminSalariesClient({
  initialRows,
  currency,
}: {
  initialRows: SalaryRow[];
  currency: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState(initialRows);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function updateField(
    userId: string,
    field: "baseSalary" | "allowances" | "overtimeHourlyRate" | "effectiveFrom",
    value: string
  ) {
    setRows((prev) =>
      prev.map((r) =>
        r.userId === userId
          ? {
              ...r,
              [field]: field === "effectiveFrom" ? value : Number(value),
            }
          : r
      )
    );
  }

  async function saveRow(row: SalaryRow) {
    setSavingId(row.userId);
    setBanner(null);
    try {
      const res = await fetch("/api/salaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: row.userId,
          baseSalary: row.baseSalary,
          allowances: row.allowances,
          overtimeHourlyRate: row.overtimeHourlyRate,
          effectiveFrom: row.effectiveFrom,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Failed to update salary." });
        return;
      }
      setBanner({
        type: "success",
        text: `Updated salary structure for ${row.name} (${formatCurrency(
          row.baseSalary + row.allowances,
          currency
        )} monthly fixed).`,
      });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error updating salary." });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {banner ? (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Base Salary ({currency})</th>
                <th className="px-4 py-3">Allowances ({currency})</th>
                <th className="px-4 py-3">OT Rate / hr ({currency})</th>
                <th className="px-4 py-3">Effective From</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => (
                <tr key={row.userId} className="hover:bg-slate-50/40">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{row.name}</p>
                    <p className="text-xs text-slate-500">
                      {row.employeeCode} · {row.jobTitle}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <Input
                      type="number"
                      min={0}
                      step="100"
                      value={row.baseSalary}
                      onChange={(e) =>
                        updateField(row.userId, "baseSalary", e.target.value)
                      }
                      className="w-32 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Input
                      type="number"
                      min={0}
                      step="100"
                      value={row.allowances}
                      onChange={(e) =>
                        updateField(row.userId, "allowances", e.target.value)
                      }
                      className="w-28 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Input
                      type="number"
                      min={0}
                      step="10"
                      value={row.overtimeHourlyRate}
                      onChange={(e) =>
                        updateField(
                          row.userId,
                          "overtimeHourlyRate",
                          e.target.value
                        )
                      }
                      className="w-28 tabular-nums"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <Input
                      type="date"
                      value={row.effectiveFrom}
                      onChange={(e) =>
                        updateField(row.userId, "effectiveFrom", e.target.value)
                      }
                      className="w-36"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      onClick={() => saveRow(row)}
                      disabled={savingId === row.userId}
                    >
                      <Save className="h-3.5 w-3.5" />
                      {savingId === row.userId ? "Saving..." : "Save"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
