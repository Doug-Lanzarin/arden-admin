"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Crop, ImagePlus, Link2Off, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ImageCropModal } from "@/components/vault/image-crop-modal";
import { autoCrop } from "@/lib/auto-crop";
import { readItemFromImage } from "@/lib/item-ocr";
import { describeGuess } from "@/lib/item-text";
import { ApiError, request, useApi, type ItemDTO, type MemberDTO } from "@/lib/client";
import { ALLOWED_IMAGE_TYPES, CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, ITEM_CATEGORIES, LEVELS, MAX_IMAGE_BYTES, SUBCLASS_LABEL, type ClassGroupValue } from "@/lib/constants";

/* ---------- Criar / editar item (com upload de imagem) ---------- */
export function ItemFormModal({ item, open, onClose, onSaved, imageStorage }: {
  item: ItemDTO | null;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  imageStorage: boolean;
}) {
  const [form, setForm] = useState({ name: "", category: "", description: "", level: "", classGroup: "" as ClassGroupValue | "", subclass: "" });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [orig, setOrig] = useState<File | null>(null); // print original, para reajustar o recorte
  const [reading, setReading] = useState(false);
  const [readInfo, setReadInfo] = useState<string | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setForm({ name: item && !item.nameIsAuto ? item.name : "", level: item?.level ? String(item.level) : "", category: item?.category ?? "", description: item?.description ?? "", classGroup: item?.classGroup ?? "", subclass: item?.subclass ?? "" });
    setFile(null);
    setRemoveImage(false);
    setErrors({});
    setReadInfo(null);
  }, [open, item]);

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function pick(f: File | undefined) {
    if (!f) return;
    if (!ALLOWED_IMAGE_TYPES.includes(f.type)) return setErrors({ image: "Formato não suportado. Use JPG, PNG, WEBP ou GIF." });
    setErrors({});
    // Prints de tela inteira: recorte automático; se não achar o quadro, abre o ajuste manual.
    const c = await autoCrop(f);
    setOrig(c.status === "as-is" ? null : f);
    if (c.status === "manual") return setCropping(f);
    acceptFile(c.file);
  }

  function acceptFile(f: File) {
    if (f.size > MAX_IMAGE_BYTES) return setErrors({ image: "Imagem muito grande (máximo 5 MB). Tente recortar só o quadro do item." });
    setErrors({});
    setFile(f);
    setRemoveImage(false);
    void autofill(f);
  }

  /** Lê nível, classe/subclasse e tipo do quadro do item e preenche só os campos que ainda estão vazios. */
  async function autofill(f: File) {
    setReading(true);
    setReadInfo(null);
    try {
      const g = await readItemFromImage(f);
      if (!g.level && !g.classGroup && !g.category && !g.name) return setReadInfo("Não consegui ler os dados nesta imagem. Preencha os campos manualmente.");
      setForm((cur) => ({
        ...cur,
        category: cur.category || g.category || "",
        level: cur.level || (g.level ? String(g.level) : ""),
        description: cur.description || g.name || "",
        // classe e subclasse andam juntas: só preenche se a classe ainda estiver vazia ou for a mesma
        ...(!cur.classGroup || cur.classGroup === g.classGroup
          ? { classGroup: (g.classGroup ?? cur.classGroup) as ClassGroupValue | "", subclass: cur.subclass || g.subclass || "" }
          : {}),
      }));
      setReadInfo(`Li na imagem: ${describeGuess(g, { class: (c) => CLASS_LABEL[c], sub: (x) => SUBCLASS_LABEL[x] })}${g.name ? ` — “${g.name}” na descrição` : ""}. Confira os campos.`);
    } catch {
      setReadInfo("Não consegui ler a imagem. Preencha os campos manualmente.");
    } finally {
      setReading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const level = Number(form.level);
    if (!form.classGroup || !form.level.trim() || !Number.isInteger(level) || level < 1 || level > 60) {
      return setErrors({
        ...(form.classGroup ? {} : { classGroup: "Selecione a classe do item" }),
        ...(form.level.trim() && Number.isInteger(level) && level >= 1 && level <= 60 ? {} : { level: "Selecione o level do item" }),
      });
    }
    setBusy(true);
    setErrors({});
    try {
      const saved = await request<{ item: ItemDTO }>(item ? `/api/vault/items/${item.id}` : "/api/vault/items", {
        method: item ? "PATCH" : "POST",
        json: { ...form, level },
      });
      const id = saved.item.id;
      try {
        if (file) {
          const fd = new FormData();
          fd.set("file", file);
          await request(`/api/vault/items/${id}/image`, { method: "POST", body: fd });
        } else if (removeImage && item?.imageUrl) {
          await request(`/api/vault/items/${id}/image`, { method: "DELETE" });
        }
      } catch (imgErr) {
        // O item já foi salvo; avisa sobre a imagem e mantém a lista atualizada.
        toast.error(`Item salvo, mas a imagem falhou: ${imgErr instanceof Error ? imgErr.message : "erro"}`);
        onSaved();
        onClose();
        return;
      }
      toast.success(item ? "Item atualizado" : "Item cadastrado");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  const shown = preview ?? (removeImage ? null : item?.imageUrl ?? null);

  return (
    <>
    <Modal open={open} onClose={onClose} title={item ? "Editar item" : "Novo item"} description={item ? item.name : "O nome é gerado pela classe, subclasse, tipo e level."}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Classe" error={errors.classGroup}>
            <Select value={form.classGroup} onChange={(e) => setForm({ ...form, classGroup: e.target.value as ClassGroupValue | "", subclass: "" })} aria-required>
              <option value="">Selecione…</option>
              {CLASS_GROUPS.map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
            </Select>
          </Field>
          <Field label="Subclasse (opcional)" error={errors.subclass} hint={form.classGroup ? "Vazio = serve para toda a classe" : undefined}>
            <Select value={form.subclass} onChange={(e) => setForm({ ...form, subclass: e.target.value })} disabled={!form.classGroup}>
              <option value="">{form.classGroup ? `Todas de ${CLASS_LABEL[form.classGroup]}` : "Escolha a classe"}</option>
              {form.classGroup && CLASS_SUBCLASSES[form.classGroup].map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tipo (opcional)" error={errors.category}>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Sem tipo</option>
              {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              {/* mantém categorias antigas (texto livre) de itens já cadastrados */}
              {form.category && !(ITEM_CATEGORIES as readonly string[]).includes(form.category) && (
                <option value={form.category}>{form.category}</option>
              )}
            </Select>
          </Field>
          <Field label="Level" error={errors.level}>
            <Select value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} aria-required>
              <option value="">Selecione…</option>
              {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Descrição (opcional)" error={errors.description}>
          <Textarea value={form.description} maxLength={1000} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>

        <div className="space-y-2">
          <span className="text-xs font-medium uppercase tracking-wider text-muted">Imagem (opcional)</span>
          <div className="flex items-center gap-3">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line-strong bg-bg/60">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {shown ? <img src={shown} alt="Pré-visualização" className="h-full w-full object-contain" /> : <ImagePlus className="h-6 w-6 text-line-strong" />}
            </div>
            <div className="flex flex-wrap gap-2">
              <input ref={input} type="file" accept={ALLOWED_IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              <Button type="button" size="sm" disabled={!imageStorage} onClick={() => input.current?.click()}>
                <ImagePlus className="h-3.5 w-3.5" /> {shown ? "Substituir" : "Enviar imagem"}
              </Button>
              {file && orig && <Button type="button" size="sm" variant="ghost" onClick={() => setCropping(orig)}><Crop className="h-3.5 w-3.5" /> Ajustar recorte</Button>}
              {file && <Button type="button" size="sm" variant="ghost" onClick={() => { setFile(null); setOrig(null); setReadInfo(null); }}><Undo2 className="h-3.5 w-3.5" /> Desfazer</Button>}
              {!file && item?.imageUrl && !removeImage && (
                <Button type="button" size="sm" variant="danger" onClick={() => setRemoveImage(true)}><Trash2 className="h-3.5 w-3.5" /> Remover</Button>
              )}
              {removeImage && <Button type="button" size="sm" variant="ghost" onClick={() => setRemoveImage(false)}><Undo2 className="h-3.5 w-3.5" /> Manter imagem</Button>}
            </div>
          </div>
          <p className="text-xs text-muted">JPG, PNG, WEBP ou GIF, até 5 MB.</p>
          {!imageStorage && <p className="text-xs text-accent">Upload indisponível: configure as variáveis CLOUDINARY_* no servidor.</p>}
          {errors.image && <p className="text-xs text-danger" role="alert">{errors.image}</p>}
          {reading && <p className="text-xs text-muted" role="status">Lendo a imagem (nível, classe e tipo)…</p>}
          {!reading && readInfo && <p className="text-xs text-accent-strong" role="status">{readInfo}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Salvar</Button>
        </div>
      </form>
    </Modal>
    <ImageCropModal file={cropping} onCancel={() => setCropping(null)} onConfirm={(f) => { setCropping(null); acceptFile(f); }} />
    </>
  );
}

/* ---------- Emprestar ---------- */
export function LoanModal({ item, onClose, onDone }: { item: ItemDTO | null; onClose: () => void; onDone: () => void }) {
  const { data } = useApi<{ members: MemberDTO[] }>(item ? "/api/members" : null);
  const [memberId, setMemberId] = useState("");
  const [characterId, setCharacterId] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (item) {
      setMemberId("");
      setCharacterId("");
      setNotes("");
      setError(null);
    }
  }, [item]);

  const members = (data?.members ?? []).filter((m) => m.characters.length > 0);
  const withoutChars = (data?.members.length ?? 0) - members.length;
  const selected = members.find((m) => m.id === memberId);
  const characters = selected?.characters ?? [];
  const accounts = (selected?.accounts ?? []).filter((a) => characters.some((c) => c.accountId === a.id));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setBusy(true);
    setError(null);
    try {
      await request(`/api/vault/items/${item.id}/loan`, { method: "POST", json: { characterId, notes } });
      toast.success(`${item.name} emprestado`);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao emprestar");
      if (err instanceof ApiError && err.status === 409) onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!item} onClose={onClose} title="Emprestar item" description={item ? `Quem vai receber “${item.name}”?` : undefined}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Membro">
          <Select value={memberId} onChange={(e) => { setMemberId(e.target.value); setCharacterId(""); }}>
            <option value="">{data ? "Selecione o membro…" : "Carregando…"}</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        </Field>
        <Field label="Personagem" hint={memberId ? undefined : "Escolha um membro primeiro"}>
          <Select value={characterId} onChange={(e) => setCharacterId(e.target.value)} disabled={!memberId}>
            <option value="">Selecione o personagem…</option>
            {accounts.map((acc) => (
              <optgroup key={acc.id} label={`Conta ${acc.number}`}>
                {characters.filter((c) => c.accountId === acc.id).map((c) => <option key={c.id} value={c.id}>{c.name} — {SUBCLASS_LABEL[c.subclass]}</option>)}
              </optgroup>
            ))}
          </Select>
        </Field>
        {withoutChars > 0 && <p className="text-xs text-muted">{withoutChars} membro(s) sem personagens não aparecem na lista.</p>}
        <Field label="Observações (opcional)">
          <Textarea value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
        </Field>
        {error && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!characterId}>Confirmar empréstimo</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Devolver ---------- */
export function ReturnModal({ item, onClose, onDone }: { item: ItemDTO | null; onClose: () => void; onDone: () => void }) {
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (item) {
      setNotes("");
      setError(null);
    }
  }, [item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    setBusy(true);
    setError(null);
    try {
      await request(`/api/vault/items/${item.id}/return`, { method: "POST", json: { notes } });
      toast.success(`${item.name} devolvido ao baú`);
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao devolver");
      if (err instanceof ApiError && err.status === 409) onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!item} onClose={onClose} title="Devolver item">
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted">
          <strong className="text-ink">{item?.name}</strong> está com{" "}
          <strong className="text-ink">{item?.currentCharacter?.name}</strong> ({item?.currentCharacter?.member.name}). Confirmar a devolução ao baú?
        </p>
        <Field label="Observações (opcional)">
          <Textarea value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
        </Field>
        {error && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Devolver item</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Compartilhar (link público só com a imagem e os dados do item) ---------- */
export function ShareModal({ item, onClose, onDone }: { item: ItemDTO | null; onClose: () => void; onDone: () => void }) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setToken(null);
    setError(null);
    if (!item) return;
    let alive = true;
    request<{ item: ItemDTO }>(`/api/vault/items/${item.id}/share`, { method: "POST" })
      .then((r) => { if (alive) { setToken(r.item.shareToken); onDone(); } })
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Erro ao gerar o link"));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  const url = token && typeof window !== "undefined" ? `${window.location.origin}/i/${token}` : "";

  async function stop() {
    if (!item) return;
    setBusy(true);
    try {
      await request(`/api/vault/items/${item.id}/share`, { method: "DELETE" });
      toast.success("Compartilhamento desativado");
      onDone();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao desativar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!item} onClose={onClose} title="Compartilhar item" description="Qualquer pessoa com este link vê a imagem e os dados do item, sem precisar de acesso ao sistema.">
      <div className="space-y-4">
        <p className="text-sm text-ink">{item?.name}</p>
        {url ? (
          <div className="flex gap-2">
            <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="h-10 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-3 text-sm text-ink" />
            <Button onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copiado"), () => toast.error("Não foi possível copiar"))}><Copy className="h-4 w-4" /> Copiar</Button>
          </div>
        ) : !error ? (
          <p className="text-sm text-muted">Gerando link…</p>
        ) : null}
        <p className="text-xs text-muted">A página pública não mostra empréstimos, membros nem histórico. Desativar o link faz o endereço parar de funcionar.</p>
        {error && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={stop} loading={busy} disabled={!token}><Link2Off className="h-4 w-4" /> Parar de compartilhar</Button>
          <Button variant="primary" onClick={onClose}>Fechar</Button>
        </div>
      </div>
    </Modal>
  );
}
