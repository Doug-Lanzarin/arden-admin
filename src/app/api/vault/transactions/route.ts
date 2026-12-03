import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export const GET = api(async (req) => {
  await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q")?.trim();
  const type = sp.get("type");
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const pageSize = 20;

  const where: Prisma.VaultTransactionWhereInput = {};
  if (type === "LOAN" || type === "RETURN") where.type = type;
  if (q) {
    where.OR = [
      { item: { name: { contains: q, mode: "insensitive" } } },
      { member: { name: { contains: q, mode: "insensitive" } } },
      { character: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, rows] = await Promise.all([
    db.vaultTransaction.count({ where }),
    db.vaultTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        item: { select: { id: true, name: true, imageUrl: true } },
        character: { select: { name: true, subclass: true } },
        member: { select: { name: true } },
      },
    }),
  ]);
  return NextResponse.json({ transactions: rows, total, page, pageSize });
});
