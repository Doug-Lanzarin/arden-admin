"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Crop, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ImageCropModal } from "@/components/vault/image-crop-modal";
import { autoCrop } from "@/lib/auto-crop";
import { createItemReader } from "@/lib/item-ocr";
import { request } from "@/lib/client";
import { ALLOWED_IMAGE_TYPES, CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, ITEM_CATEGORIES, LEVELS, MAX_IMAGE_BYTES, SUBCLASS_LABEL, type ClassGroupValue } from "@/lib/constants";
import { cn } from "@/lib/utils";

const MAX_BATCH = 20;

type Row = {
  id: number;
  original: File;
  file: File;
  preview: string;
  state: "processing" | "ready" | "saving" | "saved" | "failed";
  note: string | null; // aviso (ex.: recorte manual) ou erro
  manual: boolean; // não achou o quadro: precisa ajustar o recorte
  classGroup: ClassGroupValue | "";
  subclass: string;
  category: string;
  level: string;
  description: string;
};

let nextId = 1;

/** Importação em lote: vários prints → recorte automático + leitura automática → conferir → cadastrar todos. */
export function BulkImportModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState(false);
  const [adjusting, setAdjusting] = useState<Row | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const reader = useRef<ReturnType<typeof createItemReader> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      void reader.current?.close();
      reader.current = null;
    };
  }, []);

  useEffect(() => {
    if (open) return;
    // ao fechar: limpa a lista e libera o motor de leitura
    setRows((rs) => { rs.forEach((r) => URL.revokeObjectURL(r.preview)); return []; });
    setShowErrors(false);
    void reader.current?.close();
    reader.current = null;
  }, [open]);

  const patch = (id: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));

  /** Recorte automático + leitura (OCR) de um arquivo, em fila (um de cada vez). */
  function process(row: Row) {
    queue.current = queue.current.then(async () => {
      if (!alive.current) return;
      try {
        const cropped = await autoCrop(row.original);
        reader.current ??= createItemReader();
        // Sem quadro achado, ler o print inteiro só gera lixo: espera o recorte manual.
        const g = cropped.status === "manual" ? {} : await reader.current.read(cropped.file);
        if (!alive.current) return;
        URL.revokeObjectURL(row.preview);
        patch(row.id, {
          file: cropped.file,
          preview: URL.createObjectURL(cropped.file),
          state: "ready",
          manual: cropped.status === "manual" || (cropped.status === "cropped" && !g.level && !g.classGroup),
          note: cropped.status === "manual" ? "Não achei o quadro do item: ajuste o recorte." : !g.level && !g.classGroup ? "Não consegui ler os dados: confira o recorte (Ajustar recorte) ou preencha à mão." : null,
          classGroup: g.classGroup ?? "",
          subclass: g.subclass ?? "",
          category: g.category ?? "",
          level: g.level ? String(g.level) : "",
          description: g.name ?? "",
        });
      } catch {
        if (alive.current) patch(row.id, { state: "ready", note: "Não consegui processar esta imagem: ajuste o recorte e preencha à mão.", manual: true });
      }
    });
  }

  function add(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_BATCH - rows.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (files.length > list.length) toast.error(`No máximo ${MAX_BATCH} imagens por vez.`);
    const fresh: Row[] = [];
    for (const f of list) {
      if (!ALLOWED_IMAGE_TYPES.includes(f.type)) { toast.error(`${f.name}: formato não suportado.`); continue; }
      fresh.push({ id: nextId++, original: f, file: f, preview: URL.createObjectURL(f), state: "processing", note: null, manual: false, classGroup: "", subclass: "", category: "", level: "", description: "" });
    }
    setRows((rs) => [...rs, ...fresh]);
    fresh.forEach(process);
  }

  const rowError = (r: Row) => !r.classGroup || !r.level || r.file.size > MAX_IMAGE_BYTES;
  const todo = rows.filter((r) => r.state !== "saved");
  const busy = rows.some((r) => r.state === "processing");

  async function saveAll() {
    setShowErrors(true);
    if (todo.some(rowError)) return toast.error("Preencha classe e level (e recorte as imagens grandes) nos itens destacados.");
    setSaving(true);
    let ok = 0;
    for (const r of todo) {
      patch(r.id, { state: "saving", note: null });
      try {
        const saved = await request<{ item: { id: string } }>("/api/vault/items", {
          method: "POST",
          json: { name: "", category: r.category, description: r.description, level: Number(r.level), classGroup: r.classGroup, subclass: r.subclass },
        });
        try {
          const fd = new FormData();
          fd.set("file", r.file);
          await request(`/api/vault/items/${saved.item.id}/image`, { method: "POST", body: fd });
          patch(r.id, { state: "saved", note: null });
        } catch (e) {
          patch(r.id, { state: "saved", note: `Item salvo, mas a imagem falhou: ${e instanceof Error ? e.message : "erro"}` });
        }
        ok++;
      } catch (e) {
        patch(r.id, { state: "failed", note: e instanceof Error ? e.message : "Erro ao salvar" });
      }
    }
    setSaving(false);
    if (ok) { toast.success(`${ok} ${ok === 1 ? "item cadastrado" : "itens cadastrados"}`); onSaved(); }
  }

  const failed = rows.filter((r) => r.state === "failed").length;
  const allSaved = rows.length > 0 && todo.length === 0;

  return (
    <>
      <Modal open={open} onClose={saving ? () => {} : onClose} wide title="Importar vários itens" description="Envie vários prints de uma vez. Cada um é recortado e lido automaticamente; confira e cadastre todos juntos.">
        <div className="space-y-3">
          <input ref={input} type="file" multiple accept={ALLOWED_IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => input.current?.click()} disabled={saving || rows.length >= MAX_BATCH}><ImagePlus className="h-3.5 w-3.5" /> Adicionar imagens</Button>
            <span className="text-xs text-muted">Até {MAX_BATCH} por vez · JPG, PNG, WEBP ou GIF · 5 MB cada</span>
          </div>

          {rows.length === 0 ? (
            <button type="button" onClick={() => input.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-line-strong py-10 text-sm text-muted hover:border-accent/60 hover:text-accent-strong">
              <ImagePlus className="h-8 w-8" /> Escolher os prints dos itens
            </button>
          ) : (
            <ul className="space-y-3">
              {rows.map((r) => {
                const bad = showErrors && r.state !== "saved" && rowError(r);
                const locked = r.state === "saving" || r.state === "saved" || r.state === "processing" || saving;
                return (
                  <li key={r.id} className={cn("flex gap-3 rounded-lg border bg-surface-2/40 p-3", bad ? "border-danger/60" : "border-line")}>
                    <div className="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={r.preview} alt="" className="h-full w-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      {r.state === "processing" ? (
                        <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Recortando e lendo a imagem…</p>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            <Select aria-label="Classe" disabled={locked} value={r.classGroup} onChange={(e) => patch(r.id, { classGroup: e.target.value as ClassGroupValue | "", subclass: "" })}>
                              <option value="">Classe…</option>
                              {CLASS_GROUPS.map((g) => <option key={g} value={g}>{CLASS_LABEL[g]}</option>)}
                            </Select>
                            <Select aria-label="Subclasse" disabled={locked || !r.classGroup} value={r.subclass} onChange={(e) => patch(r.id, { subclass: e.target.value })}>
                              <option value="">Todas as subclasses</option>
                              {r.classGroup && CLASS_SUBCLASSES[r.classGroup].map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
                            </Select>
                            <Select aria-label="Tipo" disabled={locked} value={r.category} onChange={(e) => patch(r.id, { category: e.target.value })}>
                              <option value="">Tipo…</option>
                              {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </Select>
                            <Select aria-label="Level" disabled={locked} value={r.level} onChange={(e) => patch(r.id, { level: e.target.value })}>
                              <option value="">Level…</option>
                              {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
                            </Select>
                          </div>
                          <Input aria-label="Descrição" placeholder="Descrição (nome do item)" maxLength={1000} disabled={locked} value={r.description} onChange={(e) => patch(r.id, { description: e.target.value })} />
                        </>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {r.state === "saved" && <span className="flex items-center gap-1 text-ok"><CheckCircle2 className="h-3.5 w-3.5" /> Cadastrado</span>}
                        {r.state === "saving" && <span className="flex items-center gap-1 text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Salvando…</span>}
                        {r.note && <span className={cn("flex items-center gap-1", r.state === "failed" ? "text-danger" : "text-loan")}><AlertTriangle className="h-3.5 w-3.5" /> {r.note}</span>}
                        {bad && (!r.classGroup || !r.level) && <span className="text-danger">Falta classe e/ou level</span>}
                        {bad && r.file.size > MAX_IMAGE_BYTES && <span className="text-danger">Imagem acima de 5 MB: recorte</span>}
                        <span className="ml-auto flex gap-1">
                          {r.state !== "processing" && r.state !== "saved" && <Button type="button" size="sm" variant={r.manual ? "primary" : "ghost"} disabled={locked} onClick={() => setAdjusting(r)}><Crop className="h-3.5 w-3.5" /> Ajustar recorte</Button>}
                          {r.state !== "saved" && <Button type="button" size="icon" variant="ghost" aria-label="Remover" disabled={r.state === "saving" || saving} onClick={() => { URL.revokeObjectURL(r.preview); setRows((rs) => rs.filter((x) => x.id !== r.id)); }}><Trash2 className="h-3.5 w-3.5" /></Button>}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            {failed > 0 && <span className="mr-auto text-xs text-danger">{failed} com erro: corrija e tente de novo.</span>}
            <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>{allSaved ? "Fechar" : "Cancelar"}</Button>
            {!allSaved && <Button type="button" variant="primary" onClick={saveAll} loading={saving} disabled={rows.length === 0 || busy}>Cadastrar {todo.length || ""} {todo.length === 1 ? "item" : "itens"}</Button>}
          </div>
        </div>
      </Modal>
      <ImageCropModal
        file={adjusting?.original ?? null}
        onCancel={() => setAdjusting(null)}
        onConfirm={(f) => {
          const r = adjusting;
          setAdjusting(null);
          if (!r) return;
          URL.revokeObjectURL(r.preview);
          patch(r.id, { file: f, preview: URL.createObjectURL(f), manual: false, note: null, state: "processing" });
          // relê o texto do recorte ajustado: o que foi lido agora substitui o valor antigo (que veio do print inteiro/errado)
          queue.current = queue.current.then(async () => {
            try {
              reader.current ??= createItemReader();
              const g = await reader.current.read(f);
              if (!alive.current) return;
              setRows((rs) => rs.map((x) => x.id !== r.id ? x : { ...x, state: "ready", note: !g.level && !g.classGroup ? "Não consegui ler os dados deste recorte: confira à mão." : null, classGroup: g.classGroup ?? x.classGroup, subclass: g.classGroup ? g.subclass ?? "" : x.subclass, category: g.category ?? x.category, level: g.level ? String(g.level) : x.level, description: g.name ?? x.description }));
            } catch {
              if (alive.current) patch(r.id, { state: "ready" });
            }
          });
        }}
      />
    </>
  );
}
