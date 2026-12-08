import { NextResponse } from "next/server";
import { api, AppError } from "@/lib/errors";
import { requireAuth } from "@/lib/auth";
import { discordConfigured, syncVaultShowcase } from "@/lib/discord-vault";

/** Botão "Ressincronizar Discord" das configurações. */
export const POST = api(async (req) => {
  await requireAuth(req);
  if (!discordConfigured()) throw new AppError(400, "Discord não configurado (defina DISCORD_VAULT_WEBHOOK_URL no servidor).");
  const r = await syncVaultShowcase();
  if (!r.ok) throw new AppError(502, `Não foi possível atualizar o Discord: ${r.error ?? "erro desconhecido"}`);
  return NextResponse.json({ ok: true });
});
