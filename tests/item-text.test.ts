import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseItemText } from "../src/lib/item-text";

// Textos reais devolvidos pelo OCR nos prints do jogo.
const BOW = `RR Arco de projeção\nas / de Madeira Endurecida (Master)\nDano (+28):\nDº 74-93\nCategoria; Arcos Curtos\nVelocidade de Ataque: Média\nAlcance: 25\nDurabilidade: 168/168\nPeso: 7 Kgs\nNível do item 46\nRequisito Arqueiro Nível 46\nChance de crítico +18%\nVelocidade de Ataque +3%\nLendário`;
const STAFF = `Cajado de fogo Darlud |\nDano (+15): |\n57-68\nCategoria: Cajados\n' Velocidade de Ataque: Lenta '\nNível do item 40\n, Requisito Feiticeiro Nível 40\nMana +3%\nLendário |`;
const ARMOR = `Chapéu mágico de alta\nde Tecido Macio (Excelente)\nArmadura: 226 (+3)\nRuim\nBoa\nCategoria: Chapéus\nNível do item 54\nRequisito Conjurador Nível 54\nMágico`;

describe("leitura do texto do item", () => {
  it("arma de classe (arco → Arqueiro, level 46)", () => {
    assert.deepEqual(parseItemText(BOW), { level: 46, classGroup: "ARQUEIRO", category: "Arma" });
  });
  it("cajado → Feiticeiro, level 40, arma (ignora 'Velocidade de Ataque +1%')", () => {
    assert.deepEqual(parseItemText(STAFF), { level: 40, classGroup: "FEITICEIRO", category: "Arma" });
  });
  it("armadura com subclasse no requisito (Conjurador → Feiticeiro/Conjurador)", () => {
    assert.deepEqual(parseItemText(ARMOR), { level: 54, classGroup: "FEITICEIRO", subclass: "CONJURADOR", category: "Armadura" });
  });
  it("tolera erros de leitura em acentos e letras", () => {
    const g = parseItemText("Nlvel do item 5O\nRequisito Warlok Nivel 6O\nArmadura: 210 (+0)");
    assert.equal(g.subclass, "WARLOCK");
    assert.equal(g.category, "Armadura");
    const g2 = parseItemText("Nível do item 37\nRequisito Cacador Nível 37\nDano (+9):");
    assert.deepEqual(g2, { level: 37, classGroup: "ARQUEIRO", subclass: "CACADOR", category: "Arma" });
  });
  it("não inventa nada quando o texto não é de um item", () => {
    assert.deepEqual(parseItemText("Clã Arden\nCargo: x\nView Clan"), {});
    assert.equal(parseItemText("Nível do item 99\nRequisito Arqueiro Nível 99").level, undefined);
  });
});
