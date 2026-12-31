"use client";

import { useEffect, useState } from "react";
import { Download, Share, PlusSquare, Smartphone } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Registers the local service worker once on mount (no external libraries). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.error("Service worker registration failed:", err));
  }, []);

  return null;
}

/** Minimal Install App button for sidebar/mobile; adapts for Android/Desktop vs iOS Safari. */
export function InstallAppButton({ className }: { className?: string }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true);
  const [isIos, setIsIos] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // iOS Safari legacy standalone flag
      Boolean((navigator as { standalone?: boolean }).standalone);

    setIsInstalled(standalone);
    setIsIos(/iPad|iPhone|iPod/.test(navigator.userAgent));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstalled(false);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (isInstalled) return null;

  async function handleClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowGuide(true);
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ??
          "flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
        }
      >
        <Download className="h-3.5 w-3.5" />
        Install App
      </button>

      <Modal
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title="Install QWCA EMS"
        description="Add the app to your phone or desktop home screen."
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-3 text-sm text-slate-600">
          {isIos ? (
            <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
              <p className="flex items-center gap-2">
                <Share className="h-4 w-4 shrink-0 text-slate-700" />
                <span>
                  1. Open this page in <strong>Safari</strong> and tap the{" "}
                  <strong>Share</strong> icon.
                </span>
              </p>
              <p className="flex items-center gap-2">
                <PlusSquare className="h-4 w-4 shrink-0 text-slate-700" />
                <span>
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </span>
              </p>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
              <p className="flex items-start gap-2">
                <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
                <span>
                  Open the browser menu (<strong>⋮</strong>) and tap{" "}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </span>
              </p>
              <p className="text-slate-500">
                Note: Mobile browsers require HTTPS (or localhost on the same device) to show the native install prompt. For LAN testing run{" "}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px]">
                  npm run dev:https
                </code>
                .
              </p>
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onClick={() => setShowGuide(false)}>
              Got it
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
