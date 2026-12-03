import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = { title: "Arden — Painel do Clã", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#060d09" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{ style: { background: "#12211a", border: "1px solid #2c4a3a", color: "#e4ede7" } }}
        />
      </body>
    </html>
  );
}
