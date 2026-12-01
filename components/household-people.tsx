"use client";
import { useEffect, useState, type FormEvent } from "react";
import { UserPlus, Users } from "lucide-react";
import { Button } from "./ui/button";

type Person = {
  id: string;
  name: string;
  email: string | null;
  slot: number;
  you: boolean;
};
type Info = {
  people: Person[];
  canManage: boolean;
  next: { role: "member"; slot: number } | { role: "guest" } | null;
  entry: { google: boolean; mail: boolean } | null;
};

const roleLabel = (slot: number) =>
  slot === 0 ? "Convidado" : `Membro ${slot}`;

function entryHint(entry: NonNullable<Info["entry"]>) {
  if (entry.google && entry.mail)
    return "A pessoa entra com o Google ou cria uma senha pelo link enviado por e-mail.";
  if (entry.google)
    return "A pessoa entra pelo botão “Entrar com Google”, com a conta Google deste e-mail.";
  return "A pessoa recebe por e-mail um link para criar a própria senha.";
}

/** Who has access to the household, and adding the next person when there is room. */
export default function HouseholdPeople() {
  const [info, setInfo] = useState<Info | null>(null),
    [failed, setFailed] = useState(false),
    [email, setEmail] = useState(""),
    [confirming, setConfirming] = useState(false),
    [working, setWorking] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/household", { cache: "no-store" });
      if (!response.ok) throw Error();
      setInfo(await response.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);

  function review(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice("");
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Informe um e-mail válido.");
      return;
    }
    setConfirming(true);
  }

  async function add() {
    setWorking(true);
    setError("");
    try {
      const address = email.trim().toLowerCase();
      const response = await fetch("/api/household", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: address }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setNotice(
        result.emailSent
          ? `Acesso criado. Enviamos a ${address} um link para criar a senha.`
          : `Acesso criado. ${address} já pode entrar com o botão “Entrar com Google”.`,
      );
      setEmail("");
      setConfirming(false);
      await load();
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : "Não foi possível adicionar a pessoa agora.",
      );
      setConfirming(false);
    } finally {
      setWorking(false);
    }
  }

  if (failed)
    return (
      <section className="household">
        <p className="household-empty">
          Não foi possível carregar as pessoas da casa agora.
        </p>
      </section>
    );
  if (!info) return null;
  const { next, entry } = info;

  return (
    <section className="household" aria-labelledby="household-title">
      <header className="household-head">
        <span className="user-link-icon">
          <Users size={17} />
        </span>
        <span className="user-link-text">
          <strong id="household-title">Pessoas da casa</strong>
          <small>Quem tem acesso aos dados compartilhados</small>
        </span>
      </header>
      <ul className="household-list">
        {info.people.map((person) => (
          <li key={person.id} className="household-person">
            <span className="avatar-photo household-initial" aria-hidden>
              {(person.name.trim()[0] ?? "?").toUpperCase()}
            </span>
            <span className="household-person-text">
              <strong>
                {person.name}
                {person.you && person.name.trim() !== "Você" && (
                  <em> · você</em>
                )}
              </strong>
              {person.email && <small>{person.email}</small>}
            </span>
            <span className="user-chip">{roleLabel(person.slot)}</span>
          </li>
        ))}
      </ul>

      {info.canManage &&
        (next && entry && (entry.google || entry.mail) ? (
          <form className="household-add" onSubmit={review}>
            <label htmlFor="household-email">Adicionar pessoa</label>
            <div className="household-add-row">
              <input
                id="household-email"
                type="email"
                inputMode="email"
                autoComplete="off"
                placeholder="email@gmail.com"
                value={email}
                disabled={working || confirming}
                onChange={(e) => setEmail(e.target.value)}
              />
              {!confirming && (
                <Button size="sm" disabled={working || !email.trim()}>
                  <UserPlus size={15} />
                  Adicionar
                </Button>
              )}
            </div>
            <p className="household-hint">
              {next.role === "guest"
                ? "Entra como convidado: usa os dados compartilhados e tem lançamentos pessoais próprios, mas não participa do acerto do casal."
                : `Entra como membro ${next.slot} e participa do acerto do casal.`}{" "}
              {entryHint(entry)}
            </p>
            {confirming && (
              <div className="household-confirm" role="alertdialog">
                <p>
                  Dar acesso a <strong>{email.trim().toLowerCase()}</strong>{" "}
                  como{" "}
                  {next.role === "guest" ? "convidado" : `membro ${next.slot}`}?
                  A pessoa verá todos os lançamentos compartilhados da casa.
                </p>
                <div className="user-exit-actions">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={working}
                    onClick={() => setConfirming(false)}
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={working}
                    onClick={add}
                  >
                    {working ? "Adicionando…" : "Confirmar acesso"}
                  </Button>
                </div>
              </div>
            )}
          </form>
        ) : (
          <p className="household-empty">
            {next
              ? "Para adicionar alguém, ative o login com Google ou configure o envio de e-mail em Central NEXO → Integrações."
              : "A casa está completa: dois membros e um convidado."}
          </p>
        ))}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="user-notice household-notice" role="status">
          {notice}
        </p>
      )}
    </section>
  );
}
