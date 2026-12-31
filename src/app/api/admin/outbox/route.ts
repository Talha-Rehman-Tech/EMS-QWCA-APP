import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser } from "@/lib/auth";

export async function GET(request: Request) {
  const { error } = await requireApiUser(["ADMIN", "SUPER_ADMIN"]);
  if (error) return error;

  const url = new URL(request.url);
  const category = url.searchParams.get("category")?.trim();

  const emails = await prisma.simulatedEmail.findMany({
    where: category && category !== "ALL" ? { category } : undefined,
    orderBy: { createdAt: "desc" },
    take: 150,
  });

  return NextResponse.json({ emails });
}
