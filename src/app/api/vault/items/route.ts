import { NextResponse } from "next/server";
import { api, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { itemSchema } from "@/lib/validation";
import { itemInclude } from "@/lib/queries";
import type { Prisma } from "@prisma/client";

export const GET = api(async (req) => {
  await requireAuth(req);
  const sp = new URL(req.url).searchParams;
  const q = sp.get("q")?.trim();
  const status = sp.get("status");
  const category = sp.get("category")?.trim();

  const where: Prisma.VaultItemWhereInput = {};
  if (q) where.name = { contains: q, mode: "insensitive" };
  if (status === "AVAILABLE" || status === "LOANED") where.status = status;
  if (category) where.category = category;

  const items = await db.vaultItem.findMany({ where, orderBy: { name: "asc" }, include: itemInclude });
  return NextResponse.json({ items });
});

export const POST = api(async (req) => {
  await requireAuth(req);
  const data = itemSchema.parse(await readJson(req));
  const item = await db.vaultItem.create({ data, include: itemInclude });
  return NextResponse.json({ item }, { status: 201 });
});
