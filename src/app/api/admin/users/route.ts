import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireApiUser } from "@/lib/auth";
import { ROLES } from "@/lib/constants";
import { writeAuditLog } from "@/lib/audit";
import { extractClientIpFromHeaders } from "@/lib/verification";
import { isValidDateString } from "@/lib/time";

const createUserSchema = z.object({
  employeeCode: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  password: z.string().min(8, "Password must be at least 8 characters."),
  role: z.enum(ROLES),
  department: z.string().trim().min(1).max(60),
  jobTitle: z.string().trim().min(1).max(60),
  joinedDate: z.string().refine(isValidDateString, "Invalid joined date."),
});

export async function GET() {
  const { error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const users = await prisma.user.findMany({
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
      createdAt: true,
    },
    orderBy: { employeeCode: "asc" },
  });

  return NextResponse.json({ users });
}

export async function POST(request: Request) {
  const { user: actor, error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid user details." },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const duplicate = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { employeeCode: parsed.data.employeeCode }],
    },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: "A user with that email or employee code already exists." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const created = await prisma.user.create({
    data: {
      employeeCode: parsed.data.employeeCode,
      name: parsed.data.name,
      email,
      passwordHash,
      role: parsed.data.role,
      department: parsed.data.department,
      jobTitle: parsed.data.jobTitle,
      joinedDate: parsed.data.joinedDate,
      isActive: true,
    },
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
  });

  await writeAuditLog({
    actor,
    action: "USER_CREATED",
    entityType: "User",
    entityId: created.id,
    newValue: {
      employeeCode: created.employeeCode,
      name: created.name,
      email: created.email,
      role: created.role,
    },
    ipAddress: extractClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ user: created }, { status: 201 });
}
