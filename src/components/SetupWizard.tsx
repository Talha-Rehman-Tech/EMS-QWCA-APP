"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Label } from "@/components/ui/FormControls";

export function SetupWizard() {
  const router = useRouter();
  const [form, setForm] = useState({
    companyName: "QWCA Office",
    officeAddress: "",
    timezone: "Asia/Karachi",
    currency: "PKR",
    shiftStartTime: "09:30",
    shiftEndTime: "17:30",
    adminName: "",
    adminEmail: "",
    adminPassword: "",
    confirmPassword: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.adminPassword !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: form.companyName,
          officeAddress: form.officeAddress,
          timezone: form.timezone,
          currency: form.currency,
          shiftStartTime: form.shiftStartTime,
          shiftEndTime: form.shiftEndTime,
          adminName: form.adminName,
          adminEmail: form.adminEmail,
          adminPassword: form.adminPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Setup failed.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-lg space-y-5">
      <div className="flex flex-col items-center text-center">
        <BrandLogo size="lg" alt="QWCA logo" className="mb-3" />
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">
          First-Time Setup
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Create your company profile and Super Admin account. This page locks automatically afterward.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            ) : null}

            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Company &amp; Shift
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="companyName">Company Name</Label>
                  <Input
                    id="companyName"
                    value={form.companyName}
                    onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="officeAddress">Office Address (optional)</Label>
                  <Input
                    id="officeAddress"
                    value={form.officeAddress}
                    onChange={(e) => setForm({ ...form, officeAddress: e.target.value })}
                    placeholder="Street, City"
                  />
                </div>
                <div>
                  <Label htmlFor="timezone">Timezone</Label>
                  <Input
                    id="timezone"
                    value={form.timezone}
                    onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="currency">Currency</Label>
                  <Input
                    id="currency"
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="shiftStartTime">Shift Start</Label>
                  <Input
                    id="shiftStartTime"
                    type="time"
                    value={form.shiftStartTime}
                    onChange={(e) => setForm({ ...form, shiftStartTime: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="shiftEndTime">Shift End</Label>
                  <Input
                    id="shiftEndTime"
                    type="time"
                    value={form.shiftEndTime}
                    onChange={(e) => setForm({ ...form, shiftEndTime: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                Super Admin Account
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="adminName">Full Name</Label>
                  <Input
                    id="adminName"
                    value={form.adminName}
                    onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                    placeholder="Your name"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="adminEmail">Email</Label>
                  <Input
                    id="adminEmail"
                    type="email"
                    value={form.adminEmail}
                    onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                    placeholder="you@company.com"
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="adminPassword">Password (min 8 chars)</Label>
                  <Input
                    id="adminPassword"
                    type="password"
                    minLength={8}
                    value={form.adminPassword}
                    onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="confirmPassword">Confirm Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    minLength={8}
                    value={form.confirmPassword}
                    onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="w-full" size="lg">
              {submitting ? "Creating workspace..." : "Complete Setup"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
