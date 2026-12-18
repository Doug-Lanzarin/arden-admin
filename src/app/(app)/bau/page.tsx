"use client";
import { useState } from "react";
import { HandCoins, ImageOff, Images, LayoutGrid, Package, Pencil, Plus, Rows3, Search, Share2, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { ChevronRight } from "lucide-react";
import { FilterBar } from "@/components/ui/filter-bar";
import { ItemClassBadge, ItemTags, StatusBadge, itemExtraDescription, itemTitle } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { BulkImportModal } from "@/components/vault/bulk-import-modal";
import { ItemFormModal, LoanModal, ReturnModal, ShareModal } from "@/components/vault/item-modals";
import { request, useApi, useDebounced, type ItemDTO } from "@/lib/client";
import { CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, ITEM_CATEGORIES, LEVELS, SUBCLASS_LABEL, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "@/lib/constants";
import { cn, dateTime } from "@/lib/utils";

type Status = "" | "AVAILABLE" | "LOANED";

function Thumb({ item, className, onClick }: { item: ItemDTO; className?: string; onClick?: () => void }) {
  return (
    <div className={cn("flex items-center justify-center overflow-hidden bg-bg/70", className)}>
      {item.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={item.imageUrl} alt={item.name} loading="lazy" onClick={onClick} className={cn("h-full w-full object-contain", onClick && "cursor-zoom-in")} />
      ) : (
        <ImageOff className="h-6 w-6 text-line-strong" aria-label="Sem imagem" />
      )}
    </div>
  );
}

function Holder({ item }: { item: ItemDTO }) {
  if (!item.currentCharacter) return null;
  return (
    <div className="text-xs text-muted">
      <span className="text-loan">{item.currentCharacter.name}</span> · {item.currentCharacter.member.name} (Conta {item.currentCharacter.account.number})
      {item.loanedAt && <div>desde {dateTime(item.loanedAt)}</div>}
    </div>
  );
}

export default function VaultPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [category, setCategory] = useState("");
  const [classGroup, setClassGroup] = useState<ClassGroupValue | "">("");
  const [subclass, setSubclass] = useState<SubclassValue | "">("");
  const [levelMin, setLevelMin] = useState("");
  const [levelMax, setLevelMax] = useState("");
  const [view, setView] = useState<"grid" | "table">("grid");
  const q = useDebounced(search.trim());

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  if (classGroup) params.set("classGroup", classGroup);
  if (subclass) params.set("subclass", subclass);
  if (levelMin) params.set("levelMin", levelMin);
  if (levelMax) params.set("levelMax", levelMax);
  const { data, error, loading, reload } = useApi<{ items: ItemDTO[] }>(`/api/vault/items?${params}`);
  const cats = useApi<{ categories: string[] }>("/api/vault/categories");
  const categoryOptions = Array.from(new Set<string>([...ITEM_CATEGORIES, ...(cats.data?.categories ?? [])]));
  const settings = useApi<{ imageStorage: boolean }>("/api/settings");

  const [form, setForm] = useState<{ open: boolean; item: ItemDTO | null }>({ open: false, item: null });
  const [loan, setLoan] = useState<ItemDTO | null>(null);
  const [ret, setRet] = useState<ItemDTO | null>(null);
  const [share, setShare] = useState<ItemDTO | null>(null);
  const [bulk, setBulk] = useState(false);
  const [del, setDel] = useState<ItemDTO | null>(null);
  const [delError, setDelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState<ItemDTO | null>(null);
  const [detail, setDetail] = useState<ItemDTO | null>(null);

  const refresh = () => { reload(); cats.reload(); };

  async function remove() {
    if (!del) return;
    setBusy(true);
    setDelError(null);
    try {
      await request(`/api/vault/items/${del.id}`, { method: "DELETE" });
      toast.success("Item excluído");
      setDel(null);
      refresh();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Erro ao excluir");
    } finally {
      setBusy(false);
    }
  }

  const items = data?.items ?? [];
  const actions = (i: ItemDTO) => (
    <>
      {i.status === "AVAILABLE" ? (
        <Button size="sm" variant="primary" onClick={() => setLoan(i)}><HandCoins className="h-3.5 w-3.5" /> Emprestar</Button>
      ) : (
        <Button size="sm" onClick={() => setRet(i)}><Undo2 className="h-3.5 w-3.5" /> Devolver item</Button>
      )}
      <Button size="icon" variant="ghost" aria-label={`Compartilhar ${i.name}`} title={i.shareToken ? "Compartilhado" : "Compartilhar"} onClick={() => setShare(i)}><Share2 className={cn("h-3.5 w-3.5", i.shareToken && "text-accent-strong")} /></Button>
      <Button size="icon" variant="ghost" aria-label={`Editar ${i.name}`} onClick={() => setForm({ open: true, item: i })}><Pencil className="h-3.5 w-3.5" /></Button>
      <Button size="icon" variant="ghost" aria-label={`Excluir ${i.name}`} onClick={() => { setDelError(null); setDel(i); }}><Trash2 className="h-3.5 w-3.5" /></Button>
    </>
  );

  return (
    <>
      <PageHeader
        title="Baú do Clã"
        subtitle="Equipamentos, armas e recursos do clã"
        actions={<div className="flex gap-2"><Button onClick={() => setBulk(true)} disabled={!settings.data?.imageStorage}><Images className="h-4 w-4" /> Importar vários</Button><Button variant="primary" onClick={() => setForm({ open: true, item: null })}><Plus className="h-4 w-4" /> Novo item</Button></div>}
      />

      <FilterBar
        active={[status, classGroup, subclass, levelMin, levelMax, category].filter(Boolean).length}
        search={
        <div className="relative min-w-0 flex-1 sm:max-w-xs sm:min-w-52">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Buscar item…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar item" />
        </div>
        }
        extra={
        <div className="ml-auto hidden rounded-md border border-line-strong p-0.5 md:flex" role="group" aria-label="Modo de visualização">
          <button onClick={() => setView("grid")} aria-label="Grade" aria-pressed={view === "grid"} className={cn("rounded p-1.5", view === "grid" ? "bg-accent/15 text-accent-strong" : "text-muted")}><LayoutGrid className="h-4 w-4" /></button>
          <button onClick={() => setView("table")} aria-label="Tabela" aria-pressed={view === "table"} className={cn("rounded p-1.5", view === "table" ? "bg-accent/15 text-accent-strong" : "text-muted")}><Rows3 className="h-4 w-4" /></button>
        </div>
        }
      >
        <div className="flex rounded-md border border-line-strong p-0.5" role="group" aria-label="Filtrar por status">
          {([["", "Todos"], ["AVAILABLE", "Disponíveis"], ["LOANED", "Emprestados"]] as const).map(([v, l]) => (
            <button key={v} onClick={() => setStatus(v)} aria-pressed={status === v}
              className={cn("rounded px-3 py-1.5 text-xs transition-colors", status === v ? "bg-accent/15 text-accent-strong" : "text-muted hover:text-ink")}>
              {l}
            </button>
          ))}
        </div>
        <Select className="w-40" value={classGroup} onChange={(e) => { const v = e.target.value as ClassGroupValue | ""; setClassGroup(v); if (subclass && SUBCLASS_PARENT[subclass] !== v) setSubclass(""); }} aria-label="Filtrar por classe">
          <option value="">Todas as classes</option>
          {CLASS_GROUPS.map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
        </Select>
        <Select className="w-52" value={subclass} onChange={(e) => { const v = e.target.value as SubclassValue | ""; setSubclass(v); if (v) setClassGroup(SUBCLASS_PARENT[v]); }} aria-label="Filtrar por subclasse">
          <option value="">Todas as subclasses</option>
          {CLASS_GROUPS.map((c) => (
            <optgroup key={c} label={CLASS_LABEL[c]}>
              {CLASS_SUBCLASSES[c].map((sc) => <option key={sc} value={sc}>{SUBCLASS_LABEL[sc]}</option>)}
            </optgroup>
          ))}
        </Select>
        <div className="flex items-center gap-1.5" role="group" aria-label="Filtrar por level">
          <Select className="w-32" value={levelMin} onChange={(e) => { const v = e.target.value; setLevelMin(v); if (v && levelMax && Number(levelMax) < Number(v)) setLevelMax(v); }} aria-label="Level mínimo">
            <option value="">Level de</option>
            {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
          <Select className="w-32" value={levelMax} onChange={(e) => { const v = e.target.value; setLevelMax(v); if (v && levelMin && Number(levelMin) > Number(v)) setLevelMin(v); }} aria-label="Level máximo">
            <option value="">até</option>
            {LEVELS.map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </div>
        <Select className="w-44" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filtrar por tipo">
          <option value="">Todos os tipos</option>
          {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
      </FilterBar>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : items.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <Empty icon={<Package className="h-10 w-10" />} title={q || status || category || classGroup || subclass || levelMin || levelMax ? "Nenhum item encontrado" : "O baú está vazio"}>
            {q || status || category || classGroup || subclass || levelMin || levelMax ? "Ajuste os filtros para ver outros itens." : "Cadastre o primeiro item do clã."}
          </Empty>
        </div>
      ) : (
        <>
        {/* Celular: lista simples; os detalhes e ações abrem ao tocar no item */}
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface md:hidden">
          {items.map((i) => (
            <li key={i.id}>
              <button type="button" onClick={() => setDetail(i)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-surface-2">
                <Thumb item={i} className="h-12 w-12 shrink-0 rounded border border-line" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug">{itemTitle(i)}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {[i.classGroup ? CLASS_LABEL[i.classGroup] + (i.subclass ? ` · ${SUBCLASS_LABEL[i.subclass]}` : "") : null, i.category, i.level ? `Lv ${i.level}` : null].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", i.status === "AVAILABLE" ? "bg-ok" : "bg-loan")} aria-label={i.status === "AVAILABLE" ? "Disponível" : "Emprestado"} />
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden md:block">
        {view === "grid" ? (
        <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((i) => (
            <article key={i.id} className="flex flex-col overflow-hidden rounded-lg border border-line bg-surface transition-colors hover:border-line-strong">
              <Thumb item={i} className="h-48 sm:h-auto sm:aspect-square" onClick={i.imageUrl ? () => setZoom(i) : undefined} />
              <div className="flex flex-1 flex-col gap-2 p-3">
                <h3 className="font-medium leading-tight">{itemTitle(i)}</h3>
                <ItemTags item={i} />
                <StatusBadge status={i.status} />
                <Holder item={i} />
                <div className="mt-auto flex items-center gap-1 pt-2">{actions(i)}</div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-line bg-surface-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Item</th>
                <th className="px-4 py-3 font-medium">Tipo</th>
                <th className="px-4 py-3 font-medium">Level</th>
                <th className="px-4 py-3 font-medium">Classe</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Responsável</th>
                <th className="px-4 py-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((i) => (
                <tr key={i.id} className="hover:bg-surface-2/50">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <Thumb item={i} className="h-10 w-10 shrink-0 rounded border border-line" onClick={i.imageUrl ? () => setZoom(i) : undefined} />
                      <div>
                        <div className="font-medium">{itemTitle(i)}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-muted">{i.category ?? "—"}</td>
                  <td className="px-4 py-2.5 text-muted">{i.level ?? "—"}</td>
                  <td className="px-4 py-2.5"><ItemClassBadge item={i} /></td>
                  <td className="px-4 py-2.5"><StatusBadge status={i.status} /></td>
                  <td className="px-4 py-2.5">{i.currentCharacter ? <Holder item={i} /> : <span className="text-muted">—</span>}</td>
                  <td className="px-4 py-2.5"><div className="flex items-center justify-end gap-1">{actions(i)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
        </div>
        </>
      )}

      {/* Celular: todos os detalhes e ações do item */}
      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? itemTitle(detail) : ""}>
        {detail && (
          <div className="space-y-3">
            {detail.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={detail.imageUrl} alt={detail.name} onClick={() => { setZoom(detail); setDetail(null); }} className="mx-auto max-h-[46dvh] w-auto max-w-full cursor-zoom-in rounded-md bg-black/40 object-contain" />
            )}
            <ItemTags item={detail} />
            <StatusBadge status={detail.status} />
            <Holder item={detail} />
            {itemExtraDescription(detail) && <p className="whitespace-pre-line text-sm text-muted">{itemExtraDescription(detail)}</p>}
            <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3" onClick={() => setDetail(null)}>{actions(detail)}</div>
          </div>
        )}
      </Modal>

      <ItemFormModal item={form.item} open={form.open} onClose={() => setForm({ open: false, item: null })} onSaved={refresh} imageStorage={settings.data?.imageStorage ?? false} />
      <LoanModal item={loan} onClose={() => setLoan(null)} onDone={refresh} />
      <BulkImportModal open={bulk} onClose={() => setBulk(false)} onSaved={refresh} />
      <ShareModal item={share} onClose={() => setShare(null)} onDone={refresh} />
      <ReturnModal item={ret} onClose={() => setRet(null)} onDone={refresh} />
      <ConfirmModal
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={remove}
        title="Excluir item"
        description={<>Excluir <strong className="text-ink">{del?.name}</strong>? O histórico de empréstimos e devoluções deste item também será apagado. Item emprestado não pode ser excluído.</>}
        confirmLabel="Excluir"
        danger
        loading={busy}
        error={delError}
      />
      <Modal open={!!zoom} onClose={() => setZoom(null)} title={zoom?.name ?? ""} wide>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {zoom?.imageUrl && <img src={zoom.imageUrl} alt={zoom.name} className="mx-auto max-h-[70dvh] rounded-md" />}
      </Modal>
    </>
  );
}
