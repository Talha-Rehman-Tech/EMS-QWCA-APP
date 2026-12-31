"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, PenLine, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";
import { formatMinutes } from "@/lib/format";

export interface TeamAttendanceRow {
  logId: string | null;
  userId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  workDate: string;
  status: string;
  checkInDisplay: string;
  checkOutDisplay: string;
  checkInHHMM: string;
  checkOutHHMM: string;
  lateMinutes: number;
  workedMinutes: number;
  overtimeMinutes: number;
  verifiedBy: string | null;
  isManuallyEdited: boolean;
  wasSimulated: boolean;
  notes: string | null;
}

export interface SimpleEmployee {
  id: string;
  employeeCode: string;
  name: string;
  department: string;
}

export function AdminAttendanceClient({
  rows,
  employees,
  selectedDate,
  timezone,
}: {
  rows: TeamAttendanceRow[];
  employees: SimpleEmployee[];
  selectedDate: string;
  timezone: string;
}) {
  const router = useRouter();
  const [dateFilter, setDateFilter] = useState(selectedDate);
  const [modalOpen, setModalOpen] = useState(false);
  const [editUserId, setEditUserId] = useState("");
  const [editEmployeeName, setEditEmployeeName] = useState("");
  const [editDate, setEditDate] = useState(selectedDate);
  const [overrideStatus, setOverrideStatus] = useState<"AUTO" | "ON_LEAVE" | "ABSENT">("AUTO");
  const [checkInTime, setCheckInTime] = useState("09:30");
  const [checkOutTime, setCheckOutTime] = useState("17:30");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  function openEdit(row: TeamAttendanceRow) {
    setError(null);
    setEditUserId(row.userId);
    setEditEmployeeName(`${row.employeeName} (${row.employeeCode})`);
    setEditDate(row.workDate);
    setOverrideStatus(
      row.status === "ON_LEAVE"
        ? "ON_LEAVE"
        : row.status === "ABSENT" && !row.checkInHHMM
          ? "ABSENT"
          : "AUTO"
    );
    setCheckInTime(row.checkInHHMM || "09:30");
    setCheckOutTime(row.checkOutHHMM || "17:30");
    setReason("");
    setNotes(row.notes ?? "");
    setModalOpen(true);
  }

  function openAddManual() {
    const first = employees[0];
    setError(null);
    setEditUserId(first?.id ?? "");
    setEditEmployeeName("");
    setEditDate(selectedDate);
    setOverrideStatus("AUTO");
    setCheckInTime("09:30");
    setCheckOutTime("17:30");
    setReason("");
    setNotes("");
    setModalOpen(true);
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/attendance/manual-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: editUserId,
          workDate: editDate,
          overrideStatus,
          checkInTime: overrideStatus === "AUTO" ? checkInTime || null : null,
          checkOutTime: overrideStatus === "AUTO" ? checkOutTime || null : null,
          reason,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save manual edit.");
        return;
      }
      setModalOpen(false);
      setBanner(
        `Updated attendance for ${editDate} — change recorded in Audit Log.`
      );
      router.refresh();
    } catch {
      setError("Network error while saving.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="dateFilter">View Date</Label>
            <Input
              id="dateFilter"
              type="date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value);
                if (e.target.value) {
                  router.push(`/admin/attendance?date=${e.target.value}`);
                }
              }}
              className="w-full sm:w-44"
            />
          </div>
          <Button
            variant="secondary"
            onClick={() => router.push(`/admin/attendance?view=incomplete`)}
          >
            All Incomplete Punches
          </Button>
          <Button
            variant="secondary"
            onClick={() => router.push(`/admin/attendance`)}
          >
            Today
          </Button>
        </div>

        <Button onClick={openAddManual}>
          <Plus className="h-4 w-4" />
          Manual Punch Edit
        </Button>
      </div>

      {banner ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          {banner}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Employee</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">In</th>
                <th className="px-4 py-3">Out</th>
                <th className="px-4 py-3">Late</th>
                <th className="px-4 py-3">Worked / OT</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                    No matching attendance records found.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={`${r.userId}-${r.workDate}`} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{r.employeeName}</p>
                      <p className="text-xs text-slate-500">
                        {r.employeeCode} · {r.department}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-slate-700 whitespace-nowrap">
                      {r.workDate}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {r.status === "NOT_PUNCHED" ? (
                          <Badge tone="slate">Not Punched</Badge>
                        ) : (
                          <StatusBadge status={r.status} />
                        )}
                        {r.isManuallyEdited ? (
                          <Badge tone="indigo" className="gap-0.5">
                            <PenLine className="h-3 w-3" /> Edited
                          </Badge>
                        ) : null}
                        {r.wasSimulated ? (
                          <Badge tone="amber" className="gap-0.5">
                            <FlaskConical className="h-3 w-3" /> Sim
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {r.checkInDisplay}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-700">
                      {r.checkOutDisplay}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-amber-700">
                      {r.lateMinutes > 0 ? `${r.lateMinutes}m` : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-xs">
                      {r.workedMinutes > 0 ? formatMinutes(r.workedMinutes) : "—"}
                      {r.overtimeMinutes > 0 ? (
                        <span className="ml-1 font-medium text-emerald-700">
                          +{formatMinutes(r.overtimeMinutes)} OT
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {r.verifiedBy ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>
                        <PenLine className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Manual Attendance Adjustment"
        description={`Times are entered in ${timezone}. A mandatory reason is permanently saved to Audit Logs.`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          ) : null}

          {editEmployeeName ? (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800">
              {editEmployeeName} · {editDate}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="editUserId">Employee</Label>
                <Select
                  id="editUserId"
                  value={editUserId}
                  onChange={(e) => setEditUserId(e.target.value)}
                  required
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.employeeCode})
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="editDate">Work Date</Label>
                <Input
                  id="editDate"
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </div>
            </div>
          )}

          <div>
            <Label htmlFor="overrideStatus">Record Type</Label>
            <Select
              id="overrideStatus"
              value={overrideStatus}
              onChange={(e) =>
                setOverrideStatus(e.target.value as "AUTO" | "ON_LEAVE" | "ABSENT")
              }
            >
              <option value="AUTO">Punch Times (auto-calculate status, late &amp; OT)</option>
              <option value="ON_LEAVE">Mark as On Leave</option>
              <option value="ABSENT">Mark as Absent</option>
            </Select>
          </div>

          {overrideStatus === "AUTO" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="checkInTime">Check-In (HH:MM)</Label>
                <Input
                  id="checkInTime"
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="checkOutTime">Check-Out (HH:MM, optional)</Label>
                <Input
                  id="checkOutTime"
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div>
            <Label htmlFor="reason">Mandatory Reason (Audit Log) *</Label>
            <Textarea
              id="reason"
              placeholder="e.g. Employee forgot to check out before leaving for client meeting"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </div>

          <div>
            <Label htmlFor="notes">Optional Note</Label>
            <Input
              id="notes"
              placeholder="Extra context visible on attendance row"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Adjustment"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
