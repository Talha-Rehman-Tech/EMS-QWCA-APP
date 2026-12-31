"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/LayoutHelpers";
import { LEAVE_TYPES, LEAVE_TYPE_LABELS, type LeaveType } from "@/lib/constants";

interface LeaveRow {
  id: string;
  leaveType: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  adminNote: string | null;
  reviewedByName: string | null;
  createdAt: string;
}

function previewWorkingDays(start: string, end: string, weekendDays: number[]): number {
  if (!start || !end || end < start) return 0;
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const last = new Date(Date.UTC(ey, em - 1, ed));
  let count = 0;
  while (cur <= last) {
    if (!weekendDays.includes(cur.getUTCDay())) count++;
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return count;
}

export function LeavePortal({
  initialLeaves,
  todayLocalDate,
  weekendDays,
}: {
  initialLeaves: LeaveRow[];
  todayLocalDate: string;
  weekendDays: number[];
}) {
  const router = useRouter();
  const [leaves, setLeaves] = useState<LeaveRow[]>(initialLeaves);
  const [leaveType, setLeaveType] = useState<LeaveType>("CASUAL");
  const [startDate, setStartDate] = useState(todayLocalDate);
  const [endDate, setEndDate] = useState(todayLocalDate);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const dayCount = useMemo(
    () => previewWorkingDays(startDate, endDate, weekendDays),
    [startDate, endDate, weekendDays]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveType, startDate, endDate, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Could not submit leave." });
        return;
      }

      setLeaves((prev) => [
        {
          id: data.leave.id,
          leaveType: data.leave.leaveType,
          startDate: data.leave.startDate,
          endDate: data.leave.endDate,
          totalDays: data.leave.totalDays,
          reason: data.leave.reason,
          status: data.leave.status,
          adminNote: null,
          reviewedByName: null,
          createdAt: data.leave.createdAt,
        },
        ...prev,
      ]);
      setReason("");
      setFeedback({
        type: "success",
        text: "Leave request submitted! A simulated email notification was logged for the Admin.",
      });
      router.refresh();
    } catch {
      setFeedback({ type: "error", text: "Network error submitting leave request." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-1 h-fit">
        <CardHeader>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Apply for Leave
            </h2>
            <p className="text-xs text-slate-500">
              Weekend days are excluded automatically.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {feedback ? (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {feedback.text}
              </div>
            ) : null}

            <div>
              <Label htmlFor="leaveType">Leave Type</Label>
              <Select
                id="leaveType"
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveType)}
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {LEAVE_TYPE_LABELS[t]}
                    {t === "UNPAID" ? " (deducted in payroll)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="startDate">Start Date</Label>
                <Input
                  id="startDate"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                  required
                />
              </div>
              <div>
                <Label htmlFor="endDate">End Date</Label>
                <Input
                  id="endDate"
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Working days requested:{" "}
              <span className="font-semibold text-slate-900">{dayCount}</span>
            </div>

            <div>
              <Label htmlFor="reason">Reason</Label>
              <Textarea
                id="reason"
                placeholder="Briefly explain why you need leave..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              disabled={submitting || dayCount <= 0}
              className="w-full"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="lg:col-span-2 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          My Leave History ({leaves.length})
        </h2>
        {leaves.length === 0 ? (
          <EmptyState
            title="No leave requests yet"
            description="Submitted leave requests and admin responses will appear here."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-4 py-3">Dates</th>
                    <th className="px-4 py-3">Days</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Reason / Admin Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaves.map((l) => (
                    <tr key={l.id} className="align-top hover:bg-slate-50/50">
                      <td className="px-5 py-3 font-medium text-slate-900 whitespace-nowrap">
                        {LEAVE_TYPE_LABELS[l.leaveType as LeaveType] ?? l.leaveType}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap tabular-nums">
                        {l.startDate}
                        {l.endDate !== l.startDate ? ` → ${l.endDate}` : ""}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-700">
                        {l.totalDays}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={l.status} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="text-slate-700">{l.reason}</p>
                        {l.adminNote ? (
                          <p className="mt-1 rounded bg-slate-100 px-2 py-1 text-slate-600">
                            <span className="font-medium">
                              {l.reviewedByName ?? "Admin"}:
                            </span>{" "}
                            {l.adminNote}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
