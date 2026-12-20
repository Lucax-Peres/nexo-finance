"use client";
import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import {
  Bell,
  Camera,
  ChevronRight,
  House,
  LogIn,
  LogOut,
  PiggyBank,
  Settings,
  ShieldCheck,
  Trash2,
} from "@/components/icons";
import { Button, cn } from "./ui/button";

/** Profile picture, or the first letter of the name when there is none (or it fails to load). */
export function Avatar({
  name,
  image,
  size = 32,
  className,
}: {
  name: string;
  image?: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const initial = (name.trim()[0] ?? "V").toUpperCase();
  return (
    <span
      className={cn("avatar-photo", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
    >
      {image && failed !== image ? (
        // eslint-disable-next-line @next/next/no-img-element -- data and provider URLs, already sized
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(image)}
        />
      ) : (
        initial
      )}
    </span>
  );
}

/** Square crop, 320×320 JPEG: keeps uploads small whatever the camera produced. */
async function squarePhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight),
      canvas = document.createElement("canvas");
    canvas.width = canvas.height = 320;
    const context = canvas.getContext("2d");
    if (!context || !side) throw Error();
    context.imageSmoothingQuality = "high";
    context.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      320,
      320,
    );
    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const links = [
  {
    id: "household",
    icon: House,
    title: "Nossa casa",
    text: "Pessoas, convites e nome da casa",
  },
  {
    id: "alerts",
    icon: Bell,
    title: "Avisos e notificações",
    text: "Vencimentos e lembretes neste aparelho",
  },
  {
    id: "budgets",
    icon: PiggyBank,
    title: "Orçamento pessoal",
    text: "Sua renda e a divisão do mês",
  },
  {
    id: "settings",
    icon: Settings,
    title: "Configurações e segurança",
    text: "Verificação em duas etapas e backup com senha",
  },
] as const;

export default function UserPanel({
  mode,
  name,
  email,
  image,
  slot,
  onImage,
  onNavigate,
  onLogin,
  onLogout,
  children,
}: {
  mode: "local" | "private";
  name: string;
  email?: string;
  image: string | null;
  slot?: number;
  onImage: (url: string | null) => void;
  onNavigate: (target: (typeof links)[number]["id"]) => void;
  onLogin: () => void;
  onLogout: () => Promise<void>;
  /** Device settings, shown above "Sair da conta". */
  children?: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null),
    [working, setWorking] = useState(false),
    [notice, setNotice] = useState(""),
    [confirming, setConfirming] = useState(false);
  const custom = Boolean(image?.startsWith("/api/profile"));

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice("Escolha uma imagem.");
      return;
    }
    setWorking(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: await squarePhoto(file) }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      onImage(result.url);
      setNotice("Foto de perfil atualizada.");
    } catch (error) {
      setNotice(
        error instanceof Error && error.message
          ? error.message
          : "Não foi possível usar esta imagem. Tente outra.",
      );
    } finally {
      setWorking(false);
    }
  }
  async function remove() {
    setWorking(true);
    setNotice("");
    try {
      const response = await fetch("/api/profile", { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      onImage(result.url);
      setNotice("Foto removida.");
    } catch {
      setNotice("Não foi possível remover a foto agora.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="user-panel">
      <section className="user-hero">
        <div className="user-photo">
          <Avatar name={name} image={image} size={92} />
          {mode === "private" && (
            <button
              type="button"
              className="user-photo-edit"
              aria-label="Trocar foto de perfil"
              disabled={working}
              onClick={() => input.current?.click()}
            >
              <Camera size={16} />
            </button>
          )}
        </div>
        <div className="user-id">
          <strong>{name}</strong>
          {email && <span>{email}</span>}
          <div className="user-chips">
            <span className="user-chip">
              <ShieldCheck size={13} />
              {mode === "private" ? "Espaço privado" : "Dados neste navegador"}
            </span>
            {mode === "private" &&
              (slot === 0 ? (
                <span className="user-chip">
                  <House size={13} />
                  Acesso convidado
                </span>
              ) : (
                slot && (
                  <span className="user-chip">
                    <House size={13} />
                    Membro {slot} da casa
                  </span>
                )
              ))}
          </div>
        </div>
      </section>

      {mode === "private" && (
        <div className="user-photo-actions">
          <Button
            variant="outline"
            size="sm"
            disabled={working}
            onClick={() => input.current?.click()}
          >
            <Camera size={15} />
            {working ? "Enviando…" : image ? "Trocar foto" : "Adicionar foto"}
          </Button>
          {custom && (
            <Button
              variant="ghost"
              size="sm"
              disabled={working}
              onClick={remove}
            >
              <Trash2 size={15} />
              Remover foto
            </Button>
          )}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            aria-label="Escolher foto de perfil"
            hidden
            onChange={pick}
          />
        </div>
      )}
      {notice && (
        <p className="user-notice" role="status">
          {notice}
        </p>
      )}

      <nav className="user-links" aria-label="Atalhos da conta">
        {links.map((link) => (
          <button
            key={link.id}
            type="button"
            className="user-link"
            onClick={() => onNavigate(link.id)}
          >
            <span className="user-link-icon">
              <link.icon size={17} />
            </span>
            <span className="user-link-text">
              <strong>{link.title}</strong>
              <small>{link.text}</small>
            </span>
            <ChevronRight size={16} />
          </button>
        ))}
      </nav>

      {children}
      {mode === "private" ? (
        <section className={cn("user-exit", confirming && "confirming")}>
          {confirming ? (
            <>
              <p>
                <strong>Sair deste aparelho?</strong>
                Você precisará entrar de novo para ver seus lançamentos, e as
                notificações deste aparelho serão desativadas.
              </p>
              <div className="user-exit-actions">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirming(false)}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  className="user-exit-confirm"
                  disabled={working}
                  onClick={async () => {
                    setWorking(true);
                    try {
                      await onLogout();
                    } finally {
                      setWorking(false);
                    }
                  }}
                >
                  <LogOut size={15} />
                  Sair
                </Button>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="user-exit-button"
              onClick={() => setConfirming(true)}
            >
              <span className="user-link-icon">
                <LogOut size={17} />
              </span>
              <span className="user-link-text">
                <strong>Sair da conta</strong>
                <small>Encerrar a sessão neste aparelho</small>
              </span>
            </button>
          )}
        </section>
      ) : (
        <Button className="form-submit" onClick={onLogin}>
          <LogIn size={16} />
          Entrar na minha conta
        </Button>
      )}
    </div>
  );
}
