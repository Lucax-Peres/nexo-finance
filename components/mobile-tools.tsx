"use client";
import { useEffect, useState } from "react";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import { financialAlerts } from "@/lib/alerts";
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
export default function MobileTools({
  state,
  onQuickAdd,
}: {
  state: State;
  onQuickAdd?: () => void;
}) {
  const [install, setInstall] = useState<InstallPrompt | null>(null),
    [permission, setPermission] = useState<string>("indisponível"),
    [enabled, setEnabled] = useState(false),
    [notice, setNotice] = useState("");
  useEffect(() => {
    if ("serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    const capture = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", capture);
    if ("Notification" in window) setPermission(Notification.permission);
    try {
      setEnabled(localStorage.getItem("nexo-device-alerts") === "on");
    } catch {}
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  useEffect(() => {
    if (!enabled || permission !== "granted" || !("Notification" in window))
      return;
    const today = new Date().toLocaleDateString("sv-SE", {
      timeZone: "America/Cuiaba",
    });
    try {
      const key = `nexo-alerts-${today}-${state.viewerSlot ?? "local"}`,
        sent: string[] = JSON.parse(localStorage.getItem(key) || "[]");
      for (const alert of financialAlerts(state, today)) {
        if (sent.includes(alert.id)) continue;
        new Notification("NEXO · Aviso da casa", {
          body: alert.text,
          icon: "/icons/icon-192.png",
          tag: alert.id,
        });
        sent.push(alert.id);
      }
      localStorage.setItem(key, JSON.stringify(sent));
    } catch {}
  }, [enabled, permission, state]);
  return (
    <aside
      className="mobile-tools"
      aria-label="Instalação e avisos neste aparelho"
    >
      {onQuickAdd && (
        <button
          className="quick-entry"
          onClick={onQuickAdd}
          aria-label="Adicionar despesa rápida"
        >
          <span aria-hidden="true">+</span> Despesa
        </button>
      )}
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
      {permission !== "indisponível" && (
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            if (enabled) {
              setEnabled(false);
              try {
                localStorage.setItem("nexo-device-alerts", "off");
              } catch {}
              setNotice("Avisos neste aparelho desativados.");
              return;
            }
            const result = await Notification.requestPermission();
            setPermission(result);
            if (result === "granted") {
              setEnabled(true);
              try {
                localStorage.setItem("nexo-device-alerts", "on");
              } catch {}
              setNotice("Avisos habilitados enquanto o app estiver aberto.");
            } else
              setNotice(
                "Permissão não concedida. Você pode ajustar as notificações no navegador.",
              );
          }}
        >
          {enabled
            ? "Desativar avisos neste aparelho"
            : "Permitir avisos neste aparelho"}
        </Button>
      )}
      {notice && <span role="status">{notice}</span>}
      <small>
        Avisos de vencimento e orçamento funcionam enquanto o app está aberto.
        Dados financeiros não são armazenados no cache offline.
      </small>
    </aside>
  );
}
