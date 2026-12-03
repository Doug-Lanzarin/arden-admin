import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const GET = api(async (req) => {
  await requireAuth(req);
  const rows = await db.vaultItem.findMany({
    where: { category: { not: null } },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return NextResponse.json({ categories: rows.map((r) => r.category as string) });
});
