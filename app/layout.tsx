import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./theme.css";
import "./globals.css";
import "./styles/base.css";
import "./styles/charts.css";
import "./styles/motion.css";
import "./styles/layout.css";
import "./styles/system.css";
import { themeBootScript, themeChrome } from "@/lib/theme-boot";
import { ThemeSync } from "@/components/theme-toggle";
// Self-hosted at build time: the browser never contacts Google for the fonts.
// Both are variable fonts: one file each covers the weights the CSS uses
// (Plex 400 to 600; Newsreader 400 to 500 for titles and display values).
// app/styles/base.css turns them into --font-sans and --font-serif.
const sans = IBM_Plex_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-plex",
});
// opsz: the serif redraws itself for its size, sturdier in a 17px title and
// finer in a 40px amount.
const serif = Newsreader({
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz"],
  variable: "--font-newsreader",
});
export const metadata: Metadata = {
  title: "Oika · A casa em ordem",
  description:
    "Finanças da casa, em sintonia. Aplicação com espaço privado e armazenamento local.",
};
export const viewport: Viewport = {
  themeColor: themeChrome.dark,
  colorScheme: "dark light",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The theme attribute is set before paint by the script below.
    <html lang="pt-BR" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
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
