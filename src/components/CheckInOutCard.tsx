"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Wifi,
  LogIn,
  LogOut,
  CheckCircle2,
  XCircle,
  RefreshCw,
  FlaskConical,
  ChevronDown,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { VERIFICATION_MODE_LABELS, type VerificationMode } from "@/lib/constants";
import { formatMinutes } from "@/lib/format";

interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number;
}

interface StatusPayload {
  serverNowUtc: string;
  todayLocalDate: string;
  isWeekend: boolean;
  todayLog: {
    id: string;
    workDate: string;
    checkInUtc: string | null;
    checkOutUtc: string | null;
    status: string;
    lateMinutes: number;
    overtimeMinutes: number;
    workedMinutes: number;
    checkInVerifiedBy: string | null;
    checkOutVerifiedBy: string | null;
    wasSimulated: boolean;
  } | null;
  verification: {
    allowed: boolean;
    mode: VerificationMode;
    verifiedBy: string | null;
    wasSimulated: boolean;
    detectedIp: string;
    effectiveIp: string;
    wifiAllowed: boolean;
    gpsProvided: boolean;
    gpsLat: number | null;
    gpsLng: number | null;
    gpsAccuracyM: number | null;
    gpsDistanceM: number | null;
    gpsAccuracyOk: boolean;
    gpsWithinRadius: boolean;
    gpsAllowed: boolean;
    reason: string;
  };
  policy: {
    companyName: string;
    timezone: string;
    shiftStartTime: string;
    shiftEndTime: string;
    gracePeriodMinutes: number;
    overtimeThresholdMins: number;
    verificationMode: VerificationMode;
    officeRadiusMeters: number;
    maxGpsAccuracyMeters: number;
    testModeEnabled: boolean;
  };
}

export function CheckInOutCard({ initialStatus }: { initialStatus: StatusPayload }) {
  const router = useRouter();
  const [status, setStatus] = useState<StatusPayload>(initialStatus);
  const [gps, setGps] = useState<GpsReading | null>(null);
  const [gpsNote, setGpsNote] = useState<string | null>(null);
  const [loadingGps, setLoadingGps] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [serverTimeMs, setServerTimeMs] = useState<number>(() =>
    new Date(initialStatus.serverNowUtc).getTime()
  );

  useEffect(() => {
    const offsetMs = new Date(initialStatus.serverNowUtc).getTime() - Date.now();
    const id = window.setInterval(() => setServerTimeMs(Date.now() + offsetMs), 1000);
    return () => window.clearInterval(id);
  }, [initialStatus.serverNowUtc]);

  const refreshStatus = useCallback(async (reading: GpsReading | null) => {
    const res = await fetch("/api/attendance/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gps: reading }),
    });
    if (res.ok) {
      setStatus((await res.json()) as StatusPayload);
    }
  }, []);

  function requestBrowserGps(): Promise<GpsReading | null> {
    return new Promise((resolve) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setGpsNote("Geolocation unsupported.");
        resolve(null);
        return;
      }
      setLoadingGps(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const reading = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          setGps(reading);
          setGpsNote(`±${Math.round(reading.accuracy)}m accuracy`);
          setLoadingGps(false);
          resolve(reading);
        },
        (err) => {
          setGpsNote(err.message || "GPS unavailable.");
          setLoadingGps(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  async function handleCheckLocation() {
    setMessage(null);
    const reading = await requestBrowserGps();
    await refreshStatus(reading);
  }

  async function handlePunch(action: "check-in" | "check-out") {
    setMessage(null);
    setSubmitting(true);
    try {
      let currentGps = gps;
      const needsGps =
        status.policy.verificationMode === "GPS_ONLY" ||
        status.policy.verificationMode === "WIFI_AND_GPS" ||
        (!status.verification.wifiAllowed &&
          status.policy.verificationMode === "WIFI_OR_GPS");

      if (needsGps && !currentGps) {
        currentGps = await requestBrowserGps();
      }

      const res = await fetch(`/api/attendance/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gps: currentGps }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Verification failed." });
        if (data.verification) {
          setStatus((prev) => ({ ...prev, verification: data.verification }));
        }
        return;
      }

      setMessage({
        type: "success",
        text:
          action === "check-in"
            ? `Checked in (${data.verification?.verifiedBy ?? "verified"}).`
            : `Checked out. Overtime: ${formatMinutes(data.log?.overtimeMinutes ?? 0)}.`,
      });
      await refreshStatus(currentGps);
      router.refresh();
    } catch {
      setMessage({ type: "error", text: "Network error." });
    } finally {
      setSubmitting(false);
    }
  }

  const formattedClock = new Intl.DateTimeFormat("en-US", {
    timeZone: status.policy.timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date(serverTimeMs));

  const fmtTime = (utc: string | null) =>
    utc
      ? new Intl.DateTimeFormat("en-US", {
          timeZone: status.policy.timezone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }).format(new Date(utc))
      : "—";

  const v = status.verification;
  const log = status.todayLog;
  const alreadyCheckedIn = Boolean(log?.checkInUtc);
  const alreadyCheckedOut = Boolean(log?.checkOutUtc);
  const onLeaveToday = log?.status === "ON_LEAVE";

  return (
    <Card>
      <CardContent className="p-5 space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
                {formattedClock}
              </span>
              {log ? <StatusBadge status={log.status} /> : <Badge tone="slate">Not in</Badge>}
              {v.wasSimulated ? (
                <Badge tone="amber" className="gap-1">
                  <FlaskConical className="h-3 w-3" /> Sim
                </Badge>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">
              {status.todayLocalDate} · Shift {status.policy.shiftStartTime}–{status.policy.shiftEndTime}
              {log?.checkInUtc ? ` · In ${fmtTime(log.checkInUtc)}` : ""}
              {log?.checkOutUtc ? ` · Out ${fmtTime(log.checkOutUtc)}` : ""}
              {log?.lateMinutes ? ` · ${log.lateMinutes}m late` : ""}
              {log?.overtimeMinutes ? ` · +${formatMinutes(log.overtimeMinutes)} OT` : ""}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!alreadyCheckedIn && !onLeaveToday ? (
              <Button onClick={() => handlePunch("check-in")} disabled={submitting}>
                <LogIn className="h-4 w-4" />
                {submitting ? "Checking..." : "Check In"}
              </Button>
            ) : null}
            {alreadyCheckedIn && !alreadyCheckedOut ? (
              <Button
                variant="success"
                onClick={() => handlePunch("check-out")}
                disabled={submitting}
              >
                <LogOut className="h-4 w-4" />
                {submitting ? "Checking..." : "Check Out"}
              </Button>
            ) : null}
            {alreadyCheckedOut ? (
              <Badge tone="emerald" className="gap-1 py-1.5 px-3">
                <CheckCircle2 className="h-3.5 w-3.5" /> Shift complete
              </Badge>
            ) : null}
            {onLeaveToday ? <Badge tone="sky">On Leave</Badge> : null}

            <Button
              variant="secondary"
              size="sm"
              onClick={handleCheckLocation}
              disabled={loadingGps}
              title="Refresh IP & GPS"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGps ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {message ? (
          <div
            className={`rounded-lg border px-3 py-2 text-xs ${
              message.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {message.text}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Wifi className={`h-3.5 w-3.5 ${v.wifiAllowed ? "text-emerald-600" : "text-slate-400"}`} />
              Wi-Fi {v.wifiAllowed ? "OK" : "No"}
              {v.wifiAllowed ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              ) : (
                <XCircle className="h-3 w-3 text-rose-400" />
              )}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className={`h-3.5 w-3.5 ${v.gpsAllowed ? "text-emerald-600" : "text-slate-400"}`} />
              GPS {v.gpsProvided ? `${v.gpsDistanceM}m` : "unchecked"}
            </span>
          </div>

          <details className="group w-full sm:w-auto">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-slate-500 hover:text-slate-800">
              <span>Details</span>
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 space-y-1 sm:text-right">
              <p>{VERIFICATION_MODE_LABELS[status.policy.verificationMode]}</p>
              <p>
                IP: <code className="font-mono">{v.effectiveIp}</code>
                {v.effectiveIp !== v.detectedIp ? ` (actual ${v.detectedIp})` : ""}
              </p>
              <p>
                {v.gpsProvided
                  ? `GPS: ${v.gpsDistanceM}m away · ±${Math.round(v.gpsAccuracyM ?? 0)}m`
                  : gpsNote ?? `Radius: ${status.policy.officeRadiusMeters}m`}
              </p>
              <p className="text-slate-500">{v.reason}</p>
            </div>
          </details>
        </div>
      </CardContent>
    </Card>
  );
}
