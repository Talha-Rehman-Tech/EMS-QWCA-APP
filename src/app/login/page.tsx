import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getCompanySettings } from "@/lib/settings";
import { LoginForm } from "@/components/LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  let userCount = 0;
  try {
    userCount = await prisma.user.count();
  } catch {
    redirect("/setup");
  }

  if (userCount === 0) {
    redirect("/setup");
  }

  const user = await getCurrentUser();
  if (user) {
    redirect("/");
  }

  const settings = await getCompanySettings();

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <LoginForm companyName={settings.companyName} />
    </main>
  );
}
