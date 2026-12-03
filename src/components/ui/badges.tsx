import { cn } from "@/lib/utils";
import { SUBCLASS_COLOR, SUBCLASS_LABEL } from "@/lib/constants";
import type { Subclass } from "@/lib/client";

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
    <span className="inline-flex items-center gap-1.5 rounded border border-gold/40 bg-gold/10 px-2 py-0.5 text-xs font-medium text-gold-strong">
      <span className="h-1.5 w-1.5 rounded-full bg-gold" /> Emprestado
    </span>
  );
}
