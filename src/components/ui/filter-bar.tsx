"use client";
import { useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Barra de busca + filtros. No celular os filtros ficam recolhidos atrás do botão "Filtros" (e abrem em 2 colunas);
 * a partir de `sm` aparecem sempre, lado a lado, como antes.
 */
export function FilterBar({ search, active, children, extra }: { search: ReactNode; active: number; children: ReactNode; extra?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {search}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={cn("inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-sm sm:hidden", open || active ? "border-accent/50 text-accent-strong" : "border-line-strong text-muted")}
      >
        <SlidersHorizontal className="h-4 w-4" /> Filtros{active ? ` (${active})` : ""}
      </button>
      {extra}
      <div className={cn(open ? "grid w-full grid-cols-2 gap-2" : "hidden", "sm:contents max-sm:[&_select]:w-full! max-sm:[&>*]:min-w-0 max-sm:[&>[role=group]]:col-span-2")}>{children}</div>
    </div>
  );
}
