import { prisma } from "@/lib/prisma";
import { isAdminOrAbove, requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  const settings = await getCompanySettings();
  const pendingLeavesCount = isAdminOrAbove(user.role)
    ? await prisma.leaveRequest.count({ where: { status: "PENDING" } })
    : 0;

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
