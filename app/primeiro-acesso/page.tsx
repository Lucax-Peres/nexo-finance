import { readFile } from "node:fs/promises";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Primeiro acesso · Oikonomos",
  robots: { index: false, follow: false },
};
export default async function FirstAccess() {
  if (process.env.VERCEL) notFound();
  const host = (await headers()).get("host") ?? "";
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host)) notFound();
  let link: { url: string; expiresAt: number };
  try {
    link = JSON.parse(await readFile("work/first-access.json", "utf8"));
    if (
      !link.url.startsWith("https://nexo-finance-peres.vercel.app/") ||
      Date.now() > link.expiresAt
    )
      notFound();
  } catch {
    notFound();
  }
  return (
    <main className="access-screen">
      <section className="panel access-card">
        <span className="eyebrow">OIKONOMOS</span>
        <h1>Crie sua senha em privado</h1>
        <p>
          Seu acesso foi reservado para contatoperes20@gmail.com. O botão abre o
          Oikonomos online para você definir sua própria senha. O link é de uso único
          e expira em uma hora.
        </p>
        <a className="primary-button" href={link.url} rel="noreferrer">
          Definir minha senha no Oikonomos
        </a>
        <p className="muted">
          Esta página existe apenas neste computador. Depois de criar a senha,
          entre pelo endereço online do app.
        </p>
      </section>
    </main>
  );
}
