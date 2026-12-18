"use client";
import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const DISMISS_KEY = "arden.pwa.dismissed";

/** Registra o service worker (só em produção, para não atrapalhar o `next dev`). */
export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}

/** Convite para instalar o app: botão nativo no Android/Chrome; instrução "Adicionar à Tela de Início" no iPhone. */
export function InstallPrompt() {
  const [evt, setEvt] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (standalone || localStorage.getItem(DISMISS_KEY)) return;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) && !/crios|fxios/i.test(navigator.userAgent);
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setHidden(false); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (isIos) { setIos(true); setHidden(false); }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || (!evt && !ios)) return null;
  const close = () => { localStorage.setItem(DISMISS_KEY, "1"); setHidden(true); };
  return (
    <div role="dialog" aria-label="Instalar o app" className="fixed inset-x-3 bottom-3 z-30 mx-auto flex max-w-md items-center gap-3 rounded-xl border border-line-strong bg-surface p-3 shadow-2xl md:hidden" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-ink">Instalar o app da Arden</p>
        {ios ? (
          <p className="text-xs text-muted">Toque em <Share className="inline h-3.5 w-3.5 align-text-bottom" /> e depois em “Adicionar à Tela de Início”.</p>
        ) : (
          <p className="text-xs text-muted">Abre em tela cheia, direto da tela inicial.</p>
        )}
      </div>
      {evt && (
        <Button size="sm" variant="primary" onClick={async () => { await evt.prompt(); await evt.userChoice; setHidden(true); }}>
          <Download className="h-3.5 w-3.5" /> Instalar
        </Button>
      )}
      <button type="button" onClick={close} aria-label="Dispensar" className="rounded p-1 text-muted hover:text-ink"><X className="h-4 w-4" /></button>
    </div>
  );
}
