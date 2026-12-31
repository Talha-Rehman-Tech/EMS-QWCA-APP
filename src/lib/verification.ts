import type { CompanySettings } from "@prisma/client";
import type { VerificationMode } from "@/lib/constants";

export interface GpsPayload {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface VerificationResult {
  allowed: boolean;
  mode: VerificationMode;
  verifiedBy: string | null; // WIFI | GPS | WIFI_AND_GPS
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
}

/** Normalize IPv6 loopback and IPv4-mapped IPv6 addresses for clean local matching. */
export function normalizeIp(raw: string | null | undefined): string {
  if (!raw) return "127.0.0.1";
  let ip = raw.trim();
  // Strip IPv4-mapped IPv6 prefix ::ffff:127.0.0.1
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  if (ip === "::1" || ip === "0:0:0:0:0:0:0:1") {
    return "127.0.0.1";
  }
  // Remove port if formatted like 127.0.0.1:54321
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) {
    ip = ip.split(":")[0];
  }
  return ip;
}

/**
 * Extract client IP strictly on the server from request headers.
 * On Vercel, prefers the platform-set `x-vercel-forwarded-for` header so
 * clients cannot spoof `x-forwarded-for`.
 */
export function extractClientIpFromHeaders(headers: Headers): string {
  if (process.env.VERCEL === "1") {
    const vercelIp = headers.get("x-vercel-forwarded-for");
    if (vercelIp) {
      const first = vercelIp.split(",")[0];
      if (first?.trim()) return normalizeIp(first);
    }
  }
  const realIp = headers.get("x-real-ip");
  if (realIp?.trim()) return normalizeIp(realIp);

  const cfIp = headers.get("cf-connecting-ip");
  if (cfIp?.trim()) return normalizeIp(cfIp);

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const first = forwardedFor.split(",")[0];
    if (first?.trim()) return normalizeIp(first);
  }

  // In Node local `next dev` without a reverse proxy, requests come from loopback
  return "127.0.0.1";
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4) return null;
  if (parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return (
    ((parts[0] << 24) >>> 0) +
    ((parts[1] << 16) >>> 0) +
    ((parts[2] << 8) >>> 0) +
    (parts[3] >>> 0)
  );
}

/** Check if an IP matches a single allowlist entry (exact IP or IPv4 CIDR). */
export function ipMatchesEntry(clientIp: string, entry: string): boolean {
  const normalizedClient = normalizeIp(clientIp);
  const cleanEntry = entry.trim();
  if (!cleanEntry) return false;

  if (cleanEntry.includes("/")) {
    const [networkRaw, prefixRaw] = cleanEntry.split("/");
    const prefix = Number(prefixRaw);
    const networkInt = ipv4ToInt(normalizeIp(networkRaw));
    const clientInt = ipv4ToInt(normalizedClient);
    if (
      networkInt === null ||
      clientInt === null ||
      !Number.isInteger(prefix) ||
      prefix < 0 ||
      prefix > 32
    ) {
      return false;
    }
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    return (networkInt & mask) === (clientInt & mask);
  }

  return normalizedClient === normalizeIp(cleanEntry);
}

export function parseAllowlistIps(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isIpInAllowlist(clientIp: string, allowlistRaw: string): boolean {
  const entries = parseAllowlistIps(allowlistRaw);
  return entries.some((entry) => ipMatchesEntry(clientIp, entry));
}

/**
 * Great-circle Haversine distance between two latitude/longitude points in meters.
 * Always executed server-side so clients cannot spoof the computed distance.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusM = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(earthRadiusM * c);
}

/**
 * Run full server-side office Wi-Fi IP + GPS geofence verification.
 * Respects Super Admin Test Mode simulation overrides when testModeEnabled is true,
 * while still executing the real allowlist + Haversine + accuracy rules.
 */
export function verifyOfficeLocation(params: {
  headers: Headers;
  gps?: GpsPayload | null;
  settings: CompanySettings;
}): VerificationResult {
  const { headers, gps, settings } = params;
  const detectedIp = extractClientIpFromHeaders(headers);

  const hasSimIp =
    settings.testModeEnabled &&
    typeof settings.testSimulatedIp === "string" &&
    settings.testSimulatedIp.trim().length > 0;

  const hasSimGps =
    settings.testModeEnabled &&
    settings.testSimulatedLat !== null &&
    settings.testSimulatedLng !== null;

  const effectiveIp = hasSimIp
    ? normalizeIp(settings.testSimulatedIp)
    : detectedIp;
  const wifiAllowed = isIpInAllowlist(effectiveIp, settings.officeIps);

  const effectiveGps: GpsPayload | null = hasSimGps
    ? {
        latitude: settings.testSimulatedLat as number,
        longitude: settings.testSimulatedLng as number,
        accuracy: settings.testSimulatedAccuracyM ?? 15,
      }
    : gps ?? null;

  const gpsProvided =
    effectiveGps !== null &&
    Number.isFinite(effectiveGps.latitude) &&
    Number.isFinite(effectiveGps.longitude) &&
    Number.isFinite(effectiveGps.accuracy);

  let gpsDistanceM: number | null = null;
  let gpsAccuracyOk = false;
  let gpsWithinRadius = false;
  let gpsAllowed = false;

  if (gpsProvided && effectiveGps) {
    gpsDistanceM = haversineDistanceMeters(
      effectiveGps.latitude,
      effectiveGps.longitude,
      settings.officeLat,
      settings.officeLng
    );
    gpsAccuracyOk =
      effectiveGps.accuracy >= 0 &&
      effectiveGps.accuracy <= settings.maxGpsAccuracyMeters;
    gpsWithinRadius = gpsDistanceM <= settings.officeRadiusMeters;
    gpsAllowed = gpsAccuracyOk && gpsWithinRadius;
  }

  const mode = (settings.verificationMode || "WIFI_OR_GPS") as VerificationMode;
  let allowed = false;
  let verifiedBy: string | null = null;
  let reason = "";

  switch (mode) {
    case "WIFI_ONLY":
      allowed = wifiAllowed;
      verifiedBy = allowed ? "WIFI" : null;
      reason = allowed
        ? `Office Wi-Fi IP (${effectiveIp}) matched allowlist.`
        : `IP ${effectiveIp} is not in the office Wi-Fi allowlist.`;
      break;

    case "GPS_ONLY":
      allowed = gpsAllowed;
      verifiedBy = allowed ? "GPS" : null;
      if (allowed) {
        reason = `GPS verified (${gpsDistanceM}m from office, ±${Math.round(effectiveGps!.accuracy)}m accuracy).`;
      } else if (!gpsProvided) {
        reason = "GPS location is required for Check-In/Check-Out.";
      } else if (!gpsAccuracyOk) {
        reason = `GPS accuracy (±${Math.round(effectiveGps!.accuracy)}m) exceeds the allowed limit (${settings.maxGpsAccuracyMeters}m).`;
      } else {
        reason = `You are ${gpsDistanceM}m away from the office (allowed radius: ${settings.officeRadiusMeters}m).`;
      }
      break;

    case "WIFI_AND_GPS":
      allowed = wifiAllowed && gpsAllowed;
      verifiedBy = allowed ? "WIFI_AND_GPS" : null;
      if (allowed) {
        reason = `Both office Wi-Fi (${effectiveIp}) and GPS (${gpsDistanceM}m) verified.`;
      } else {
        const problems: string[] = [];
        if (!wifiAllowed) {
          problems.push(`IP ${effectiveIp} is not on office Wi-Fi allowlist`);
        }
        if (!gpsProvided) {
          problems.push("GPS location was not provided");
        } else if (!gpsAccuracyOk) {
          problems.push(
            `GPS accuracy (±${Math.round(effectiveGps!.accuracy)}m) exceeds ${settings.maxGpsAccuracyMeters}m`
          );
        } else if (!gpsWithinRadius) {
          problems.push(
            `GPS is ${gpsDistanceM}m away (max ${settings.officeRadiusMeters}m)`
          );
        }
        reason = `Both checks required: ${problems.join("; ")}.`;
      }
      break;

    case "WIFI_OR_GPS":
    default:
      allowed = wifiAllowed || gpsAllowed;
      if (wifiAllowed && gpsAllowed) {
        verifiedBy = "WIFI_AND_GPS";
        reason = `Verified by both office Wi-Fi (${effectiveIp}) and GPS (${gpsDistanceM}m).`;
      } else if (wifiAllowed) {
        verifiedBy = "WIFI";
        reason = `Verified by office Wi-Fi IP (${effectiveIp}).`;
      } else if (gpsAllowed) {
        verifiedBy = "GPS";
        reason = `Verified by GPS geofence (${gpsDistanceM}m from office).`;
      } else {
        const gpsDetail = !gpsProvided
          ? "no GPS location provided"
          : !gpsAccuracyOk
            ? `GPS accuracy ±${Math.round(effectiveGps!.accuracy)}m too low (max ${settings.maxGpsAccuracyMeters}m)`
            : `GPS is ${gpsDistanceM}m away (max ${settings.officeRadiusMeters}m)`;
        reason = `Neither check passed: IP ${effectiveIp} is not allowlisted, and ${gpsDetail}.`;
      }
      break;
  }

  return {
    allowed,
    mode,
    verifiedBy,
    wasSimulated: Boolean(hasSimIp || hasSimGps),
    detectedIp,
    effectiveIp,
    wifiAllowed,
    gpsProvided,
    gpsLat: gpsProvided && effectiveGps ? effectiveGps.latitude : null,
    gpsLng: gpsProvided && effectiveGps ? effectiveGps.longitude : null,
    gpsAccuracyM: gpsProvided && effectiveGps ? effectiveGps.accuracy : null,
    gpsDistanceM,
    gpsAccuracyOk,
    gpsWithinRadius,
    gpsAllowed,
    reason,
  };
}
