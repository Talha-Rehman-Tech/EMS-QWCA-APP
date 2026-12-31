import { prisma } from "@/lib/prisma";
import { requirePageUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { formatLocalDateTime } from "@/lib/time";
import { PageHeader } from "@/components/ui/LayoutHelpers";
import { OutboxClient } from "@/components/OutboxClient";

export default async function SimulatedOutboxPage() {
  await requirePageUser(["ADMIN", "SUPER_ADMIN"]);
  const settings = await getCompanySettings();

  const emails = await prisma.simulatedEmail.findMany({
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Simulated Outbox"
        description="Local email previews saved in SQLite and logged to console"
      />
      <OutboxClient
        emails={emails.map((e) => ({
          id: e.id,
          toEmail: e.toEmail,
          toName: e.toName,
          subject: e.subject,
          body: e.body,
          category: e.category,
          createdAtFormatted: formatLocalDateTime(e.createdAt, settings.timezone),
        }))}
      />
    </div>
  );
}
