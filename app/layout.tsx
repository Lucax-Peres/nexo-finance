import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "NEXO Finance · Clareza para construir juntos",
  description:
    "Finanças da casa, em sintonia. Aplicação com espaço privado e armazenamento local.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
