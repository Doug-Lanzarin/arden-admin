import { NextResponse } from "next/server";
import { api, conflict, notFound, readJson } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { characterSchema } from "@/lib/validation";
import { resolveAccountId } from "@/lib/accounts";

type P = { id: string };

export const PATCH = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const { accountId, memberId, ...data } = characterSchema.parse(await readJson(req));
  const current = await db.character.findUnique({ where: { id }, select: { memberId: true } });
  if (!current) throw notFound("Personagem");
  const target = memberId ?? current.memberId;
  const moving = target !== current.memberId;
  if (moving && !(await db.member.findUnique({ where: { id: target }, select: { id: true } }))) throw notFound("Membro");
  const character = await db.$transaction(async (tx) =>
    tx.character.update({
      where: { id },
      // Ao mudar de membro a conta precisa ser do novo membro (sem accountId, usa a Conta de menor número).
      data: { ...data, ...(moving ? { memberId: target } : {}), ...(accountId || moving ? { accountId: await resolveAccountId(tx, target, accountId) } : {}) },
    }),
  );
  return NextResponse.json({ character });
});

export const DELETE = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  if (!(await db.character.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Personagem");
  if ((await db.vaultItem.count({ where: { currentCharacterId: id } })) > 0) {
    throw conflict("Este personagem está com itens emprestados. Registre a devolução antes de excluir.");
  }
  if ((await db.vaultTransaction.count({ where: { characterId: id } })) > 0) {
    throw conflict("Este personagem faz parte do histórico do baú e não pode ser excluído, para preservar os registros.");
  }
  await db.character.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});
