import { prisma } from "@/lib/prisma";
import type { AuthUser } from "@/lib/auth";

export async function writeAuditLog(params: {
  actor: AuthUser | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId: params.actor?.id ?? null,
      actorName: params.actor?.name ?? "System",
      actorRole: params.actor?.role ?? "SYSTEM",
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      oldValueJson:
        params.oldValue !== undefined ? JSON.stringify(params.oldValue) : null,
      newValueJson:
        params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      reason: params.reason ?? null,
      ipAddress: params.ipAddress ?? null,
    },
  });
}
