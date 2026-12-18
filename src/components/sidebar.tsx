"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ClipboardList, HandCoins, LayoutDashboard, Menu, Package, ScrollText, Settings, Swords, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { request } from "@/lib/client";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/membros", label: "Membros", icon: Users },
  { href: "/inscricoes", label: "Inscrições", icon: ClipboardList },
  { href: "/solicitacoes", label: "Pedidos", icon: HandCoins },
  { href: "/personagens", label: "Personagens", icon: Swords },
  { href: "/bau", label: "Baú do Clã", icon: Package },
  { href: "/historico", label: "Histórico", icon: ScrollText },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const [pendingLoans, setPendingLoans] = useState(0);

  // Contador de inscrições aguardando aprovação (atualiza ao navegar e quando a lista muda).
  useEffect(() => {
    const load = () => request<{ pending: number }>("/api/submissions/pending-count").then((r) => setPending(r.pending)).catch(() => {});
    const loadLoans = () => request<{ pending: number }>("/api/loan-requests/pending-count").then((r) => setPendingLoans(r.pending)).catch(() => {});
    void load();
    void loadLoans();
    const both = () => { void load(); void loadLoans(); };
    window.addEventListener("submissions-changed", both);
    return () => window.removeEventListener("submissions-changed", both);
  }, [pathname]);

  const nav = (
    <nav className="flex-1 space-y-1 px-3">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md border-l-2 px-3 py-2.5 text-sm transition-colors",
              active
                ? "border-accent bg-accent/10 text-accent-strong"
                : "border-transparent text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <Icon className="h-4 w-4" /> {label}
            {(href === "/inscricoes" ? pending : href === "/solicitacoes" ? pendingLoans : 0) > 0 && (
              <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-black" aria-label="pendentes">{href === "/inscricoes" ? pending : pendingLoans}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3 px-6 py-6">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/arden-crest.jpg" alt="" width={48} height={48} className="h-12 w-12 rounded-lg object-cover ring-1 ring-line-strong" />
      <div>
        <div className="font-display text-lg leading-none tracking-[0.2em] text-accent-strong">ARDEN</div>
        <div className="mt-1 text-[10px] uppercase tracking-widest text-muted">Champions of Regnum</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-line bg-surface lg:flex">
        {brand}
        {nav}
      </aside>

      {/* Mobile / tablet */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/arden-crest.jpg" alt="" width={32} height={32} className="h-8 w-8 rounded-md object-cover ring-1 ring-line-strong" />
          <span className="font-display tracking-[0.2em] text-accent-strong">ARDEN</span>
        </div>
        <button aria-label="Abrir menu" onClick={() => setOpen(true)} className="rounded-md p-2 text-muted hover:bg-surface-2">
          <Menu className="h-5 w-5" />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-surface">
            <button aria-label="Fechar menu" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded-md p-2 text-muted hover:bg-surface-2">
              <X className="h-5 w-5" />
            </button>
            {brand}
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
