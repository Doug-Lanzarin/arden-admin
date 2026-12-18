import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const GET = api(async (req) => {
  await requireAuth(req);
  const [members, accounts, characters, items, loaned, pendingSubmissions, pendingLoanRequests, recent, itemGroups, charGroups, loanedNow] = await Promise.all([
    db.member.count(),
    db.account.count(),
    db.character.count(),
    db.vaultItem.count(),
    db.vaultItem.count({ where: { status: "LOANED" } }),
    db.submission.count({ where: { status: "PENDING" } }),
    db.loanRequest.count({ where: { status: "PENDING" } }),
    db.vaultTransaction.findMany({
      take: 5,
      orderBy: { createdAt: "desc" },
      include: { item: { select: { name: true, description: true } }, character: { select: { name: true } }, member: { select: { name: true } } },
    }),
    db.vaultItem.groupBy({ by: ["classGroup", "status"], _count: { _all: true } }),
    db.character.groupBy({ by: ["subclass"], _count: { _all: true } }),
    db.vaultItem.findMany({
      where: { status: "LOANED" },
      orderBy: { loanedAt: "asc" },
      take: 6,
      select: { id: true, name: true, description: true, loanedAt: true, currentCharacter: { select: { name: true, member: { select: { name: true } } } } },
    }),
  ]);
  const title = (i: { name: string; description: string | null }) => (i.description ?? "").split("\n")[0].trim() || i.name;
  return NextResponse.json({
    members,
    accounts,
    characters,
    items,
    available: items - loaned,
    loaned,
    pendingSubmissions,
    pendingLoanRequests,
    itemsByClass: itemGroups.map((g) => ({ classGroup: g.classGroup, status: g.status, count: g._count._all })),
    charactersBySubclass: charGroups.map((g) => ({ subclass: g.subclass, count: g._count._all })),
    loanedNow: loanedNow.map((i) => ({ id: i.id, itemName: title(i), loanedAt: i.loanedAt, characterName: i.currentCharacter?.name ?? "—", memberName: i.currentCharacter?.member.name ?? "—" })),
    recent: recent.map((t) => ({
      id: t.id,
      type: t.type,
      createdAt: t.createdAt,
      itemName: title(t.item),
      characterName: t.character.name,
      memberName: t.member.name,
    })),
  });
});
