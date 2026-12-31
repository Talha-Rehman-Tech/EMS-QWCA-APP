import { isAdminOrAbove, requirePageUser } from "@/lib/auth";
import { getCompanySettings, getPendingLeavesCount } from "@/lib/settings";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  const [settings, pendingLeavesCount] = await Promise.all([
    getCompanySettings(),
    isAdminOrAbove(user.role) ? getPendingLeavesCount() : Promise.resolve(0),
  ]);

  return (
    <AppShell
      user={user}
      companyName={settings.companyName}
      testModeEnabled={settings.testModeEnabled}
      pendingLeavesCount={pendingLeavesCount}
    >
      {children}
    </AppShell>
  );
}
