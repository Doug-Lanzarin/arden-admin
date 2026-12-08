import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { api, AppError } from "@/lib/errors";
import { alertOverdueLoans, discordConfigured, syncVaultShowcase } from "@/lib/discord-vault";

export const dynamic = "force-dynamic";

function validBearer(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Vercel Cron (1x/dia): reconstrói a vitrine e avisa empréstimos antigos. Protegida por CRON_SECRET. */
export const GET = api(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) throw new AppError(503, "CRON_SECRET não configurado");
  if (!validBearer(req.headers.get("authorization"), secret)) throw new AppError(401, "Não autorizado");
  if (!discordConfigured()) return NextResponse.json({ configured: false });
  const showcase = await syncVaultShowcase();
  const alerts = await alertOverdueLoans();
  return NextResponse.json({ configured: true, showcase: showcase.ok, alerted: alerts.alerted, alertsOk: alerts.ok });
});
