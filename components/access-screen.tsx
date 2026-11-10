"use client";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
const googleMessage = (error: string) =>
  error === "signup_disabled" || error === "account_not_linked"
    ? "Esta conta Google não tem acesso à casa. Use o Gmail cadastrado no NEXO ou entre com e-mail e senha."
    : "Não foi possível entrar com o Google. Tente novamente ou use e-mail e senha.";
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
  const [step, setStep] = useState<
    "login" | "totp" | "backup" | "request" | "reset"
  >(reset ? "reset" : challenge ? "totp" : "login");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(
      googleError === undefined ? "" : googleMessage(googleError),
    );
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
      setMessage(googleMessage(""));
      setBusy(false);
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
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
          setStep("totp");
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
      setMessage(
        error instanceof Error ? error.message : "Não foi possível continuar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access-screen">
      <section className="panel access-card">
        <span className="eyebrow">NEXO FINANCE</span>
        <h1>
          {step === "login"
            ? "Seu dinheiro, com clareza."
            : step === "request"
              ? "Recuperar acesso"
              : step === "reset"
                ? "Defina sua senha"
                : "Confirme seu acesso"}
        </h1>
        <p className="muted">
          Espaço privado da sua casa. Acesso apenas para membros cadastrados.
        </p>
        {step === "login" && googleLogin && (
          <>
            <Button
              type="button"
              variant="outline"
              className="google-login"
              disabled={busy}
              onClick={signInWithGoogle}
            >
              Entrar com Google
            </Button>
            <p className="access-divider" aria-hidden="true">
              ou use e-mail e senha
            </p>
          </>
        )}
        <form onSubmit={submit}>
          {(step === "login" || step === "request") && (
            <label>
              E-mail
              <input
                required
                name="email"
                type="email"
                autoComplete="username"
              />
            </label>
          )}
          {(step === "login" || step === "reset") && (
            <label>
              Senha
              <input
                required
                name="password"
                type="password"
                minLength={12}
                autoComplete={
                  step === "reset" ? "new-password" : "current-password"
                }
              />
            </label>
          )}
          {(step === "totp" || step === "backup") && (
            <label>
              {step === "totp"
                ? "Código do autenticador"
                : "Código de recuperação"}
              <input
                required
                name="code"
                autoComplete="one-time-code"
                inputMode={step === "totp" ? "numeric" : "text"}
              />
            </label>
          )}
          {message && <p role="status">{message}</p>}
          <Button disabled={busy} type="submit">
            {busy ? "Aguarde…" : step === "login" ? "Entrar" : "Continuar"}
          </Button>
        </form>
        {step === "login" && recoveryAvailable && (
          <Button
            variant="ghost"
            onClick={() => {
              setStep("request");
              setMessage("");
            }}
          >
            Primeiro acesso ou esqueci minha senha
          </Button>
        )}
        {(step === "totp" || step === "backup") && (
          <Button
            variant="ghost"
            onClick={() => setStep(step === "totp" ? "backup" : "totp")}
          >
            {step === "totp"
              ? "Usar código de recuperação"
              : "Usar autenticador"}
          </Button>
        )}
        {step !== "login" && (
          <Button
            variant="ghost"
            onClick={() => {
              setStep("login");
              setMessage("");
            }}
          >
            Voltar ao login
          </Button>
        )}
        <p className="muted">
          Importe seus extratos CSV, Excel ou OFX após entrar. Nenhum banco
          conectado.
        </p>
      </section>
    </main>
  );
}
