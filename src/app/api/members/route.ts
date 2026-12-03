import { NextResponse } from "next/server";
import { api, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberSchema } from "@/lib/validation";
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
    include: { characters: { orderBy: { name: "asc" } } },
  });
  return NextResponse.json({ members });
});

export const POST = api(async (req) => {
  await requireAuth(req);
  const data = memberSchema.parse(await readJson(req));
  const member = await db.member.create({ data, include: { characters: true } });
  return NextResponse.json({ member }, { status: 201 });
});
