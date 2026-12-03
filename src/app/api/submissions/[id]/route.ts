import { NextResponse } from "next/server";
import { api, conflict, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { readJson } from "@/lib/errors";
import { submissionEditSchema } from "@/lib/validation";

/** Remove do histórico de inscrições (apenas as já analisadas). */
export const DELETE = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const sub = await db.submission.findUnique({ where: { id }, select: { status: true } });
  if (!sub) throw notFound("Inscrição");
  if (sub.status === "PENDING") throw conflict("Aprove ou recuse a inscrição antes de excluí-la.");
  await db.submission.delete({ where: { id } });
  return NextResponse.json({ ok: true });
});

/** Corrige os dados de uma inscrição ainda PENDENTE, antes de aprová-la. */
export const PATCH = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const data = submissionEditSchema.parse(await readJson(req));
  const updated = await db.submission.updateMany({ where: { id, status: "PENDING" }, data: { name: data.name, phone: data.phone, accounts: data.accounts } });
  if (updated.count === 0) {
    if (!(await db.submission.findUnique({ where: { id }, select: { id: true } }))) throw notFound("Inscrição");
    throw conflict("Só é possível editar inscrições pendentes.");
  }
  return NextResponse.json({ submission: await db.submission.findUniqueOrThrow({ where: { id } }) });
});
