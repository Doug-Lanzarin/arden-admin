import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { InstallPrompt, RegisterSW } from "@/components/pwa/pwa";
import "./globals.css";

export const metadata: Metadata = {
  title: "Arden — Painel do Clã",
  robots: { index: false, follow: false },
  applicationName: "Arden",
  appleWebApp: { capable: true, title: "Arden", statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#060d09", viewportFit: "cover", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <RegisterSW />
        <InstallPrompt />
        <Toaster
          theme="dark"
          position="top-right"
          toastOptions={{ style: { background: "#12211a", border: "1px solid #2c4a3a", color: "#e4ede7" } }}
        />
      </body>
    </html>
  );
}
