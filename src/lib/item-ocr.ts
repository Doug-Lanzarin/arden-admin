"use client";
import { parseItemText, type ItemGuess } from "./item-text";

/** Lê o quadro do item no navegador (OCR em português) e devolve nível, classe/subclasse e tipo. */
export async function readItemFromImage(file: File): Promise<ItemGuess> {
  const bmp = await createImageBitmap(file);
  // Fonte pequena do jogo: amplia o quadro (~3x) antes de ler; prints de tela inteira ficam como estão.
  const scale = bmp.width <= 700 ? 3 : 1;
  const canvas = document.createElement("canvas");
  canvas.width = bmp.width * scale;
  canvas.height = bmp.height * scale;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();

  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("por");
  try {
    const { data } = await worker.recognize(canvas);
    return parseItemText(data.text);
  } finally {
    await worker.terminate();
  }
}
