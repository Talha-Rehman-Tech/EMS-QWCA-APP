import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth";
import { getStorageStats } from "@/lib/storage";

export async function GET() {
  const { error } = await requireApiUser(["SUPER_ADMIN"]);
  if (error) return error;

  const stats = await getStorageStats();
  return NextResponse.json(stats);
}
