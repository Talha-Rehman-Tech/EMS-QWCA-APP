"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { Input, Label } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/LayoutHelpers";
import { LEAVE_TYPE_LABELS, type LeaveType } from "@/lib/constants";

interface AdminLeaveRow {
  id: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  adminNote: string | null;
  reviewedByName: string | null;
}

export function AdminLeavesClient({
  initialLeaves,
}: {
  initialLeaves: AdminLeaveRow[];
}) {
  const router = useRouter();
  const [leaves, setLeaves] = useState(initialLeaves);
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("ALL");
  const [target, setTarget] = useState<{
    leave: AdminLeaveRow;
    decision: "APPROVED" | "REJECTED";
  } | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const visible =
    filter === "ALL" ? leaves : leaves.filter((l) => l.status === filter);

  async function confirmDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/leaves/${target.leave.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: target.decision,
          adminNote: adminNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Review failed." });
        return;
      }

      setLeaves((prev) =>
        prev.map((l) =>
          l.id === target.leave.id
            ? {
                ...l,
                status: target.decision,
                adminNote: adminNote.trim() || null,
                reviewedByName: "You",
              }
            : l
        )
      );
      setBanner({
        type: "success",
        text: `Leave ${target.decision.toLowerCase()} for ${target.leave.employeeName}. Simulated email sent to employee${
          target.decision === "APPROVED" ? " & attendance board updated" : ""
        }.`,
      });
      setTarget(null);
      setAdminNote("");
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error submitting decision." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((status) => (
          <Button
            key={status}
            variant={filter === status ? "primary" : "secondary"}
            size="sm"
            onClick={() => setFilter(status)}
          >
            {status === "ALL" ? "All" : status.charAt(0) + status.slice(1).toLowerCase()}
            <span className="ml-1 opacity-80">
              (
              {status === "ALL"
                ? leaves.length
                : leaves.filter((l) => l.status === status).length}
              )
            </span>
          </Button>
        ))}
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

      {visible.length === 0 ? (
        <EmptyState
          title="No leave requests in this view"
          description="Try switching status filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-5 py-3">Employee</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Days</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((l) => (
                  <tr key={l.id} className="align-top hover:bg-slate-50/50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{l.employeeName}</p>
                      <p className="text-xs text-slate-500">
                        {l.employeeCode} · {l.department}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {LEAVE_TYPE_LABELS[l.leaveType as LeaveType] ?? l.leaveType}
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-slate-700">
                      {l.startDate}
                      {l.endDate !== l.startDate ? ` → ${l.endDate}` : ""}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {l.totalDays}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                      <p>{l.reason}</p>
                      {l.adminNote ? (
                        <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-slate-600">
                          Note: {l.adminNote}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {l.status === "PENDING" ? (
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => {
                              setAdminNote("");
                              setTarget({ leave: l, decision: "APPROVED" });
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              setAdminNote("");
                              setTarget({ leave: l, decision: "REJECTED" });
                            }}
                          >
                            <X className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {l.reviewedByName ? `By ${l.reviewedByName}` : "Reviewed"}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={
          target?.decision === "APPROVED"
            ? "Approve Leave Request"
            : "Reject Leave Request"
        }
        description={
          target
            ? `${target.leave.employeeName} · ${target.leave.startDate} to ${target.leave.endDate} (${target.leave.totalDays} day(s))`
            : undefined
        }
      >
        <form onSubmit={confirmDecision} className="space-y-4">
          <div>
            <Label htmlFor="adminNote">Optional Note (emailed to employee)</Label>
            <Input
              id="adminNote"
              placeholder="e.g. Approved — enjoy your time off"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={target?.decision === "APPROVED" ? "success" : "danger"}
              disabled={submitting}
            >
              {submitting
                ? "Processing..."
                : target?.decision === "APPROVED"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
