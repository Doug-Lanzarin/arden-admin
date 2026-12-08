import { NextResponse } from "next/server";
import { api, conflict, notFound, readJson } from "@/lib/errors";
import { notifyVault } from "@/lib/discord-vault";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { itemSchema } from "@/lib/validation";
import { itemInclude } from "@/lib/queries";
import { resolveItemName } from "@/lib/item-name";
import { deleteImage } from "@/lib/cloudinary";

type P = { id: string };

export const GET = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const item = await db.vaultItem.findUnique({ where: { id }, include: itemInclude });
  if (!item) throw notFound("Item");
  return NextResponse.json({ item });
});

// Status e responsável só mudam via empréstimo/devolução; aqui só dados descritivos.
export const PATCH = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const data = itemSchema.parse(await readJson(req));
  const item = await db.vaultItem.update({ where: { id }, data: { ...data, ...resolveItemName(data) }, include: itemInclude });
  notifyVault(); // edição: só atualiza a vitrine, sem mensagem no feed
  return NextResponse.json({ item });
});

export const DELETE = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const item = await db.vaultItem.findUnique({ where: { id } });
  if (!item) throw notFound("Item");
  if (item.status === "LOANED") throw conflict("Item emprestado não pode ser excluído. Registre a devolução primeiro.");
  if ((await db.vaultTransaction.count({ where: { itemId: id } })) > 0) {
    throw conflict("Este item possui histórico de movimentações e não pode ser excluído, para preservar os registros.");
  }
  await db.vaultItem.delete({ where: { id } });
  await deleteImage(item.imagePublicId);
  notifyVault({ type: "removed", item });
  return NextResponse.json({ ok: true });
});
