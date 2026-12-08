"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ClipboardList, Copy, HandCoins, ImageOff, KeyRound, LogOut, RefreshCw, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { request, useApi } from "@/lib/client";

export default function SettingsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ imageStorage: boolean; discordConfigured: boolean; sessionHours: number; signupCodeRequired: boolean }>("/api/settings");
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);

  async function syncDiscord() {
    setSyncing(true);
    try {
      await request("/api/discord/sync", { method: "POST" });
      toast.success("Discord atualizado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao sincronizar");
    } finally {
      setSyncing(false);
    }
  }

  async function logout() {
    setBusy(true);
    await request("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <PageHeader title="Configurações" subtitle="Sessão e integrações" />
      {loading && !data ? <Loading /> : error && !data ? <ErrorState message={error} onRetry={reload} /> : data && (
        <div className="max-w-2xl space-y-4">
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-sm uppercase tracking-widest text-muted"><KeyRound className="h-4 w-4" /> Acesso</h2>
            <p className="text-sm text-muted">
              O acesso é feito por uma chave única, gerada na instalação do sistema e guardada apenas como hash. Ela não pode ser exibida nem
              regenerada por esta interface.
            </p>
            <p className="mt-3 flex items-center gap-2 text-sm"><Timer className="h-4 w-4 text-accent" /> A sessão expira após {data.sessionHours} hora(s).</p>
            <Button className="mt-4" onClick={logout} loading={busy}><LogOut className="h-4 w-4" /> Sair</Button>
          </section>
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-sm uppercase tracking-widest text-muted"><ClipboardList className="h-4 w-4" /> Formulário de inscrição</h2>
            <p className="text-sm text-muted">Compartilhe este link com o pessoal. Os envios aparecem em <strong className="text-ink">Inscrições</strong> e só viram membros depois da sua aprovação.</p>
            <div className="mt-3 flex gap-2">
              <input readOnly aria-label="Link do formulário" value={typeof window === "undefined" ? "" : `${window.location.origin}/inscricao`} className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-bg/60 px-3 text-sm" onFocus={(e) => e.currentTarget.select()} />
              <Button onClick={() => navigator.clipboard.writeText(`${window.location.origin}/inscricao`).then(() => toast.success("Link copiado"), () => toast.error("Não foi possível copiar"))}><Copy className="h-4 w-4" /> Copiar</Button>
            </div>
            <p className="mt-3 text-xs text-muted">{data.signupCodeRequired ? "O formulário exige o código do clã (variável SUBMISSION_CODE)." : "Qualquer pessoa com o link pode enviar. Para exigir um código, defina SUBMISSION_CODE no servidor."}</p>
          </section>
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display text-sm uppercase tracking-widest text-muted"><HandCoins className="h-4 w-4" /> Catálogo público do baú</h2>
            <p className="text-sm text-muted">Link para o pessoal de fora ver os itens <strong className="text-ink">disponíveis</strong> e pedir emprestado com o nome exato do personagem. Os pedidos aparecem em <strong className="text-ink">Pedidos</strong> e só viram empréstimo depois da sua aprovação.</p>
            <div className="mt-3 flex gap-2">
              <input readOnly aria-label="Link do catálogo" value={typeof window === "undefined" ? "" : `${window.location.origin}/itens`} className="h-10 min-w-0 flex-1 rounded-md border border-line-strong bg-bg/60 px-3 text-sm" onFocus={(e) => e.currentTarget.select()} />
              <Button onClick={() => navigator.clipboard.writeText(`${window.location.origin}/itens`).then(() => toast.success("Link copiado"), () => toast.error("Não foi possível copiar"))}><Copy className="h-4 w-4" /> Copiar</Button>
            </div>
            <p className="mt-3 text-xs text-muted">{data.signupCodeRequired ? "Os pedidos exigem o código do clã (SUBMISSION_CODE)." : "Qualquer pessoa com o link pode ver os itens e pedir. Para exigir um código nos pedidos, defina SUBMISSION_CODE no servidor."}</p>
          </section>
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 font-display text-sm uppercase tracking-widest text-muted">Discord</h2>
            {data.discordConfigured ? (
              <>
                <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-ok" /> Webhook configurado: a vitrine do baú e o feed de movimentações são atualizados automaticamente.</p>
                <Button className="mt-4" onClick={syncDiscord} loading={syncing}><RefreshCw className="h-4 w-4" /> Ressincronizar Discord</Button>
              </>
            ) : (
              <p className="text-sm text-muted">Discord não configurado. Defina DISCORD_VAULT_WEBHOOK_URL no servidor para ativar a vitrine e o feed do baú.</p>
            )}
          </section>
          <section className="rounded-lg border border-line bg-surface p-5">
            <h2 className="mb-3 font-display text-sm uppercase tracking-widest text-muted">Armazenamento de imagens</h2>
            {data.imageStorage ? (
              <p className="flex items-center gap-2 text-sm"><CheckCircle2 className="h-4 w-4 text-ok" /> Cloudinary configurado.</p>
            ) : (
              <p className="flex items-start gap-2 text-sm text-muted"><ImageOff className="mt-0.5 h-4 w-4 shrink-0 text-accent" /> Cloudinary não configurado. Defina CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY e CLOUDINARY_API_SECRET no servidor para habilitar o upload de imagens.</p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
