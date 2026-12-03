"use client";
import { useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { SubclassBadge } from "@/components/ui/badges";
import { ApiError, request, type CharacterDTO, type MemberDTO, type Subclass } from "@/lib/client";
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
function CharacterFormModal({ memberId, character, open, onClose, onSaved }: { memberId: string; character: CharacterDTO | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [subclass, setSubclass] = useState<Subclass | "">("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(character?.name ?? "");
      setSubclass(character?.subclass ?? "");
      setErrors({});
    }
  }, [open, character]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await request(character ? `/api/characters/${character.id}` : `/api/members/${memberId}/characters`, {
        method: character ? "PATCH" : "POST",
        json: { name, subclass },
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
export function MemberDetailModal({ memberId, open, onClose, onChanged, onEdit }: { memberId: string | null; open: boolean; onClose: () => void; onChanged: () => void; onEdit: (m: MemberDTO) => void }) {
  const [member, setMember] = useState<MemberDTO | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formChar, setFormChar] = useState<{ open: boolean; char: CharacterDTO | null }>({ open: false, char: null });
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

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-sm uppercase tracking-widest text-muted">Personagens ({member.characters.length})</h3>
                <Button size="sm" variant="primary" onClick={() => setFormChar({ open: true, char: null })}>
                  <Plus className="h-3.5 w-3.5" /> Adicionar
                </Button>
              </div>
              {member.characters.length === 0 ? (
                <p className="rounded-md border border-dashed border-line-strong p-4 text-center text-sm text-muted">Nenhum personagem cadastrado.</p>
              ) : (
                <ul className="divide-y divide-line rounded-md border border-line">
                  {member.characters.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
                      <span className="font-medium">{c.name}</span>
                      <SubclassBadge value={c.subclass} />
                      {c.heldItems && c.heldItems.length > 0 && (
                        <span className="text-xs text-gold-strong">com: {c.heldItems.map((i) => i.name).join(", ")}</span>
                      )}
                      <span className="ml-auto flex gap-1">
                        <Button size="icon" variant="ghost" aria-label={`Editar ${c.name}`} onClick={() => setFormChar({ open: true, char: c })}>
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
            </div>
            <div className="flex justify-end">
              <Button onClick={() => onEdit(member)}><Pencil className="h-4 w-4" /> Editar dados do membro</Button>
            </div>
          </div>
        )}
      </Modal>

      {member && (
        <CharacterFormModal memberId={member.id} character={formChar.char} open={formChar.open} onClose={() => setFormChar({ open: false, char: null })} onSaved={refresh} />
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
    </>
  );
}
