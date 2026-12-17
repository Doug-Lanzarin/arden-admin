import { cn } from "@/lib/utils";
import { CLASS_LABEL, SUBCLASS_COLOR, SUBCLASS_LABEL } from "@/lib/constants";
import type { ItemDTO, Subclass } from "@/lib/client";

export function SubclassBadge({ value, className }: { value: Subclass; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium", SUBCLASS_COLOR[value], className)}>
      {SUBCLASS_LABEL[value]}
    </span>
  );
}

export function StatusBadge({ status }: { status: "AVAILABLE" | "LOANED" }) {
  return status === "AVAILABLE" ? (
    <span className="inline-flex items-center gap-1.5 rounded border border-ok/40 bg-ok/10 px-2 py-0.5 text-xs font-medium text-ok">
      <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Disponível
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded border border-loan/40 bg-loan/10 px-2 py-0.5 text-xs font-medium text-loan">
      <span className="h-1.5 w-1.5 rounded-full bg-loan" /> Emprestado
    </span>
  );
}

/** Classe do item; sem subclasse significa "serve para toda a classe". */
export function ItemClassBadge({ item }: { item: Pick<ItemDTO, "classGroup" | "subclass"> }) {
  if (!item.classGroup) return <span className="text-xs text-muted">Sem classe</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
      <span className="rounded border border-line-strong bg-surface-2 px-2 py-0.5 font-medium text-ink">{CLASS_LABEL[item.classGroup]}</span>
      {item.subclass ? <SubclassBadge value={item.subclass} /> : <span className="text-muted">todas as subclasses</span>}
    </span>
  );
}

/** Título do item: o nome real (primeira linha da descrição); sem descrição, o nome gerado. */
export function itemTitle(item: { name: string; description?: string | null }): string {
  return (item.description ?? "").split("\n")[0].trim() || item.name;
}

/** Linhas extras da descrição (a primeira linha já é o título). */
export function itemExtraDescription(item: { description?: string | null }): string {
  return (item.description ?? "").split("\n").slice(1).join("\n").trim();
}

/** Tags do item: classe, subclasse (ou "todas"), tipo (Arma/Armadura/Outro) e level. */
export function ItemTags({ item }: { item: Pick<ItemDTO, "classGroup" | "subclass" | "category" | "level"> }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs">
      {item.classGroup ? (
        <>
          <span className="rounded border border-line-strong bg-surface-2 px-2 py-0.5 font-medium text-ink">{CLASS_LABEL[item.classGroup]}</span>
          {item.subclass ? <SubclassBadge value={item.subclass} /> : <span className="rounded border border-line px-2 py-0.5 text-muted">Todas as subclasses</span>}
        </>
      ) : <span className="rounded border border-line px-2 py-0.5 text-muted">Sem classe</span>}
      {item.category && <span className="rounded border border-line-strong px-2 py-0.5 font-medium text-ink">{item.category}</span>}
      {item.level ? <span className="rounded border border-accent/40 bg-accent/10 px-2 py-0.5 font-medium text-accent-strong">Level {item.level}</span> : null}
    </span>
  );
}
