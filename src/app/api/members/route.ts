import { NextResponse } from "next/server";
import { api, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberSchema } from "@/lib/validation";
import { memberInclude } from "@/lib/queries";
import type { Prisma } from "@prisma/client";

export const GET = api(async (req) => {
  await requireAuth(req);
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const where: Prisma.MemberWhereInput | undefined = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { characters: { some: { name: { contains: q, mode: "insensitive" } } } },
        ],
      }
    : undefined;
  const members = await db.member.findMany({
    where,
    orderBy: { name: "asc" },
    include: memberInclude,
  });
  return NextResponse.json({ members });
});

export const POST = api(async (req) => {
  await requireAuth(req);
  const data = memberSchema.parse(await readJson(req));
  // Todo membro nasce com a Conta 1.
  const member = await db.member.create({ data: { ...data, accounts: { create: { number: 1 } } }, include: memberInclude });
  return NextResponse.json({ member }, { status: 201 });
});
