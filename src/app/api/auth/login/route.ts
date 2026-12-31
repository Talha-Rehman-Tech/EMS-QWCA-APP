import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, verifyPassword } from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit";

// Precomputed bcrypt hash (cost 10) for dummy comparison so unknown emails
// take the same verification time as valid accounts (prevents timing enumeration).
const DUMMY_PASSWORD_HASH =
  "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid login details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const clientIp = extractClientIpFromHeaders(request.headers);
    const rateKey = `login:${clientIp}:${email}`;
    const limit = checkRateLimit({
      key: rateKey,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes and try again." },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSec) },
        }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      await verifyPassword(parsed.data.password, DUMMY_PASSWORD_HASH);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    resetRateLimit(rateKey);
    await createSession(user.id);

    await writeAuditLog({
      actor: {
        id: user.id,
        employeeCode: user.employeeCode,
        name: user.name,
        email: user.email,
        role: user.role as "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE",
        department: user.department,
        jobTitle: user.jobTitle,
        joinedDate: user.joinedDate,
        isActive: user.isActive,
      },
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user.id,
      reason: "Signed in via local auth.",
      ipAddress: clientIp,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        employeeCode: user.employeeCode,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        jobTitle: user.jobTitle,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
