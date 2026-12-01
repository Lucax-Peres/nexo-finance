"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  ChevronRight,
  HeartHandshake,
  House,
  LockKeyhole,
  LogIn,
  Pencil,
  PiggyBank,
  Settings,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import { Avatar } from "./user-panel";

export type HouseholdPersonView = {
  id: string;
  name: string;
  email: string | null;
  slot: number;
  photo: string | null;
  you: boolean;
};
export type HouseholdInfo = {
  name: string;
  people: HouseholdPersonView[];
  canManage: boolean;
  next: { role: "member"; slot: number } | { role: "guest" } | null;
  entry: { google: boolean; mail: boolean } | null;
};
export type Household = {
  info: HouseholdInfo | null;
  failed: boolean;
  reload: () => Promise<void>;
};

/** Up to two members and one guest share a house. */
export const HOUSE_CAPACITY = 3;

async function send(method: string, body: unknown) {
  const response = await fetch("/api/household", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Error(result.error || "Não foi possível concluir agora.");
  return result;
}

/** The household as the signed-in person sees it; nothing is fetched in local mode. */
export function useHousehold(enabled: boolean): Household {
  const [info, setInfo] = useState<HouseholdInfo | null>(null),
    [failed, setFailed] = useState(false);
  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/household", { cache: "no-store" });
      if (!response.ok) throw Error();
      setInfo(await response.json());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);
  return { info: enabled ? info : null, failed: enabled && failed, reload };
}

export function householdSummary(info: HouseholdInfo | null) {
  if (!info) return "Espaço do casal";
  const count = info.people.length,
    free = HOUSE_CAPACITY - count;
  return `${count} ${count === 1 ? "pessoa" : "pessoas"}${
    free > 0 ? ` · ${free} ${free === 1 ? "vaga livre" : "vagas livres"}` : ""
  }`;
}

const roleLabel = (slot: number) =>
  slot === 0 ? "Convidado" : `Membro ${slot}`;
const slotTitle = (slot: number) =>
  slot === 0 ? "Vaga de convidado" : `Vaga de membro ${slot}`;
const slotText = (slot: number) =>
  slot === 0
    ? "Vê e lança despesas compartilhadas, sem entrar no acerto."
    : "Divide a casa com você e participa do acerto do casal.";

function entryHint(entry: NonNullable<HouseholdInfo["entry"]>) {
  if (entry.google && entry.mail)
    return "A pessoa entra com o Google ou cria uma senha pelo link enviado por e-mail.";
  if (entry.google)
    return "A pessoa entra pelo botão “Entrar com Google”, com a conta Google deste e-mail.";
  return "A pessoa recebe por e-mail um link para criar a própria senha.";
}

function HouseName({
  info,
  onSaved,
}: {
  info: HouseholdInfo;
  onSaved: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false),
    [value, setValue] = useState(info.name),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setWorking(true);
    setError("");
    try {
      await send("PATCH", { houseName: value });
      await onSaved();
      setEditing(false);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setWorking(false);
    }
  }
  if (!editing)
    return (
      <h3 className="house-name">
        <span>{info.name}</span>
        {info.canManage && (
          <button
            type="button"
            className="house-icon-button"
            aria-label="Renomear a casa"
            title="Renomear a casa"
            onClick={() => {
              setValue(info.name);
              setEditing(true);
            }}
          >
            <Pencil size={14} />
          </button>
        )}
      </h3>
    );
  return (
    <form className="house-name-form" onSubmit={save}>
      <input
        autoFocus
        aria-label="Nome da casa"
        maxLength={40}
        value={value}
        disabled={working}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setEditing(false);
          }
        }}
      />
      <button
        className="house-icon-button confirm"
        aria-label="Salvar nome da casa"
        disabled={working || value.trim().length < 2}
      >
        <Check size={15} />
      </button>
      <button
        type="button"
        className="house-icon-button"
        aria-label="Cancelar"
        onClick={() => setEditing(false)}
      >
        <X size={15} />
      </button>
      {error && (
        <small className="house-field-error" role="alert">
          {error}
        </small>
      )}
    </form>
  );
}

function InviteForm({
  next,
  entry,
  onDone,
  onCancel,
}: {
  next: NonNullable<HouseholdInfo["next"]>;
  entry: NonNullable<HouseholdInfo["entry"]>;
  onDone: (message: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [email, setEmail] = useState(""),
    [confirming, setConfirming] = useState(false),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  const address = email.trim().toLowerCase(),
    role = next.role === "guest" ? "convidado" : `membro ${next.slot}`;

  function review(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError("Informe um e-mail válido.");
      return;
    }
    setConfirming(true);
  }
  async function add() {
    setWorking(true);
    setError("");
    try {
      const result = await send("POST", { email: address });
      await onDone(
        result.emailSent
          ? `Acesso criado. Enviamos a ${address} um link para criar a senha.`
          : `Acesso criado. ${address} já pode entrar com o botão “Entrar com Google”.`,
      );
    } catch (failure) {
      setError((failure as Error).message);
      setConfirming(false);
    } finally {
      setWorking(false);
    }
  }

  return (
    <form className="house-invite" onSubmit={review}>
      <label htmlFor="house-invite-email">E-mail da pessoa</label>
      <div className="house-invite-row">
        <input
          id="house-invite-email"
          type="email"
          inputMode="email"
          autoComplete="off"
          autoFocus
          placeholder="nome@gmail.com"
          value={email}
          disabled={working || confirming}
          onChange={(e) => setEmail(e.target.value)}
        />
        {!confirming && (
          <Button size="sm" disabled={!address}>
            Continuar
          </Button>
        )}
      </div>
      <p className="house-muted">{entryHint(entry)}</p>
      {confirming ? (
        <div
          className="house-confirm"
          role="alertdialog"
          aria-label="Confirmar acesso"
        >
          <p>
            Dar acesso a <strong>{address}</strong> como {role}? A pessoa verá
            todos os lançamentos compartilhados da casa.
          </p>
          <div className="house-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={working}
              onClick={() => setConfirming(false)}
            >
              Voltar
            </Button>
            <Button type="button" size="sm" disabled={working} onClick={add}>
              {working ? "Adicionando…" : "Confirmar acesso"}
            </Button>
          </div>
        </div>
      ) : (
        <button type="button" className="house-text-button" onClick={onCancel}>
          Cancelar convite
        </button>
      )}
      {error && (
        <p className="house-field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

function RemoveGuest({
  person,
  onDone,
}: {
  person: HouseholdPersonView;
  onDone: (message: string) => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  async function remove() {
    setWorking(true);
    setError("");
    try {
      await send("DELETE", { userId: person.id });
      await onDone(`O acesso de ${person.name} foi removido.`);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setWorking(false);
    }
  }
  if (!confirming)
    return (
      <button
        type="button"
        className="house-icon-button danger"
        aria-label={`Remover o acesso de ${person.name}`}
        title="Remover acesso"
        onClick={() => setConfirming(true)}
      >
        <UserMinus size={15} />
      </button>
    );
  return (
    <div
      className="house-confirm danger"
      role="alertdialog"
      aria-label="Remover acesso"
    >
      <p>
        Remover o acesso de <strong>{person.name}</strong>? A sessão termina em
        todos os aparelhos. Os lançamentos pessoais ficam guardados e voltam se
        a pessoa for convidada de novo.
      </p>
      <div className="house-actions">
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
          className="house-danger-button"
          disabled={working}
          onClick={remove}
        >
          {working ? "Removendo…" : "Remover acesso"}
        </Button>
      </div>
      {error && (
        <p className="house-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function MyName({
  person,
  onSaved,
}: {
  person: HouseholdPersonView;
  onSaved: (name: string) => Promise<void>;
}) {
  const [value, setValue] = useState(person.name),
    [working, setWorking] = useState(false),
    [notice, setNotice] = useState(""),
    [error, setError] = useState("");
  const changed = value.replace(/\s+/g, " ").trim() !== person.name;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setWorking(true);
    setNotice("");
    setError("");
    try {
      const { myName } = await send("PATCH", { myName: value });
      setValue(myName);
      await onSaved(myName);
      setNotice("Nome atualizado.");
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <form className="house-card house-my-name" onSubmit={save}>
      <label htmlFor="house-my-name">
        <strong>Seu nome na casa</strong>
        <small>Aparece para as outras pessoas, no acerto e no seu perfil.</small>
      </label>
      <div className="house-invite-row">
        <input
          id="house-my-name"
          maxLength={40}
          autoComplete="given-name"
          value={value}
          disabled={working}
          onChange={(e) => {
            setValue(e.target.value);
            setNotice("");
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={working || !changed || value.trim().length < 2}
        >
          {working ? "Salvando…" : "Salvar"}
        </Button>
      </div>
      {notice && (
        <p className="house-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="house-field-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const shortcuts = [
  {
    id: "couple",
    icon: HeartHandshake,
    title: "Acerto do casal",
    text: "Quem pagou o quê e quanto falta acertar",
    membersOnly: true,
  },
  {
    id: "budgets",
    icon: PiggyBank,
    title: "Divisão do mês",
    text: "Sua renda e a parte de cada um nas despesas",
    membersOnly: false,
  },
  {
    id: "settings",
    icon: Settings,
    title: "Configurações e segurança",
    text: "Verificação em duas etapas, backups e integrações",
    membersOnly: false,
  },
] as const;
export type HouseholdShortcut = (typeof shortcuts)[number]["id"];

/** "Nossa casa": the house's name, who is in it, invitations and shortcuts. */
export default function HouseholdPanel({
  mode,
  household,
  onNavigate,
  onLogin,
  onMyName,
}: {
  mode: "local" | "private";
  household: Household;
  onNavigate: (target: HouseholdShortcut) => void;
  onLogin: () => void;
  onMyName: (name: string) => void;
}) {
  const { info, failed, reload } = household,
    [inviting, setInviting] = useState(false),
    [notice, setNotice] = useState("");

  if (mode === "local")
    return (
      <div className="house-panel" tabIndex={-1} data-initial-focus>
        <section className="house-hero">
          <span className="house-hero-icon">
            <House size={24} />
          </span>
          <div className="house-hero-text">
            <h3 className="house-name">
              <span>Nossa casa</span>
            </h3>
            <span>Dados neste navegador</span>
          </div>
        </section>
        <p className="house-muted house-local">
          No modo local, os lançamentos ficam só neste navegador e ninguém mais
          tem acesso. Entre na sua conta para dividir a casa com outra pessoa e
          fazer o acerto do casal.
        </p>
        <Button className="form-submit" onClick={onLogin}>
          <LogIn size={16} />
          Entrar na minha conta
        </Button>
      </div>
    );
  if (!info)
    return (
      <div className="house-panel" tabIndex={-1} data-initial-focus>
        <p className="house-muted" role="status">
          {failed
            ? "Não foi possível carregar a casa agora."
            : "Carregando a casa…"}
        </p>
        {failed && (
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            Tentar de novo
          </Button>
        )}
      </div>
    );

  const me = info.people.find((p) => p.you),
    canInvite = Boolean(
      info.canManage &&
        info.next &&
        info.entry &&
        (info.entry.google || info.entry.mail),
    ),
    nextSlot = info.next
      ? info.next.role === "guest"
        ? 0
        : info.next.slot
      : null,
    slots = [1, 2, 0].map((slot) => ({
      slot,
      person: info.people.find((p) => p.slot === slot),
    }));
  async function changed(message: string) {
    setInviting(false);
    setNotice(message);
    await reload();
  }

  return (
    <div className="house-panel" tabIndex={-1} data-initial-focus>
      <section className="house-hero">
        <span className="house-hero-icon">
          <House size={24} />
        </span>
        <div className="house-hero-text">
          <HouseName key={info.name} info={info} onSaved={reload} />
          <span>
            {info.people.length} de {HOUSE_CAPACITY} acessos em uso
          </span>
        </div>
        <div className="house-stack" aria-hidden>
          {info.people.map((p) => (
            <Avatar key={p.id} name={p.name} image={p.photo} size={30} />
          ))}
        </div>
      </section>

      <section className="house-card" aria-labelledby="house-people-title">
        <header className="house-card-head">
          <strong id="house-people-title">Pessoas da casa</strong>
          <small>Quem vê os lançamentos compartilhados</small>
        </header>
        <ul className="house-people">
          {slots.map(({ slot, person }) =>
            person ? (
              <li key={person.id} className="house-person">
                <div className="house-person-row">
                  <Avatar name={person.name} image={person.photo} size={40} />
                  <span className="house-person-text">
                    <strong>
                      <span>{person.name}</span>
                      {person.you && person.name.trim() !== "Você" && (
                        <em className="house-you">Você</em>
                      )}
                    </strong>
                    {person.email && <small>{person.email}</small>}
                  </span>
                  <span
                    className={cn("user-chip", slot === 0 && "house-chip-guest")}
                  >
                    {roleLabel(slot)}
                  </span>
                  {slot === 0 && info.canManage && !person.you && (
                    <RemoveGuest person={person} onDone={changed} />
                  )}
                </div>
              </li>
            ) : (
              <li key={`free-${slot}`} className="house-person free">
                <div className="house-person-row">
                  <span className="house-free-avatar">
                    <UserPlus size={17} />
                  </span>
                  <span className="house-person-text">
                    <strong>{slotTitle(slot)}</strong>
                    <small>{slotText(slot)}</small>
                  </span>
                  {canInvite && nextSlot === slot && !inviting && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setNotice("");
                        setInviting(true);
                      }}
                    >
                      <UserPlus size={15} />
                      Convidar
                    </Button>
                  )}
                </div>
                {canInvite &&
                  nextSlot === slot &&
                  inviting &&
                  info.next &&
                  info.entry && (
                    <InviteForm
                      next={info.next}
                      entry={info.entry}
                      onDone={changed}
                      onCancel={() => setInviting(false)}
                    />
                  )}
                {info.canManage && nextSlot === slot && !canInvite && (
                  <p className="house-muted house-slot-note">
                    Para convidar, ative o login com Google ou configure o envio
                    de e-mail em Central NEXO → Integrações.
                  </p>
                )}
                {info.canManage && nextSlot !== null && nextSlot !== slot && (
                  <p className="house-muted house-slot-note">
                    Disponível depois que a vaga de membro for preenchida.
                  </p>
                )}
              </li>
            ),
          )}
        </ul>
        {notice && (
          <p className="house-notice house-card-foot" role="status">
            {notice}
          </p>
        )}
      </section>

      {me && (
        <MyName
          key={me.id}
          person={me}
          onSaved={async (name) => {
            onMyName(name);
            await reload();
          }}
        />
      )}

      <nav className="user-links" aria-label="Atalhos da casa">
        {shortcuts
          .filter((s) => !s.membersOnly || me?.slot !== 0)
          .map((s) => (
            <button
              key={s.id}
              type="button"
              className="user-link"
              onClick={() => onNavigate(s.id)}
            >
              <span className="user-link-icon">
                <s.icon size={17} />
              </span>
              <span className="user-link-text">
                <strong>{s.title}</strong>
                <small>{s.text}</small>
              </span>
              <ChevronRight size={16} />
            </button>
          ))}
      </nav>

      <section
        className="house-card house-rules"
        aria-labelledby="house-rules-title"
      >
        <header className="house-card-head">
          <strong id="house-rules-title">Como funciona o acesso</strong>
        </header>
        <ul>
          <li>
            <HeartHandshake size={16} />
            <span>
              <strong>Membros</strong> veem os lançamentos compartilhados e
              participam do acerto do casal.
            </span>
          </li>
          <li>
            <UserPlus size={16} />
            <span>
              <strong>O convidado</strong> vê e lança despesas compartilhadas,
              sem entrar no acerto.
            </span>
          </li>
          <li>
            <LockKeyhole size={16} />
            <span>
              <strong>Lançamentos pessoais</strong> aparecem só para quem os
              criou.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
}
