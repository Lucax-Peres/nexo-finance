"use client";
import { useEffect, useState } from "react";
import { CalendarPlus, Copy, Link2Off, RefreshCw } from "@/components/icons";
import { Button } from "./ui/button";

async function call(method: "GET" | "POST" | "DELETE") {
  const response = await fetch("/api/calendar", {
    method,
    cache: "no-store",
    headers: method === "GET" ? undefined : { "content-type": "application/json" },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || "Não foi possível concluir agora.");
  return result as { active: boolean; url?: string; createdAt?: number };
}

/**
 * Subscribing to the calendar in Google Calendar or on the iPhone. The link is
 * shown once, right after it is created: only its hash is stored.
 */
export default function CalendarFeed() {
  const [active, setActive] = useState<boolean | null>(null),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    call("GET")
      .then((r) => setActive(r.active))
      .catch(() => setActive(false));
  }, []);

  async function run(method: "POST" | "DELETE", done: string) {
    setBusy(true);
    setMessage("");
    try {
      const result = await call(method);
      setActive(result.active);
      setUrl(result.url ?? "");
      setMessage(done);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copiado.");
    } catch {
      setMessage("Selecione o link e copie manualmente.");
    }
  }

  return (
    <section className="panel calendar-feed" aria-labelledby="calendar-feed-title">
      <div className="calendar-feed-head">
        <span className="calendar-feed-icon">
          <CalendarPlus size={20} />
        </span>
        <div>
          <h2 id="calendar-feed-title">Ver no Google Agenda ou no iPhone</h2>
          <p className="muted">
            Assine o calendário do Oika e veja na agenda do celular os
            vencimentos, as entradas previstas e o que já foi lançado, mesmo
            com o app fechado.
          </p>
        </div>
      </div>
      {url ? (
        <div className="calendar-feed-link">
          <input readOnly value={url} aria-label="Link do calendário" onFocus={(e) => e.target.select()} />
          <Button size="sm" onClick={copy}>
            <Copy size={15} /> Copiar
          </Button>
          <a className="btn btn-outline btn-sm" href={url.replace(/^https?:/, "webcal:")}>
            Abrir no iPhone
          </a>
        </div>
      ) : null}
      {url && (
        <ol className="calendar-feed-steps">
          <li>
            <strong>Google Agenda (computador):</strong> Outras agendas → + →
            Do URL → cole o link → Adicionar agenda.
          </li>
          <li>
            <strong>iPhone:</strong> toque em “Abrir no iPhone” ou vá em
            Ajustes → Calendário → Contas → Adicionar conta → Outra → Adicionar
            calendário assinado.
          </li>
          <li>
            O link mostra só os seus itens e os da casa, incluindo os
            lançamentos. Guarde-o como uma senha: quem tiver o link vê esses
            valores. O Google Agenda pode levar até um dia para atualizar.
          </li>
        </ol>
      )}
      <div className="calendar-feed-actions">
        {active === false && !url && (
          <Button disabled={busy} onClick={() => run("POST", "Link criado. Copie e cole na sua agenda.")}>
            <CalendarPlus size={15} /> Criar link do calendário
          </Button>
        )}
        {active && (
          <>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                run("POST", "Novo link criado. O anterior parou de funcionar.")
              }
            >
              <RefreshCw size={15} /> {url ? "Gerar outro link" : "Gerar novo link"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => run("DELETE", "Link desativado. As agendas param de atualizar.")}
            >
              <Link2Off size={15} /> Desativar link
            </Button>
          </>
        )}
      </div>
      {active && !url && (
        <p className="muted">
          Um link já está ativo. Por segurança ele não é exibido de novo; gere
          um novo se precisar copiá-lo (o anterior deixa de funcionar).
        </p>
      )}
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
    </section>
  );
}
