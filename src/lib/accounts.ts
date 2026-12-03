import type { Prisma } from "@prisma/client";
import { AppError } from "./errors";

/** Menor número de conta livre para o membro (Conta 1, 2, 3…; reaproveita lacunas). */
export async function nextAccountNumber(tx: Prisma.TransactionClient, memberId: string): Promise<number> {
  const used = new Set((await tx.account.findMany({ where: { memberId }, select: { number: true } })).map((a) => a.number));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}

/** Resolve a conta do personagem: valida que pertence ao membro; sem id, usa a de menor número. */
export async function resolveAccountId(tx: Prisma.TransactionClient, memberId: string, accountId?: string): Promise<string> {
  if (accountId) {
    const acc = await tx.account.findUnique({ where: { id: accountId }, select: { memberId: true } });
    if (!acc || acc.memberId !== memberId) throw new AppError(400, "A conta selecionada não pertence a este membro", { accountId: "Conta inválida" });
    return accountId;
  }
  const first = await tx.account.findFirst({ where: { memberId }, orderBy: { number: "asc" }, select: { id: true } });
  if (!first) throw new AppError(409, "O membro não possui nenhuma conta. Crie uma conta primeiro.");
  return first.id;
}
