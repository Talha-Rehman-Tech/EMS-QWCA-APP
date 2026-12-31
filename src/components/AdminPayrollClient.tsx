"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Calculator,
  Lock,
  CheckCircle2,
  Printer,
  Edit3,
  Trash2,
} from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { Input, Label, Select } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/LayoutHelpers";
import { formatCurrency, formatMinutes, formatMonthName } from "@/lib/format";

interface PayrollItemDTO {
  id: string;
  employeeCodeSnapshot: string;
  employeeNameSnapshot: string;
  currencySnapshot: string;
  baseSalarySnapshot: number;
  allowancesSnapshot: number;
  overtimeMinutes: number;
  overtimePay: number;
  unpaidLeaveDays: number;
  unpaidLeaveDeduction: number;
  absentDays: number;
  absenceDeduction: number;
  bonus: number;
  bonusNote: string | null;
  deduction: number;
  deductionNote: string | null;
  grossPay: number;
  netPay: number;
}

interface PayrollRunDTO {
  id: string;
  year: number;
  month: number;
  status: string;
  items: PayrollItemDTO[];
}

export function AdminPayrollClient({
  initialRuns,
  defaultYear,
  defaultMonth,
}: {
  initialRuns: PayrollRunDTO[];
  defaultYear: number;
  defaultMonth: number;
}) {
  const router = useRouter();
  const [runs, setRuns] = useState(initialRuns);
  const [genYear, setGenYear] = useState(defaultYear);
  const [genMonth, setGenMonth] = useState(defaultMonth);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [editItem, setEditItem] = useState<PayrollItemDTO | null>(null);
  const [bonus, setBonus] = useState(0);
  const [bonusNote, setBonusNote] = useState("");
  const [deduction, setDeduction] = useState(0);
  const [deductionNote, setDeductionNote] = useState("");

  async function refreshRuns() {
    const res = await fetch("/api/payroll/runs");
    if (res.ok) {
      const data = await res.json();
      setRuns(data.runs);
    }
    router.refresh();
  }

  async function handleGenerateDraft() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/payroll/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: genYear, month: genMonth }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not generate payroll." });
        return;
      }
      setBanner({
        type: "success",
        text: `Draft payroll generated/refreshed for ${formatMonthName(genYear, genMonth)}.`,
      });
      await refreshRuns();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!editItem) return;
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/payroll/items/${editItem.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bonus: Number(bonus) || 0,
          bonusNote: bonusNote || null,
          deduction: Number(deduction) || 0,
          deductionNote: deductionNote || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not update item." });
        return;
      }
      setEditItem(null);
      setBanner({
        type: "success",
        text: `Adjustment saved and net pay recomputed server-side for ${editItem.employeeNameSnapshot}.`,
      });
      await refreshRuns();
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalize(run: PayrollRunDTO) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/payroll/runs/${run.id}/finalize`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not finalize payroll." });
        return;
      }
      setBanner({
        type: "success",
        text: `Finalized ${formatMonthName(run.year, run.month)} payroll as a frozen snapshot. Simulated payslip emails sent to all employees.`,
      });
      await refreshRuns();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteDraft(run: PayrollRunDTO) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/payroll/runs/${run.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not delete draft." });
        return;
      }
      setBanner({
        type: "success",
        text: `Deleted draft payroll for ${formatMonthName(run.year, run.month)}.`,
      });
      await refreshRuns();
    } finally {
      setBusy(false);
    }
  }

  async function handleMarkPaid(run: PayrollRunDTO) {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/payroll/runs/${run.id}/pay`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Could not mark paid." });
        return;
      }
      setBanner({
        type: "success",
        text: `Marked ${formatMonthName(run.year, run.month)} payroll as Paid.`,
      });
      await refreshRuns();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <Select
          aria-label="Month"
          value={genMonth}
          onChange={(e) => setGenMonth(Number(e.target.value))}
          className="min-w-[130px] flex-1 sm:w-36 sm:flex-none"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <option key={i + 1} value={i + 1}>
              {formatMonthName(2026, i + 1).split(" ")[0]}
            </option>
          ))}
        </Select>
        <Input
          aria-label="Year"
          type="number"
          min={2020}
          max={2100}
          value={genYear}
          onChange={(e) => setGenYear(Number(e.target.value))}
          className="w-24 shrink-0"
        />
        <Button onClick={handleGenerateDraft} disabled={busy} className="w-full sm:w-auto">
          <Calculator className="h-4 w-4" />
          {busy ? "Calculating..." : "Generate / Refresh Draft"}
        </Button>
      </div>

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

      {runs.length === 0 ? (
        <EmptyState
          title="No payroll runs yet"
          description="Select a month and year above to generate your first draft payroll."
        />
      ) : (
        runs.map((run) => {
          const totalNet = run.items.reduce((sum, i) => sum + i.netPay, 0);
          const currency = run.items[0]?.currencySnapshot ?? "PKR";
          const isDraft = run.status === "DRAFT";

          return (
            <Card key={run.id} className="overflow-hidden">
              <CardHeader className="bg-slate-50/70">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h3 className="text-base font-semibold text-slate-900">
                      {formatMonthName(run.year, run.month)}
                    </h3>
                    <StatusBadge status={run.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {run.items.length} employee(s) · Total Net Pay:{" "}
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(totalNet, currency)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {isDraft ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleFinalize(run)}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Finalize Snapshot
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => handleDeleteDraft(run)}
                        title="Delete draft run"
                        aria-label="Delete draft run"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </>
                  ) : null}
                  {run.status === "FINALIZED" ? (
                    <Button
                      variant="success"
                      size="sm"
                      disabled={busy}
                      onClick={() => handleMarkPaid(run)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark as Paid
                    </Button>
                  ) : null}
                </div>
              </CardHeader>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Employee</th>
                      <th className="px-3 py-2.5">Base + Allow.</th>
                      <th className="px-3 py-2.5">OT Pay</th>
                      <th className="px-3 py-2.5">Leave/Abs. Ded.</th>
                      <th className="px-3 py-2.5">Bonus / Ded.</th>
                      <th className="px-3 py-2.5">Net Pay</th>
                      <th className="px-4 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {run.items.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50">
                        <td className="px-5 py-3">
                          <p className="font-medium text-slate-900">
                            {item.employeeNameSnapshot}
                          </p>
                          <p className="text-xs text-slate-500">
                            {item.employeeCodeSnapshot}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-xs tabular-nums text-slate-700">
                          {formatCurrency(
                            item.baseSalarySnapshot + item.allowancesSnapshot,
                            item.currencySnapshot
                          )}
                        </td>
                        <td className="px-3 py-3 text-xs tabular-nums text-emerald-700">
                          +{formatCurrency(item.overtimePay, item.currencySnapshot)}
                          <span className="block text-[11px] text-slate-400">
                            {formatMinutes(item.overtimeMinutes)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs tabular-nums text-rose-600">
                          -
                          {formatCurrency(
                            item.unpaidLeaveDeduction + item.absenceDeduction,
                            item.currencySnapshot
                          )}
                          <span className="block text-[11px] text-slate-400">
                            {item.unpaidLeaveDays}U / {item.absentDays}A
                          </span>
                        </td>
                        <td className="px-3 py-3 text-xs tabular-nums">
                          {item.bonus > 0 ? (
                            <span className="text-emerald-700">
                              +{formatCurrency(item.bonus, item.currencySnapshot)}
                            </span>
                          ) : null}
                          {item.deduction > 0 ? (
                            <span className="ml-1.5 text-rose-600">
                              -{formatCurrency(item.deduction, item.currencySnapshot)}
                            </span>
                          ) : null}
                          {item.bonus === 0 && item.deduction === 0 ? "—" : null}
                        </td>
                        <td className="px-3 py-3 font-semibold tabular-nums text-slate-900">
                          {formatCurrency(item.netPay, item.currencySnapshot)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            {isDraft ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  setEditItem(item);
                                  setBonus(item.bonus);
                                  setBonusNote(item.bonusNote ?? "");
                                  setDeduction(item.deduction);
                                  setDeductionNote(item.deductionNote ?? "");
                                }}
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                                Adjust
                              </Button>
                            ) : null}
                            <Link
                              href={`/payroll/payslip/${item.id}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Payslip
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })
      )}

      <Modal
        open={Boolean(editItem)}
        onClose={() => setEditItem(null)}
        title="Adjust Bonus / Deduction"
        description={
          editItem
            ? `${editItem.employeeNameSnapshot} (${editItem.employeeCodeSnapshot}) — net pay is recalculated strictly on the server.`
            : undefined
        }
      >
        <form onSubmit={handleSaveAdjustment} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="bonus">Bonus</Label>
              <Input
                id="bonus"
                type="number"
                min={0}
                step="50"
                value={bonus}
                onChange={(e) => setBonus(Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="bonusNote">Bonus Note</Label>
              <Input
                id="bonusNote"
                placeholder="e.g. Performance milestone"
                value={bonusNote}
                onChange={(e) => setBonusNote(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="deduction">Deduction</Label>
              <Input
                id="deduction"
                type="number"
                min={0}
                step="50"
                value={deduction}
                onChange={(e) => setDeduction(Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="deductionNote">Deduction Note</Label>
              <Input
                id="deductionNote"
                placeholder="e.g. Salary advance recovery"
                value={deductionNote}
                onChange={(e) => setDeductionNote(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditItem(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving..." : "Save Adjustment"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
