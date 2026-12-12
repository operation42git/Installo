import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Installo",
    short_name: "Installo",
    description: "Ponude za klima uređaje u 4 koraka",
    id: "/",
    start_url: "/projekti",
    scope: "/",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#2563eb",
    lang: "hr",
    orientation: "any",
    categories: ["business", "productivity"],
    shortcuts: [
      { name: "Projekti", url: "/projekti", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Raspored", url: "/raspored", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
