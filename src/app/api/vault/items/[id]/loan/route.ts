import { NextResponse } from "next/server";
import { api, conflict, notFound, readJson } from "@/lib/errors";
import { notifyVault } from "@/lib/discord-vault";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { loanSchema } from "@/lib/validation";
import { itemInclude } from "@/lib/queries";

export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const { characterId, notes } = loanSchema.parse(await readJson(req));

  const item = await db.$transaction(async (tx) => {
    const character = await tx.character.findUnique({ where: { id: characterId } });
    if (!character) throw notFound("Personagem");

    // Atualização condicional: só uma requisição concorrente consegue "pegar" o item.
    const now = new Date();
    const claimed = await tx.vaultItem.updateMany({
      where: { id, status: "AVAILABLE" },
      data: { status: "LOANED", currentCharacterId: characterId, loanedAt: now },
    });
    if (claimed.count === 0) {
      const exists = await tx.vaultItem.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw notFound("Item");
      throw conflict("Este item já está emprestado.");
    }
    await tx.vaultTransaction.create({
      data: { itemId: id, characterId, memberId: character.memberId, type: "LOAN", notes, createdAt: now },
    });
    return tx.vaultItem.findUniqueOrThrow({ where: { id }, include: itemInclude });
  });
  if (item.currentCharacter) notifyVault({ type: "loaned", item, characterName: item.currentCharacter.name });
  return NextResponse.json({ item });
});
