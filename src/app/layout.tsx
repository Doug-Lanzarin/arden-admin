import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = { title: "Arden — Painel do Clã", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#0c0a09" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{ style: { background: "#1d1916", border: "1px solid #453c34", color: "#ece4d6" } }}
        />
      </body>
    </html>
  );
}
