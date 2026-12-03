"use client";
import { useState } from "react";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
type Mutate = (
  action: Record<string, unknown>,
  update: (state: State) => State,
) => Promise<boolean>;
export default function MailSetup({
  state,
  privateMode,
  mutate,
  onConfigured,
}: {
  state: State;
  privateMode: boolean;
  mutate: Mutate;
  onConfigured: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  if (!privateMode) return null;
  return (
    <>
      {state.viewerSlot === 1 && (
        <form
          className="tool-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            setBusy(true);
            setMessage("");
            try {
              const appPassword = String(new FormData(form).get("appPassword")),
                response = await fetch("/api/mail-settings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ appPassword }),
                }),
                data = await response.json();
              if (!response.ok) throw Error(data.error);
              onConfigured();
              setMessage(
                "Envio validado. Um teste foi enviado ao seu Gmail cadastrado.",
              );
            } catch (error) {
              setMessage(
                error instanceof Error
                  ? error.message
                  : "Não foi possível configurar.",
              );
            } finally {
              form.reset();
              setBusy(false);
            }
          }}
        >
          <h3>Usar seu Gmail cadastrado</h3>
          <p>
            Crie uma senha de app de 16 letras no Google. Ela será validada no
            Gmail e armazenada de forma criptografada no servidor do Oikonomos.
          </p>
          <a
            className="text-button"
            href="https://support.google.com/mail/answer/185833?hl=pt-BR"
            target="_blank"
            rel="noreferrer"
          >
            Como criar uma senha de app no Google
          </a>
          <label>
            Senha de app do Google
            <input
              type="password"
              name="appPassword"
              required
              minLength={16}
              maxLength={32}
              autoComplete="off"
            />
          </label>
          <Button disabled={busy}>Salvar e enviar teste para meu e-mail</Button>
        </form>
      )}
      <form
        className="tool-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            settings = {
              emailAlerts: f.get("emailAlerts") === "on",
              monthlySummary: f.get("monthlySummary") === "on",
              // Chosen in "Avisos"; kept as it is here.
              ...(state.notificationSettings?.weeklySummary
                ? { weeklySummary: true }
                : {}),
            };
          setBusy(true);
          try {
            if (
              await mutate(
                { action: "notificationSettings", settings },
                (s) => ({ ...s, notificationSettings: settings }),
              )
            )
              setMessage("Preferências de envio salvas.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h3>Meus e-mails opcionais</h3>
        <label className="checkbox-label">
          <input
            type="checkbox"
            name="emailAlerts"
            defaultChecked={state.notificationSettings?.emailAlerts}
          />
          Avisos diários de orçamento e vencimentos
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            name="monthlySummary"
            defaultChecked={state.notificationSettings?.monthlySummary}
          />
          Fechamento mensal dos meus lançamentos visíveis
        </label>
        <p>
          Enviados ao e-mail do seu acesso após configurar o remetente.
          Desmarque para deixar de receber.
        </p>
        <Button disabled={busy} variant="outline">
          Salvar minhas preferências
        </Button>
      </form>
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
    </>
  );
}
