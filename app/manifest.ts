import type { MetadataRoute } from "next";
import { palette } from "@/lib/palette";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Oika",
    short_name: "Oika",
    description: "A casa em ordem: as finanças do casal num só lugar.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: palette.dark.bg,
    theme_color: palette.dark.bg,
    lang: "pt-BR",
    // Android: "Compartilhar" a statement from the bank's app straight into
    // the import (the service worker holds the file until the app reads it).
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        files: [
          {
            name: "file",
            accept: [
              ".csv",
              ".ofx",
              ".xlsx",
              "text/csv",
              "application/x-ofx",
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ],
          },
        ],
      },
    },
    shortcuts: [
      {
        name: "Nova despesa",
        short_name: "Despesa",
        description: "Abrir o cadastro rápido de despesa",
        url: "/?nova-despesa=1",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
      {
        name: "Importar extrato",
        short_name: "Importar",
        description: "Abrir a importação de extratos",
        url: "/?private=1&importar=1",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
      },
    ],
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
