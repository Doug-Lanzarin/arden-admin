"use client";
import { parseItemText, type ItemGuess } from "./item-text";

function toCanvas(bmp: ImageBitmap): HTMLCanvasElement {
  // Fonte pequena do jogo: amplia o quadro (~3x) antes de ler; prints de tela inteira ficam como estão.
  const scale = bmp.width <= 700 ? 3 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width * scale;
  canvas.height = bmp.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Leitor reutilizável (OCR em português, no navegador): cria o motor uma vez e lê várias imagens. */
export function createItemReader() {
  let worker: Promise<import("tesseract.js").Worker> | null = null;
  return {
    async read(file: File): Promise<ItemGuess> {
      const bmp = await createImageBitmap(file);
      const canvas = toCanvas(bmp);
      bmp.close();
      worker ??= import("tesseract.js").then((m) => m.createWorker("por"));
      const { data } = await (await worker).recognize(canvas);
      return parseItemText(data.text);
    },
    async close() {
      const w = worker;
      worker = null;
      if (w) await (await w).terminate().catch(() => {});
    },
  };
}

/** Lê uma única imagem (cria e encerra o motor). */
export async function readItemFromImage(file: File): Promise<ItemGuess> {
  const reader = createItemReader();
  try {
    return await reader.read(file);
  } finally {
    await reader.close();
  }
}
