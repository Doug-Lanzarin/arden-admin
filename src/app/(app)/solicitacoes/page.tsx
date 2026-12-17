"use client";
import { useState } from "react";
import { AlertTriangle, Check, HandCoins, ImageOff, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";
import { ConfirmModal } from "@/components/ui/modal";
import { SubclassBadge } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { request, useApi, type Subclass } from "@/lib/client";
import { cn, dateTime, formatPhone } from "@/lib/utils";

type Status = "PENDING" | "APPROVED" | "REJECTED";
type Match = { id: string; name: string; subclass: Subclass; account: { number: number }; member: { name: string } };
type LoanReq = {
  id: string;
  characterName: string;
  phone: string | null;
  notes: string | null;
  status: Status;
  createdAt: string;
  item: { id: string; name: string; imageUrl: string | null; status: "AVAILABLE" | "LOANED" };
  matches: Match[];
};

const TABS: { value: Status; label: string }[] = [
  { value: "PENDING", label: "Pendentes" },
  { value: "APPROVED", label: "Aprovadas" },
  { value: "REJECTED", label: "Recusadas" },
];

export default function LoanRequestsPage() {
  const [tab, setTab] = useState<Status>("PENDING");
  const { data, error, loading, reload } = useApi<{ requests: LoanReq[] }>(`/api/loan-requests?status=${tab}`);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [del, setDel] = useState<LoanReq | null>(null);
  const [delError, setDelError] = useState<string | null>(null);

  async function act(r: LoanReq, action: "approve" | "reject") {
    setBusyId(r.id);
    try {
      await request(`/api/loan-requests/${r.id}/${action}`, { method: "POST", json: action === "approve" ? { characterId: pick[r.id] || undefined } : undefined });
      toast.success(action === "approve" ? `${r.item.name} emprestado a ${r.characterName}` : "Pedido recusado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusyId(null);
      reload();
      window.dispatchEvent(new Event("submissions-changed"));
    }
  }

  async function remove() {
    if (!del) return;
    setDelError(null);
    try {
      await request(`/api/loan-requests/${del.id}`, { method: "DELETE" });
      setDel(null);
      reload();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Erro ao excluir");
    }
  }

  const list = data?.requests ?? [];
  return (
    <>
      <PageHeader title="Pedidos de empréstimo" subtitle="Pedidos feitos pela página pública do baú, aguardando sua aprovação" />
      <div className="mb-4 flex w-fit rounded-md border border-line-strong p-0.5" role="tablist">
        {TABS.map((t) => (
          <button key={t.value} role="tab" aria-selected={tab === t.value} onClick={() => setTab(t.value)}
            className={cn("rounded px-4 py-1.5 text-sm transition-colors", tab === t.value ? "bg-accent/15 text-accent-strong" : "text-muted hover:text-ink")}>
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : list.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <Empty icon={<HandCoins className="h-10 w-10" />} title={tab === "PENDING" ? "Nenhum pedido pendente" : "Nada por aqui"}>
            {tab === "PENDING" ? "Compartilhe o link do catálogo público (em Configurações) para receber pedidos." : undefined}
          </Empty>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((r) => {
            const unavailable = r.status === "PENDING" && r.item.status !== "AVAILABLE";
            const noMatch = r.matches.length === 0;
            const ambiguous = r.matches.length > 1;
            const blocked = unavailable || noMatch || (ambiguous && !pick[r.id]);
            return (
              <li key={r.id} className="rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-black/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.item.imageUrl ? <img src={r.item.imageUrl} alt="" className="h-full w-full object-contain" /> : <ImageOff className="h-5 w-5 text-line-strong" />}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-medium">{r.item.name}</h2>
                      <p className="text-sm text-muted">Personagem pedido: <strong className="text-ink">{r.characterName}</strong></p>
                      {r.phone && <p className="text-sm text-muted">Telefone: <strong className="text-ink">{formatPhone(r.phone)}</strong></p>}
                      {r.notes && <p className="mt-0.5 text-sm text-muted">“{r.notes}”</p>}
                      <p className="mt-0.5 text-xs text-muted">Enviado em {dateTime(r.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    {r.status === "PENDING" ? (
                      <>
                        <Button variant="primary" size="sm" loading={busyId === r.id} disabled={blocked} onClick={() => act(r, "approve")}><Check className="h-3.5 w-3.5" /> Aprovar</Button>
                        <Button variant="danger" size="sm" disabled={busyId === r.id} onClick={() => act(r, "reject")}><X className="h-3.5 w-3.5" /> Recusar</Button>
                      </>
                    ) : (
                      <Button size="icon" variant="ghost" aria-label="Excluir pedido" onClick={() => { setDelError(null); setDel(r); }}><Trash2 className="h-4 w-4" /></Button>
                    )}
                  </div>
                </div>
                {r.status === "PENDING" && (
                  <div className="mt-3 space-y-2 text-sm">
                    {unavailable && <p className="flex items-center gap-2 text-loan"><AlertTriangle className="h-4 w-4 shrink-0" /> Este item já está emprestado. Recuse o pedido.</p>}
                    {noMatch && <p className="flex items-center gap-2 text-loan"><AlertTriangle className="h-4 w-4 shrink-0" /> Nenhum personagem cadastrado com este nome.</p>}
                    {r.matches.length === 1 && <p className="flex flex-wrap items-center gap-2 text-muted">Será emprestado a <strong className="text-ink">{r.matches[0].name}</strong> <SubclassBadge value={r.matches[0].subclass} /> · {r.matches[0].member.name} · Conta {r.matches[0].account.number}</p>}
                    {ambiguous && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex items-center gap-2 text-loan"><AlertTriangle className="h-4 w-4" /> Mais de um personagem com este nome:</span>
                        <Select aria-label="Escolher personagem" className="w-auto" value={pick[r.id] ?? ""} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })}>
                          <option value="">Escolha…</option>
                          {r.matches.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.member.name} · Conta {m.account.number}</option>)}
                        </Select>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmModal open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Excluir pedido"
        description="Excluir este pedido da lista? Empréstimos já feitos continuam no histórico." confirmLabel="Excluir" danger error={delError} />
    </>
  );
}
