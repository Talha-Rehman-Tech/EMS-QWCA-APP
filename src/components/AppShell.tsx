"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Clock,
  CalendarDays,
  Wallet,
  Star,
  Mail,
  Settings,
  LogOut,
  Menu,
  X,
  FlaskConical,
} from "lucide-react";
import type { AuthUser } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/constants";
import { cn } from "@/lib/format";
import { Badge } from "@/components/ui/Badge";
import { BrandLogo } from "@/components/BrandLogo";
import { InstallAppButton } from "@/components/PwaManager";

interface NavItem {
  label: string;
  href: string;
  matchPrefixes: string[];
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({
  user,
  companyName,
  testModeEnabled,
  pendingLeavesCount,
  children,
}: {
  user: AuthUser;
  companyName: string;
  testModeEnabled: boolean;
  pendingLeavesCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const isSuperAdmin = user.role === "SUPER_ADMIN";

  // Keep navigation minimal: one item per module; sub-views live inside SectionTabs
  const navItems: NavItem[] = [
    {
      label: "Dashboard",
      href: "/",
      matchPrefixes: ["/"],
      icon: LayoutDashboard,
    },
    {
      label: "Attendance",
      href: "/attendance",
      matchPrefixes: ["/attendance", "/admin/attendance"],
      icon: Clock,
    },
    {
      label: "Leaves",
      href: isAdmin && pendingLeavesCount > 0 ? "/admin/leaves" : "/leave",
      matchPrefixes: ["/leave", "/admin/leaves"],
      icon: CalendarDays,
      badge: isAdmin && pendingLeavesCount > 0 ? pendingLeavesCount : undefined,
    },
    {
      label: "Payroll",
      href: "/payroll/my",
      matchPrefixes: ["/payroll", "/admin/payroll", "/admin/salaries"],
      icon: Wallet,
    },
    {
      label: "Reviews",
      href: "/reviews/my",
      matchPrefixes: ["/reviews", "/admin/reviews"],
      icon: Star,
    },
  ];

  if (isAdmin) {
    navItems.push({
      label: "Outbox",
      href: "/admin/outbox",
      matchPrefixes: ["/admin/outbox"],
      icon: Mail,
    });
  }

  if (isSuperAdmin) {
    navItems.push({
      label: "Settings",
      href: "/admin/settings",
      matchPrefixes: [
        "/admin/settings",
        "/admin/users",
        "/admin/storage",
        "/admin/audit-logs",
      ],
      icon: Settings,
    });
  }

  function isActive(item: NavItem) {
    if (item.href === "/") return pathname === "/";
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandLogo size="sm" alt={`${companyName} logo`} />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-slate-900">{companyName}</p>
            <p className="text-[11px] text-slate-400">EMS</p>
          </div>
        </Link>
        <button
          type="button"
          className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {navItems.map((item) => {
          const active = isActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              )}
            >
              <span className="flex items-center gap-2.5 truncate">
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-slate-900" : "text-slate-400"
                  )}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge ? (
                <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-semibold text-white">
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-100 p-3">
        <div className="mb-2 px-1">
          <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <Badge
              tone={
                user.role === "SUPER_ADMIN"
                  ? "indigo"
                  : user.role === "ADMIN"
                    ? "sky"
                    : "slate"
              }
            >
              {ROLE_LABELS[user.role]}
            </Badge>
            <span className="text-[11px] text-slate-400">{user.employeeCode}</span>
          </div>
        </div>
        <div className="mb-2">
          <InstallAppButton />
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing out..." : "Sign Out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-56 border-r border-slate-200 lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-56 max-w-[85vw] border-r border-slate-200 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col lg:pl-56 print:pl-0">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BrandLogo size="xs" alt={`${companyName} logo`} />
            {companyName}
          </span>
          <span className="text-xs text-slate-400">{user.employeeCode}</span>
        </header>

        {testModeEnabled ? (
          <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-900 lg:px-8">
            <span className="flex items-center gap-1.5 font-medium">
              <FlaskConical className="h-3.5 w-3.5 text-amber-600" />
              Test Mode active
            </span>
            {isSuperAdmin ? (
              <Link
                href="/admin/settings"
                className="font-medium underline hover:text-amber-950"
              >
                Manage
              </Link>
            ) : null}
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:py-6 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Native-style mobile bottom tab bar (PWA thumb navigation) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print fixed inset-x-0 bottom-0 z-20 flex items-center justify-around border-t border-slate-200 bg-white/95 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
      >
        {navItems.slice(0, 5).map((item) => {
          const active = isActive(item);
          const Icon = item.icon;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-0.5 rounded-lg py-1 text-[10px] font-medium transition-colors",
                active ? "text-slate-900" : "text-slate-500"
              )}
            >
              <span className="relative">
                <Icon
                  className={cn(
                    "h-5 w-5",
                    active ? "text-slate-900" : "text-slate-400"
                  )}
                />
                {item.badge ? (
                  <span className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white">
                    {item.badge}
                  </span>
                ) : null}
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
