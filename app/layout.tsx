import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
// Self-hosted at build time: the browser never contacts Google for the font.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});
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
    <html lang="pt-BR" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
