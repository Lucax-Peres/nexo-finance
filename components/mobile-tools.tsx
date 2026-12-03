"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
/**
 * Registers the service worker (offline page, notifications, shared files)
 * and, where the browser offers it, a discreet "Instalar Oikonomos" button. How to
 * add it to the home screen on the iPhone is in Ajuda.
 */
export default function MobileTools() {
  const [install, setInstall] = useState<InstallPrompt | null>(null);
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
  if (!install) return null;
  return (
    <button
      type="button"
      className="install-chip"
      onClick={async () => {
        await install.prompt();
        await install.userChoice;
        setInstall(null);
      }}
    >
      <Download size={13} aria-hidden="true" />
      Instalar Oikonomos
    </button>
  );
}
