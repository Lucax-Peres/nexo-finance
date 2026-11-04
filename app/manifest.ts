import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NEXO Finance",
    short_name: "NEXO",
    description: "Finanças da casa, em sintonia.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#080f20",
    theme_color: "#0b1628",
    lang: "pt-BR",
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
