"use client";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
/** Registers the service worker (offline page and notifications) and offers installation. */
export default function MobileTools() {
  const [install, setInstall] = useState<InstallPrompt | null>(null),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    const capture = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", capture);
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  return (
    <aside className="mobile-tools" aria-label="Instalação neste aparelho">
      {install ? (
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await install.prompt();
            const choice = await install.userChoice;
            setNotice(
              choice.outcome === "accepted"
                ? "NEXO instalado."
                : "Instalação adiada.",
            );
            setInstall(null);
          }}
        >
          Instalar NEXO
        </Button>
      ) : (
        <span>
          Para acesso rápido no celular: menu do navegador → Adicionar à tela
          inicial.
        </span>
      )}
      {notice && <span role="status">{notice}</span>}
      <small>
        Notificações de vencimento: toque no sino, no topo. Dados financeiros
        não são armazenados no cache offline.
      </small>
    </aside>
  );
}
