import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { db } from "@/lib/db";

/** PÚBLICO: somente itens disponíveis, sem nenhum dado de empréstimo ou de membros. */
export const GET = api(async () => {
  const items = await db.vaultItem.findMany({
    where: { status: "AVAILABLE" },
    orderBy: [{ classGroup: "asc" }, { level: "desc" }, { createdAt: "desc" }],
    take: 500,
    select: { id: true, name: true, imageUrl: true, category: true, level: true, classGroup: true, subclass: true, description: true },
  });
  return NextResponse.json({ items });
});
