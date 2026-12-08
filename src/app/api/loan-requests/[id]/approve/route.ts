import { NextResponse } from "next/server";
import { z } from "zod";
import { api, AppError, conflict, notFound, readJson } from "@/lib/errors";
import { notifyVault } from "@/lib/discord-vault";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

const bodySchema = z.object({ characterId: z.string().max(60).optional() });

/** Aprova: confere o personagem pelo nome e registra o empréstimo (mesma regra transacional do baú). */
export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const { characterId } = bodySchema.parse(await readJson(req).catch(() => ({})));

  const done = await db.$transaction(async (tx) => {
    const request = await tx.loanRequest.findUnique({ where: { id } });
    if (!request) throw notFound("Pedido");
    if (request.status !== "PENDING") throw conflict("Este pedido já foi analisado.");

    const matches = await tx.character.findMany({ where: { name: { equals: request.characterName, mode: "insensitive" } } });
    if (matches.length === 0) throw new AppError(422, `Nenhum personagem chamado "${request.characterName}". Recuse o pedido ou cadastre o personagem.`);
    const character = characterId ? matches.find((c) => c.id === characterId) : matches.length === 1 ? matches[0] : undefined;
    if (!character) throw new AppError(409, "Há mais de um personagem com esse nome: escolha qual deles é o correto.");

    // Reivindica o pedido (evita aprovação dupla) e depois o item (evita dois empréstimos).
    const claimed = await tx.loanRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED", reviewedAt: new Date() } });
    if (claimed.count === 0) throw conflict("Este pedido já foi analisado.");
    const now = new Date();
    const item = await tx.vaultItem.updateMany({
      where: { id: request.itemId, status: "AVAILABLE" },
      data: { status: "LOANED", currentCharacterId: character.id, loanedAt: now },
    });
    if (item.count === 0) throw conflict("Este item já está emprestado. Recuse o pedido.");
    const loanedItem = await tx.vaultItem.findUniqueOrThrow({ where: { id: request.itemId } });
    await tx.vaultTransaction.create({
      data: { itemId: request.itemId, characterId: character.id, memberId: character.memberId, type: "LOAN", notes: ["Pedido pelo formulário público", request.notes].filter(Boolean).join(": "), createdAt: now },
    });
    return { item: loanedItem, characterName: character.name };
  });
  notifyVault({ type: "loaned", item: done.item, characterName: done.characterName });
  return NextResponse.json({ ok: true }, { status: 201 });
});
