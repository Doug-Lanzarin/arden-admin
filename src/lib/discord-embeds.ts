/**
 * Montagem PURA (sem rede/banco) das mensagens do Discord. Privacidade: só entram dados do item e o nome do
 * personagem; nunca telefone, observações ou dados do membro.
 */
import { CLASS_LABEL, SUBCLASS_LABEL, type ClassGroupValue, type SubclassValue } from "./constants";

export const SITE_URL = "https://cla-arden-admin.vercel.app";
export const LIMITS = { embeds: 10, description: 4096, total: 6000, content: 2000, footer: 2048 } as const;

export type ShowcaseItem = {
  name: string;
  nameIsAuto: boolean;
  description?: string | null; // nome real do item no jogo (ex.: "Florete cavaleiro de elite de Aço-liga (Excelente)")
  category: string | null;
  level: number | null;
  classGroup: ClassGroupValue | null;
  subclass: SubclassValue | null;
  status: "AVAILABLE" | "LOANED";
  loanedAt: Date | null;
  characterName: string | null;
};

export type Embed = { title: string; description: string; color: number; footer?: { text: string } };

const GROUPS: { key: ClassGroupValue | null; emoji: string; title: string; color: number }[] = [
  { key: "GUERREIRO", emoji: "⚔️", title: "Guerreiro", color: 0xe74c3c },
  { key: "ARQUEIRO", emoji: "🏹", title: "Arqueiro", color: 0x2ecc71 },
  { key: "FEITICEIRO", emoji: "🔮", title: "Feiticeiro", color: 0x9b59b6 },
  { key: null, emoji: "📦", title: "Outros", color: 0x95a5a6 },
];

const TZ = "America/Sao_Paulo";
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, ...o }).format(d);
export const dayMonth = (d: Date) => fmt(d, { day: "2-digit", month: "2-digit" });
export const dayMonthTime = (d: Date) => `${dayMonth(d)} ${fmt(d, { hour: "2-digit", minute: "2-digit", hour12: false })}`;

/** Nome curto: itens com nome gerado já repetem classe e level, então usa só o tipo; nome próprio é mantido. */
export function itemLabel(i: Pick<ShowcaseItem, "name" | "nameIsAuto" | "category" | "description">): string {
  const d = realName(i);
  if (d) return d;
  return i.nameIsAuto || !i.name ? (i.category ?? "Item") : i.name;
}

/** Nome real do item (campo Descrição): primeira linha, sem excesso, ou null. */
function realName(i: Pick<ShowcaseItem, "description">): string | null {
  const d = (i.description ?? "").split("\n")[0].replace(/[*_`~|>\\]/g, "").replace(/\s+/g, " ").trim();
  if (!d) return null;
  return d.length > 70 ? d.slice(0, 69).trimEnd() + "…" : d;
}

export function describeClass(i: Pick<ShowcaseItem, "classGroup" | "subclass">): string {
  if (!i.classGroup) return "sem classe";
  return i.subclass ? `${CLASS_LABEL[i.classGroup]}/${SUBCLASS_LABEL[i.subclass]}` : CLASS_LABEL[i.classGroup];
}

function line(i: ShowcaseItem): string {
  const named = realName(i);
  // Com o nome real: "Nome — Arma · Lv 60 (Bárbaro)"; sem ele: "Arma — Lv 60 (Bárbaro)".
  const lv = named ? ` — ${[i.category, i.level ? `Lv ${i.level}` : null].filter(Boolean).join(" · ")}` : i.level ? ` — Lv ${i.level}` : "";
  const sub = i.subclass ? ` (${SUBCLASS_LABEL[i.subclass]})` : "";
  if (i.status === "LOANED") {
    const who = i.characterName ? ` · com ${i.characterName}` : "";
    const since = i.loanedAt ? ` desde ${dayMonth(i.loanedAt)}` : "";
    return `🔴 ${itemLabel(i)}${lv}${sub}${who}${since}`;
  }
  return `✅ ${itemLabel(i)}${lv}${sub}`;
}

/** Disponíveis primeiro, depois emprestados; dentro de cada bloco, level decrescente. */
export function sortItems(items: ShowcaseItem[]): ShowcaseItem[] {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === "AVAILABLE" ? -1 : 1;
    return (b.level ?? 0) - (a.level ?? 0) || itemLabel(a).localeCompare(itemLabel(b), "pt-BR");
  });
}

/** Corta nas quebras de linha para caber em `max` caracteres, reservando espaço para o resumo "+N itens". */
export function fitLines(lines: string[], max: number): string {
  const full = lines.join("\n");
  if (full.length <= max) return full;
  const note = (n: number) => `\n… +${n} ${n === 1 ? "item" : "itens"}, veja no site`;
  const kept: string[] = [];
  let used = 0;
  for (let k = 0; k < lines.length; k++) {
    const add = lines[k].length + (kept.length ? 1 : 0);
    if (used + add + note(lines.length - k).length > max) break;
    kept.push(lines[k]);
    used += add;
  }
  return kept.join("\n") + note(lines.length - kept.length);
}

/** Divide o orçamento total entre os embeds: os curtos ficam inteiros e o que sobra vai para os longos. */
export function allocate(needs: number[], budget: number, cap: number): number[] {
  const order = needs.map((n, i) => [n, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(needs.length).fill(0);
  let left = budget;
  order.forEach(([need, idx], k) => {
    const share = Math.floor(left / (order.length - k));
    out[idx] = Math.max(0, Math.min(need, share, cap));
    left -= out[idx];
  });
  return out;
}

/** Um embed por classe (só as que têm itens). */
export function buildShowcaseEmbeds(items: ShowcaseItem[], now: Date = new Date()): Embed[] {
  const footerText = `Atualizado em ${dayMonthTime(now)} (Brasília)`;
  const groups = GROUPS.map((g) => {
    const mine = sortItems(items.filter((i) => (i.classGroup ?? null) === g.key));
    return { g, lines: mine.map(line), available: mine.filter((i) => i.status === "AVAILABLE").length, loaned: mine.filter((i) => i.status === "LOANED").length };
  }).filter((x) => x.lines.length > 0);

  if (groups.length === 0) {
    return [{ title: "🎒 Baú do Clã", description: "O baú está vazio no momento.", color: 0x3fbf7f, footer: { text: footerText } }];
  }

  const titles = groups.map(({ g, available, loaned }) => `${g.emoji} ${g.title} — ${available} ${available === 1 ? "disponível" : "disponíveis"} · ${loaned} emprestado${loaned === 1 ? "" : "s"}`);
  // A soma de título + descrição + rodapé de todos os embeds não pode passar de 6000.
  const overhead = titles.reduce((n, t) => n + t.length, 0) + footerText.length;
  const alloc = allocate(groups.map((x) => x.lines.join("\n").length), LIMITS.total - overhead - 50, LIMITS.description);

  return groups.slice(0, LIMITS.embeds).map((x, k) => ({
    title: titles[k],
    description: fitLines(x.lines, alloc[k]),
    color: x.g.color,
    ...(k === groups.length - 1 ? { footer: { text: footerText } } : {}),
  }));
}

/** Texto acima dos embeds: como pedir (link entre <> para não gerar prévia). */
export function showcaseContent(): string {
  return `🎒 **Baú do Clã** — itens e quem está com cada um.\nComo pedir: escolha o item em <${SITE_URL}/itens>, clique em **Pedir emprestado** e informe o nome exato do personagem; a liderança aprova.`;
}

export function embedsTotalLength(embeds: Embed[]): number {
  return embeds.reduce((n, e) => n + e.title.length + e.description.length + (e.footer?.text.length ?? 0), 0);
}

/* ---------------- Feed de movimentações ---------------- */
export type VaultEvent =
  | { type: "created"; item: Pick<ShowcaseItem, "name" | "nameIsAuto" | "description" | "category" | "level" | "classGroup" | "subclass"> }
  | { type: "loaned"; item: Pick<ShowcaseItem, "name" | "nameIsAuto" | "description" | "category" | "level" | "classGroup" | "subclass">; characterName: string }
  | { type: "returned"; item: Pick<ShowcaseItem, "name" | "nameIsAuto" | "description" | "category" | "level" | "classGroup" | "subclass"> }
  | { type: "removed"; item: Pick<ShowcaseItem, "name" | "nameIsAuto" | "description" | "category" | "level" | "classGroup" | "subclass"> };

/** Texto da mensagem do feed. */
export function formatEvent(e: VaultEvent): string {
  const name = itemLabel(e.item);
  const ctx = `${describeClass(e.item)}${e.item.level ? `, Lv ${e.item.level}` : ""}`;
  switch (e.type) {
    case "created": return `🆕 Novo no baú: **${name}** (${ctx})`;
    case "loaned": return `📤 Emprestado: **${name}** (${ctx}) → **${e.characterName}**`;
    case "returned": return `📥 Devolvido: **${name}** (${ctx}), disponível de novo`;
    case "removed": return `🗑️ Removido do baú: **${name}** (${ctx})`;
  }
}

/** Cargo de menção por classe (opcional): só quando o item fica disponível. Aceita apenas IDs numéricos. */
export function roleFor(classGroup: ClassGroupValue | null, env: Record<string, string | undefined> = process.env): string | null {
  if (!classGroup) return null;
  const id = env[`DISCORD_ROLE_${classGroup}`]?.trim();
  return id && /^\d{5,25}$/.test(id) ? id : null;
}

export function eventPayload(e: VaultEvent, env: Record<string, string | undefined> = process.env) {
  const role = e.type === "created" || e.type === "returned" ? roleFor(e.item.classGroup, env) : null;
  const text = formatEvent(e);
  return {
    content: (role ? `<@&${role}> ` : "") + text,
    // Nunca @everyone/@here nem usuários: só o cargo configurado, quando houver.
    allowed_mentions: role ? { roles: [role] } : { parse: [] as string[] },
  };
}

/** Linhas de alerta de atraso, em lotes que cabem em uma mensagem. */
export function chunkLines(lines: string[], max = LIMITS.content): string[] {
  const out: string[] = [];
  let cur = "";
  for (const l of lines) {
    const piece = l.length > max ? l.slice(0, max - 1) + "…" : l;
    if (cur && cur.length + 1 + piece.length > max) { out.push(cur); cur = piece; } else cur = cur ? `${cur}\n${piece}` : piece;
  }
  if (cur) out.push(cur);
  return out;
}

export function overdueLine(i: Pick<ShowcaseItem, "name" | "nameIsAuto" | "description" | "category" | "level" | "classGroup" | "subclass">, characterName: string, days: number): string {
  return `⏰ **${itemLabel(i)}** (${describeClass(i)}${i.level ? `, Lv ${i.level}` : ""}) está com **${characterName}** há ${days} dia${days === 1 ? "" : "s"}`;
}
