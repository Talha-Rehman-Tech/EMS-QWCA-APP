import { redirect } from "next/navigation";
import { Database } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { SetupWizard } from "@/components/SetupWizard";
import { BrandLogo } from "@/components/BrandLogo";
import { Card, CardContent } from "@/components/ui/Card";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  let dbReady = true;
  let userCount = 0;

  try {
    userCount = await prisma.user.count();
  } catch {
    dbReady = false;
  }

  if (dbReady && userCount > 0) {
    redirect("/login");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      {!dbReady ? (
        <div className="w-full max-w-md space-y-5">
          <div className="flex flex-col items-center text-center">
            <BrandLogo size="lg" alt="QWCA logo" className="mb-3" />
            <h1 className="text-xl font-semibold text-slate-900">
              Connect Neon Database
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              PostgreSQL isn&apos;t connected or initialized yet.
            </p>
          </div>
          <Card>
            <CardContent className="p-5 space-y-3 text-xs text-slate-700">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Database className="h-4 w-4 text-indigo-600" />
                Quick setup (free, no credit card):
              </div>
              <ol className="list-decimal space-y-2 pl-4">
                <li>
                  Create a free Postgres database at <strong>neon.tech</strong>.
                </li>
                <li>
                  Put your pooled <code className="rounded bg-slate-100 px-1">DATABASE_URL</code> and direct <code className="rounded bg-slate-100 px-1">DIRECT_URL</code> inside <code className="rounded bg-slate-100 px-1">.env</code>.
                </li>
                <li>
                  Run:
                  <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-2.5 text-[11px] text-slate-100">
{`npx prisma generate
npx prisma db push
npm run dev`}
                  </pre>
                </li>
                <li>Refresh this page to create your Super Admin account.</li>
              </ol>
            </CardContent>
          </Card>
        </div>
      ) : (
        <SetupWizard />
      )}
    </main>
  );
}
