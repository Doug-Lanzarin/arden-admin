import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseItemText } from "../src/lib/item-text";

// Textos reais devolvidos pelo OCR nos prints do jogo.
const BOW = `RR Arco de projeção\nas / de Madeira Endurecida (Master)\nDano (+28):\nDº 74-93\nCategoria; Arcos Curtos\nVelocidade de Ataque: Média\nAlcance: 25\nDurabilidade: 168/168\nPeso: 7 Kgs\nNível do item 46\nRequisito Arqueiro Nível 46\nChance de crítico +18%\nVelocidade de Ataque +3%\nLendário`;
const STAFF = `Cajado de fogo Darlud |\nKR de Madeira Endurecida (Alta)\nDano (+15): |\n57-68\nCategoria: Cajados\n' Velocidade de Ataque: Lenta '\nNível do item 40\n, Requisito Feiticeiro Nível 40\nMana +3%\nLendário |`;
const ARMOR = `Chapéu mágico de alta\nde Tecido Macio (Excelente)\nArmadura: 226 (+3)\nRuim\nBoa\nCategoria: Chapéus\nNível do item 54\nRequisito Conjurador Nível 54\nMágico`;

describe("leitura do texto do item", () => {
  it("arma de classe (arco → Arqueiro, level 46)", () => {
    assert.deepEqual(parseItemText(BOW), { level: 46, classGroup: "ARQUEIRO", category: "Arma", name: "Arco de projeção de Madeira Endurecida (Master)" });
  });
  it("cajado → Feiticeiro, level 40, arma (ignora 'Velocidade de Ataque +1%')", () => {
    assert.deepEqual(parseItemText(STAFF), { level: 40, classGroup: "FEITICEIRO", category: "Arma", name: "Cajado de fogo Darlud de Madeira Endurecida (Alta)" });
  });
  it("armadura com subclasse no requisito (Conjurador → Feiticeiro/Conjurador)", () => {
    assert.deepEqual(parseItemText(ARMOR), { level: 54, classGroup: "FEITICEIRO", subclass: "CONJURADOR", category: "Armadura", name: "Chapéu mágico de alta de Tecido Macio (Excelente)" });
  });
  it("tolera erros de leitura em acentos e letras", () => {
    const g = parseItemText("Nlvel do item 5O\nRequisito Warlok Nivel 6O\nArmadura: 210 (+0)");
    assert.equal(g.subclass, "WARLOCK");
    assert.equal(g.category, "Armadura");
    const g2 = parseItemText("Nível do item 37\nRequisito Cacador Nível 37\nDano (+9):");
    assert.deepEqual({ ...g2, name: undefined }, { level: 37, classGroup: "ARQUEIRO", subclass: "CACADOR", category: "Arma", name: undefined });
  });
  it("nome do item: remove o lixo do ícone e junta as duas linhas do título", () => {
    assert.equal(parseItemText("Tr Golem claw long bow\ne de Fine hardened wood (Master)\nDano (+30):").name, "Golem claw long bow de Fine hardened wood (Master)");
    assert.equal(parseItemText("BT\nCajado de fogo Darlud |\nKR de Madeira Endurecida (Alta)\nDano (+15): |").name, "Cajado de fogo Darlud de Madeira Endurecida (Alta)");
    assert.equal(parseItemText("Cajado de fogo Darlud ]\n/ de Madeira Endurecida (Alta)\nDano (+15):").name, "Cajado de fogo Darlud de Madeira Endurecida (Alta)");
    assert.equal(parseItemText("Manopla caçador de elite\nDano (+1):").name, "Manopla caçador de elite");
  });
  it("não inventa nada quando o texto não é de um item", () => {
    assert.deepEqual(parseItemText("Clã Arden\nCargo: x\nView Clan"), {});
    assert.equal(parseItemText("Nível do item 99\nRequisito Arqueiro Nível 99").level, undefined);
  });
});
