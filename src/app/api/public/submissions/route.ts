import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { api, AppError } from "@/lib/errors";
import { db } from "@/lib/db";
import { submissionSchema } from "@/lib/validation";
import { clientIp, rateLimited } from "@/lib/ratelimit";

const MAX_BODY = 20_000;
const MAX_PENDING = 300;

function sameCode(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** PÚBLICO (sem login): grava uma inscrição PENDENTE. Nada vira membro sem aprovação no painel. */
export const POST = api(async (req) => {
  const max = Number(process.env.SUBMISSION_RATE_MAX) || 5;
  if (rateLimited(`submit:${clientIp(req)}`, max, 60 * 60 * 1000)) {
    throw new AppError(429, "Muitos envios deste dispositivo. Tente novamente mais tarde.");
  }

  const raw = await req.text();
  if (raw.length > MAX_BODY) throw new AppError(413, "Requisição grande demais");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new AppError(400, "Corpo da requisição inválido");
  }
  const data = submissionSchema.parse(json);

  // Robôs preenchem o campo escondido: finge sucesso e descarta.
  if (data.website) return NextResponse.json({ ok: true }, { status: 201 });

  const required = process.env.SUBMISSION_CODE;
  if (required && !sameCode(data.code ?? "", required)) {
    throw new AppError(403, "Código do clã inválido", { code: "Código do clã inválido" });
  }

  if ((await db.submission.count({ where: { status: "PENDING" } })) >= MAX_PENDING) {
    throw new AppError(429, "Há inscrições demais aguardando análise. Tente novamente mais tarde.");
  }

  await db.submission.create({ data: { name: data.name, phone: data.phone, accounts: data.accounts } });
  return NextResponse.json({ ok: true }, { status: 201 });
});
