import { NextResponse } from "next/server";
import { api, readJson } from "@/lib/errors";
import { notifyVault } from "@/lib/discord-vault";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { itemSchema } from "@/lib/validation";
import { itemInclude } from "@/lib/queries";
import { resolveItemName } from "@/lib/item-name";
import { CLASS_GROUPS, SUBCLASSES, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "@/lib/constants";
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

  // Faixa de level (inclusive). Itens antigos sem level ficam de fora quando há filtro de level.
  const levelMin = Number(sp.get("levelMin"));
  const levelMax = Number(sp.get("levelMax"));
  const level: Prisma.IntNullableFilter = {};
  if (sp.get("levelMin") && Number.isInteger(levelMin)) level.gte = levelMin;
  if (sp.get("levelMax") && Number.isInteger(levelMax)) level.lte = levelMax;
  if (level.gte !== undefined || level.lte !== undefined) where.level = level;

  // Classe e subclasse sempre valem juntas:
  //  - só classe      → itens da classe SEM subclasse (os específicos de outra subclasse não servem);
  //  - subclasse      → itens daquela subclasse + itens gerais (sem subclasse) da classe-mãe;
  //  - ambas          → a subclasse precisa pertencer à classe, senão nada é retornado.
  const subclass = sp.get("subclass");
  const classGroup = sp.get("classGroup");
  const validSub = subclass && (SUBCLASSES as readonly string[]).includes(subclass) ? (subclass as SubclassValue) : null;
  const validClass = classGroup && (CLASS_GROUPS as readonly string[]).includes(classGroup) ? (classGroup as ClassGroupValue) : null;
  if (validSub) {
    const parent = SUBCLASS_PARENT[validSub];
    if (validClass && validClass !== parent) {
      where.id = { in: [] };
    } else {
      where.OR = [{ subclass: validSub }, { classGroup: parent, subclass: null }];
    }
  } else if (validClass) {
    where.classGroup = validClass;
    where.subclass = null;
  }

  const items = await db.vaultItem.findMany({ where, orderBy: { name: "asc" }, include: itemInclude });
  return NextResponse.json({ items });
});

export const POST = api(async (req) => {
  await requireAuth(req);
  const data = itemSchema.parse(await readJson(req));
  const item = await db.vaultItem.create({ data: { ...data, ...resolveItemName(data) }, include: itemInclude });
  notifyVault({ type: "created", item });
  return NextResponse.json({ item }, { status: 201 });
});
