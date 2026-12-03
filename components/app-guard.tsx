"use client";
import { useEffect, useRef, useState } from "react";
import { Fingerprint, LockKeyhole, RefreshCw, X } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import {
  devicePrefs,
  readDevicePref,
  useDevicePref,
} from "@/lib/device-prefs";
import { Button } from "./ui/button";
import { BrandMark } from "./brand";

const RETURN_REFRESH = 30_000,
  VERSION_EVERY = 10 * 60_000;
const builtVersion = process.env.APP_VERSION ?? "dev";

async function liveVersion() {
  const response = await fetch("/api/version", { cache: "no-store" });
  return ((await response.json()) as { version: string }).version;
}

/**
 * What the installed app does around the content:
 * - says when a newer version is live and reloads on a tap;
 * - refreshes the data when the person comes back after a while (the partner
 *   may have added something);
 * - covers the screen while the app is in the background, so the app switcher
 *   does not show balances;
 * - locks after the chosen idle time, unlocking with Face ID or the fingerprint.
 * The lock is a privacy screen on this device, not a new sign-in boundary.
 */
export default function AppGuard({
  userId,
  onReturn,
  onSignOut,
}: {
  userId?: string;
  onReturn: () => void;
  onSignOut: () => Promise<void>;
}) {
  const lockMinutes = Number(useDevicePref(devicePrefs.lock)),
    [update, setUpdate] = useState(false),
    // The live version the person chose to update later: not asked again.
    [later, setLater] = useState(false),
    [shield, setShield] = useState(false),
    [locked, setLocked] = useState(false),
    [unlocking, setUnlocking] = useState(false),
    [message, setMessage] = useState(""),
    [liveId, setLiveId] = useState(""),
    hiddenAt = useRef(0),
    lastTouch = useRef(Date.now()),
    returnRef = useRef(onReturn);
  returnRef.current = onReturn;

  // Locked on open when the lock is on: the session alone does not unlock.
  useEffect(() => {
    if (Number(readDevicePref(devicePrefs.lock)) > 0) setLocked(true);
  }, []);

  useEffect(() => {
    const checkVersion = () => {
      if (builtVersion === "dev" || !navigator.onLine) return;
      liveVersion()
        .then((live) => {
          let skipped = "";
          try {
            skipped = localStorage.getItem("nexo-update-later") ?? "";
          } catch {}
          setLiveId(live);
          setLater(live === skipped);
          setUpdate(live !== "dev" && live !== builtVersion);
        })
        .catch(() => {});
    };
    const visibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt.current = Date.now();
        setShield(true);
        return;
      }
      const away = hiddenAt.current ? Date.now() - hiddenAt.current : 0;
      setShield(false);
      if (lockMinutes > 0 && away >= lockMinutes * 60_000) setLocked(true);
      else if (away >= RETURN_REFRESH) returnRef.current();
      if (away >= RETURN_REFRESH) checkVersion();
      lastTouch.current = Date.now();
    };
    const touched = () => {
      lastTouch.current = Date.now();
    };
    checkVersion();
    const versionTimer = window.setInterval(checkVersion, VERSION_EVERY);
    // Idle while open: lock once nobody touched the app for the chosen time.
    const idleTimer = window.setInterval(() => {
      if (
        lockMinutes > 0 &&
        document.visibilityState === "visible" &&
        Date.now() - lastTouch.current >= lockMinutes * 60_000
      )
        setLocked(true);
    }, 15_000);
    const leaving = () => setShield(true),
      back = () => setShield(false);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leaving);
    window.addEventListener("pageshow", back);
    for (const name of ["pointerdown", "keydown", "scroll"])
      window.addEventListener(name, touched, { passive: true });
    return () => {
      window.clearInterval(versionTimer);
      window.clearInterval(idleTimer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leaving);
      window.removeEventListener("pageshow", back);
      for (const name of ["pointerdown", "keydown", "scroll"])
        window.removeEventListener(name, touched);
    };
  }, [lockMinutes]);

  async function unlock() {
    setUnlocking(true);
    setMessage("");
    try {
      const result = await authClient.signIn.passkey();
      if (!result || result.error || !result.data)
        throw Error(
          "Não foi possível confirmar. Tente de novo ou entre com sua conta.",
        );
      // Someone else's Face ID on this phone opens their own space instead.
      if (userId && result.data.user.id !== userId) {
        window.location.assign("/");
        return;
      }
      setLocked(false);
      lastTouch.current = Date.now();
      returnRef.current();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Não foi possível desbloquear.",
      );
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <>
      {update && !later && !locked && (
        <div className="app-update" role="status">
          <RefreshCw size={16} aria-hidden="true" />
          <span>Nova versão do Oikonomos disponível.</span>
          <button type="button" onClick={() => window.location.reload()}>
            Atualizar
          </button>
          <button
            type="button"
            className="app-update-later"
            aria-label="Depois"
            onClick={() => {
              setLater(true);
              try {
                localStorage.setItem("nexo-update-later", liveId);
              } catch {}
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}
      {(shield || locked) && (
        <div
          className={locked ? "app-cover locked" : "app-cover"}
          role={locked ? "dialog" : undefined}
          aria-modal={locked || undefined}
          aria-labelledby={locked ? "app-lock-title" : undefined}
          aria-hidden={locked ? undefined : true}
        >
          <BrandMark className="app-cover-logo" size={56} />
          {locked && (
            <>
              <LockKeyhole size={20} aria-hidden="true" />
              <h2 id="app-lock-title">Oikonomos bloqueado</h2>
              <p>Seus valores ficam escondidos até você confirmar que é você.</p>
              <Button disabled={unlocking} onClick={unlock} autoFocus>
                <Fingerprint size={17} />
                {unlocking ? "Confirmando…" : "Desbloquear com Face ID ou digital"}
              </Button>
              <button
                type="button"
                className="app-cover-alt"
                onClick={async () => {
                  await onSignOut();
                  window.location.assign("/");
                }}
              >
                Entrar com e-mail, senha ou Google
              </button>
              {message && <p role="alert">{message}</p>}
            </>
          )}
        </div>
      )}
    </>
  );
}
