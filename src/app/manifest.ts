import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", name: "FoodFlow Pro X", short_name: "FoodFlow",
    description: "Cardápio digital e operação de restaurantes",
    start_url: "/", scope: "/", lang: "pt-BR", display: "standalone",
    background_color: "#eef2ef", theme_color: "#17251f",
    icons: [
      { src: "/foodflow-192.png", sizes: "192x192", type: "image/png" },
      { src: "/foodflow-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
