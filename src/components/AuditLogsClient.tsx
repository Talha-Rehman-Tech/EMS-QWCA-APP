"use client";

import { useState } from "react";
import { Filter, Globe, ScrollText } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/FormControls";

interface AuditRow {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValueJson: string | null;
  newValueJson: string | null;
  reason: string | null;
  ipAddress: string | null;
  createdAtFormatted: string;
}

export function AuditLogsClient({ logs }: { logs: AuditRow[] }) {
  const [actionFilter, setActionFilter] = useState("ALL");
  const actions = Array.from(new Set(logs.map((l) => l.action))).sort();
  const visible =
    actionFilter === "ALL" ? logs : logs.filter((l) => l.action === actionFilter);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <Filter className="h-4 w-4 text-slate-400" />
        <Select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="w-full sm:w-72"
        >
          <option value="ALL">All Actions ({logs.length})</option>
          {actions.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </Select>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action / Entity</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Old → New Values</th>
                <th className="px-4 py-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {visible.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/50">
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums text-slate-600">
                    {log.createdAtFormatted}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <p className="font-medium text-slate-900">{log.actorName}</p>
                    <p className="text-[11px] text-slate-500">{log.actorRole}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <Badge tone="indigo" className="gap-1">
                      <ScrollText className="h-3 w-3" />
                      {log.action}
                    </Badge>
                    <p className="mt-1 text-[11px] text-slate-500">{log.entityType}</p>
                  </td>
                  <td className="px-4 py-3 max-w-xs text-slate-700">
                    {log.reason ?? "—"}
                  </td>
                  <td className="px-4 py-3 max-w-md space-y-1 font-mono text-[11px]">
                    {log.oldValueJson ? (
                      <div className="rounded bg-rose-50 px-2 py-1 text-rose-800 break-all">
                        - {log.oldValueJson}
                      </div>
                    ) : null}
                    {log.newValueJson ? (
                      <div className="rounded bg-emerald-50 px-2 py-1 text-emerald-800 break-all">
                        + {log.newValueJson}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500 whitespace-nowrap">
                    <span className="inline-flex items-center gap-1">
                      <Globe className="h-3 w-3 text-slate-400" />
                      {log.ipAddress ?? "—"}
                    </span>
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
