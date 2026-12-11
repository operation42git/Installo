import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Installo",
    short_name: "Installo",
    description: "Ponude za klima uređaje u 4 koraka",
    start_url: "/projekti",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#2563eb",
    lang: "hr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
