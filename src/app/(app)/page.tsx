"use client";
import Link from "next/link";
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronRight, ClipboardList, Gamepad2, HandCoins, Package, ScrollText, Swords, Users } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader, ErrorState, Loading, Empty } from "@/components/ui/states";
import { useApi } from "@/lib/client";
import { CLASS_GROUPS, CLASS_LABEL, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "@/lib/constants";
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
  itemsByClass: { classGroup: ClassGroupValue | null; status: "AVAILABLE" | "LOANED"; count: number }[];
  charactersBySubclass: { subclass: SubclassValue; count: number }[];
  loanedNow: { id: string; itemName: string; loanedAt: string | null; characterName: string; memberName: string }[];
  recent: { id: string; type: "LOAN" | "RETURN"; createdAt: string; itemName: string; characterName: string; memberName: string }[];
};

const CLASS_BAR: Record<ClassGroupValue, string> = { GUERREIRO: "bg-red-500/80", ARQUEIRO: "bg-emerald-500/80", FEITICEIRO: "bg-purple-500/80" };
const LATE_DAYS = 7; // empréstimo "antigo": destaca em laranja

const daysSince = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)) : 0);

function Card({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-line bg-surface">
      <header className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-display text-sm uppercase tracking-widest text-muted">{title}</h2>
        {action}
      </header>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Attention({ icon, label, value, href }: { icon: ReactNode; label: string; value: number; href: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 rounded-xl border border-loan/50 bg-loan/10 p-4 transition-colors hover:border-loan">
      <span className="text-loan">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-2xl leading-none text-ink">{value}</span>
        <span className="mt-1 block text-sm text-muted">{label}</span>
      </span>
      <ChevronRight className="h-5 w-5 shrink-0 text-loan" />
    </Link>
  );
}

function Mini({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-bg/40 p-3">
      <div className="flex items-center gap-1.5 text-accent">{icon}<span className="text-[11px] uppercase tracking-wider text-muted">{label}</span></div>
      <div className="mt-1 font-display text-2xl text-ink">{value}</div>
    </div>
  );
}

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi<Dashboard>("/api/dashboard");

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Visão geral do clã" />
      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : data && <Content d={data} />}
    </>
  );
}

function Content({ d }: { d: Dashboard }) {
  const pct = d.items ? Math.round((d.available / d.items) * 100) : 0;
  const itemsBy = (g: ClassGroupValue | null, status: "AVAILABLE" | "LOANED") => d.itemsByClass.filter((x) => x.classGroup === g && x.status === status).reduce((n, x) => n + x.count, 0);
  const charsByClass = (g: ClassGroupValue) => d.charactersBySubclass.filter((x) => SUBCLASS_PARENT[x.subclass] === g).reduce((n, x) => n + x.count, 0);
  const maxChars = Math.max(1, ...CLASS_GROUPS.map(charsByClass));
  const noClass = { available: itemsBy(null, "AVAILABLE"), loaned: itemsBy(null, "LOANED") };
  const lateCount = d.loanedNow.filter((l) => daysSince(l.loanedAt) >= LATE_DAYS).length;

  return (
    <div className="space-y-5">
      {/* O que precisa de ação */}
      {d.pendingSubmissions + d.pendingLoanRequests > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {d.pendingSubmissions > 0 && <Attention icon={<ClipboardList className="h-6 w-6" />} label={d.pendingSubmissions === 1 ? "inscrição aguardando aprovação" : "inscrições aguardando aprovação"} value={d.pendingSubmissions} href="/inscricoes" />}
          {d.pendingLoanRequests > 0 && <Attention icon={<HandCoins className="h-6 w-6" />} label={d.pendingLoanRequests === 1 ? "pedido de empréstimo aguardando" : "pedidos de empréstimo aguardando"} value={d.pendingLoanRequests} href="/solicitacoes" />}
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-ok">
          <CheckCircle2 className="h-4 w-4" /> Tudo em dia: nenhuma inscrição ou pedido pendente.
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Baú */}
        <Card title="Baú do clã" action={<Link href="/bau" className="text-xs text-accent hover:text-accent-strong">Abrir baú →</Link>}>
          <div className="flex items-end justify-between">
            <div>
              <div className="font-display text-4xl leading-none text-ink">{d.items}</div>
              <div className="mt-1 text-xs uppercase tracking-wider text-muted">itens no baú</div>
            </div>
            <div className="text-right text-sm">
              <div className="text-ok">{d.available} disponíveis</div>
              <div className="text-loan">{d.loaned} emprestados</div>
            </div>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-loan/30" role="img" aria-label={`${pct}% dos itens disponíveis`}>
            <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${pct}%` }} />
          </div>
          <ul className="mt-4 grid grid-cols-3 gap-2 text-center">
            {CLASS_GROUPS.map((g) => (
              <li key={g} className="rounded-lg border border-line bg-bg/40 px-2 py-2.5">
                <div className="text-xs text-muted">{CLASS_LABEL[g]}</div>
                <div className="mt-0.5 font-display text-xl text-ink">{itemsBy(g, "AVAILABLE") + itemsBy(g, "LOANED")}</div>
                <div className="text-[11px] text-muted"><span className="text-ok">{itemsBy(g, "AVAILABLE")}</span> livres · <span className="text-loan">{itemsBy(g, "LOANED")}</span> fora</div>
              </li>
            ))}
          </ul>
          {noClass.available + noClass.loaned > 0 && <p className="mt-2 text-xs text-muted">+ {noClass.available + noClass.loaned} item(ns) sem classe</p>}
        </Card>

        {/* Clã */}
        <Card title="O clã" action={<Link href="/membros" className="text-xs text-accent hover:text-accent-strong">Ver membros →</Link>}>
          <div className="grid grid-cols-3 gap-2">
            <Mini icon={<Users className="h-4 w-4" />} label="Membros" value={d.members} />
            <Mini icon={<Gamepad2 className="h-4 w-4" />} label="Contas" value={d.accounts} />
            <Mini icon={<Swords className="h-4 w-4" />} label="Chars" value={d.characters} />
          </div>
          <h3 className="mb-2 mt-4 text-xs uppercase tracking-wider text-muted">Personagens por classe</h3>
          <ul className="space-y-2.5">
            {CLASS_GROUPS.map((g) => {
              const n = charsByClass(g);
              return (
                <li key={g} className="flex items-center gap-3 text-sm">
                  <span className="w-24 shrink-0 text-muted">{CLASS_LABEL[g]}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-line/60"><span className={`block h-full rounded-full ${CLASS_BAR[g]}`} style={{ width: `${(n / maxChars) * 100}%` }} /></span>
                  <span className="w-8 shrink-0 text-right tabular-nums text-ink">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Emprestados agora */}
        <Card title={`Emprestados agora${lateCount ? ` · ${lateCount} há ${LATE_DAYS}+ dias` : ""}`} action={d.loaned > d.loanedNow.length ? <Link href="/bau" className="text-xs text-accent hover:text-accent-strong">Ver todos ({d.loaned}) →</Link> : undefined}>
          {d.loanedNow.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">Nenhum item emprestado no momento.</p>
          ) : (
            <ul className="-my-1 divide-y divide-line">
              {d.loanedNow.map((l) => {
                const days = daysSince(l.loanedAt);
                return (
                  <li key={l.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{l.itemName}</div>
                      <div className="truncate text-xs text-muted">{l.characterName} · {l.memberName}</div>
                    </div>
                    <span className={`shrink-0 rounded border px-2 py-0.5 text-xs ${days >= LATE_DAYS ? "border-loan/50 bg-loan/10 text-loan" : "border-line text-muted"}`}>
                      {days === 0 ? "hoje" : `${days} d`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Últimas movimentações */}
        <Card title="Últimas movimentações" action={<Link href="/historico" className="text-xs text-accent hover:text-accent-strong">Histórico →</Link>}>
          {d.recent.length === 0 ? (
            <Empty icon={<ScrollText className="h-8 w-8" />} title="Nenhuma movimentação ainda">
              Os empréstimos e devoluções do baú aparecerão aqui.
            </Empty>
          ) : (
            <ul className="-my-1 divide-y divide-line">
              {d.recent.map((t) => (
                <li key={t.id} className="flex items-start gap-3 py-2.5 text-sm">
                  <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${t.type === "LOAN" ? "bg-loan/15 text-loan" : "bg-ok/15 text-ok"}`}>
                    {t.type === "LOAN" ? <ArrowUpFromLine className="h-3.5 w-3.5" /> : <ArrowDownToLine className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{t.itemName}</div>
                    <div className="truncate text-xs text-muted">{t.type === "LOAN" ? "emprestado a" : "devolvido por"} {t.characterName} · {t.memberName}</div>
                    <time className="mt-0.5 block text-xs text-muted/80 sm:hidden">{dateTime(t.createdAt)}</time>
                  </div>
                  <time className="hidden shrink-0 text-xs text-muted sm:block">{dateTime(t.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Atalhos */}
      <nav aria-label="Acesso rápido" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { href: "/bau", label: "Baú", icon: Package },
          { href: "/membros", label: "Membros", icon: Users },
          { href: "/personagens", label: "Personagens", icon: Swords },
          { href: "/historico", label: "Histórico", icon: ScrollText },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex items-center justify-center gap-2 rounded-lg border border-line bg-surface py-3 text-sm transition-colors hover:border-accent/60 hover:text-accent-strong">
            <Icon className="h-4 w-4 text-accent" /> {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
