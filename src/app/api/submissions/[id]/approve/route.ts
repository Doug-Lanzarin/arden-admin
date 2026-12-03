import { NextResponse } from "next/server";
import { api, conflict, notFound } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import { submissionAccountsSchema, type SubmissionAccounts } from "@/lib/validation";

/** Aprova: cria o membro, as contas (Conta 1, 2…) e os personagens numa única transação. */
export const POST = api<{ id: string }>(async (req, ctx) => {
  await requireAuth(req);
  const { id } = await ctx.params;
  const sub = await db.submission.findUnique({ where: { id } });
  if (!sub) throw notFound("Inscrição");
  if (sub.status !== "PENDING") throw conflict("Esta inscrição já foi analisada.");

  // Revalida o conteúdo gravado antes de criar qualquer coisa.
  const accounts = submissionAccountsSchema.parse(sub.accounts) as SubmissionAccounts;

  const member = await db.$transaction(async (tx) => {
    // Só uma aprovação concorrente consegue "pegar" a inscrição.
    const claimed = await tx.submission.updateMany({ where: { id, status: "PENDING" }, data: { status: "APPROVED", reviewedAt: new Date() } });
    if (claimed.count === 0) throw conflict("Esta inscrição já foi analisada.");

    const created = await tx.member.create({ data: { name: sub.name, phone: sub.phone } });
    for (const [i, acc] of accounts.entries()) {
      const account = await tx.account.create({ data: { memberId: created.id, number: i + 1 } });
      await tx.character.createMany({
        data: acc.characters.map((c) => ({ memberId: created.id, accountId: account.id, name: c.name, subclass: c.subclass })),
      });
    }
    await tx.submission.update({ where: { id }, data: { memberId: created.id } });
    return created;
  });
  return NextResponse.json({ member }, { status: 201 });
});
