import { NextResponse } from "next/server";
import { api, AppError, readJson } from "@/lib/errors";
import { loginSchema } from "@/lib/validation";
import { checkLoginRate, clearLoginFailures, recordLoginFailure, setSessionCookie, verifyToken } from "@/lib/auth";

export const POST = api(async (req) => {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!checkLoginRate(ip)) throw new AppError(429, "Muitas tentativas. Aguarde alguns minutos.");

  const { token } = loginSchema.parse(await readJson(req));
  const auth = await verifyToken(token);
  if (!auth) {
    recordLoginFailure(ip);
    throw new AppError(401, "Chave de acesso inválida");
  }
  clearLoginFailures(ip);
  await setSessionCookie(auth.id);
  return NextResponse.json({ ok: true });
});
