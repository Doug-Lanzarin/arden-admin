import { NextResponse } from "next/server";
import { api, conflict, notFound, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberSchema } from "@/lib/validation";
import { memberInclude } from "@/lib/queries";

type P = { id: string };

export const GET = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const member = await db.member.findUnique({
    where: { id },
    include: {
      accounts: { orderBy: { number: "asc" } },
      characters: { orderBy: { name: "asc" }, include: { heldItems: { select: { id: true, name: true } } } },
    },
  });
  if (!member) throw notFound("Membro");
  return NextResponse.json({ member });
});

export const PATCH = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const data = memberSchema.parse(await readJson(req));
  const member = await db.member.update({ where: { id }, data, include: memberInclude });
  return NextResponse.json({ member });
});

export const DELETE = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const member = await db.member.findUnique({ where: { id }, select: { id: true } });
  if (!member) throw notFound("Membro");

  const active = await db.vaultItem.count({ where: { currentCharacter: { memberId: id } } });
  if (active > 0) throw conflict("Este membro possui itens emprestados. Registre a devolução antes de excluir.");
  const history = await db.vaultTransaction.count({ where: { memberId: id } });
  if (history > 0) throw conflict("Este membro faz parte do histórico do baú e não pode ser excluído, para preservar os registros.");

  await db.$transaction([
    db.character.deleteMany({ where: { memberId: id } }),
    db.account.deleteMany({ where: { memberId: id } }),
    db.member.delete({ where: { id } }),
  ]);
  return NextResponse.json({ ok: true });
});
