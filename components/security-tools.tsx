"use client";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import { encryptBackup, decryptBackup } from "@/lib/backup";
export default function SecurityTools({
  state,
  privateMode,
  restore,
}: {
  state: State;
  privateMode: boolean;
  restore: (state: State) => Promise<boolean>;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [setup, setSetup] = useState<{
      totpURI: string;
      backupCodes: string[];
    } | null>(null),
    [qr, setQr] = useState(""),
    [verified, setVerified] = useState(false),
    [pending, setPending] = useState<State | null>(null);
  const { data: session } = authClient.useSession();
  const enabled = verified || Boolean(session?.user.twoFactorEnabled);
  async function setup2FA(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const f = new FormData(e.currentTarget);
    try {
      const result = await authClient.twoFactor.enable({
        password: String(f.get("password")),
      });
      if (result.error || !result.data || !("totpURI" in result.data))
        throw Error("Não foi possível iniciar. Confira sua senha.");
      setSetup(result.data);
      const { toDataURL } = await import("qrcode");
      setQr(await toDataURL(result.data.totpURI));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erro ao configurar.");
    } finally {
      setBusy(false);
    }
  }
  async function verify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await authClient.twoFactor.verifyTotp({
        code: String(new FormData(e.currentTarget).get("code")),
      });
      if (result.error) throw Error("Código inválido.");
      setVerified(true);
      setSetup(null);
      setQr("");
      setMessage("Autenticação em duas etapas ativada.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erro.");
    } finally {
      setBusy(false);
    }
  }
  async function revokeOtherSessions() {
    setBusy(true);
    setMessage("");
    try {
      const result = await authClient.revokeOtherSessions();
      if (result.error) throw Error("Não foi possível encerrar outras sessões.");
      setMessage("Todas as outras sessões foram encerradas.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Erro ao encerrar sessões.");
    } finally {
      setBusy(false);
    }
  }
  async function backup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      const password = String(f.get("backupPassword")),
        file = f.get("file") as File;
      if (file?.size) {
        if (file.size > 6000000) throw Error("Backup muito grande.");
        setPending(await decryptBackup(await file.text(), password));
        setMessage("Backup validado. Confira a prévia antes de restaurar.");
      } else {
        const text = await encryptBackup(state, password),
          url = URL.createObjectURL(
            new Blob([text], { type: "application/json" }),
          ),
          link = document.createElement("a");
        link.href = url;
        link.download = `nexo-${new Date().toISOString().slice(0, 10)}.nexo`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMessage(
          "Backup criptografado gerado. Guarde a senha: ela não pode ser recuperada.",
        );
      }
      form.reset();
    } catch {
      setMessage(
        "Não foi possível abrir ou gerar o backup. Confira a senha (mínimo 12 caracteres) e o arquivo.",
      );
      setPending(null);
    } finally {
      setBusy(false);
    }
  }
  // The chosen backup file, shown next to the "Escolher arquivo" button.
  const [fileName, setFileName] = useState("");
  return (
    <>
      <section className="panel settings-card">
        <h2>Backup com senha</h2>
        <p>
          Inclui seus lançamentos visíveis e as configurações da casa. Senhas de
          acesso e os lançamentos “Só meu” do outro membro não entram no arquivo.
        </p>
        <form className="tool-form" onSubmit={backup}>
          <label>
            Senha do backup
            <input
              type="password"
              name="backupPassword"
              required
              minLength={12}
              autoComplete="new-password"
            />
          </label>
          <label className="file-pick">
            Arquivo para restaurar (opcional)
            <span className="file-pick-row">
              <span className="btn btn-outline btn-sm" aria-hidden="true">
                Escolher arquivo
              </span>
              <span className="file-pick-name">
                {fileName || "Nenhum arquivo escolhido"}
              </span>
            </span>
            <input
              type="file"
              name="file"
              accept=".nexo"
              className="sr-only"
              onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
            />
          </label>
          <Button disabled={busy}>Gerar backup ou conferir arquivo</Button>
        </form>
        {pending && (
          <div className="inline-note">
            <p>
              {pending.transactions.length} lançamentos ·{" "}
              {pending.categories.length} categorias. A restauração mescla
              lançamentos sem repetir e aplica orçamentos, regras e planejamento
              do backup à casa atual.
            </p>
            <Button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                if (await restore(pending)) {
                  setPending(null);
                  setMessage("Backup restaurado.");
                }
                setBusy(false);
              }}
            >
              Confirmar restauração
            </Button>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </Button>
          </div>
        )}
      </section>
      {privateMode && (
        <section className="panel settings-card">
          <h2>Autenticação em duas etapas</h2>
          {enabled ? (
            <p>
              Ativada. Use o autenticador ou um código de recuperação ao entrar.
            </p>
          ) : !setup ? (
            <form className="tool-form" onSubmit={setup2FA}>
              <p>Proteja seu acesso com um aplicativo autenticador.</p>
              <label>
                Senha atual
                <input
                  required
                  type="password"
                  name="password"
                  autoComplete="current-password"
                />
              </label>
              <Button disabled={busy}>Configurar autenticador</Button>
            </form>
          ) : (
            <>
              <p>
                Escaneie o QR no autenticador. Guarde os códigos de recuperação
                em local privado antes de confirmar.
              </p>
              {qr && (
                <img
                  src={qr}
                  width={220}
                  height={220}
                  alt="QR para configurar seu autenticador"
                />
              )}
              <details>
                <summary>Chave manual e códigos de recuperação</summary>
                <code className="secret-code">{setup.totpURI}</code>
                <pre>{setup.backupCodes.join("\n")}</pre>
              </details>
              <form className="tool-form" onSubmit={verify}>
                <label>
                  Código do autenticador
                  <input
                    name="code"
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                </label>
                <Button disabled={busy}>Confirmar ativação</Button>
              </form>
            </>
          )}
        </section>
      )}
      {privateMode && (
        <section className="panel settings-card">
          <h2>Sessões</h2>
          <p>
            Encerre sessões abertas em outros computadores ou celulares. Esta
            sessão atual continuará ativa.
          </p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={revokeOtherSessions}
          >
            Encerrar outras sessões
          </Button>
        </section>
      )}
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
    </>
  );
}
