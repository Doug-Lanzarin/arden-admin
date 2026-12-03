"use client";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import type { Subclass } from "@/lib/client";
import { CLASS_GROUPS, CLASS_LABEL, CLASS_SUBCLASSES, SUBCLASS_LABEL } from "@/lib/constants";
import { MAX_SUBMISSION_ACCOUNTS, MAX_SUBMISSION_CHARACTERS } from "@/lib/validation";

export type EditChar = { name: string; subclass: Subclass | "" };
export type EditAccount = { characters: EditChar[] };
export const emptyChar = (): EditChar => ({ name: "", subclass: "" });
export const emptyAccount = (): EditAccount => ({ characters: [emptyChar()] });

/** Erros no formato "accounts.0.characters.1.name" → mensagem. */
export function validateAccounts(accounts: EditAccount[]): Record<string, string> {
  const e: Record<string, string> = {};
  const seen = new Set<string>();
  accounts.forEach((acc, ai) =>
    acc.characters.forEach((c, ci) => {
      const key = `accounts.${ai}.characters.${ci}`;
      if (!c.name.trim()) e[`${key}.name`] = "Informe o nome do personagem";
      else if (seen.has(c.name.trim().toLowerCase())) e[`${key}.name`] = "Este personagem aparece mais de uma vez";
      seen.add(c.name.trim().toLowerCase());
      if (!c.subclass) e[`${key}.subclass`] = "Selecione a subclasse";
    }),
  );
  return e;
}

export function AccountsEditor({ accounts, onChange, errors }: { accounts: EditAccount[]; onChange: (a: EditAccount[]) => void; errors: Record<string, string> }) {
  const setChar = (ai: number, ci: number, patch: Partial<EditChar>) =>
    onChange(accounts.map((acc, i) => (i !== ai ? acc : { characters: acc.characters.map((c, j) => (j === ci ? { ...c, ...patch } : c)) })));

  return (
    <div className="space-y-5">
      {accounts.map((acc, ai) => (
        <section key={ai} className="rounded-xl border border-line bg-surface">
          <header className="flex items-center justify-between border-b border-line bg-surface-2 px-4 py-2.5">
            <h2 className="font-display text-accent-strong">Conta {ai + 1}</h2>
            {accounts.length > 1 && (
              <Button type="button" size="sm" variant="ghost" onClick={() => onChange(accounts.filter((_, i) => i !== ai))}>
                <Trash2 className="h-3.5 w-3.5" /> Remover conta
              </Button>
            )}
          </header>
          <div className="space-y-4 p-4">
            {acc.characters.map((c, ci) => (
              <div key={ci} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                <Field label={`Personagem ${ci + 1}`} error={errors[`accounts.${ai}.characters.${ci}.name`]}>
                  <Input value={c.name} maxLength={50} onChange={(e) => setChar(ai, ci, { name: e.target.value })} placeholder="Nome no jogo" />
                </Field>
                <Field label="Subclasse" error={errors[`accounts.${ai}.characters.${ci}.subclass`]}>
                  <Select value={c.subclass} onChange={(e) => setChar(ai, ci, { subclass: e.target.value as Subclass })} aria-label={`Subclasse do personagem ${ci + 1} da conta ${ai + 1}`}>
                    <option value="">Selecione…</option>
                    {CLASS_GROUPS.map((g) => (
                      <optgroup key={g} label={CLASS_LABEL[g]}>
                        {CLASS_SUBCLASSES[g].map((s) => <option key={s} value={s}>{SUBCLASS_LABEL[s]}</option>)}
                      </optgroup>
                    ))}
                  </Select>
                </Field>
                {acc.characters.length > 1 && (
                  <Button type="button" size="icon" variant="ghost" className="sm:mt-6" aria-label={`Remover personagem ${ci + 1} da conta ${ai + 1}`}
                    onClick={() => onChange(accounts.map((x, i) => (i !== ai ? x : { characters: x.characters.filter((_, j) => j !== ci) })))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            ))}
            {acc.characters.length < MAX_SUBMISSION_CHARACTERS && (
              <Button type="button" size="sm" onClick={() => onChange(accounts.map((x, i) => (i !== ai ? x : { characters: [...x.characters, emptyChar()] })))}>
                <Plus className="h-3.5 w-3.5" /> Adicionar personagem
              </Button>
            )}
          </div>
        </section>
      ))}
      {accounts.length < MAX_SUBMISSION_ACCOUNTS && (
        <Button type="button" className="w-full justify-center" onClick={() => onChange([...accounts, emptyAccount()])}>
          <UserPlus className="h-4 w-4" /> Adicionar outra conta
        </Button>
      )}
    </div>
  );
}
