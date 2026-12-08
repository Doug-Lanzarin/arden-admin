import { NextResponse } from "next/server";
import { api, conflict, notFound, readJson } from "@/lib/errors";
import { notifyVault } from "@/lib/discord-vault";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { returnSchema } from "@/lib/validation";
import { itemInclude } from "@/lib/queries";

export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const { notes } = returnSchema.parse(await readJson(req).catch(() => ({})));

  const item = await db.$transaction(async (tx) => {
    const current = await tx.vaultItem.findUnique({
      where: { id },
      select: { status: true, currentCharacter: { select: { id: true, memberId: true } } },
    });
    if (!current) throw notFound("Item");
    if (current.status !== "LOANED" || !current.currentCharacter) throw conflict("Este item não está emprestado.");

    const released = await tx.vaultItem.updateMany({
      where: { id, status: "LOANED", currentCharacterId: current.currentCharacter.id },
      data: { status: "AVAILABLE", currentCharacterId: null, loanedAt: null },
    });
    if (released.count === 0) throw conflict("O estado do item mudou. Atualize a página e tente novamente.");

    await tx.vaultTransaction.create({
      data: {
        itemId: id,
        characterId: current.currentCharacter.id,
        memberId: current.currentCharacter.memberId,
        type: "RETURN",
        notes,
      },
    });
    return tx.vaultItem.findUniqueOrThrow({ where: { id }, include: itemInclude });
  });
  notifyVault({ type: "returned", item });
  return NextResponse.json({ item });
});
