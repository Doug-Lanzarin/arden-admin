import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const GET = api(async (req) => {
  await requireAuth(req);
  const [members, accounts, characters, items, loaned, recent] = await Promise.all([
    db.member.count(),
    db.account.count(),
    db.character.count(),
    db.vaultItem.count(),
    db.vaultItem.count({ where: { status: "LOANED" } }),
    db.vaultTransaction.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: { item: { select: { name: true } }, character: { select: { name: true } }, member: { select: { name: true } } },
    }),
  ]);
  return NextResponse.json({
    members,
    accounts,
    characters,
    items,
    available: items - loaned,
    loaned,
    recent: recent.map((t) => ({
      id: t.id,
      type: t.type,
      createdAt: t.createdAt,
      itemName: t.item.name,
      characterName: t.character.name,
      memberName: t.member.name,
    })),
  });
});
