"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { request } from "@/lib/client";

export default function LoginPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await request("/api/auth/login", { method: "POST", json: { token } });
      router.replace("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao entrar");
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-6 rounded-xl border border-line-strong bg-surface p-8 shadow-2xl">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/arden-crest.jpg" alt="Brasão do clã Arden" width={208} height={208} className="mx-auto h-52 w-52 rounded-xl object-cover shadow-[0_0_60px_-10px_rgba(63,191,127,0.35)] ring-1 ring-line-strong" />
          <h1 className="mt-4 font-display text-2xl tracking-[0.25em] text-accent-strong">ARDEN</h1>
          <p className="mt-1 text-xs uppercase tracking-widest text-muted">Painel do Clã</p>
        </div>
        <div className="space-y-2">
          <label htmlFor="token" className="text-xs font-medium uppercase tracking-wider text-muted">Chave de acesso</label>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
            <Input
              id="token"
              type="password"
              autoComplete="off"
              autoFocus
              spellCheck={false}
              className="pl-9"
              placeholder="arden_…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
        </div>
        <Button type="submit" variant="primary" className="w-full justify-center" loading={loading} disabled={!token.trim()}>
          Entrar
        </Button>
      </form>
    </main>
  );
}
