import { NextResponse } from "next/server";
import { api, notFound, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { characterSchema } from "@/lib/validation";

export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const data = characterSchema.parse(await readJson(req));
  if (!(await db.member.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Membro");
  const character = await db.character.create({ data: { ...data, memberId: id } });
  return NextResponse.json({ character }, { status: 201 });
});
