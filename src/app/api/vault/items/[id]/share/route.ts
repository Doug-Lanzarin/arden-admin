import { NextResponse } from "next/server";
import { api, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { itemInclude } from "@/lib/queries";
import { generateShareToken } from "@/lib/token";

type P = { id: string };

/** Ativa o link público de visualização (idempotente: mantém o link existente). */
export const POST = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const existing = await db.vaultItem.findUnique({ where: { id }, select: { shareToken: true } });
  if (!existing) throw notFound("Item");
  if (existing.shareToken) {
    return NextResponse.json({ item: await db.vaultItem.findUnique({ where: { id }, include: itemInclude }) });
  }
  // updateMany condicional evita que duas ativações simultâneas gerem links diferentes
  await db.vaultItem.updateMany({ where: { id, shareToken: null }, data: { shareToken: generateShareToken() } });
  return NextResponse.json({ item: await db.vaultItem.findUnique({ where: { id }, include: itemInclude }) });
});

/** Desativa o link: o endereço antigo deixa de funcionar. */
export const DELETE = api<P>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const r = await db.vaultItem.updateMany({ where: { id }, data: { shareToken: null } });
  if (r.count === 0) throw notFound("Item");
  return NextResponse.json({ ok: true });
});
