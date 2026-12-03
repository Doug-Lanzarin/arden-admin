"use client";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { AccountsEditor, emptyAccount, validateAccounts, type EditAccount } from "@/components/signup/accounts-editor";
import { ApiError, request } from "@/lib/client";

export default function PublicSignupPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+55 ");
  const [code, setCode] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [accounts, setAccounts] = useState<EditAccount[]>([emptyAccount()]);
  const [codeRequired, setCodeRequired] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    request<{ codeRequired: boolean }>("/api/public/form-config").then((c) => setCodeRequired(c.codeRequired)).catch(() => {});
  }, []);

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = "Informe seu nome";
    if (phone.replace(/\D/g, "").length <= 2) e.phone = "Informe seu telefone";
    if (codeRequired && !code.trim()) e.code = "Informe o código do clã";
    return { ...e, ...validateAccounts(accounts) };
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError(null);
    const local = validate();
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await request("/api/public/submissions", { method: "POST", json: { name, phone, code, website, accounts } });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError(err instanceof Error ? err.message : "Erro ao enviar");
    } finally {
      setBusy(false);
    }
  }

  const crest = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/arden-crest.jpg" alt="Brasão do clã Arden" width={128} height={128} className="mx-auto h-28 w-28 rounded-xl object-cover shadow-[0_0_50px_-10px_rgba(63,191,127,0.35)] ring-1 ring-line-strong" />
  );

  if (done) {
    return (
      <main className="flex min-h-dvh items-center justify-center p-4">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-line-strong bg-surface p-8 text-center shadow-2xl">
          {crest}
          <CheckCircle2 className="mx-auto h-10 w-10 text-ok" />
          <h1 className="font-display text-xl tracking-wide text-accent-strong">Inscrição enviada!</h1>
          <p className="text-sm text-muted">Obrigado, {name.trim().split(" ")[0]}. A liderança do clã vai analisar seus dados e confirmar seu cadastro.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      <div className="mb-8 text-center">
        {crest}
        <h1 className="mt-4 font-display text-2xl tracking-[0.25em] text-accent-strong">ARDEN</h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted">Cadastro de membros</p>
        <p className="mx-auto mt-4 max-w-md text-sm text-muted">Preencha seus dados, suas contas e os personagens de cada conta. A liderança confirma o cadastro depois.</p>
      </div>

      <form onSubmit={submit} className="space-y-6" noValidate>
        <section className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-display text-sm uppercase tracking-widest text-muted">Seus dados</h2>
          <Field label="Seu nome (o nome real, não o do personagem)" error={errors.name}>
            <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoComplete="name" />
          </Field>
          <Field label="Telefone / WhatsApp" error={errors.phone} hint="Com código do país e DDD. Ex.: +55 11 99999-8888">
            <Input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+55 11 99999-8888" />
          </Field>
          {codeRequired && (
            <Field label="Código do clã" error={errors.code} hint="Pergunte à liderança do clã.">
              <Input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" />
            </Field>
          )}
          {/* Armadilha para robôs: invisível para pessoas. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
            <label>Site <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </div>
        </section>

        <AccountsEditor accounts={accounts} onChange={setAccounts} errors={errors} />

        {formError && <p className="rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger" role="alert">{formError}</p>}
        <Button type="submit" variant="primary" className="w-full justify-center" loading={busy}>Enviar inscrição</Button>
      </form>
    </main>
  );
}
