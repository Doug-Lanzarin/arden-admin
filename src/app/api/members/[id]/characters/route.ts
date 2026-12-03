import { NextResponse } from "next/server";
import { api, notFound, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { characterSchema } from "@/lib/validation";
import { resolveAccountId } from "@/lib/accounts";

export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const { accountId, ...data } = characterSchema.parse(await readJson(req));
  if (!(await db.member.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Membro");
  const character = await db.$transaction(async (tx) =>
    tx.character.create({ data: { ...data, memberId: id, accountId: await resolveAccountId(tx, id, accountId) } }),
  );
  return NextResponse.json({ character }, { status: 201 });
});
