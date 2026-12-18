"use client";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, HandCoins, ImageOff, SlidersHorizontal, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { ItemTags, itemExtraDescription, itemTitle } from "@/components/ui/badges";
import { Empty, ErrorState, Loading } from "@/components/ui/states";
import { ApiError, request, useApi } from "@/lib/client";
import { CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, ITEM_CATEGORIES, LEVELS, SUBCLASS_LABEL, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "@/lib/constants";

type PublicItem = {
  id: string;
  name: string;
  imageUrl: string | null;
  category: string | null;
  level: number | null;
  classGroup: ClassGroupValue | null;
  subclass: SubclassValue | null;
  description: string | null;
};

function RequestModal({ item, codeRequired, onClose }: { item: PublicItem | null; codeRequired: boolean; onClose: () => void }) {
  const [characterName, setCharacterName] = useState("");
  const [phone, setPhone] = useState("+55 ");
  const [notes, setNotes] = useState("");
  const [code, setCode] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (item) {
      setNotes("");
      setErrors({});
      setFormError(null);
      setDone(false);
    }
  }, [item]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const local: Record<string, string> = {};
    if (!characterName.trim()) local.characterName = "Informe o nome exato do personagem";
    if (phone.replace(/\D/g, "").length <= 2) local.phone = "Informe seu telefone";
    if (codeRequired && !code.trim()) local.code = "Informe o código do clã";
    setErrors(local);
    setFormError(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await request("/api/public/loan-requests", { method: "POST", json: { itemId: item.id, characterName, phone, notes, code, website } });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError(err instanceof Error ? err.message : "Erro ao enviar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!item} onClose={onClose} title="Pedir emprestado" description="A liderança analisa o pedido e entra em contato. O item só é emprestado após a aprovação.">
      {done ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-ok" />
          <p className="text-sm text-muted">Pedido enviado! Aguarde a resposta da liderança do clã.</p>
          <Button variant="primary" onClick={onClose}>Fechar</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-sm text-ink">{item?.name}</p>
          <Field label="Nome exato do personagem" error={errors.characterName} hint="Como está no jogo, o personagem que vai usar o item">
            <Input value={characterName} maxLength={60} autoComplete="off" onChange={(e) => setCharacterName(e.target.value)} />
          </Field>
          <Field label="Telefone / WhatsApp" error={errors.phone} hint="Com código do país e DDD. Ex.: +55 11 99999-8888">
            <Input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+55 11 99999-8888" />
          </Field>
          <Field label="Observação (opcional)">
            <Textarea value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
          </Field>
          {codeRequired && (
            <Field label="Código do clã" error={errors.code}>
              <Input value={code} maxLength={100} autoComplete="off" onChange={(e) => setCode(e.target.value)} />
            </Field>
          )}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>Site<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </div>
          {formError && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{formError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" variant="primary" loading={busy}>Enviar pedido</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export default function PublicItemsPage() {
  const { data, error, loading, reload } = useApi<{ items: PublicItem[] }>("/api/public/items");
  const [codeRequired, setCodeRequired] = useState(false);
  const [classGroup, setClassGroup] = useState<ClassGroupValue | "">("");
  const [subclass, setSubclass] = useState<SubclassValue | "">("");
  const [category, setCategory] = useState("");
  const [levelMin, setLevelMin] = useState("");
  const [levelMax, setLevelMax] = useState("");
  const [req, setReq] = useState<PublicItem | null>(null);
  const [zoom, setZoom] = useState<PublicItem | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    request<{ codeRequired: boolean }>("/api/public/form-config").then((c) => setCodeRequired(c.codeRequired)).catch(() => {});
  }, []);

  // Mesma regra do painel: classe sozinha = só itens gerais da classe; subclasse inclui os gerais da classe-mãe.
  const items = useMemo(() => (data?.items ?? []).filter((i) => {
    if (category && i.category !== category) return false;
    if (levelMin && (i.level ?? 0) < Number(levelMin)) return false;
    if (levelMax && (i.level ?? 0) > Number(levelMax)) return false;
    if (subclass) return i.subclass === subclass || (i.subclass === null && i.classGroup === SUBCLASS_PARENT[subclass]);
    if (classGroup) return i.classGroup === classGroup && i.subclass === null;
    return true;
  }), [data, classGroup, subclass, category, levelMin, levelMax]);

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <div className="mb-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/arden-crest.jpg" alt="Brasão do clã Arden" width={96} height={96} className="mx-auto h-20 w-20 rounded-xl object-cover ring-1 ring-line-strong" />
        <h1 className="mt-4 font-display text-2xl tracking-[0.25em] text-accent-strong">ARDEN</h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted">Baú do clã · itens disponíveis</p>
        <p className="mx-auto mt-3 max-w-md text-sm text-muted">Escolha um item e peça emprestado informando o nome exato do seu personagem. A liderança aprova o pedido.</p>
      </div>

      <button type="button" onClick={() => setShowFilters((o) => !o)} aria-expanded={showFilters} className="mb-3 flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line-strong text-sm text-ink sm:hidden">
        <SlidersHorizontal className="h-4 w-4" /> Filtros{[classGroup, subclass, category, levelMin, levelMax].filter(Boolean).length ? ` (${[classGroup, subclass, category, levelMin, levelMax].filter(Boolean).length})` : ""}
      </button>
      <div className={`mb-5 gap-2 sm:grid sm:grid-cols-3 sm:gap-3 lg:grid-cols-5 ${showFilters ? "grid grid-cols-2" : "hidden"}`}>
        <Select aria-label="Classe" value={classGroup} onChange={(e) => { setClassGroup(e.target.value as ClassGroupValue | ""); setSubclass(""); }}>
          <option value="">Todas as classes</option>
          {CLASS_GROUPS.map((g) => <option key={g} value={g}>{CLASS_LABEL[g]}</option>)}
        </Select>
        <Select aria-label="Subclasse" value={subclass} onChange={(e) => { const v = e.target.value as SubclassValue | ""; setSubclass(v); if (v) setClassGroup(SUBCLASS_PARENT[v]); }}>
          <option value="">Todas as subclasses</option>
          {CLASS_GROUPS.map((g) => (
            <optgroup key={g} label={CLASS_LABEL[g]}>
              {CLASS_SUBCLASSES[g].map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
            </optgroup>
          ))}
        </Select>
        <Select aria-label="Tipo" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Todos os tipos</option>
          {ITEM_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select aria-label="Level mínimo" value={levelMin} onChange={(e) => { const v = e.target.value; setLevelMin(v); if (v && levelMax && Number(levelMax) < Number(v)) setLevelMax(v); }}>
          <option value="">Level de</option>
          {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
        <Select aria-label="Level máximo" value={levelMax} onChange={(e) => { const v = e.target.value; setLevelMax(v); if (v && levelMin && Number(levelMin) > Number(v)) setLevelMin(v); }}>
          <option value="">até</option>
          {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </div>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : items.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface"><Empty icon={<ImageOff className="h-10 w-10" />} title="Nenhum item disponível">Tente outros filtros ou volte mais tarde.</Empty></div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((i) => (
            <li key={i.id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface">
              {i.imageUrl ? (
                <button type="button" onClick={() => setZoom(i)} aria-label={`Ampliar ${itemTitle(i)}`} className="group relative flex h-44 cursor-zoom-in items-center justify-center overflow-hidden bg-black/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.imageUrl} alt={i.name} loading="lazy" className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105" />
                  <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/70 px-2 py-0.5 text-[11px] text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">Toque para ampliar</span>
                </button>
              ) : (
                <div className="flex h-44 items-center justify-center bg-black/40"><ImageOff className="h-8 w-8 text-line-strong" /></div>
              )}
              <div className="flex flex-1 flex-col gap-2 p-4">
                <h2 className="font-medium text-ink">{itemTitle(i)}</h2>
                <ItemTags item={i} />
                {itemExtraDescription(i) && <p className="line-clamp-2 whitespace-pre-line text-xs text-muted">{itemExtraDescription(i)}</p>}
                <div className="flex-1" />
                <Button variant="primary" size="sm" className="mt-auto w-full" onClick={() => setReq(i)}><HandCoins className="h-3.5 w-3.5" /> Pedir emprestado</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog.Root open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="animate-fade fixed inset-0 z-40 bg-black/85" />
          <Dialog.Content className="animate-zoom fixed left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2 flex max-h-[96dvh] w-[calc(100vw-1rem)] max-w-xl flex-col items-center gap-3 overflow-y-auto rounded-xl border border-line-strong bg-surface p-4 shadow-2xl">
            <Dialog.Title className="w-full pr-8 font-display text-base text-accent-strong">{zoom ? itemTitle(zoom) : ""}</Dialog.Title>
            <Dialog.Description className="sr-only">Imagem ampliada do item com os atributos</Dialog.Description>
            <Dialog.Close className="absolute right-3 top-3 rounded p-1 text-muted hover:text-ink" aria-label="Fechar"><X className="h-5 w-5" /></Dialog.Close>
            {zoom?.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={zoom.imageUrl} alt={zoom.name} className="max-h-[68dvh] w-auto max-w-full rounded-md bg-black/50 object-contain" style={{ minHeight: "min(60dvh, 520px)" }} />
            )}
            {zoom && <div className="w-full"><ItemTags item={zoom} /></div>}
            {zoom && <Button variant="primary" size="sm" className="w-full" onClick={() => { const it = zoom; setZoom(null); setReq(it); }}><HandCoins className="h-3.5 w-3.5" /> Pedir emprestado</Button>}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <RequestModal item={req} codeRequired={codeRequired} onClose={() => { setReq(null); reload(); }} />
    </main>
  );
}
