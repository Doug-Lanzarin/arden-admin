import { NextResponse } from "next/server";
import { api, conflict, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const DELETE = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const account = await db.account.findUnique({ where: { id }, include: { _count: { select: { characters: true } } } });
  if (!account) throw notFound("Conta");
  if (account._count.characters > 0) throw conflict("Esta conta ainda tem personagens. Mova ou remova os personagens antes de excluí-la.");
  if ((await db.account.count({ where: { memberId: account.memberId } })) <= 1) {
    throw conflict("O membro precisa ter pelo menos uma conta.");
  }
  await db.account.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
