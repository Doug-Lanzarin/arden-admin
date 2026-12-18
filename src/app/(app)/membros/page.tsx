"use client";
import { useState } from "react";
import { ChevronRight, Eye, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { ConfirmModal } from "@/components/ui/modal";
import { SubclassBadge } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { MemberDetailModal, MemberFormModal } from "@/components/members/member-modals";
import { request, useApi, useDebounced, type CharacterDTO, type MemberDTO } from "@/lib/client";
import { formatPhone } from "@/lib/utils";

const COLLAPSED = 3;

type Row = { key: string; account: number; showAccount: boolean; char: CharacterDTO | null };

/** Uma linha por personagem, agrupadas por conta (conta vazia aparece com uma linha "sem personagens"). */
function buildRows(m: MemberDTO): Row[] {
  return m.accounts.flatMap((acc): Row[] => {
    const chars = m.characters.filter((c) => c.accountId === acc.id);
    if (chars.length === 0) return [{ key: acc.id, account: acc.number, showAccount: true, char: null }];
    return chars.map((c, i) => ({ key: c.id, account: acc.number, showAccount: i === 0, char: c }));
  });
}

export default function MembersPage() {
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const { data, error, loading, reload } = useApi<{ members: MemberDTO[] }>(`/api/members${q ? `?q=${encodeURIComponent(q)}` : ""}`);

  const [form, setForm] = useState<{ open: boolean; member: MemberDTO | null }>({ open: false, member: null });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [del, setDel] = useState<MemberDTO | null>(null);
  const [delError, setDelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  async function remove() {
    if (!del) return;
    setBusy(true);
    setDelError(null);
    try {
      await request(`/api/members/${del.id}`, { method: "DELETE" });
      toast.success("Membro excluído");
      setDel(null);
      reload();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Erro ao excluir");
    } finally {
      setBusy(false);
    }
  }

  const members = data?.members ?? [];

  return (
    <>
      <PageHeader
        title="Membros"
        subtitle="Pessoas do clã e seus personagens"
        actions={<Button variant="primary" onClick={() => setForm({ open: true, member: null })}><Plus className="h-4 w-4" /> Novo membro</Button>}
      />

      <div className="relative mb-4 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
        <Input className="pl-9" placeholder="Buscar por membro ou personagem…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar" />
      </div>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : members.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <Empty icon={<Users className="h-10 w-10" />} title={q ? "Nenhum resultado" : "Nenhum membro cadastrado"}>
            {q ? "Tente outro termo de busca." : "Cadastre o primeiro membro do clã para começar."}
          </Empty>
        </div>
      ) : (
        <>
        {/* Celular: lista simples; tudo (contas, personagens, editar, excluir) abre ao tocar */}
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface md:hidden">
          {members.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => setDetailId(m.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{m.name}</span>
                  <span className="block truncate text-xs text-muted">{m.characters.length} {m.characters.length === 1 ? "personagem" : "personagens"} · {m.accounts.length} {m.accounts.length === 1 ? "conta" : "contas"}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-hidden rounded-lg border border-line bg-surface md:block">
          <table className="w-full text-left">
            <thead className="hidden border-b border-line bg-surface-2 text-xs uppercase tracking-wider text-muted md:table-header-group">
              <tr>
                <th className="px-4 py-3 font-medium">Nome original</th>
                <th className="px-4 py-3 font-medium">Telefone</th>
                <th className="px-4 py-3 font-medium">Conta</th>
                <th className="px-4 py-3 font-medium">Personagem</th>
                <th className="px-4 py-3 font-medium">Subclasse</th>
                <th className="px-4 py-3 text-right font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.map((m) => {
                const ex = expanded.has(m.id);
                const rows = buildRows(m);
                const shown = ex ? rows : rows.slice(0, COLLAPSED);
                const hidden = rows.length - shown.length;
                const more = rows.length > COLLAPSED && (
                  <button onClick={() => toggle(m.id)} className="mt-0.5 text-xs text-accent hover:text-accent-strong">
                    {ex ? "Mostrar menos" : `+${hidden} mais`}
                  </button>
                );
                return (
                  <tr key={m.id} className="block px-4 py-3 align-top hover:bg-surface-2/50 md:table-row md:px-0 md:py-0">
                    <td className="block py-1 md:table-cell md:px-4 md:py-3">
                      <div className="font-medium">{m.name}</div>
                      <div className="mt-0.5 text-sm text-muted md:hidden">{formatPhone(m.phone)}</div>
                      <div className="text-xs text-muted">{m.accounts.length} {m.accounts.length === 1 ? "conta" : "contas"}</div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-sm md:table-cell">
                      <a href={`https://wa.me/${m.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer" className="hover:text-accent-strong">
                        {formatPhone(m.phone)}
                      </a>
                    </td>
                    {/* Desktop: três colunas alinhadas linha a linha */}
                    <td className="hidden px-4 py-3 md:table-cell">
                      {shown.map((r) => <div key={r.key} className="flex h-7 items-center text-sm text-accent-strong">{r.showAccount ? `Conta ${r.account}` : ""}</div>)}
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {shown.map((r) => <div key={r.key} className="flex h-7 items-center text-sm">{r.char ? r.char.name : <span className="text-muted">sem personagens</span>}</div>)}
                      {more}
                    </td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      {shown.map((r) => <div key={r.key} className="flex h-7 items-center">{r.char ? <SubclassBadge value={r.char.subclass} /> : <span className="text-muted">—</span>}</div>)}
                    </td>
                    {/* Celular: tudo numa lista só */}
                    <td className="block py-1 md:hidden">
                      {shown.map((r) => (
                        <div key={r.key} className="flex min-h-7 items-center gap-2 text-sm">
                          <span className="w-16 shrink-0 text-accent-strong">{r.showAccount ? `Conta ${r.account}` : ""}</span>
                          {r.char ? <><span className="truncate">{r.char.name}</span><SubclassBadge value={r.char.subclass} /></> : <span className="text-muted">sem personagens</span>}
                        </div>
                      ))}
                      {more}
                    </td>
                    <td className="block py-1 md:table-cell md:px-4 md:py-3">
                      <div className="flex justify-start gap-1 md:justify-end">
                        <Button size="icon" variant="ghost" aria-label={`Visualizar ${m.name}`} onClick={() => setDetailId(m.id)}><Eye className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Editar ${m.name}`} onClick={() => setForm({ open: true, member: m })}><Pencil className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" aria-label={`Excluir ${m.name}`} onClick={() => { setDelError(null); setDel(m); }}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}

      <MemberFormModal member={form.member} open={form.open} onClose={() => setForm({ open: false, member: null })} onSaved={reload} />
      <MemberDetailModal
        memberId={detailId}
        open={!!detailId}
        onClose={() => setDetailId(null)}
        onChanged={reload}
        onEdit={(m) => { setDetailId(null); setForm({ open: true, member: m }); }}
        onDelete={(m) => { setDetailId(null); setDelError(null); setDel(m); }}
      />
      <ConfirmModal
        open={!!del}
        onClose={() => setDel(null)}
        onConfirm={remove}
        title="Excluir membro"
        description={<>Excluir <strong className="text-ink">{del?.name}</strong> e todos os seus personagens? Esta ação não pode ser desfeita.</>}
        confirmLabel="Excluir"
        danger
        loading={busy}
        error={delError}
      />
    </>
  );
}
