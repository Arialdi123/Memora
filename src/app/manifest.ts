import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MEMORA — Private Memory Archive",
    short_name: "MEMORA",
    description: "Your moments, always within reach.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8F7F4",
    theme_color: "#8B9A83",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
