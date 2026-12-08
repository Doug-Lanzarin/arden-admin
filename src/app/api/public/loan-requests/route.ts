import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { api, AppError, conflict, notFound } from "@/lib/errors";
import { db } from "@/lib/db";
import { loanRequestSchema } from "@/lib/validation";
import { clientIp, rateLimited } from "@/lib/ratelimit";

const MAX_BODY = 5_000;
const MAX_PENDING = 300;

function sameCode(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** PÚBLICO: registra um pedido PENDENTE. O empréstimo só acontece quando a liderança aprova no painel. */
export const POST = api(async (req) => {
  const max = Number(process.env.LOAN_REQUEST_RATE_MAX) || 10;
  if (rateLimited(`loanreq:${clientIp(req)}`, max, 60 * 60 * 1000)) {
    throw new AppError(429, "Muitos pedidos deste dispositivo. Tente novamente mais tarde.");
  }
  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new AppError(413, "Requisição grande demais");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new AppError(400, "Corpo da requisição inválido");
  }
  const data = loanRequestSchema.parse(json);
  if (data.website) return NextResponse.json({ ok: true }, { status: 201 });

  const required = process.env.SUBMISSION_CODE;
  if (required && !sameCode(data.code ?? "", required)) {
    throw new AppError(403, "Código do clã inválido", { code: "Código do clã inválido" });
  }

  const item = await db.vaultItem.findUnique({ where: { id: data.itemId }, select: { status: true } });
  if (!item) throw notFound("Item");
  if (item.status !== "AVAILABLE") throw conflict("Este item não está mais disponível.");

  // Nome exato (sem diferenciar maiúsculas/minúsculas) de um personagem cadastrado no clã.
  const found = await db.character.findFirst({ where: { name: { equals: data.characterName, mode: "insensitive" } }, select: { id: true } });
  if (!found) {
    throw new AppError(422, "Personagem não encontrado. Digite o nome exato, como está no jogo.", { characterName: "Personagem não encontrado. Digite o nome exato." });
  }

  if ((await db.loanRequest.count({ where: { status: "PENDING" } })) >= MAX_PENDING) {
    throw new AppError(429, "Há pedidos demais aguardando análise. Tente novamente mais tarde.");
  }
  const dup = await db.loanRequest.findFirst({
    where: { itemId: data.itemId, status: "PENDING", characterName: { equals: data.characterName, mode: "insensitive" } },
    select: { id: true },
  });
  if (dup) throw conflict("Você já pediu este item. Aguarde a resposta da liderança.");

  await db.loanRequest.create({ data: { itemId: data.itemId, characterName: data.characterName, phone: data.phone, notes: data.notes } });
  return NextResponse.json({ ok: true }, { status: 201 });
});
