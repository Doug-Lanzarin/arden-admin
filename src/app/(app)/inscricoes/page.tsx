"use client";
import { useState } from "react";
import { AlertTriangle, Check, ClipboardList, Pencil, Phone, Trash2, X } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { Field, Input } from "@/components/ui/field";
import { AccountsEditor, validateAccounts, type EditAccount } from "@/components/signup/accounts-editor";
import { SubclassBadge } from "@/components/ui/badges";
import { Empty, ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { ApiError, request, useApi, type Subclass } from "@/lib/client";
import { cn, dateTime, formatPhone } from "@/lib/utils";

type Status = "PENDING" | "APPROVED" | "REJECTED";
type Submission = {
  id: string;
  name: string;
  phone: string;
  status: Status;
  createdAt: string;
  reviewedAt: string | null;
  duplicateOf: string | null;
  accounts: { characters: { name: string; subclass: Subclass }[] }[];
};

const TABS: { value: Status; label: string }[] = [
  { value: "PENDING", label: "Pendentes" },
  { value: "APPROVED", label: "Aprovadas" },
  { value: "REJECTED", label: "Recusadas" },
];

/** Edição dos dados da inscrição antes da aprovação. */
function EditSubmissionModal({ submission, onClose, onSaved }: { submission: Submission | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [accounts, setAccounts] = useState<EditAccount[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!submission) return;
    setName(submission.name);
    setPhone(submission.phone);
    setAccounts(submission.accounts.map((a) => ({ characters: a.characters.map((c) => ({ name: c.name, subclass: c.subclass })) })));
    setErrors({});
    setFormError(null);
  }, [submission]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!submission) return;
    const local: Record<string, string> = { ...validateAccounts(accounts) };
    if (!name.trim()) local.name = "Informe o nome";
    if (!phone.trim()) local.phone = "Informe o telefone";
    setErrors(local);
    setFormError(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await request(`/api/submissions/${submission.id}`, { method: "PATCH", json: { name, phone, accounts } });
      toast.success("Inscrição atualizada");
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={!!submission} onClose={onClose} title="Editar inscrição" description="Corrija os dados antes de aprovar. Nada é cadastrado como membro até a aprovação." wide>
      <form onSubmit={save} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome" error={errors.name}>
            <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Telefone / WhatsApp" error={errors.phone} hint="Com código do país e DDD">
            <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
        </div>
        <AccountsEditor accounts={accounts} onChange={setAccounts} errors={errors} />
        {formError && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{formError}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="primary" loading={busy}>Salvar alterações</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function SubmissionsPage() {
  const [tab, setTab] = useState<Status>("PENDING");
  const { data, error, loading, reload } = useApi<{ submissions: Submission[] }>(`/api/submissions?status=${tab}`);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [edit, setEdit] = useState<Submission | null>(null);
  const [del, setDel] = useState<Submission | null>(null);
  const [delError, setDelError] = useState<string | null>(null);

  async function act(s: Submission, action: "approve" | "reject") {
    setBusyId(s.id);
    try {
      await request(`/api/submissions/${s.id}/${action}`, { method: "POST" });
      toast.success(action === "approve" ? `${s.name} cadastrado como membro` : "Inscrição recusada");
      reload();
      window.dispatchEvent(new Event("submissions-changed"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro");
      reload();
    } finally {
      setBusyId(null);
    }
  }

  async function remove() {
    if (!del) return;
    setDelError(null);
    try {
      await request(`/api/submissions/${del.id}`, { method: "DELETE" });
      toast.success("Inscrição excluída");
      setDel(null);
      reload();
    } catch (e) {
      setDelError(e instanceof Error ? e.message : "Erro ao excluir");
    }
  }

  const list = data?.submissions ?? [];

  return (
    <>
      <PageHeader title="Inscrições" subtitle="Cadastros enviados pelo formulário público, aguardando sua aprovação" />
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
          <Empty icon={<ClipboardList className="h-10 w-10" />} title={tab === "PENDING" ? "Nenhuma inscrição pendente" : "Nada por aqui"}>
            {tab === "PENDING" ? "Compartilhe o link do formulário (em Configurações) para receber cadastros." : undefined}
          </Empty>
        </div>
      ) : (
        <ul className="space-y-4">
          {list.map((s) => (
            <li key={s.id} className="rounded-lg border border-line bg-surface">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line p-4">
                <div>
                  <h2 className="font-medium">{s.name}</h2>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted"><Phone className="h-3.5 w-3.5" /> {formatPhone(s.phone)}</p>
                  <p className="mt-0.5 text-xs text-muted">Enviada em {dateTime(s.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  {s.status === "PENDING" ? (
                    <>
                      <Button size="sm" disabled={busyId === s.id} onClick={() => setEdit(s)}><Pencil className="h-3.5 w-3.5" /> Editar</Button>
                      <Button variant="primary" size="sm" loading={busyId === s.id} onClick={() => act(s, "approve")}><Check className="h-3.5 w-3.5" /> Aprovar</Button>
                      <Button variant="danger" size="sm" disabled={busyId === s.id} onClick={() => act(s, "reject")}><X className="h-3.5 w-3.5" /> Recusar</Button>
                    </>
                  ) : (
                    <Button size="icon" variant="ghost" aria-label={`Excluir inscrição de ${s.name}`} onClick={() => { setDelError(null); setDel(s); }}><Trash2 className="h-4 w-4" /></Button>
                  )}
                </div>
              </div>
              {s.duplicateOf && s.status === "PENDING" && (
                <p className="flex items-center gap-2 border-b border-line bg-loan/10 px-4 py-2 text-sm text-loan">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> Já existe um membro com este telefone: <strong>{s.duplicateOf}</strong>. Confira antes de aprovar.
                </p>
              )}
              <div className="grid gap-3 p-4 sm:grid-cols-2">
                {s.accounts.map((acc, i) => (
                  <div key={i} className="rounded-md border border-line">
                    <div className="border-b border-line bg-surface-2 px-3 py-1.5 text-sm text-accent-strong">Conta {i + 1}</div>
                    <ul className="divide-y divide-line">
                      {acc.characters.map((c, j) => (
                        <li key={j} className="flex items-center justify-between gap-2 px-3 py-2 text-sm"><span>{c.name}</span><SubclassBadge value={c.subclass} /></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}

      <EditSubmissionModal submission={edit} onClose={() => setEdit(null)} onSaved={reload} />
      <ConfirmModal open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Excluir inscrição"
        description={<>Excluir a inscrição de <strong className="text-ink">{del?.name}</strong>? Isso não afeta o membro já cadastrado.</>}
        confirmLabel="Excluir" danger error={delError} />
    </>
  );
}
