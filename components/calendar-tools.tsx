"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import { emptyPlanning, type Planning } from "@/lib/planning";
import {
  calendarEntries,
  type CalendarEntry,
  type CalendarStatus,
} from "@/lib/calendar";
import { parseAmount } from "@/lib/import";

const money = (value: number) =>
  (value / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const longDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
const statusLabel: Record<CalendarStatus, string> = {
  paid: "Pago",
  overdue: "Vencido",
  today: "Vence hoje",
  upcoming: "A vencer",
};
const kindLabel: Record<CalendarEntry["kind"], string> = {
  payment: "Pagamento agendado",
  bill: "Conta recorrente",
  card: "Fatura do cartão",
};
const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function CalendarTools({
  state,
  month,
  today,
  save,
  markPaid,
}: {
  state: State;
  month: string;
  today: string;
  save: (planning: Planning) => Promise<boolean>;
  markPaid: (
    entry: CalendarEntry,
    paid: boolean,
    record: boolean,
  ) => Promise<boolean>;
}) {
  const planning = state.planning ?? emptyPlanning(),
    entries = calendarEntries(state, month, today),
    [picked, setPicked] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  // Keep the selection inside the month being shown.
  const selected = picked?.startsWith(month)
    ? picked
    : today.startsWith(month)
      ? today
      : `${month}-01`;
  const year = Number(month.slice(0, 4)),
    monthIndex = Number(month.slice(5)) - 1,
    offset = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay(),
    length = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate(),
    days = Array.from(
      { length },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
    open = entries.filter((e) => e.status !== "paid"),
    dayEntries = entries.filter((e) => e.date === selected);
  // Phones show the month as weeks (Sunday to Saturday) instead of a cramped grid.
  const weeks: string[][] = [];
  days.forEach((date, i) => {
    if (i === 0 || (offset + i) % 7 === 0) weeks.push([]);
    weeks[weeks.length - 1].push(date);
  });
  const pickDay = (date: string, reveal = false) => {
    setPicked(date);
    if (reveal)
      requestAnimationFrame(() =>
        document
          .querySelector(".calendar-side")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
  };

  async function persist(next: Planning, done: string) {
    setBusy(true);
    setMessage("");
    try {
      if (await save(next)) {
        setMessage(done);
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function schedule(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form);
    let amount: number;
    try {
      amount = parseAmount(f.get("amount"));
      if (amount <= 0) throw Error();
    } catch {
      setMessage("Informe um valor positivo.");
      return;
    }
    const date = String(f.get("date"));
    const payment = {
      id: crypto.randomUUID(),
      name: String(f.get("name") ?? "").trim(),
      amount,
      date,
      paid: false,
    };
    if (
      await persist(
        { ...planning, payments: [...(planning.payments ?? []), payment] },
        `Pagamento agendado para ${longDate(date)}.`,
      )
    ) {
      form.reset();
      setPicked(date);
    }
  }
  /** Paying records the expense in Transações (unless `record` is off); unpaying removes it. */
  async function toggle(entry: CalendarEntry, record = true) {
    const paying = entry.status !== "paid";
    setBusy(true);
    setMessage("");
    try {
      if (await markPaid(entry, paying, record))
        setMessage(
          !paying
            ? "Pagamento desmarcado. A despesa que ele lançou foi removida de Transações."
            : record
              ? "Pago e lançado em Transações: o saldo do período já foi atualizado."
              : "Marcado como pago, sem lançar despesa.",
        );
    } finally {
      setBusy(false);
    }
  }
  function remove(entry: CalendarEntry) {
    if (!window.confirm(`Remover "${entry.name}" do calendário?`)) return;
    return persist(
      {
        ...planning,
        payments: (planning.payments ?? []).filter(
          (p) => p.id !== entry.sourceId,
        ),
      },
      "Pagamento removido.",
    );
  }

  return (
    <div className="calendar-page">
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
      <section className="panel calendar-summary" aria-label="Resumo do mês">
        <div>
          <small>Em aberto no mês</small>
          <strong>{money(open.reduce((s, e) => s + e.amount, 0))}</strong>
        </div>
        <div>
          <small>Já pago</small>
          <strong>
            {money(
              entries
                .filter((e) => e.status === "paid")
                .reduce((s, e) => s + e.amount, 0),
            )}
          </strong>
        </div>
        <div>
          <small>Vencidos</small>
          <strong>
            {entries.filter((e) => e.status === "overdue").length}
          </strong>
        </div>
      </section>
      <section className="panel calendar-weeks" aria-label="Semanas do mês">
        {weeks.map((week) => {
          const items = entries.filter((e) => week.includes(e.date)),
            current = week.includes(today),
            first = week[0].slice(8).replace(/^0/, ""),
            last = longDate(week[week.length - 1]);
          return (
            <div
              key={week[0]}
              className={current ? "calendar-week current" : "calendar-week"}
            >
              <h3>
                {first === last.split(" ")[0] ? last : `${first} a ${last}`}
                {current && <span>Esta semana</span>}
              </h3>
              <div className="calendar-week-days">
                {week.map((date, i) => {
                  const dayItems = entries.filter((e) => e.date === date),
                    weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
                  return (
                    <button
                      key={date}
                      type="button"
                      style={
                        i === 0 ? { gridColumnStart: weekday + 1 } : undefined
                      }
                      className={[
                        date === today && "today",
                        date === selected && "selected",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      aria-pressed={date === selected}
                      aria-label={`${longDate(date)}${dayItems.length ? `, ${dayItems.length} pagamento(s)` : ""}`}
                      onClick={() => pickDay(date, true)}
                    >
                      <small>{weekdays[weekday].slice(0, 1)}</small>
                      <strong>{Number(date.slice(8))}</strong>
                      <span className="calendar-dots" aria-hidden="true">
                        {dayItems.slice(0, 3).map((e) => (
                          <i key={e.id} className={`${e.kind} ${e.status}`} />
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
              {items.length > 0 && (
                <ul className="calendar-list">
                  {items.map((e) => (
                    <li key={e.id} className={`calendar-entry ${e.status}`}>
                      <button
                        type="button"
                        className="calendar-jump"
                        onClick={() => pickDay(e.date, true)}
                      >
                        <span>
                          {e.date.split("-").reverse().slice(0, 2).join("/")}
                        </span>
                        <strong>{e.name}</strong>
                        <small>{statusLabel[e.status]}</small>
                      </button>
                      <span className="calendar-amount">{money(e.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>
      <div className="calendar-layout">
        <section className="panel calendar-panel">
          <div className="calendar-weekdays" aria-hidden="true">
            {weekdays.map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="calendar-grid">
            {Array.from({ length: offset }, (_, i) => (
              <span key={`empty-${i}`} className="calendar-blank" />
            ))}
            {days.map((date) => {
              const items = entries.filter((e) => e.date === date);
              return (
                <button
                  key={date}
                  type="button"
                  className={[
                    "calendar-day",
                    date === selected && "selected",
                    date === today && "today",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-pressed={date === selected}
                  aria-label={`${longDate(date)}${items.length ? `, ${items.length} pagamento(s)` : ""}`}
                  onClick={() => setPicked(date)}
                >
                  <span className="calendar-number">
                    {Number(date.slice(8))}
                  </span>
                  {items.slice(0, 2).map((e) => (
                    <span
                      key={e.id}
                      className={`calendar-chip ${e.kind} ${e.status}`}
                    >
                      {e.name}
                    </span>
                  ))}
                  {items.length > 2 && (
                    <span className="calendar-more">+{items.length - 2}</span>
                  )}
                  {items.length > 0 && (
                    <span className="calendar-dots" aria-hidden="true">
                      {items.slice(0, 3).map((e) => (
                        <i key={e.id} className={`${e.kind} ${e.status}`} />
                      ))}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="calendar-legend">
            <span className="payment">Agendado</span>
            <span className="bill">Conta recorrente</span>
            <span className="card">Fatura do cartão</span>
          </p>
        </section>
        <section className="panel calendar-side">
          <h2>{longDate(selected)}</h2>
          {dayEntries.length ? (
            <ul className="calendar-list">
              {dayEntries.map((e) => (
                <li key={e.id} className={`calendar-entry ${e.status}`}>
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      {kindLabel[e.kind]} · {statusLabel[e.status]}
                    </small>
                  </div>
                  <span className="calendar-amount">{money(e.amount)}</span>
                  {e.kind === "card" ? (
                    <small className="calendar-hint">
                      Quitada ao registrar o pagamento da fatura.
                    </small>
                  ) : (
                    <div className="calendar-actions">
                      <Button
                        size="sm"
                        variant={e.status === "paid" ? "outline" : "default"}
                        disabled={busy}
                        onClick={() => toggle(e)}
                      >
                        {e.status === "paid" ? "Desmarcar" : "Pagar e lançar"}
                      </Button>
                      {e.status !== "paid" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          title="Use se você já lançou essa despesa em Transações"
                          onClick={() => toggle(e, false)}
                        >
                          Só marcar como pago
                        </Button>
                      )}
                      {e.kind === "payment" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Remover ${e.name}`}
                          onClick={() => remove(e)}
                        >
                          Remover
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nenhum pagamento neste dia.</p>
          )}
          <form
            className="tool-form calendar-form"
            key={selected}
            onSubmit={schedule}
          >
            <h3>Agendar pagamento</h3>
            <label>
              Descrição
              <input
                name="name"
                required
                maxLength={80}
                placeholder="Ex.: IPVA, consulta"
              />
            </label>
            <label>
              Valor (R$)
              <input
                name="amount"
                inputMode="decimal"
                required
                placeholder="0,00"
              />
            </label>
            <label>
              Data
              <input name="date" type="date" required defaultValue={selected} />
            </label>
            <Button disabled={busy}>Agendar</Button>
          </form>
          <p className="muted calendar-note">
            Visível para os dois membros da casa. &ldquo;Pagar e lançar&rdquo;
            registra a despesa compartilhada em Transações e reduz o saldo do
            período. Se você já lançou a despesa, use &ldquo;Só marcar como
            pago&rdquo;.
          </p>
        </section>
      </div>
      <section className="panel calendar-month-list">
        <h2>Pagamentos do mês</h2>
        {entries.length ? (
          <ul className="calendar-list">
            {entries.map((e) => (
              <li key={e.id} className={`calendar-entry ${e.status}`}>
                <button
                  type="button"
                  className="calendar-jump"
                  onClick={() => setPicked(e.date)}
                >
                  <span>
                    {e.date.split("-").reverse().slice(0, 2).join("/")}
                  </span>
                  <strong>{e.name}</strong>
                  <small>{statusLabel[e.status]}</small>
                </button>
                <span className="calendar-amount">{money(e.amount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            Nada marcado neste mês. Escolha um dia no calendário para agendar.
          </p>
        )}
      </section>
    </div>
  );
}
