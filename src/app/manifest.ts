import type { MetadataRoute } from "next"

/** Web App Manifest, served at /manifest.webmanifest and linked automatically by Next.js. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "NOSTYLIST",
    short_name: "NOSTYLIST",
    description: "Your wardrobe. Your style. Infinite combinations. An AI personal stylist for the clothes you already own.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#F7F6F3",
    theme_color: "#F7F6F3",
    categories: ["lifestyle", "shopping", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Outfit Studio", short_name: "Studio", url: "/studio", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Add clothing", short_name: "Add", url: "/wardrobe/new", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Virtual Studio", short_name: "Try on", url: "/virtual", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  }
}
