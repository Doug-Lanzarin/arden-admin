import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { CLASS_GROUPS, CLASS_SUBCLASSES, SUBCLASSES, type ClassGroupValue, type SubclassValue } from "@/lib/constants";
import type { Prisma } from "@prisma/client";

/** Todos os personagens do clã, com filtros. */
export const GET = api(async (req) => {
  await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q")?.trim();
  const subclass = sp.get("subclass");
  const classGroup = sp.get("classGroup");
  const memberId = sp.get("memberId");
  const holding = sp.get("holding"); // "yes" = com item emprestado, "no" = sem

  const where: Prisma.CharacterWhereInput = {};
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { member: { name: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (subclass && (SUBCLASSES as readonly string[]).includes(subclass)) {
    where.subclass = subclass as SubclassValue;
  } else if (classGroup && (CLASS_GROUPS as readonly string[]).includes(classGroup)) {
    where.subclass = { in: [...CLASS_SUBCLASSES[classGroup as ClassGroupValue]] };
  }
  if (memberId) where.memberId = memberId;
  if (holding === "yes") where.heldItems = { some: {} };
  if (holding === "no") where.heldItems = { none: {} };

  const characters = await db.character.findMany({
    where,
    orderBy: [{ name: "asc" }],
    include: {
      member: { select: { id: true, name: true } },
      account: { select: { number: true } },
      heldItems: { select: { id: true, name: true } },
    },
  });
  return NextResponse.json({ characters });
});
