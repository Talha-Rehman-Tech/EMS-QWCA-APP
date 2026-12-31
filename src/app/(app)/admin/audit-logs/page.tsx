import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { formatLocalDateTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { AuditLogsClient } from "@/components/AuditLogsClient";
import { ModuleTabs } from "@/components/ModuleTabs";

export default async function AdminAuditLogsPage() {
  const user = await requirePageUser(["SUPER_ADMIN"]);
  const settings = await getCompanySettings();

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 250,
  });

  return (
    <div className="space-y-5">
      <ModuleTabs module="settings" user={user} />
      <PageHeader
        title="Audit Logs"
        description="Immutable trail of edits, roles, settings, leaves, and payroll"
      />
      <AuditLogsClient
        logs={logs.map((l) => ({
          id: l.id,
          actorName: l.actorName,
          actorRole: l.actorRole,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          oldValueJson: l.oldValueJson,
          newValueJson: l.newValueJson,
          reason: l.reason,
          ipAddress: l.ipAddress,
          createdAtFormatted: formatLocalDateTime(l.createdAt, settings.timezone),
        }))}
      />
    </div>
  );
}
