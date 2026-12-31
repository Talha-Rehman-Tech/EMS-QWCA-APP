import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/constants";

export const SESSION_COOKIE_NAME = "ems_session";
const SESSION_TTL_DAYS = 7;

export interface AuthUser {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  jobTitle: string;
  joinedDate: string;
  isActive: boolean;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

/**
 * Create a DB-backed session with a SHA-256 hashed token so raw session secrets
 * are never stored in SQLite. Sets an HTTP-only cookie on the current response.
 */
export async function createSession(userId: string): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000
  );

  // Non-blocking best-effort cleanup of expired sessions so login stays snappy
  void prisma.session
    .deleteMany({
      where: { expiresAt: { lt: new Date() } },
    })
    .catch(() => {});

  await prisma.session.create({
    data: { tokenHash, userId, expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
    secure: process.env.COOKIE_SECURE === "true" || process.env.VERCEL === "1",
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/** Per-request cached user lookup verifying both DB session expiry and isActive. */
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        select: {
          id: true,
          employeeCode: true,
          name: true,
          email: true,
          role: true,
          department: true,
          jobTitle: true,
          joinedDate: true,
          isActive: true,
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date() || !session.user.isActive) {
    return null;
  }

  return {
    ...session.user,
    role: session.user.role as UserRole,
  };
});

export async function requirePageUser(
  allowedRoles?: UserRole[]
): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect("/?error=forbidden");
  }
  return user;
}

export async function requireApiUser(
  allowedRoles?: UserRole[]
): Promise<{ user: AuthUser; error: null } | { user: null; error: NextResponse }> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Authentication required. Please log in." },
        { status: 401 }
      ),
    };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "You do not have permission to perform this action." },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}

export function isAdminOrAbove(role: UserRole): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN";
}
