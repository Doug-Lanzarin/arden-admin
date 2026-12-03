"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ImageOff, KeyRound, LogOut, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState, Loading, PageHeader } from "@/components/ui/states";
import { request, useApi } from "@/lib/client";

export default function SettingsPage() {
  const router = useRouter();
  const { data, error, loading, reload } = useApi<{ imageStorage: boolean; sessionHours: number }>("/api/settings");
  const [busy, setBusy] = useState(false);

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
