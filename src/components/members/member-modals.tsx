"use client";
import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { SubclassBadge } from "@/components/ui/badges";
import { ApiError, request, type AccountDTO, type CharacterDTO, type MemberDTO, type Subclass } from "@/lib/client";
import { SUBCLASSES, SUBCLASS_LABEL } from "@/lib/constants";
import { dateTime, formatPhone } from "@/lib/utils";

/* ---------- Formulário de membro (criar/editar) ---------- */
export function MemberFormModal({ member, open, onClose, onSaved }: { member: MemberDTO | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({ name: member?.name ?? "", phone: member?.phone ?? "", notes: member?.notes ?? "" });
      setErrors({});
    }
  }, [open, member]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await request(member ? `/api/members/${member.id}` : "/api/members", { method: member ? "PATCH" : "POST", json: form });
      toast.success(member ? "Membro atualizado" : "Membro cadastrado");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast.error(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={member ? "Editar membro" : "Novo membro"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome original" error={errors.name}>
          <Input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
        </Field>
        <Field label="Telefone / WhatsApp" error={errors.phone} hint="Com código do país e DDD. Ex.: +55 11 99999-8888">
          <Input type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+55 11 99999-8888" />
        </Field>
        <Field label="Observações (opcional)" error={errors.notes}>
          <Textarea value={form.notes} maxLength={1000} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Formulário de personagem ---------- */
export function CharacterFormModal({ memberId, accounts: initialAccounts, defaultAccountId, character, open, onClose, onSaved }: { memberId: string; accounts: AccountDTO[]; defaultAccountId: string | null; character: CharacterDTO | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [accountId, setAccountId] = useState("");
  const [owner, setOwner] = useState(memberId);
  const [accounts, setAccounts] = useState<AccountDTO[]>(initialAccounts);
  const [members, setMembers] = useState<{ id: string; name: string }[]>([]);
  const [subclass, setSubclass] = useState<Subclass | "">("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(character?.name ?? "");
      setSubclass(character?.subclass ?? "");
      setAccountId(character?.accountId ?? defaultAccountId ?? initialAccounts[0]?.id ?? "");
      setOwner(memberId);
      setAccounts(initialAccounts);
      setErrors({});
      // editando: carrega a lista de membros para permitir mover o personagem
      if (character) request<{ members: { id: string; name: string }[] }>("/api/members").then((r) => setMembers(r.members)).catch(() => setMembers([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, character]);

  async function changeOwner(id: string) {
    setOwner(id);
    try {
      const { member } = await request<{ member: MemberDTO }>(`/api/members/${id}`);
      setAccounts(member.accounts);
      setAccountId(member.accounts[0]?.id ?? "");
    } catch {
      setErrors({ memberId: "Não consegui carregar as contas desse membro" });
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await request(character ? `/api/characters/${character.id}` : `/api/members/${memberId}/characters`, {
        method: character ? "PATCH" : "POST",
        json: { name, subclass, accountId, ...(character && owner !== memberId ? { memberId: owner } : {}) },
      });
      toast.success(character ? "Personagem atualizado" : "Personagem adicionado");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else setErrors({ name: err instanceof Error ? err.message : "Erro ao salvar" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={character ? "Editar personagem" : "Novo personagem"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome no jogo" error={errors.name}>
          <Input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        {character && members.length > 0 && (
          <Field label="Membro (dono do personagem)" error={errors.memberId}>
            <Select value={owner} onChange={(e) => void changeOwner(e.target.value)}>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Conta" error={errors.accountId}>
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>Conta {a.number}{a.label ? ` · ${a.label}` : ""}</option>)}
          </Select>
        </Field>
        <Field label="Subclasse" error={errors.subclass}>
          <Select value={subclass} onChange={(e) => setSubclass(e.target.value as Subclass)}>
            <option value="">Selecione…</option>
            {SUBCLASSES.map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
          </Select>
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Visualização do membro + gestão de personagens ---------- */
export function MemberDetailModal({ memberId, open, onClose, onChanged, onEdit, onDelete }: { memberId: string | null; open: boolean; onClose: () => void; onChanged: () => void; onEdit: (m: MemberDTO) => void; onDelete?: (m: MemberDTO) => void }) {
  const [member, setMember] = useState<MemberDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formChar, setFormChar] = useState<{ open: boolean; char: CharacterDTO | null; accountId: string | null }>({ open: false, char: null, accountId: null });
  const [delAccount, setDelAccount] = useState<AccountDTO | null>(null);
  const [editAccount, setEditAccount] = useState<AccountDTO | null>(null);
  const [accError, setAccError] = useState<string | null>(null);
  const [delChar, setDelChar] = useState<CharacterDTO | null>(null);
  const [delError, setDelError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    if (!memberId) return;
    try {
      setMember((await request<{ member: MemberDTO }>(`/api/members/${memberId}`)).member);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }
  useEffect(() => {
    if (open) {
      setMember(null);
      void load();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memberId]);

  async function removeChar() {
    if (!delChar) return;
    setBusy(true);
    setDelError(null);
    try {
      await request(`/api/characters/${delChar.id}`, { method: "DELETE" });
      toast.success("Personagem removido");
      setDelChar(null);
      await load();
      onChanged();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Erro ao remover");
    } finally {
      setBusy(false);
    }
  }

  async function addAccount() {
    if (!member) return;
    setBusy(true);
    try {
      const { account } = await request<{ account: AccountDTO }>(`/api/members/${member.id}/accounts`, { method: "POST" });
      toast.success(`Conta ${account.number} criada`);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao criar conta");
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    if (!delAccount) return;
    setBusy(true);
    setAccError(null);
    try {
      await request(`/api/accounts/${delAccount.id}`, { method: "DELETE" });
      toast.success("Conta excluída");
      setDelAccount(null);
      refresh();
    } catch (e) {
      setAccError(e instanceof Error ? e.message : "Erro ao excluir conta");
    } finally {
      setBusy(false);
    }
  }

  const refresh = () => {
    void load();
    onChanged();
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={member?.name ?? "Membro"} description="Detalhes do membro e seus personagens" wide>
        {loadError ? (
          <p className="text-sm text-danger">{loadError}</p>
        ) : !member ? (
          <p className="py-8 text-center text-sm text-muted">Carregando…</p>
        ) : (
          <div className="space-y-5">
            <div className="flex">
              <Button size="sm" className="w-full sm:w-auto" onClick={() => onEdit(member)}><Pencil className="h-3.5 w-3.5" /> Editar dados do membro</Button>
            </div>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Telefone</dt>
                <dd className="mt-0.5">{formatPhone(member.phone)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wider text-muted">Cadastrado em</dt>
                <dd className="mt-0.5">{dateTime(member.createdAt)}</dd>
              </div>
              {member.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-xs uppercase tracking-wider text-muted">Observações</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap">{member.notes}</dd>
                </div>
              )}
            </dl>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm uppercase tracking-widest text-muted">
                  Contas <span className="normal-case tracking-normal">({member.accounts.length})</span>
                </h3>
                <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={addAccount} loading={busy}>
                  <UserPlus className="h-3.5 w-3.5" /> Nova conta
                </Button>
              </div>
              {member.accounts.map((acc) => {
                const chars = member.characters.filter((c) => c.accountId === acc.id);
                return (
                  <section key={acc.id} className="rounded-md border border-line">
                    <header className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2">
                      <h4 className="font-medium text-accent-strong">Conta {acc.number}{acc.label ? <span className="font-normal text-muted"> · {acc.label}</span> : null}</h4>
                      <span className="flex gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Editar Conta ${acc.number}`} onClick={() => setEditAccount(acc)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button size="sm" variant="primary" onClick={() => setFormChar({ open: true, char: null, accountId: acc.id })}>
                          <Plus className="h-3.5 w-3.5" /> Personagem
                        </Button>
                        <Button size="icon" variant="ghost" aria-label={`Excluir Conta ${acc.number}`} onClick={() => { setAccError(null); setDelAccount(acc); }}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    </header>
                    {chars.length === 0 ? (
                      <p className="p-3 text-center text-sm text-muted">Nenhum personagem nesta conta.</p>
                    ) : (
                      <ul className="divide-y divide-line">
                        {chars.map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                            <span className="font-medium">{c.name}</span>
                            <SubclassBadge value={c.subclass} />
                            {c.heldItems && c.heldItems.length > 0 && (
                              <span className="text-xs text-loan">com: {c.heldItems.map((i) => i.name).join(", ")}</span>
                            )}
                            <span className="ml-auto flex gap-1">
                              <Button size="icon" variant="ghost" aria-label={`Editar ${c.name}`} onClick={() => setFormChar({ open: true, char: c, accountId: c.accountId })}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="icon" variant="ghost" aria-label={`Remover ${c.name}`} onClick={() => { setDelError(null); setDelChar(c); }}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>
            {onDelete && (
              <div className="border-t border-line pt-3">
                <Button variant="ghost" className="text-danger" onClick={() => onDelete(member)}><Trash2 className="h-4 w-4" /> Excluir membro</Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      <AccountLabelModal account={editAccount} onClose={() => setEditAccount(null)} onSaved={refresh} />
      {member && (
        <CharacterFormModal memberId={member.id} accounts={member.accounts} defaultAccountId={formChar.accountId} character={formChar.char} open={formChar.open} onClose={() => setFormChar({ open: false, char: null, accountId: null })} onSaved={refresh} />
      )}
      <ConfirmModal
        open={!!delChar}
        onClose={() => setDelChar(null)}
        onConfirm={removeChar}
        title="Remover personagem"
        description={<>Remover <strong className="text-ink">{delChar?.name}</strong>? Esta ação não pode ser desfeita.</>}
        confirmLabel="Remover"
        danger
        loading={busy}
        error={delError}
      />
      <ConfirmModal
        open={!!delAccount}
        onClose={() => setDelAccount(null)}
        onConfirm={removeAccount}
        title="Excluir conta"
        description={<>Excluir a <strong className="text-ink">Conta {delAccount?.number}</strong>? Só é possível se ela não tiver personagens.</>}
        confirmLabel="Excluir"
        danger
        loading={busy}
        error={accError}
      />
    </>
  );
}

/* ---------- Edição direta de um personagem (carrega o membro dono) ---------- */
export function CharacterEditModal({ character, onClose, onSaved }: { character: { id: string; memberId: string } | null; onClose: () => void; onSaved: () => void }) {
  const [member, setMember] = useState<MemberDTO | null>(null);
  useEffect(() => {
    setMember(null);
    if (character) request<{ member: MemberDTO }>(`/api/members/${character.memberId}`).then((r) => setMember(r.member)).catch(() => setMember(null));
  }, [character]);
  const char = member?.characters.find((c) => c.id === character?.id) ?? null;
  if (!character || !member || !char) return null;
  return <CharacterFormModal memberId={member.id} accounts={member.accounts} defaultAccountId={char.accountId} character={char} open onClose={onClose} onSaved={onSaved} />;
}

/* ---------- Apelido da conta ---------- */
function AccountLabelModal({ account, onClose, onSaved }: { account: AccountDTO | null; onClose: () => void; onSaved: () => void }) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setLabel(account?.label ?? ""); setError(null); }, [account]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!account) return;
    setBusy(true);
    try {
      await request(`/api/accounts/${account.id}`, { method: "PATCH", json: { label } });
      toast.success("Conta atualizada");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={!!account} onClose={onClose} title={account ? `Editar Conta ${account.number}` : "Conta"}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Apelido da conta (opcional)" error={error ?? undefined}>
          <Input value={label} maxLength={60} placeholder="ex.: login ou conta do PvP" onChange={(e) => setLabel(e.target.value)} autoFocus />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Salvar</Button>
        </div>
      </form>
    </Modal>
  );
}
