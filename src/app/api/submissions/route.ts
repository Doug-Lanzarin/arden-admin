import { NextResponse } from "next/server";
import { api } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

export const GET = api(async (req) => {
  await requireAuth(req);
  const status = new URL(req.url).searchParams.get("status");
  const where: Prisma.SubmissionWhereInput = {};
  if (status === "PENDING" || status === "APPROVED" || status === "REJECTED") where.status = status;

  const submissions = await db.submission.findMany({ where, orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" }, take: 200 });
  // Aviso de possível duplicidade: já existe membro com o mesmo telefone?
  const phones = [...new Set(submissions.map((s) => s.phone))];
  const existing = phones.length ? await db.member.findMany({ where: { phone: { in: phones } }, select: { name: true, phone: true } }) : [];
  return NextResponse.json({
    submissions: submissions.map((s) => ({ ...s, duplicateOf: existing.find((m) => m.phone === s.phone)?.name ?? null })),
  });
});
