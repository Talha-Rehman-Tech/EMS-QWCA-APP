import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export async function GET(request: Request) {
  const { error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const action = url.searchParams.get("action")?.trim();

  const logs = await prisma.auditLog.findMany({
    where: action && action !== "ALL" ? { action } : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ logs });
}
