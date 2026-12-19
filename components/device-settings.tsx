"use client";
import { useEffect, useState } from "react";
import { EyeOff, Fingerprint, Lock, SunMoon, Trash2 } from "@/components/icons";
import { setTheme, type ThemePref } from "@/lib/theme";
import { authClient } from "@/lib/auth-client";
import { devicePrefs, useDevicePref, writeDevicePref } from "@/lib/device-prefs";
import { Button } from "./ui/button";

type Passkey = { id: string; name?: string | null; createdAt?: string | Date };

export const lockChoices = [
  { value: "0", label: "Nunca" },
  { value: "1", label: "Após 1 minuto" },
  { value: "5", label: "Após 5 minutos" },
  { value: "15", label: "Após 15 minutos" },
] as const;

const deviceName = () => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Este aparelho";
};

/**
 * "Neste aparelho": sign in with Face ID or the fingerprint (a passkey),
 * discreet mode and the automatic lock.
 */
export default function DeviceSettings() {
  const discreet = useDevicePref(devicePrefs.discreet) === "1",
    lock = useDevicePref(devicePrefs.lock),
    theme = useDevicePref(devicePrefs.theme),
    [passkeys, setPasskeys] = useState<Passkey[] | null>(null),
    [supported, setSupported] = useState(true),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");

  async function load() {
    const result = await authClient.passkey.listUserPasskeys();
    setPasskeys((result.data as Passkey[] | null) ?? []);
  }
  useEffect(() => {
    setSupported(typeof window.PublicKeyCredential === "function");
    load().catch(() => setPasskeys([]));
  }, []);

  async function add() {
    setBusy(true);
    setNotice("");
    try {
      const result = await authClient.passkey.addPasskey({ name: deviceName() });
      if (result?.error)
        throw Error(
          result.error.message?.includes("previously registered")
            ? "Este aparelho já está cadastrado."
            : "O cadastro foi cancelado ou não foi concluído.",
        );
      await load();
      setNotice(
        "Pronto. Na próxima vez, toque em “Entrar com Face ID ou digital”.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Não foi possível cadastrar.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(p: Passkey) {
    if (!window.confirm(`Remover o acesso por Face ID/digital de “${p.name ?? "aparelho"}”?`))
      return;
    setBusy(true);
    try {
      await authClient.passkey.deletePasskey({ id: p.id });
      await load();
      setNotice("Acesso removido.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="device-settings" aria-labelledby="device-title">
      <h3 id="device-title">Neste aparelho</h3>

      <div className="device-row">
        <span className="device-icon" aria-hidden="true">
          <Fingerprint size={18} />
        </span>
        <div className="device-text">
          <strong>Entrar com Face ID ou digital</strong>
          <small>
            {!supported
              ? "Este navegador não oferece Face ID ou digital."
              : passkeys?.length
                ? `${passkeys.length} ${passkeys.length === 1 ? "aparelho cadastrado" : "aparelhos cadastrados"}`
                : "Sem senha para digitar. A biometria fica só no aparelho."}
          </small>
        </div>
        {supported && (
          <Button size="sm" variant="outline" disabled={busy} onClick={add}>
            Cadastrar
          </Button>
        )}
      </div>
      {passkeys && passkeys.length > 0 && (
        <ul className="device-passkeys">
          {passkeys.map((p) => (
            <li key={p.id}>
              <span>
                {p.name || "Aparelho"}
                {p.createdAt && (
                  <small>
                    {" "}
                    · desde{" "}
                    {new Date(p.createdAt).toLocaleDateString("pt-BR")}
                  </small>
                )}
              </span>
              <button
                type="button"
                aria-label={`Remover ${p.name || "aparelho"}`}
                disabled={busy}
                onClick={() => remove(p)}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <label className="device-row device-switch">
        <span className="device-icon" aria-hidden="true">
          <EyeOff size={18} />
        </span>
        <span className="device-text">
          <strong>Modo discreto</strong>
          <small>Esconde os valores (R$ •••). Também no olho, no topo.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={discreet}
          onChange={(e) =>
            writeDevicePref(devicePrefs.discreet, e.target.checked ? "1" : "0")
          }
        />
        <span className="cal-switch" aria-hidden="true" />
      </label>

      <div className="device-row">
        <span className="device-icon" aria-hidden="true">
          <SunMoon size={18} />
        </span>
        <label className="device-text" htmlFor="device-theme">
          <strong>Tema</strong>
          <small>Automático segue o claro ou escuro do aparelho.</small>
        </label>
        <select
          id="device-theme"
          value={theme}
          onChange={(e) => setTheme(e.target.value as ThemePref)}
        >
          <option value="system">Automático</option>
          <option value="light">Claro</option>
          <option value="dark">Escuro</option>
        </select>
      </div>

      <div className="device-row">
        <span className="device-icon" aria-hidden="true">
          <Lock size={18} />
        </span>
        <label className="device-text" htmlFor="device-lock">
          <strong>Bloquear o app</strong>
          <small>
            {passkeys?.length
              ? "Desbloqueie com Face ID ou digital."
              : "Cadastre o Face ID ou a digital para desbloquear rápido."}
          </small>
        </label>
        <select
          id="device-lock"
          value={lock}
          onChange={(e) => writeDevicePref(devicePrefs.lock, e.target.value)}
        >
          {lockChoices.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {notice && (
        <p className="user-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
