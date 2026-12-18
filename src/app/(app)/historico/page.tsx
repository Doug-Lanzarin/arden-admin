"use client";
import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight, ImageOff, ScrollText, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { SubclassBadge } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { useApi, useDebounced, type TransactionDTO } from "@/lib/client";
import { dateTime } from "@/lib/utils";

type Res = { transactions: TransactionDTO[]; total: number; page: number; pageSize: number };

function TypeLabel({ type }: { type: "LOAN" | "RETURN" }) {
  return type === "LOAN" ? (
    <span className="inline-flex items-center gap-1.5 text-loan"><ArrowUpFromLine className="h-3.5 w-3.5" /> Empréstimo</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-ok"><ArrowDownToLine className="h-3.5 w-3.5" /> Devolução</span>
  );
}

export default function HistoryPage() {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  useEffect(() => setPage(1), [q, type]);

  const params = new URLSearchParams({ page: String(page) });
  if (q) params.set("q", q);
  if (type) params.set("type", type);
  const { data, error, loading, reload } = useApi<Res>(`/api/vault/transactions?${params}`);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader title="Histórico" subtitle="Registro permanente de empréstimos e devoluções do baú" />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 sm:min-w-52 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Item, membro ou personagem…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar no histórico" />
        </div>
        <Select className="w-44" value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo de movimentação">
          <option value="">Todas</option>
          <option value="LOAN">Empréstimos</option>
          <option value="RETURN">Devoluções</option>
        </Select>
      </div>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : !data || data.transactions.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <Empty icon={<ScrollText className="h-10 w-10" />} title="Nenhuma movimentação encontrada">
            {q || type ? "Ajuste os filtros." : "Quando um item for emprestado ou devolvido, o registro aparecerá aqui."}
          </Empty>
        </div>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {data.transactions.map((t) => (
              <li key={t.id} className="rounded-lg border border-line bg-surface p-3 text-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-bg/70">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t.item.imageUrl ? <img src={t.item.imageUrl} alt="" className="h-full w-full object-contain" /> : <ImageOff className="h-4 w-4 text-line-strong" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{t.item.name}</p>
                    <p className="mt-0.5 text-xs text-muted">{dateTime(t.createdAt)}</p>
                  </div>
                  <TypeLabel type={t.type} />
                </div>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                  <span className="text-ink">{t.character.name}</span> <SubclassBadge value={t.character.subclass} /> · {t.member.name}
                </p>
                {t.notes && <p className="mt-1 text-xs text-muted">{t.notes}</p>}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-lg border border-line bg-surface md:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line bg-surface-2 text-xs uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Data e hora</th>
                  <th className="px-4 py-3 font-medium">Item</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Membro</th>
                  <th className="px-4 py-3 font-medium">Personagem</th>
                  <th className="px-4 py-3 font-medium">Observações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.transactions.map((t) => (
                  <tr key={t.id} className="hover:bg-surface-2/50">
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">{dateTime(t.createdAt)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-bg/70">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {t.item.imageUrl ? <img src={t.item.imageUrl} alt="" className="h-full w-full object-cover" /> : <ImageOff className="h-3.5 w-3.5 text-line-strong" />}
                        </div>
                        <span className="font-medium">{t.item.name}</span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5"><TypeLabel type={t.type} /></td>
                    <td className="px-4 py-2.5">{t.member.name}</td>
                    <td className="px-4 py-2.5"><div className="flex flex-wrap items-center gap-2">{t.character.name} <SubclassBadge value={t.character.subclass} /></div></td>
                    <td className="max-w-56 px-4 py-2.5 text-muted">{t.notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-muted">
            <span>{data.total} registro(s)</span>
            <div className="flex items-center gap-2">
              <Button size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
              <span>Página {page} de {pages}</span>
              <Button size="icon" aria-label="Próxima página" disabled={page >= pages} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
