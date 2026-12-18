"use client";
import { useState } from "react";
import { ChevronRight, Pencil, Search, Swords } from "lucide-react";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input, Select } from "@/components/ui/field";
import { SubclassBadge } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CharacterEditModal, MemberDetailModal, MemberFormModal } from "@/components/members/member-modals";
import { useApi, useDebounced, type CharacterListDTO, type MemberDTO } from "@/lib/client";
import { CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, SUBCLASS_LABEL, SUBCLASS_PARENT, type ClassGroupValue, type SubclassValue } from "@/lib/constants";

export default function CharactersPage() {
  const [search, setSearch] = useState("");
  const [classGroup, setClassGroup] = useState<ClassGroupValue | "">("");
  const [subclass, setSubclass] = useState<SubclassValue | "">("");
  const [memberId, setMemberId] = useState("");
  const [holding, setHolding] = useState("");
  const q = useDebounced(search.trim());

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (classGroup) params.set("classGroup", classGroup);
  if (subclass) params.set("subclass", subclass);
  if (memberId) params.set("memberId", memberId);
  if (holding) params.set("holding", holding);
  const { data, error, loading, reload } = useApi<{ characters: CharacterListDTO[] }>(`/api/characters?${params}`);
  const members = useApi<{ members: MemberDTO[] }>("/api/members");

  const [detailId, setDetailId] = useState<string | null>(null);
  const [editMember, setEditMember] = useState<MemberDTO | null>(null);
  const [detailChar, setDetailChar] = useState<CharacterListDTO | null>(null);
  const [editChar, setEditChar] = useState<{ id: string; memberId: string } | null>(null);

  const list = data?.characters ?? [];
  const filtered = !!(q || classGroup || subclass || memberId || holding);
  const effectiveClass = subclass ? SUBCLASS_PARENT[subclass] : classGroup;

  return (
    <>
      <PageHeader title="Personagens" subtitle="Todos os personagens do clã" />

      <FilterBar
        active={[classGroup, subclass, memberId, holding].filter(Boolean).length}
        search={
        <div className="relative min-w-0 flex-1 sm:min-w-56 sm:max-w-[16rem]">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
          <Input className="pl-9" placeholder="Buscar personagem…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar personagem" />
        </div>
        }
      >
        <Select className="w-40" value={classGroup} onChange={(e) => { const v = e.target.value as ClassGroupValue | ""; setClassGroup(v); if (subclass && SUBCLASS_PARENT[subclass] !== v) setSubclass(""); }} aria-label="Filtrar por classe">
          <option value="">Todas as classes</option>
          {CLASS_GROUPS.map((c) => <option key={c} value={c}>{CLASS_LABEL[c]}</option>)}
        </Select>
        <Select className="w-52" value={subclass} onChange={(e) => { const v = e.target.value as SubclassValue | ""; setSubclass(v); if (v) setClassGroup(SUBCLASS_PARENT[v]); }} aria-label="Filtrar por subclasse">
          <option value="">Todas as subclasses</option>
          {CLASS_GROUPS.map((c) => (
            <optgroup key={c} label={CLASS_LABEL[c]}>
              {CLASS_SUBCLASSES[c].map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
            </optgroup>
          ))}
        </Select>
        <Select className="w-48" value={memberId} onChange={(e) => setMemberId(e.target.value)} aria-label="Filtrar por membro">
          <option value="">Todos os membros</option>
          {members.data?.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </Select>
        <Select className="w-48" value={holding} onChange={(e) => setHolding(e.target.value)} aria-label="Filtrar por itens do baú">
          <option value="">Com ou sem itens</option>
          <option value="yes">Com item emprestado</option>
          <option value="no">Sem item emprestado</option>
        </Select>
      </FilterBar>

      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : list.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface">
          <Empty icon={<Swords className="h-10 w-10" />} title={filtered ? "Nenhum personagem encontrado" : "Nenhum personagem cadastrado"}>
            {filtered ? "Ajuste os filtros para ver outros personagens." : "Adicione personagens pela aba Membros."}
          </Empty>
        </div>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted" aria-live="polite">
            {list.length} {list.length === 1 ? "personagem" : "personagens"}
            {effectiveClass && <> · {CLASS_LABEL[effectiveClass]}</>}
          </p>
          {/* Celular: lista simples; os detalhes abrem ao tocar */}
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface md:hidden">
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => setDetailChar(c)} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.name}</span>
                    <span className="block truncate text-xs text-muted">{c.member.name}</span>
                  </span>
                  {c.heldItems.length > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-loan" aria-label="Com item emprestado" />}
                  <SubclassBadge value={c.subclass} />
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
                </button>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-hidden rounded-lg border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="hidden border-b border-line bg-surface-2 text-xs uppercase tracking-wider text-muted md:table-header-group">
                <tr>
                  <th className="px-4 py-3 font-medium">Personagem</th>
                  <th className="px-4 py-3 font-medium">Classe</th>
                  <th className="px-4 py-3 font-medium">Subclasse</th>
                  <th className="px-4 py-3 font-medium">Membro</th>
                  <th className="px-4 py-3 font-medium">Conta</th>
                  <th className="px-4 py-3 font-medium">Item do baú</th>
                  <th className="px-4 py-3 font-medium"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((c) => (
                  <tr key={c.id} className="relative block px-4 py-3 hover:bg-surface-2/50 md:table-row md:px-0 md:py-0">
                    <td className="block py-0.5 font-medium md:table-cell md:px-4 md:py-3">{c.name}</td>
                    <td className="hidden px-4 py-3 text-muted md:table-cell">{CLASS_LABEL[SUBCLASS_PARENT[c.subclass]]}</td>
                    <td className="block py-0.5 md:table-cell md:px-4 md:py-3">
                      <SubclassBadge value={c.subclass} />
                    </td>
                    <td className="block py-0.5 md:table-cell md:px-4 md:py-3">
                      <button onClick={() => setDetailId(c.member.id)} className="text-left hover:text-accent-strong hover:underline">{c.member.name}</button>
                      <span className="text-muted md:hidden"> · Conta {c.account.number}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-accent-strong md:table-cell">Conta {c.account.number}</td>
                    <td className="block py-0.5 md:table-cell md:px-4 md:py-3">
                      {c.heldItems.length === 0 ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded border border-loan/40 bg-loan/10 px-2 py-0.5 text-xs font-medium text-loan">
                          <span className="h-1.5 w-1.5 rounded-full bg-loan" />
                          {c.heldItems.length === 1 ? "Com item" : `Com ${c.heldItems.length} itens`}
                        </span>
                      )}
                    </td>
                    <td className="absolute right-2 top-2 md:static md:table-cell md:px-4 md:py-3">
                      <Button size="icon" variant="ghost" aria-label={`Editar ${c.name}`} onClick={() => setEditChar({ id: c.id, memberId: c.member.id })}><Pencil className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <MemberDetailModal
        memberId={detailId}
        open={!!detailId}
        onClose={() => setDetailId(null)}
        onChanged={reload}
        onEdit={(m) => { setDetailId(null); setEditMember(m); }}
      />
      <Modal open={!!detailChar} onClose={() => setDetailChar(null)} title={detailChar?.name ?? ""}>
        {detailChar && (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div><dt className="text-xs uppercase tracking-wider text-muted">Subclasse</dt><dd className="mt-1 flex flex-wrap items-center gap-1.5"><SubclassBadge value={detailChar.subclass} /><span className="text-muted">{CLASS_LABEL[SUBCLASS_PARENT[detailChar.subclass]]}</span></dd></div>
              <div><dt className="text-xs uppercase tracking-wider text-muted">Conta</dt><dd className="mt-1 text-accent-strong">Conta {detailChar.account.number}</dd></div>
              <div className="col-span-2"><dt className="text-xs uppercase tracking-wider text-muted">Membro</dt><dd className="mt-1">{detailChar.member.name}</dd></div>
              <div className="col-span-2"><dt className="text-xs uppercase tracking-wider text-muted">Itens do baú</dt>
                <dd className="mt-1">{detailChar.heldItems.length === 0 ? <span className="text-muted">Nenhum item emprestado</span> : <ul className="space-y-1">{detailChar.heldItems.map((i) => <li key={i.id} className="text-loan">{i.name}</li>)}</ul>}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              <Button variant="primary" onClick={() => { const c = detailChar; setDetailChar(null); setEditChar({ id: c.id, memberId: c.member.id }); }}><Pencil className="h-4 w-4" /> Editar personagem</Button>
              <Button onClick={() => { const c = detailChar; setDetailChar(null); setDetailId(c.member.id); }}>Ver membro</Button>
            </div>
          </div>
        )}
      </Modal>
      <CharacterEditModal character={editChar} onClose={() => setEditChar(null)} onSaved={() => { reload(); members.reload(); }} />
      <MemberFormModal member={editMember} open={!!editMember} onClose={() => setEditMember(null)} onSaved={() => { reload(); members.reload(); }} />
    </>
  );
}
