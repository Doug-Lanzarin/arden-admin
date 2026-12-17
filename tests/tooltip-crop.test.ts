import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { detectPanels } from "../src/lib/tooltip-crop";

function scene(w: number, h: number, panel?: { x: number; y: number; w: number; h: number }) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i / w) | 0;
    let c = [120 + ((x + y) % 40), 130, 100]; // cenário claro/esverdeado
    if (panel && x >= panel.x && x < panel.x + panel.w && y >= panel.y && y < panel.y + panel.h) {
      c = [32, 40, 56]; // fundo do quadro
      if (y % 14 < 4 && x % 7 < 5 && x > panel.x + 8 && x < panel.x + panel.w - 8) c = [230, 230, 230]; // linhas de texto
    }
    data.set([c[0], c[1], c[2], 255], i * 4);
  }
  return { data, width: w, height: h };
}

describe("detecção do quadro do item", () => {
  it("acha o quadro num print grande, com margem de erro pequena", () => {
    const real = { x: 846, y: 355, w: 226, h: 350 };
    const [r] = detectPanels(scene(1920, 1080, real));
    assert.ok(r, "deveria detectar");
    assert.ok(Math.abs(r.x - real.x) <= 8 && Math.abs(r.y - real.y) <= 8, `origem ${r.x},${r.y}`);
    assert.ok(Math.abs(r.w - real.w) <= 14 && Math.abs(r.h - real.h) <= 14, `tamanho ${r.w}x${r.h}`);
  });
  it("não inventa recorte em cena sem quadro", () => {
    assert.deepEqual(detectPanels(scene(1920, 1080)), []);
  });
  it("ignora quando a imagem inteira já é o quadro (print já recortado)", () => {
    assert.deepEqual(detectPanels(scene(224, 312, { x: 0, y: 0, w: 224, h: 312 })), []);
  });
});
