"use client";
import { useEffect, useRef, useState } from "react";
import { Crop, Maximize2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { detectPanels, type Rect } from "@/lib/tooltip-crop";

/** Prints menores que isso já são considerados recortados (não abre o ajuste). */
export const CROP_MIN_SIDE = 700;

const MIN = 24;

async function loadBitmap(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file);
}

/** Lê as dimensões sem decodificar tudo duas vezes; devolve null se o navegador não conseguir ler. */
export async function needsCrop(file: File): Promise<boolean> {
  if (file.type === "image/gif") return false;
  try {
    const bmp = await loadBitmap(file);
    const big = bmp.width > CROP_MIN_SIDE || bmp.height > CROP_MIN_SIDE;
    bmp.close();
    return big;
  } catch {
    return false;
  }
}

/**
 * Ajuste de recorte para prints de tela inteira: sugere automaticamente o quadro do item (fundo azul-marinho)
 * e permite arrastar para desenhar outro recorte. Devolve um PNG só com a área escolhida.
 */
export function ImageCropModal({ file, onCancel, onConfirm }: { file: File | null; onCancel: () => void; onConfirm: (cropped: File) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [suggestions, setSuggestions] = useState<Rect[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const bitmap = useRef<ImageBitmap | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setRect(null);
    setSuggestions([]);
    setSize(null);
    setError(null);
    bitmap.current = null;
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    let alive = true;
    loadBitmap(file)
      .then((bmp) => {
        if (!alive) return bmp.close();
        bitmap.current = bmp;
        setSize({ w: bmp.width, h: bmp.height });
        // Detecção automática do quadro do item.
        const c = document.createElement("canvas");
        c.width = bmp.width;
        c.height = bmp.height;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        const found = detectPanels(ctx.getImageData(0, 0, bmp.width, bmp.height));
        setSuggestions(found);
        setRect(found[0] ?? { x: 0, y: 0, w: bmp.width, h: bmp.height });
      })
      .catch(() => alive && setError("Não foi possível abrir esta imagem."));
    return () => {
      alive = false;
      URL.revokeObjectURL(u);
      bitmap.current?.close();
    };
  }, [file]);

  /** Posição do ponteiro em pixels da imagem original. */
  function point(e: React.PointerEvent): { x: number; y: number } | null {
    const el = imgRef.current;
    if (!el || !size) return null;
    const b = el.getBoundingClientRect();
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), max);
    return { x: clamp(((e.clientX - b.left) / b.width) * size.w, size.w), y: clamp(((e.clientY - b.top) / b.height) * size.h, size.h) };
  }

  function down(e: React.PointerEvent) {
    const p = point(e);
    if (!p) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = p;
  }
  function move(e: React.PointerEvent) {
    const a = drag.current;
    const p = point(e);
    if (!a || !p) return;
    setRect({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.abs(p.x - a.x), h: Math.abs(p.y - a.y) });
  }
  function up() {
    drag.current = null;
    setRect((r) => (r && (r.w < MIN || r.h < MIN) && size ? { x: 0, y: 0, w: size.w, h: size.h } : r));
  }

  async function confirm() {
    if (!file || !rect || !bitmap.current || !size) return;
    const r = { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.max(1, Math.round(rect.w)), h: Math.max(1, Math.round(rect.h)) };
    if (r.x === 0 && r.y === 0 && r.w >= size.w && r.h >= size.h) return onConfirm(file); // imagem inteira: mantém o arquivo original
    setBusy(true);
    try {
      const c = document.createElement("canvas");
      c.width = r.w;
      c.height = r.h;
      c.getContext("2d")!.drawImage(bitmap.current, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
      if (!blob) throw new Error();
      onConfirm(new File([blob], file.name.replace(/\.[^.]+$/, "") + "-recorte.png", { type: "image/png" }));
    } catch {
      setError("Não foi possível recortar a imagem.");
    } finally {
      setBusy(false);
    }
  }

  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const whole: Rect | null = size ? { x: 0, y: 0, w: size.w, h: size.h } : null;

  return (
    <Modal open={!!file} onClose={onCancel} wide title="Recortar imagem" description="Arraste sobre a imagem para escolher só o quadro do item. Uma sugestão automática já vem marcada.">
      <div className="space-y-3">
        <div className="flex justify-center rounded-md border border-line bg-black/50 p-2">
          {url && (
            <div className="relative inline-block max-w-full touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={imgRef} src={url} alt="Print para recortar" draggable={false} className="block max-h-[55vh] max-w-full cursor-crosshair" />
              {rect && size && (
                <div
                  className="pointer-events-none absolute border-2 border-accent-strong shadow-[0_0_0_9999px_rgba(0,0,0,0.65)]"
                  style={{ left: pct(rect.x, size.w), top: pct(rect.y, size.h), width: pct(rect.w, size.w), height: pct(rect.h, size.h) }}
                />
              )}
            </div>
          )}
        </div>
        {error && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {suggestions.map((s, i) => (
            <Button key={i} type="button" size="sm" onClick={() => setRect(s)}><Wand2 className="h-3.5 w-3.5" /> Sugestão {i + 1}</Button>
          ))}
          <Button type="button" size="sm" variant="ghost" disabled={!whole} onClick={() => whole && setRect(whole)}><Maximize2 className="h-3.5 w-3.5" /> Imagem inteira</Button>
          {rect && <span className="ml-auto text-xs text-muted">{Math.round(rect.w)} × {Math.round(rect.h)} px</span>}
        </div>
        {size && suggestions.length === 0 && <p className="text-xs text-muted">Não encontrei o quadro automaticamente: arraste sobre a imagem para marcar a área.</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button type="button" variant="primary" onClick={confirm} loading={busy} disabled={!rect}><Crop className="h-4 w-4" /> Usar recorte</Button>
        </div>
      </div>
    </Modal>
  );
}
