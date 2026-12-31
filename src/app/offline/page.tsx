"use client";

import { WifiOff, RefreshCw } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/Button";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs">
        <div className="mx-auto mb-3 flex justify-center">
          <BrandLogo size="md" alt="QWCA logo" />
        </div>
        <div className="mx-auto mb-3 inline-flex rounded-full bg-slate-100 p-2.5 text-slate-500">
          <WifiOff className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900">You&apos;re offline</h1>
        <p className="mt-1 text-sm text-slate-500">
          Reconnect to the office network or local server to check in and view live records.
        </p>
        <Button className="mt-5 w-full" onClick={() => window.location.reload()}>
          <RefreshCw className="h-4 w-4" />
          Retry
        </Button>
      </div>
    </main>
  );
}
