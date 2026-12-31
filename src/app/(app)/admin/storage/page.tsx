import { requirePageUser } from "@/lib/auth";
import { getStorageStats } from "@/lib/storage";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { ModuleTabs } from "@/components/ModuleTabs";
import { AdminStorageClient } from "@/components/AdminStorageClient";

export default async function AdminStoragePage() {
  const user = await requirePageUser(["SUPER_ADMIN"]);
  const stats = await getStorageStats();

  return (
    <div className="space-y-5">
      <ModuleTabs module="settings" user={user} />
      <PageHeader
        title="Storage & Cleanup"
        description="Monitor PostgreSQL size, export free JSON backups, and prune old records"
      />
      <AdminStorageClient initialStats={stats} />
    </div>
  );
}
