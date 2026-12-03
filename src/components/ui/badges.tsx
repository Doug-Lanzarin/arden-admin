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
