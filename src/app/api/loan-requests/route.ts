import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export const GET = api(async (req) => {
  await requireAuth(req);
  const status = new URL(req.url).searchParams.get("status");
  const where: Prisma.LoanRequestWhereInput = {};
  if (status === "PENDING" || status === "APPROVED" || status === "REJECTED") where.status = status;

  const requests = await db.loanRequest.findMany({
    where,
    orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
    take: 200,
    include: { item: { select: { id: true, name: true, imageUrl: true, status: true, classGroup: true, subclass: true, level: true } } },
  });
  // Personagens que casam com o nome digitado (pode haver mais de um com o mesmo nome em membros diferentes).
  const names = [...new Set(requests.map((r) => r.characterName.toLowerCase()))];
  const chars = names.length
    ? await db.character.findMany({
        where: { OR: names.map((n) => ({ name: { equals: n, mode: "insensitive" as const } })) },
        select: { id: true, name: true, subclass: true, account: { select: { number: true } }, member: { select: { name: true } } },
      })
    : [];
  return NextResponse.json({
    requests: requests.map((r) => ({ ...r, matches: chars.filter((c) => c.name.toLowerCase() === r.characterName.toLowerCase()) })),
  });
});
