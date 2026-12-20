import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./theme.css";
import "./globals.css";
import "./light.css";
import { themeBootScript } from "@/lib/theme-boot";
import { ThemeSync } from "@/components/theme-toggle";
// Self-hosted at build time: the browser never contacts Google for the font.
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});
export const metadata: Metadata = {
  title: "Oika · A casa em ordem",
  description:
    "Finanças da casa, em sintonia. Aplicação com espaço privado e armazenamento local.",
};
export const viewport: Viewport = {
  themeColor: "#0b1628",
  colorScheme: "dark light",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The theme attribute is set before paint by the script below.
    <html lang="pt-BR" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body>
        <ThemeSync />
        {children}
      </body>
    </html>
  );
}
