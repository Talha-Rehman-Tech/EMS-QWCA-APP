"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Database, Download, Trash2, RefreshCw } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormControls";
import { Modal } from "@/components/ui/Modal";

interface StorageStats {
  dbSizeBytes: number | null;
  budgetBytes: number;
  counts: {
    users: number;
    inactiveUsers: number;
    sessions: number;
    expiredSessions: number;
    attendanceLogs: number;
    leaveRequests: number;
    payrollRuns: number;
    payrollItems: number;
    performanceReviews: number;
    simulatedEmails: number;
    auditLogs: number;
  };
}

type CleanupTarget =
  | "EXPIRED_SESSIONS"
  | "SIMULATED_EMAILS"
  | "AUDIT_LOGS"
  | "ATTENDANCE_LOGS"
  | "LEAVE_REQUESTS"
  | "OLD_PAYROLL_RUNS"
  | "OLD_REVIEWS";

interface CleanupDef {
  target: CleanupTarget;
  label: string;
  description: string;
  allowAll: boolean;
  defaultDays: number;
  getCount: (c: StorageStats["counts"]) => string;
}

const CLEANUP_ROWS: CleanupDef[] = [
  {
    target: "EXPIRED_SESSIONS",
    label: "Expired Sessions",
    description: "Remove stale login sessions no longer valid.",
    allowAll: true,
    defaultDays: 0,
    getCount: (c) => `${c.expiredSessions} expired / ${c.sessions} total`,
  },
  {
    target: "SIMULATED_EMAILS",
    label: "Simulated Outbox",
    description: "Old mock emails stored in PostgreSQL.",
    allowAll: true,
    defaultDays: 30,
    getCount: (c) => `${c.simulatedEmails} emails`,
  },
  {
    target: "AUDIT_LOGS",
    label: "Audit Logs",
    description: "Older activity & edit history entries.",
    allowAll: true,
    defaultDays: 90,
    getCount: (c) => `${c.auditLogs} entries`,
  },
  {
    target: "ATTENDANCE_LOGS",
    label: "Attendance Logs",
    description: "Daily check-in/out records before the cutoff.",
    allowAll: false,
    defaultDays: 365,
    getCount: (c) => `${c.attendanceLogs} logs`,
  },
  {
    target: "LEAVE_REQUESTS",
    label: "Closed Leaves",
    description: "Approved or rejected leave requests ended before cutoff.",
    allowAll: false,
    defaultDays: 365,
    getCount: (c) => `${c.leaveRequests} requests`,
  },
  {
    target: "OLD_PAYROLL_RUNS",
    label: "Paid / Draft Payroll",
    description: "Removes old PAID or DRAFT runs (keeps unpaid FINALIZED runs).",
    allowAll: false,
    defaultDays: 365,
    getCount: (c) => `${c.payrollRuns} runs (${c.payrollItems} items)`,
  },
  {
    target: "OLD_REVIEWS",
    label: "Performance Reviews",
    description: "Reviews whose period ended before cutoff.",
    allowAll: false,
    defaultDays: 365,
    getCount: (c) => `${c.performanceReviews} reviews`,
  },
];

function formatBytes(bytes: number | null): string {
  if (bytes === null) return "Unknown";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminStorageClient({
  initialStats,
}: {
  initialStats: StorageStats;
}) {
  const router = useRouter();
  const [stats, setStats] = useState(initialStats);
  const [daysByTarget, setDaysByTarget] = useState<Record<CleanupTarget, number>>(
    () =>
      Object.fromEntries(
        CLEANUP_ROWS.map((r) => [r.target, r.defaultDays])
      ) as Record<CleanupTarget, number>
  );
  const [confirmRow, setConfirmRow] = useState<CleanupDef | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const usedPct =
    stats.dbSizeBytes !== null
      ? Math.min(100, Math.max(0.5, (stats.dbSizeBytes / stats.budgetBytes) * 100))
      : 0;

  async function refreshStats() {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/storage");
      if (res.ok) setStats(await res.json());
    } finally {
      setBusy(false);
    }
  }

  async function runCleanup() {
    if (!confirmRow) return;
    setBusy(true);
    setBanner(null);
    const olderThanDays = daysByTarget[confirmRow.target] ?? confirmRow.defaultDays;
    try {
      const res = await fetch("/api/admin/storage/cleanup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: confirmRow.target,
          olderThanDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Cleanup failed." });
        return;
      }
      setStats(data.stats);
      setBanner({
        type: "success",
        text: `Removed ${data.deletedCount} record(s) from ${confirmRow.label}.`,
      });
      setConfirmRow(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Storage Meter */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Database className="h-4 w-4 text-slate-600" />
            Database Usage (500 MB Free-Tier Budget)
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/api/admin/storage/export"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON Backup
            </a>
            <Button size="sm" variant="secondary" onClick={refreshStats} disabled={busy}>
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="text-2xl font-semibold text-slate-900 tabular-nums">
              {formatBytes(stats.dbSizeBytes)}
            </span>
            <span className="text-xs text-slate-500 tabular-nums">
              of 500 MB target ({usedPct.toFixed(1)}%)
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                usedPct > 80
                  ? "bg-rose-500"
                  : usedPct > 50
                    ? "bg-amber-500"
                    : "bg-emerald-500"
              }`}
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500">
            {stats.counts.users} user(s) ({stats.counts.inactiveUsers} inactive) · PostgreSQL frees disk space lazily; rows are deleted immediately and reused for new writes.
          </p>
        </CardContent>
      </Card>

      {banner ? (
        <div
          className={`rounded-lg border px-4 py-2 text-xs ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      {/* Cleanup Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
              <tr>
                <th className="px-5 py-3">Data Type</th>
                <th className="px-4 py-3">Current Rows</th>
                <th className="px-4 py-3">Delete Older Than</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {CLEANUP_ROWS.map((row) => (
                <tr key={row.target} className="hover:bg-slate-50/50">
                  <td className="px-5 py-3">
                    <p className="font-medium text-slate-900">{row.label}</p>
                    <p className="text-xs text-slate-500">{row.description}</p>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {row.getCount(stats.counts)}
                  </td>
                  <td className="px-4 py-3">
                    {row.target === "EXPIRED_SESSIONS" ? (
                      <span className="text-xs text-slate-500">All expired</span>
                    ) : (
                      <Select
                        value={daysByTarget[row.target]}
                        onChange={(e) =>
                          setDaysByTarget((prev) => ({
                            ...prev,
                            [row.target]: Number(e.target.value),
                          }))
                        }
                        className="w-36 py-1.5 text-xs"
                      >
                        {row.allowAll ? <option value={0}>All records</option> : null}
                        <option value={30}>30 days</option>
                        <option value={90}>90 days</option>
                        <option value={180}>180 days</option>
                        <option value={365}>1 year</option>
                      </Select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setConfirmRow(row)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      Clean Up
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        title={`Clean Up ${confirmRow?.label ?? ""}`}
        description={
          confirmRow
            ? confirmRow.target === "EXPIRED_SESSIONS"
              ? "Deletes all expired login sessions immediately."
              : daysByTarget[confirmRow.target] === 0
                ? `Permanently deletes ALL records in ${confirmRow.label}. Consider exporting a JSON backup first.`
                : `Permanently deletes ${confirmRow.label} older than ${daysByTarget[confirmRow.target]} days. Consider exporting a JSON backup first.`
            : undefined
        }
        maxWidthClass="max-w-sm"
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmRow(null)}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy} onClick={runCleanup}>
            <Trash2 className="h-3.5 w-3.5" />
            {busy ? "Deleting..." : "Confirm Delete"}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
