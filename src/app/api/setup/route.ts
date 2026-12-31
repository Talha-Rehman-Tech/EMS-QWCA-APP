import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, hashPassword } from "@/lib/auth";
import { getLocalDateString, isValidTimeString, isValidTimezone } from "@/lib/time";
import { extractClientIpFromHeaders } from "@/lib/verification";

const setupSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required.").max(100),
  officeAddress: z.string().trim().max(200).optional().default(""),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimezone, "Enter a valid IANA timezone (e.g. Asia/Karachi)."),
  currency: z.string().trim().min(2).max(10),
  shiftStartTime: z.string().refine(isValidTimeString, "Invalid shift start time."),
  shiftEndTime: z.string().refine(isValidTimeString, "Invalid shift end time."),
  adminName: z.string().trim().min(2, "Your full name is required.").max(80),
  adminEmail: z.string().trim().email("Enter a valid email address."),
  adminPassword: z
    .string()
    .min(8, "Password must be at least 8 characters."),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid setup values." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.adminEmail.toLowerCase();
  const passwordHash = await hashPassword(data.adminPassword);
  const joinedDate = getLocalDateString(new Date(), data.timezone);
  const ipAddress = extractClientIpFromHeaders(request.headers);

  try {
    const createdUser = await prisma.$transaction(async (tx) => {
      // Prevent concurrent first-run setup requests from creating two owners
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7249102)`;

      const existingCount = await tx.user.count();
      if (existingCount > 0) {
        return null;
      }

      await tx.companySettings.upsert({
        where: { id: "default" },
        create: {
          id: "default",
          companyName: data.companyName,
          officeAddress: data.officeAddress,
          timezone: data.timezone,
          currency: data.currency.toUpperCase(),
          shiftStartTime: data.shiftStartTime,
          shiftEndTime: data.shiftEndTime,
          weekendDays: "0",
          gracePeriodMinutes: 30,
          overtimeThresholdMins: 15,
          verificationMode: "WIFI_OR_GPS",
          officeIps: ipAddress === "127.0.0.1" ? "127.0.0.1, ::1" : `${ipAddress}, 127.0.0.1, ::1`,
          testModeEnabled: false,
        },
        update: {
          companyName: data.companyName,
          officeAddress: data.officeAddress,
          timezone: data.timezone,
          currency: data.currency.toUpperCase(),
          shiftStartTime: data.shiftStartTime,
          shiftEndTime: data.shiftEndTime,
          testModeEnabled: false,
        },
      });

      const user = await tx.user.create({
        data: {
          employeeCode: "EMP-001",
          name: data.adminName,
          email,
          passwordHash,
          role: "SUPER_ADMIN",
          department: "Management",
          jobTitle: "Owner / Director",
          joinedDate,
          isActive: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: "SYSTEM_INITIALIZED",
          entityType: "CompanySettings",
          entityId: "default",
          newValueJson: JSON.stringify({
            companyName: data.companyName,
            timezone: data.timezone,
            currency: data.currency.toUpperCase(),
            superAdminEmail: email,
          }),
          reason: "Initial setup wizard completed.",
          ipAddress,
        },
      });

      return user;
    });

    if (!createdUser) {
      return NextResponse.json(
        { error: "Setup is already complete. Please sign in instead." },
        { status: 403 }
      );
    }

    await createSession(createdUser.id);
    return NextResponse.json({ ok: true, userId: createdUser.id }, { status: 201 });
  } catch (err) {
    console.error("Setup error:", err);
    return NextResponse.json(
      {
        error:
          "Could not complete setup. Check that DATABASE_URL & DIRECT_URL point to your Neon Postgres database and that tables have been pushed.",
      },
      { status: 500 }
    );
  }
}
