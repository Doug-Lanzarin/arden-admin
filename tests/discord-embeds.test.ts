import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allocate, buildShowcaseEmbeds, chunkLines, embedsTotalLength, eventPayload, fitLines, formatEvent, LIMITS, roleFor, showcaseContent, sortItems, type ShowcaseItem } from "../src/lib/discord-embeds";

const mk = (o: Partial<ShowcaseItem> = {}): ShowcaseItem => ({
  name: "x", nameIsAuto: true, category: "Arma", level: 50, classGroup: "GUERREIRO", subclass: null,
  status: "AVAILABLE", loanedAt: null, characterName: null, ...o,
});
const NOW = new Date("2026-12-08T15:30:00Z"); // 12:30 em Brasília

describe("vitrine do Discord", () => {
  it("agrupa por classe com cores e ignora classes sem itens", () => {
    const e = buildShowcaseEmbeds([mk(), mk({ classGroup: "FEITICEIRO" }), mk({ classGroup: null })], NOW);
    assert.equal(e.length, 3);
    assert.match(e[0].title, /⚔️ Guerreiro/);
    assert.equal(e[0].color, 0xe74c3c);
    assert.match(e[1].title, /🔮 Feiticeiro/);
    assert.equal(e[1].color, 0x9b59b6);
    assert.match(e[2].title, /Outros/);
    assert.equal(buildShowcaseEmbeds([mk({ classGroup: "ARQUEIRO" })], NOW)[0].color, 0x2ecc71);
  });
  it("disponíveis primeiro, depois emprestados, level decrescente", () => {
    const sorted = sortItems([
      mk({ level: 60, status: "LOANED", characterName: "A" }),
      mk({ level: 10 }),
      mk({ level: 40 }),
      mk({ level: 30, status: "LOANED", characterName: "B" }),
    ]);
    assert.deepEqual(sorted.map((i) => `${i.status[0]}${i.level}`), ["A40", "A10", "L60", "L30"]);
  });
  it("usa o nome real do item (descrição) quando existe", () => {
    const [e] = buildShowcaseEmbeds([mk({ subclass: "BARBARO", level: 54, description: "Two handed golem claw spear de Aço Tratado (Excelente)\noutra linha" })], NOW);
    assert.equal(e.description.split("\n")[0], "✅ Two handed golem claw spear de Aço Tratado (Excelente) — Arma · Lv 54 (Bárbaro)");
  });
  it("formata as linhas de disponível e emprestado, só com o nome do personagem", () => {
    const [e] = buildShowcaseEmbeds([
      mk({ subclass: "CAVALEIRO", level: 55 }),
      mk({ level: 47, status: "LOANED", characterName: "Heroi", loanedAt: new Date("2026-12-02T12:00:00Z") }),
    ], NOW);
    const lines = e.description.split("\n");
    assert.equal(lines[0], "✅ Arma — Lv 55 (Cavaleiro)");
    assert.equal(lines[1], "🔴 Arma — Lv 47 · com Heroi desde 02/12");
    assert.match(e.title, /1 disponível · 1 emprestado/);
  });
  it("rodapé com horário de Brasília só no último embed; baú vazio tem aviso", () => {
    const e = buildShowcaseEmbeds([mk(), mk({ classGroup: "ARQUEIRO" })], NOW);
    assert.equal(e[0].footer, undefined);
    assert.equal(e[1].footer?.text, "Atualizado em 08/12 12:30 (Brasília)");
    const empty = buildShowcaseEmbeds([], NOW);
    assert.equal(empty.length, 1);
    assert.match(empty[0].description, /vazio/);
  });
  it("respeita os limites do Discord com muitos itens (descrição, total e nº de embeds)", () => {
    const many = (g: ShowcaseItem["classGroup"], n: number) => Array.from({ length: n }, (_, i) => mk({ classGroup: g, level: 1 + (i % 60), nameIsAuto: false, name: `Item muito longo de teste número ${i}` }));
    const items = [...many("GUERREIRO", 200), ...many("ARQUEIRO", 150), ...many("FEITICEIRO", 20), ...many(null, 5)];
    const e = buildShowcaseEmbeds(items, NOW);
    assert.ok(e.length <= LIMITS.embeds);
    for (const x of e) assert.ok(x.description.length <= LIMITS.description);
    assert.ok(embedsTotalLength(e) <= LIMITS.total, `total ${embedsTotalLength(e)}`);
    assert.match(e[0].description, /\+\d+ itens, veja no site$/);
    // embeds curtos continuam inteiros
    assert.doesNotMatch(e[3].description, /veja no site/);
    assert.ok(showcaseContent().length <= LIMITS.content);
    assert.match(showcaseContent(), /nome exato do personagem/);
  });
  it("fitLines e allocate", () => {
    assert.equal(fitLines(["a", "b"], 10), "a\nb");
    const cut = fitLines(Array.from({ length: 50 }, () => "linha de teste"), 120);
    assert.ok(cut.length <= 120);
    assert.match(cut, /veja no site$/);
    assert.deepEqual(allocate([10, 100, 1000], 500, 4096), [10, 100, 390]);
    assert.deepEqual(allocate([5000, 5000], 6000, 4096), [3000, 3000]);
  });
});

describe("feed e menções", () => {
  const item = { name: "n", nameIsAuto: true, category: "Arma", level: 53, classGroup: "ARQUEIRO" as const, subclass: "ATIRADOR" as const };
  it("mensagens de cada ação", () => {
    assert.equal(formatEvent({ type: "created", item }), "🆕 Novo no baú: **Arma** (Arqueiro/Atirador, Lv 53)");
    assert.equal(formatEvent({ type: "loaned", item, characterName: "Zed" }), "📤 Emprestado: **Arma** (Arqueiro/Atirador, Lv 53) → **Zed**");
    assert.match(formatEvent({ type: "returned", item }), /^📥 Devolvido: .*disponível de novo$/);
    assert.match(formatEvent({ type: "removed", item }), /^🗑️ Removido do baú/);
  });
  it("menciona cargo só ao ficar disponível e só com ID numérico válido", () => {
    const env = { DISCORD_ROLE_ARQUEIRO: "123456789012345678", DISCORD_ROLE_GUERREIRO: "@everyone" };
    assert.equal(roleFor("ARQUEIRO", env), "123456789012345678");
    assert.equal(roleFor("GUERREIRO", env), null);
    assert.equal(roleFor("FEITICEIRO", env), null);
    const created = eventPayload({ type: "created", item }, env);
    assert.match(created.content, /^<@&123456789012345678> 🆕/);
    assert.deepEqual(created.allowed_mentions, { roles: ["123456789012345678"] });
    const loaned = eventPayload({ type: "loaned", item, characterName: "Zed" }, env);
    assert.doesNotMatch(loaned.content, /<@&/);
    assert.deepEqual(loaned.allowed_mentions, { parse: [] });
    assert.deepEqual(eventPayload({ type: "created", item }, {}).allowed_mentions, { parse: [] });
  });
  it("chunkLines respeita o limite da mensagem", () => {
    const parts = chunkLines(Array.from({ length: 100 }, (_, i) => `linha ${i} ${"x".repeat(40)}`));
    assert.ok(parts.length > 1);
    for (const p of parts) assert.ok(p.length <= LIMITS.content);
  });
});
