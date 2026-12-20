"use client";
import { BRAND, BrandMark } from "./brand";
import { useEffect, useId, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Fingerprint,
} from "@/components/icons";
import { authClient } from "@/lib/auth-client";
import { googleMark } from "@/lib/palette";
import BankerStage, { type BankerMood } from "./banker-robot";

type Step = "login" | "totp" | "backup" | "request" | "reset";

const googleMessage = (error: string) =>
  error === "signup_disabled" || error === "account_not_linked"
    ? "Esta conta Google não tem acesso à casa. Use o Gmail cadastrado no Oika ou entre com e-mail e senha."
    : "Não foi possível entrar com o Google. Tente novamente ou use e-mail e senha.";

const titles: Record<Step, string> = {
  login: "Entrar",
  request: "Recuperar acesso",
  reset: "Defina sua senha",
  totp: "Confirme seu acesso",
  backup: "Confirme seu acesso",
};
const leads: Record<Step, string> = {
  login: "Seu dinheiro, com clareza. Espaço privado da sua casa.",
  request:
    "Informe o e-mail cadastrado e enviaremos um link privado para criar a senha.",
  reset: "Escolha uma senha longa, com pelo menos 12 caracteres.",
  totp: "Digite o código de 6 dígitos do seu aplicativo autenticador.",
  backup: "Digite um dos códigos de recuperação que você guardou.",
};
// What Nex, the banker robot, says in each situation.
const greetings: Record<Step, string> = {
  login: "Olá! Sou o Nex, o banqueiro da casa.",
  request: "Eu mando o link. O cofre continua trancado.",
  reset: "Senha longa, cofre seguro.",
  totp: "Só falta o código de verificação.",
  backup: "Código de recuperação? Pode digitar.",
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
      <path
        fill={googleMark.blue}
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <path
        fill={googleMark.green}
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
      />
      <path
        fill={googleMark.yellow}
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <path
        fill={googleMark.red}
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

export default function AccessScreen({
  recoveryAvailable,
  challenge = false,
  reset = false,
  googleLogin = false,
  googleError,
}: {
  recoveryAvailable: boolean;
  challenge?: boolean;
  reset?: boolean;
  googleLogin?: boolean;
  googleError?: string;
}) {
  const [step, setStep] = useState<Step>(
    reset ? "reset" : challenge ? "totp" : "login",
  );
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      googleError === undefined ? "" : googleMessage(googleError),
    ),
    [failed, setFailed] = useState(googleError !== undefined),
    [shaking, setShaking] = useState(false),
    [focus, setFocus] = useState<"" | "text" | "secret">(""),
    [visible, setVisible] = useState(false),
    [caps, setCaps] = useState(false),
    // Face ID / fingerprint: offered where the browser supports passkeys.
    [passkeyReady, setPasskeyReady] = useState(false);
  useEffect(() => {
    setPasskeyReady(typeof window.PublicKeyCredential === "function");
  }, []);
  const ids = useId();

  // The robot shakes its head for a moment after each failed attempt.
  useEffect(() => {
    if (!shaking) return;
    const timer = setTimeout(() => setShaking(false), 2200);
    return () => clearTimeout(timer);
  }, [shaking]);

  const fail = (text: string) => {
    setMessage(text);
    setFailed(true);
    setShaking(true);
  };
  const go = (next: Step) => {
    setStep(next);
    setMessage("");
    setFailed(false);
    setVisible(false);
    setCaps(false);
  };

  async function signInWithGoogle() {
    setBusy(true);
    setMessage("");
    try {
      // Success and error both return through a full redirect to these URLs.
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/?private=1",
        errorCallbackURL: "/?private=1&acesso=google",
      });
      if (result.error) throw Error();
    } catch {
      fail(googleMessage(""));
      setBusy(false);
    }
  }
  async function signInWithPasskey() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.signIn.passkey();
      if (!result || result.error || !result.data)
        throw Error(
          "Não deu para entrar com Face ID ou digital. Cadastre o aparelho no seu perfil depois de entrar com a senha ou o Google.",
        );
      window.location.assign("/");
    } catch (error) {
      fail(
        error instanceof Error ? error.message : "Não foi possível entrar.",
      );
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setFailed(false);
    const form = new FormData(e.currentTarget);
    try {
      if (step === "login") {
        const result = await authClient.signIn.email({
          email: String(form.get("email")),
          password: String(form.get("password")),
        });
        if (result.error)
          throw Error("Não foi possível entrar. Confira seu e-mail e senha.");
        if (
          result.data &&
          "twoFactorRedirect" in result.data &&
          result.data.twoFactorRedirect
        )
          go("totp");
        else window.location.assign("/");
      } else if (step === "totp" || step === "backup") {
        const result =
          step === "totp"
            ? await authClient.twoFactor.verifyTotp({
                code: String(form.get("code")),
              })
            : await authClient.twoFactor.verifyBackupCode({
                code: String(form.get("code")),
              });
        if (result.error) throw Error("Código inválido ou expirado.");
        window.location.assign("/");
      } else if (step === "request") {
        const result = await authClient.requestPasswordReset({
          email: String(form.get("email")),
          redirectTo: window.location.origin + "/",
        });
        if (result.error)
          throw Error("Não foi possível solicitar o link agora.");
        setMessage(
          "Se esse e-mail tiver acesso, você receberá um link privado para definir sua senha.",
        );
      } else {
        const token = new URLSearchParams(window.location.search).get("token");
        if (!token) throw Error("Link inválido.");
        const result = await authClient.resetPassword({
          token,
          newPassword: String(form.get("password")),
        });
        if (result.error)
          throw Error("Link inválido ou expirado. Solicite outro link.");
        window.location.assign("/");
      }
    } catch (error) {
      fail(
        error instanceof Error ? error.message : "Não foi possível continuar.",
      );
    } finally {
      setBusy(false);
    }
  }

  const mood: BankerMood = busy
    ? "busy"
    : shaking
      ? "nope"
      : focus === "secret" && !visible
        ? "shy"
        : focus
          ? "typing"
          : "idle";
  const line =
    mood === "busy"
      ? "Conferindo o cofre…"
      : mood === "nope"
        ? "Hmm… algo não bateu. Tente de novo."
        : mood === "shy"
          ? "Pode digitar. Não estou olhando!"
          : greetings[step];

  return (
    <main className="auth-page">
      <div className="auth-card">
        <section className="auth-form">
          <header className="auth-top">
            <span className="auth-logo">
              <span className="auth-logo-mark" aria-hidden="true">
                <BrandMark size={26} />
              </span>
              <span>
                {BRAND}
                <small>finanças da casa</small>
              </span>
            </span>
            <span className="auth-chip">
              <ShieldCheck size={13} />
              Só para membros da casa
            </span>
          </header>

          <div className="auth-body" key={step}>
            <h1>{titles[step]}</h1>
            <p className="auth-lead">{leads[step]}</p>

            {step === "login" && passkeyReady && (
              <button
                type="button"
                className="auth-social auth-passkey"
                disabled={busy}
                onClick={signInWithPasskey}
              >
                <Fingerprint size={18} aria-hidden="true" />
                Entrar com Face ID ou digital
              </button>
            )}
            {step === "login" && googleLogin && (
              <>
                <button
                  type="button"
                  className="auth-social"
                  disabled={busy}
                  onClick={signInWithGoogle}
                >
                  <GoogleMark />
                  Entrar com Google
                </button>
                <p className="auth-divider">
                  <span>ou continue com e-mail e senha</span>
                </p>
              </>
            )}

            <form
              onSubmit={submit}
              onFocus={(e) => {
                const target = e.target as HTMLElement;
                if (target instanceof HTMLInputElement)
                  setFocus(target.dataset.secret ? "secret" : "text");
              }}
              onBlur={() => setFocus("")}
            >
              {(step === "login" || step === "request") && (
                <div className="auth-field">
                  <label htmlFor={`${ids}-email`}>E-mail</label>
                  <div className="auth-input">
                    <Mail size={17} aria-hidden="true" />
                    <input
                      id={`${ids}-email`}
                      required
                      name="email"
                      type="email"
                      placeholder="voce@email.com"
                      autoComplete="username"
                    />
                  </div>
                </div>
              )}
              {(step === "login" || step === "reset") && (
                <div className="auth-field">
                  <label htmlFor={`${ids}-password`}>
                    {step === "reset" ? "Nova senha" : "Senha"}
                  </label>
                  <div className="auth-input">
                    <LockKeyhole size={17} aria-hidden="true" />
                    <input
                      id={`${ids}-password`}
                      required
                      name="password"
                      data-secret="1"
                      type={visible ? "text" : "password"}
                      minLength={12}
                      placeholder="Sua senha"
                      autoComplete={
                        step === "reset" ? "new-password" : "current-password"
                      }
                      onKeyUp={(e) => setCaps(e.getModifierState("CapsLock"))}
                    />
                    <button
                      type="button"
                      className="auth-peek"
                      aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                      aria-pressed={visible}
                      onClick={() => setVisible((v) => !v)}
                    >
                      {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {caps && (
                    <small className="auth-hint">Caps Lock está ativado.</small>
                  )}
                </div>
              )}
              {(step === "totp" || step === "backup") && (
                <div className="auth-field">
                  <label htmlFor={`${ids}-code`}>
                    {step === "totp"
                      ? "Código do autenticador"
                      : "Código de recuperação"}
                  </label>
                  <div className="auth-input">
                    <KeyRound size={17} aria-hidden="true" />
                    <input
                      id={`${ids}-code`}
                      required
                      name="code"
                      className={step === "totp" ? "auth-code" : undefined}
                      placeholder={step === "totp" ? "000000" : "Seu código"}
                      autoComplete="one-time-code"
                      inputMode={step === "totp" ? "numeric" : "text"}
                    />
                  </div>
                </div>
              )}
              {message && (
                <p
                  role="status"
                  className={failed ? "auth-message error" : "auth-message"}
                >
                  {message}
                </p>
              )}
              <button className="auth-submit" disabled={busy} type="submit">
                {busy ? (
                  <>
                    <LoaderCircle size={18} className="spin" />
                    Aguarde…
                  </>
                ) : (
                  <>
                    {step === "login" ? "Entrar" : "Continuar"}
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>

            <div className="auth-links">
              {step === "login" && recoveryAvailable && (
                <button type="button" onClick={() => go("request")}>
                  Primeiro acesso ou esqueci minha senha
                </button>
              )}
              {(step === "totp" || step === "backup") && (
                <button
                  type="button"
                  onClick={() => go(step === "totp" ? "backup" : "totp")}
                >
                  {step === "totp"
                    ? "Usar código de recuperação"
                    : "Usar autenticador"}
                </button>
              )}
              {step !== "login" && (
                <button type="button" onClick={() => go("login")}>
                  Voltar ao login
                </button>
              )}
            </div>
          </div>

          <p className="auth-foot">
            Importe seus extratos CSV, Excel ou OFX após entrar. Nenhum banco
            conectado.
          </p>
        </section>
        <BankerStage mood={mood} line={line} />
      </div>
    </main>
  );
}
