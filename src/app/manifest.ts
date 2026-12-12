import type { MetadataRoute } from "next";

/**
 * Web app manifest. Kept to the fields Chrome uses to build the Android
 * app (WebAPK): every icon and screenshot is a plain static PNG with its
 * real size, and the maskable icons are separate files with the logo inside
 * the safe zone.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Installo",
    short_name: "Installo",
    description: "Ponude za klima uređaje u 4 koraka",
    lang: "hr",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fafafa",
    theme_color: "#2563eb",
    prefer_related_applications: false,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    screenshots: [
      { src: "/screenshots/projekti-phone.png", sizes: "540x1168", type: "image/png", form_factor: "narrow", label: "Projekti" },
      { src: "/screenshots/projekti-laptop.png", sizes: "1366x768", type: "image/png", form_factor: "wide", label: "Projekti" },
    ],
  };
}
