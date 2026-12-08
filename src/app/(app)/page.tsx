"use client";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardList, Gamepad2, HandCoins, Package, PackageCheck, PackageOpen, ScrollText, Swords, Users } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader, ErrorState, Loading, Empty } from "@/components/ui/states";
import { useApi } from "@/lib/client";
import { dateTime } from "@/lib/utils";

type Dashboard = {
  members: number;
  accounts: number;
  characters: number;
  items: number;
  available: number;
  loaned: number;
  pendingSubmissions: number;
  pendingLoanRequests: number;
  recent: { id: string; type: "LOAN" | "RETURN"; createdAt: string; itemName: string; characterName: string; memberName: string }[];
};

function Stat({ icon, label, value, accent, href }: { icon: ReactNode; label: string; value: number; accent?: string; href?: string }) {
  const box = "block rounded-lg border border-line bg-surface p-4" + (href ? " transition-colors hover:border-accent/60" : "");
  const Wrapper = ({ children }: { children: ReactNode }) => (href ? <Link href={href} className={box}>{children}</Link> : <div className={box}>{children}</div>);
  return (
    <Wrapper>
      <div className={`mb-3 ${accent ?? "text-accent"}`}>{icon}</div>
      <div className="font-display text-3xl text-ink">{value}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-muted">{label}</div>
    </Wrapper>
  );
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi<Dashboard>("/api/dashboard");

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Visão geral do clã" />
      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : data && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
            <Stat icon={<Users className="h-5 w-5" />} label="Membros" value={data.members} />
            <Stat icon={<Gamepad2 className="h-5 w-5" />} label="Contas" value={data.accounts} />
            <Stat icon={<Swords className="h-5 w-5" />} label="Personagens" value={data.characters} />
            <Stat icon={<Package className="h-5 w-5" />} label="Itens no baú" value={data.items} />
            <Stat icon={<PackageCheck className="h-5 w-5" />} label="Disponíveis" value={data.available} accent="text-ok" />
            <Stat icon={<PackageOpen className="h-5 w-5" />} label="Emprestados" value={data.loaned} accent="text-loan" />
            <Stat icon={<ClipboardList className="h-5 w-5" />} label="Inscrições pendentes" value={data.pendingSubmissions} accent={data.pendingSubmissions ? "text-loan" : undefined} href="/inscricoes" />
            <Stat icon={<HandCoins className="h-5 w-5" />} label="Pedidos pendentes" value={data.pendingLoanRequests} accent={data.pendingLoanRequests ? "text-loan" : undefined} href="/solicitacoes" />
          </div>

          <section>
            <h2 className="mb-3 font-display text-sm uppercase tracking-widest text-muted">Acesso rápido</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                { href: "/membros", label: "Gerenciar membros", icon: Users },
                { href: "/bau", label: "Abrir o baú", icon: Package },
                { href: "/historico", label: "Ver histórico", icon: ScrollText },
              ].map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} className="flex items-center gap-3 rounded-lg border border-line bg-surface p-4 text-sm transition-colors hover:border-accent/60 hover:text-accent-strong">
                  <Icon className="h-5 w-5 text-accent" /> {label}
                </Link>
              ))}
            </div>
          </section>

          <section>
            <h2 className="mb-3 font-display text-sm uppercase tracking-widest text-muted">Últimas movimentações</h2>
            <div className="rounded-lg border border-line bg-surface">
              {data.recent.length === 0 ? (
                <Empty icon={<ScrollText className="h-8 w-8" />} title="Nenhuma movimentação ainda">
                  Os empréstimos e devoluções do baú aparecerão aqui.
                </Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {data.recent.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                      {t.type === "LOAN" ? <ArrowUpFromLine className="h-4 w-4 shrink-0 text-loan" /> : <ArrowDownToLine className="h-4 w-4 shrink-0 text-ok" />}
                      <div className="min-w-0 flex-1">
                        <span className="font-medium">{t.itemName}</span>{" "}
                        <span className="text-muted">
                          {t.type === "LOAN" ? "emprestado a" : "devolvido por"} {t.characterName} ({t.memberName})
                        </span>
                      </div>
                      <time className="shrink-0 text-xs text-muted">{dateTime(t.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
