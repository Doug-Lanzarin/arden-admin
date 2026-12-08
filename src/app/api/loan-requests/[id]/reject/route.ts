import { NextResponse } from "next/server";
import { api, conflict, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";

export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const r = await db.loanRequest.updateMany({ where: { id, status: "PENDING" }, data: { status: "REJECTED", reviewedAt: new Date() } });
  if (r.count === 0) {
    if (!(await db.loanRequest.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Pedido");
    throw conflict("Este pedido já foi analisado.");
  }
  return NextResponse.json({ ok: true });
});
