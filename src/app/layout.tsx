import type { Metadata, Viewport } from "next";
import { ServiceWorkerRegister } from "@/components/PwaManager";
import "./globals.css";

export const metadata: Metadata = {
  title: "QWCA EMS — Employee Management System",
  description:
    "Self-hosted zero-cost Employee Management System for local office operations.",
  appleWebApp: {
    capable: true,
    title: "QWCA EMS",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 text-slate-900 antialiased"
      >
        <ServiceWorkerRegister />
        {children}
      </body>
    </html>
  );
}
