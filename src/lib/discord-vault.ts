/**
 * Sincronização do baú com o Discord (webhook): vitrine editada no lugar + feed de movimentações.
 * Regras: nunca quebra a ação do usuário (tudo é "best effort", só loga), timeout curto, sem dependências.
 */
import { after } from "next/server";
import { db } from "./db";
import {
  buildShowcaseEmbeds, chunkLines, eventPayload, overdueLine, showcaseContent,
  type ShowcaseItem, type VaultEvent,
} from "./discord-embeds";

const TIMEOUT_MS = 3000;
const SETTING_KEY = "discord.vault.messageId";

export type DiscordResult = { configured: boolean; ok: boolean; error?: string };

const webhookUrl = () => process.env.DISCORD_VAULT_WEBHOOK_URL?.trim().replace(/\/+$/, "") || null;
export const discordConfigured = () => Boolean(webhookUrl());

/** ID do tópico do feed (opcional, não é segredo). Só dígitos; qualquer outra coisa é ignorada. */
const logThreadId = () => {
  const id = process.env.DISCORD_VAULT_LOG_THREAD_ID?.trim();
  return id && /^\d{5,25}$/.test(id) ? id : null;
};

const log = (msg: string, err?: unknown) => console.error(`[discord-vault] ${msg}`, err instanceof Error ? err.message : err ?? "");

/** fetch com timeout e uma única nova tentativa quando o Discord responde 429 (respeitando retry_after). */
async function discordFetch(url: string, init: RequestInit): Promise<Response> {
  let res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { retry_after?: number };
    const wait = Math.min(Math.max(Number(body.retry_after) || 1, 0) * 1000, 5000);
    await new Promise((r) => setTimeout(r, wait));
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  }
  return res;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

/** Uma sincronização por vez nesta instância (evita criar duas mensagens se duas ações chegarem juntas). */
let chain: Promise<unknown> = Promise.resolve();

export async function loadShowcaseItems(): Promise<ShowcaseItem[]> {
  const rows = await db.vaultItem.findMany({
    select: {
      name: true, nameIsAuto: true, description: true, category: true, level: true, classGroup: true, subclass: true, status: true, loanedAt: true,
      currentCharacter: { select: { name: true } },
    },
  });
  return rows.map(({ currentCharacter, ...r }) => ({ ...r, characterName: currentCharacter?.name ?? null }));
}

async function doSync(): Promise<DiscordResult> {
  const base = webhookUrl();
  if (!base) return { configured: false, ok: false };
  try {
    // Sempre relê o banco: reflete o estado final mesmo com várias mudanças em sequência.
    const payload = { content: showcaseContent(), embeds: buildShowcaseEmbeds(await loadShowcaseItems()), allowed_mentions: { parse: [] as string[] } };
    const saved = await db.appSetting.findUnique({ where: { key: SETTING_KEY } });

    if (saved) {
      const res = await discordFetch(`${base}/messages/${encodeURIComponent(saved.value)}`, jsonInit("PATCH", payload));
      if (res.ok) return { configured: true, ok: true };
      if (res.status !== 404) throw new Error(`Discord respondeu ${res.status} ao editar a vitrine`);
      // 404: a mensagem foi apagada no Discord → cria outra e guarda o novo id.
      log("vitrine apagada no Discord: criando outra mensagem (o tópico do feed continua ligado à antiga, mas segue funcionando pelo ID)");
    }
    const res = await discordFetch(`${base}?wait=true`, jsonInit("POST", payload));
    if (!res.ok) throw new Error(`Discord respondeu ${res.status} ao criar a vitrine`);
    const { id } = (await res.json()) as { id?: string };
    if (!id) throw new Error("Discord não devolveu o id da mensagem");
    await db.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: id }, update: { value: id } });
    return { configured: true, ok: true };
  } catch (e) {
    log("falha ao sincronizar a vitrine", e);
    return { configured: true, ok: false, error: e instanceof Error ? e.message : "erro" };
  }
}

/** Relê o banco e edita (ou cria) a mensagem única da vitrine. */
export function syncVaultShowcase(): Promise<DiscordResult> {
  const run = chain.then(doSync, doSync);
  chain = run.catch(() => undefined);
  return run;
}

/**
 * Posta no feed: no tópico (DISCORD_VAULT_LOG_THREAD_ID) quando configurado, senão no canal.
 * Se o tópico estiver arquivado/apagado (400/403/404), tenta de novo UMA vez no canal para não perder o evento.
 */
async function postToFeed(base: string, payload: unknown): Promise<Response> {
  const thread = logThreadId();
  if (!thread) return discordFetch(base, jsonInit("POST", payload));
  const res = await discordFetch(`${base}?wait=true&thread_id=${thread}`, jsonInit("POST", payload));
  if (res.ok || ![400, 403, 404].includes(res.status)) return res;
  log(`tópico ${thread} indisponível (Discord ${res.status}); postando no canal`);
  return discordFetch(base, jsonInit("POST", payload));
}

/** Posta uma mensagem no feed (nova a cada ação). */
export async function postVaultEvent(event: VaultEvent): Promise<DiscordResult> {
  const base = webhookUrl();
  if (!base) return { configured: false, ok: false };
  try {
    const res = await postToFeed(base, eventPayload(event));
    if (!res.ok) throw new Error(`Discord respondeu ${res.status} ao postar no feed`);
    return { configured: true, ok: true };
  } catch (e) {
    log("falha ao postar no feed", e);
    return { configured: true, ok: false, error: e instanceof Error ? e.message : "erro" };
  }
}

/** Posta o evento (se houver) e atualiza a vitrine, DEPOIS da resposta ao usuário e sem nunca lançar erro. */
export function notifyVault(event?: VaultEvent): void {
  if (!discordConfigured()) return;
  const job = async () => {
    try {
      if (event) await postVaultEvent(event);
      await syncVaultShowcase();
    } catch (e) {
      log("falha inesperada", e);
    }
  };
  try {
    after(job);
  } catch {
    void job(); // fora de um contexto de requisição (scripts/testes)
  }
}

/** Alerta empréstimos antigos (no máximo 1 aviso por item a cada 7 dias). */
export async function alertOverdueLoans(now: Date = new Date()): Promise<{ alerted: number; ok: boolean }> {
  const base = webhookUrl();
  if (!base) return { alerted: 0, ok: false };
  const days = Math.max(1, Number(process.env.LOAN_ALERT_DAYS) || 14);
  const limit = new Date(now.getTime() - days * 86_400_000);
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  try {
    const overdue = await db.vaultItem.findMany({
      where: { status: "LOANED", loanedAt: { lt: limit }, OR: [{ loanAlertedAt: null }, { loanAlertedAt: { lt: weekAgo } }] },
      select: { id: true, name: true, nameIsAuto: true, description: true, category: true, level: true, classGroup: true, subclass: true, loanedAt: true, currentCharacter: { select: { name: true } } },
      orderBy: { loanedAt: "asc" },
    });
    const rows = overdue.filter((i) => i.loanedAt && i.currentCharacter);
    if (rows.length === 0) return { alerted: 0, ok: true };
    const lines = rows.map((i) => overdueLine(i, i.currentCharacter!.name, Math.floor((now.getTime() - i.loanedAt!.getTime()) / 86_400_000)));
    for (const text of chunkLines(lines)) {
      const res = await postToFeed(base, { content: text, allowed_mentions: { parse: [] } });
      if (!res.ok) throw new Error(`Discord respondeu ${res.status} ao enviar alertas`);
    }
    await db.vaultItem.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { loanAlertedAt: now } });
    return { alerted: rows.length, ok: true };
  } catch (e) {
    log("falha ao enviar alertas de atraso", e);
    return { alerted: 0, ok: false };
  }
}
