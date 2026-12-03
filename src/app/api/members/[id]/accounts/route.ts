import { NextResponse } from "next/server";
import { api, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextAccountNumber } from "@/lib/accounts";

/** Adiciona a próxima conta do membro (Conta 2, Conta 3…). */
export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  if (!(await db.member.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Membro");
  // A unicidade (memberId, number) protege contra duas criações simultâneas (P2002 → 409).
  const account = await db.$transaction(async (tx) => tx.account.create({ data: { memberId: id, number: await nextAccountNumber(tx, id) } }));
  return NextResponse.json({ account }, { status: 201 });
});
