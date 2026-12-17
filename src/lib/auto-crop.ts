"use client";
import { detectPanels } from "./tooltip-crop";

/** Prints menores que isso já são considerados recortados. */
export const CROP_MIN_SIDE = 700;

export type AutoCrop = { file: File; status: "as-is" | "cropped" | "manual" };

/**
 * Recorte 100% automático: print pequeno → mantém; print grande com quadro detectado → recorta em PNG;
 * print grande sem quadro detectado → mantém e marca "manual" (o usuário ajusta depois).
 */
export async function autoCrop(file: File): Promise<AutoCrop> {
  if (file.type === "image/gif") return { file, status: "as-is" };
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    return { file, status: "as-is" };
  }
  try {
    if (bmp.width <= CROP_MIN_SIDE && bmp.height <= CROP_MIN_SIDE) return { file, status: "as-is" };
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    const [r] = detectPanels(ctx.getImageData(0, 0, bmp.width, bmp.height), 1);
    if (!r) return { file, status: "manual" };
    const out = document.createElement("canvas");
    out.width = r.w;
    out.height = r.h;
    out.getContext("2d")!.drawImage(bmp, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    const blob = await new Promise<Blob | null>((res) => out.toBlob(res, "image/png"));
    if (!blob) return { file, status: "manual" };
    return { file: new File([blob], file.name.replace(/\.[^.]+$/, "") + "-recorte.png", { type: "image/png" }), status: "cropped" };
  } finally {
    bmp.close();
  }
}
