"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Save,
  FlaskConical,
  Wifi,
  MapPin,
  RotateCcw,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, Label, Select, Textarea } from "@/components/ui/FormControls";
import {
  DAY_NAMES,
  VERIFICATION_MODES,
  VERIFICATION_MODE_LABELS,
  type VerificationMode,
} from "@/lib/constants";
import { cn } from "@/lib/format";

interface SettingsDTO {
  companyName: string;
  officeAddress: string;
  timezone: string;
  currency: string;
  shiftStartTime: string;
  shiftEndTime: string;
  weekendDays: string;
  gracePeriodMinutes: number;
  overtimeThresholdMins: number;
  verificationMode: VerificationMode;
  officeIps: string;
  officeLat: number;
  officeLng: number;
  officeRadiusMeters: number;
  maxGpsAccuracyMeters: number;
  testModeEnabled: boolean;
  testSimulatedIp: string | null;
  testSimulatedLat: number | null;
  testSimulatedLng: number | null;
  testSimulatedAccuracyM: number | null;
}

type SettingsTab = "general" | "verification" | "test";

export function SettingsClient({
  initialSettings,
  detectedIp,
}: {
  initialSettings: SettingsDTO;
  detectedIp: string;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [form, setForm] = useState<SettingsDTO>(initialSettings);
  const [browserGps, setBrowserGps] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const selectedWeekends = new Set(
    form.weekendDays
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
  );

  function toggleWeekendDay(dayIdx: number) {
    const next = new Set(selectedWeekends);
    if (next.has(dayIdx)) {
      if (next.size === 1) return;
      next.delete(dayIdx);
    } else {
      next.add(dayIdx);
    }
    setForm((prev) => ({
      ...prev,
      weekendDays: Array.from(next).sort((a, b) => a - b).join(","),
    }));
  }

  function addCurrentIpToAllowlist() {
    const existing = form.officeIps
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!existing.includes(detectedIp)) existing.push(detectedIp);
    setForm((prev) => ({ ...prev, officeIps: existing.join(", ") }));
  }

  function detectBrowserGps() {
    if (!navigator.geolocation) {
      setGpsMessage("Geolocation unsupported in this browser.");
      return;
    }
    setGpsMessage("Reading coordinates...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBrowserGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy),
        });
        setGpsMessage(
          `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} (±${Math.round(pos.coords.accuracy)}m)`
        );
      },
      (err) => setGpsMessage(err.message || "Could not fetch GPS."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function saveSettings(overridePayload?: Partial<SettingsDTO>) {
    setSaving(true);
    setBanner(null);
    const payload = overridePayload ? { ...form, ...overridePayload } : form;
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          gracePeriodMinutes: Number(payload.gracePeriodMinutes),
          overtimeThresholdMins: Number(payload.overtimeThresholdMins),
          officeLat: Number(payload.officeLat),
          officeLng: Number(payload.officeLng),
          officeRadiusMeters: Number(payload.officeRadiusMeters),
          maxGpsAccuracyMeters: Number(payload.maxGpsAccuracyMeters),
          testSimulatedIp: payload.testSimulatedIp?.trim() || null,
          testSimulatedLat:
            payload.testSimulatedLat === null || payload.testSimulatedLat === undefined
              ? null
              : Number(payload.testSimulatedLat),
          testSimulatedLng:
            payload.testSimulatedLng === null || payload.testSimulatedLng === undefined
              ? null
              : Number(payload.testSimulatedLng),
          testSimulatedAccuracyM:
            payload.testSimulatedAccuracyM === null ||
            payload.testSimulatedAccuracyM === undefined
              ? null
              : Number(payload.testSimulatedAccuracyM),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Failed to save." });
        return;
      }
      setForm(data.settings);
      setBanner({ type: "success", text: "Settings saved." });
      router.refresh();
    } catch {
      setBanner({ type: "error", text: "Network error." });
    } finally {
      setSaving(false);
    }
  }

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "general", label: "General & Shift", icon: Building2 },
    { id: "verification", label: "Wi-Fi & GPS", icon: ShieldCheck },
    { id: "test", label: "Test Mode", icon: FlaskConical },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-full overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 sm:w-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer sm:flex-none",
                  active
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {tab.label}
                {tab.id === "test" && form.testModeEnabled ? (
                  <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
                ) : null}
              </button>
            );
          })}
        </div>

        <Button
          onClick={() => saveSettings()}
          disabled={saving}
          className="w-full sm:w-auto"
        >
          <Save className="h-4 w-4" />
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>

      {banner ? (
        <div
          className={`rounded-lg border px-4 py-2 text-xs ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.text}
        </div>
      ) : null}

      {activeTab === "general" ? (
        <Card>
          <CardContent className="p-5 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="companyName">Company Name</Label>
                <Input
                  id="companyName"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="officeAddress">Office Address</Label>
                <Input
                  id="officeAddress"
                  value={form.officeAddress}
                  onChange={(e) => setForm({ ...form, officeAddress: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="timezone">Timezone (IANA)</Label>
                <Input
                  id="timezone"
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="currency">Currency</Label>
                <Input
                  id="currency"
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 border-t border-slate-100 pt-4">
              <div>
                <Label htmlFor="shiftStart">Shift Start</Label>
                <Input
                  id="shiftStart"
                  type="time"
                  value={form.shiftStartTime}
                  onChange={(e) => setForm({ ...form, shiftStartTime: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="shiftEnd">Shift End</Label>
                <Input
                  id="shiftEnd"
                  type="time"
                  value={form.shiftEndTime}
                  onChange={(e) => setForm({ ...form, shiftEndTime: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="grace">Grace (mins)</Label>
                <Input
                  id="grace"
                  type="number"
                  min={0}
                  max={180}
                  value={form.gracePeriodMinutes}
                  onChange={(e) =>
                    setForm({ ...form, gracePeriodMinutes: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label htmlFor="otThresh">OT Threshold (mins)</Label>
                <Input
                  id="otThresh"
                  type="number"
                  min={0}
                  max={240}
                  value={form.overtimeThresholdMins}
                  onChange={(e) =>
                    setForm({ ...form, overtimeThresholdMins: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <Label>Weekly Off Days</Label>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {DAY_NAMES.map((name, idx) => {
                  const active = selectedWeekends.has(idx);
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => toggleWeekendDay(idx)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        active
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      )}
                    >
                      {name.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "verification" ? (
        <Card>
          <CardContent className="p-5 space-y-5">
            <div>
              <Label htmlFor="verMode">Verification Mode</Label>
              <Select
                id="verMode"
                value={form.verificationMode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    verificationMode: e.target.value as VerificationMode,
                  })
                }
              >
                {VERIFICATION_MODES.map((m) => (
                  <option key={m} value={m}>
                    {VERIFICATION_MODE_LABELS[m]}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <Label htmlFor="officeIps" className="mb-0">
                  Office IP Allowlist (IPs or IPv4 CIDRs)
                </Label>
                <Button size="sm" variant="secondary" onClick={addCurrentIpToAllowlist}>
                  + Add {detectedIp}
                </Button>
              </div>
              <Textarea
                id="officeIps"
                value={form.officeIps}
                onChange={(e) => setForm({ ...form, officeIps: e.target.value })}
                className="font-mono text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 border-t border-slate-100 pt-4">
              <div>
                <Label htmlFor="officeLat">Office Lat</Label>
                <Input
                  id="officeLat"
                  type="number"
                  step="0.000001"
                  value={form.officeLat}
                  onChange={(e) => setForm({ ...form, officeLat: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="officeLng">Office Lng</Label>
                <Input
                  id="officeLng"
                  type="number"
                  step="0.000001"
                  value={form.officeLng}
                  onChange={(e) => setForm({ ...form, officeLng: Number(e.target.value) })}
                />
              </div>
              <div>
                <Label htmlFor="radius">Radius (m)</Label>
                <Input
                  id="radius"
                  type="number"
                  min={10}
                  max={10000}
                  value={form.officeRadiusMeters}
                  onChange={(e) =>
                    setForm({ ...form, officeRadiusMeters: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <Label htmlFor="maxAcc">Max Accuracy (m)</Label>
                <Input
                  id="maxAcc"
                  type="number"
                  min={5}
                  max={5000}
                  value={form.maxGpsAccuracyMeters}
                  onChange={(e) =>
                    setForm({ ...form, maxGpsAccuracyMeters: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "test" ? (
        <Card className="border-amber-200 bg-amber-50/30">
          <CardHeader className="border-amber-200/70">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <FlaskConical className="h-4 w-4 text-amber-600" />
              Localhost Test Mode
            </div>
            <Badge tone={form.testModeEnabled ? "amber" : "slate"}>
              {form.testModeEnabled ? "ACTIVE" : "OFF"}
            </Badge>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <Wifi className="h-3.5 w-3.5 text-slate-500" /> Detected IP
                  </span>
                  <code className="rounded bg-slate-100 px-2 py-0.5 font-mono">
                    {detectedIp}
                  </code>
                </div>
                <Button size="sm" variant="secondary" onClick={addCurrentIpToAllowlist}>
                  Use My Current IP
                </Button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <MapPin className="h-3.5 w-3.5 text-slate-500" /> Browser GPS
                  </span>
                  <Button size="sm" variant="secondary" onClick={detectBrowserGps}>
                    Inspect
                  </Button>
                </div>
                {gpsMessage ? <p className="text-slate-600">{gpsMessage}</p> : null}
                {browserGps ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        officeLat: browserGps.lat,
                        officeLng: browserGps.lng,
                      }))
                    }
                  >
                    Set as Office GPS
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-white p-3">
              <label className="mr-auto flex items-center gap-2 text-sm font-medium text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.testModeEnabled}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, testModeEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-amber-600"
                />
                Enable overrides
              </label>
              <Button
                size="sm"
                variant="success"
                onClick={() =>
                  saveSettings({
                    testModeEnabled: true,
                    testSimulatedIp: detectedIp,
                    testSimulatedLat: form.officeLat,
                    testSimulatedLng: form.officeLng,
                    testSimulatedAccuracyM: 12,
                  })
                }
              >
                Simulate Allowed
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() =>
                  saveSettings({
                    testModeEnabled: true,
                    testSimulatedIp: "203.0.113.99",
                    testSimulatedLat: Number((form.officeLat + 0.05).toFixed(6)),
                    testSimulatedLng: Number((form.officeLng + 0.05).toFixed(6)),
                    testSimulatedAccuracyM: 15,
                  })
                }
              >
                Simulate Blocked
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  saveSettings({
                    testModeEnabled: false,
                    testSimulatedIp: null,
                    testSimulatedLat: null,
                    testSimulatedLng: null,
                    testSimulatedAccuracyM: null,
                  })
                }
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div>
                <Label htmlFor="simIp">Simulated IP</Label>
                <Input
                  id="simIp"
                  placeholder="203.0.113.99"
                  value={form.testSimulatedIp ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, testSimulatedIp: e.target.value || null })
                  }
                />
              </div>
              <div>
                <Label htmlFor="simLat">Sim Lat</Label>
                <Input
                  id="simLat"
                  type="number"
                  step="0.000001"
                  value={form.testSimulatedLat ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      testSimulatedLat: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <Label htmlFor="simLng">Sim Lng</Label>
                <Input
                  id="simLng"
                  type="number"
                  step="0.000001"
                  value={form.testSimulatedLng ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      testSimulatedLng: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
              <div>
                <Label htmlFor="simAcc">Accuracy (m)</Label>
                <Input
                  id="simAcc"
                  type="number"
                  value={form.testSimulatedAccuracyM ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      testSimulatedAccuracyM:
                        e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
