import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Arden — Painel do Clã",
    short_name: "Arden",
    description: "Painel de gestão do clã Arden: membros, personagens e baú.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#060d09",
    theme_color: "#060d09",
    lang: "pt-BR",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Baú do clã", url: "/bau", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Catálogo público", url: "/itens", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
