"use client";
import { useState, type FormEvent } from "react";
import { Button } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import {
  emptyPersonalSchedule,
  emptyPlanning,
  type PersonalSchedule,
  type Planning,
} from "@/lib/planning";
import {
  calendarEntries,
  launchedOfMonth,
  warrantiesOfMonth,
  type CalendarEntry,
  type CalendarStatus,
} from "@/lib/calendar";
import CalendarFeed from "./calendar-feed";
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
// Money coming in reads differently: "received", not "paid".
const inflowStatusLabel: Record<CalendarStatus, string> = {
  paid: "Recebido",
  overdue: "Ainda não recebido",
  today: "Entra hoje",
  upcoming: "A receber",
};
const statusText = (e: CalendarEntry) =>
  (e.kind === "inflow" ? inflowStatusLabel : statusLabel)[e.status];
const kindLabel: Record<CalendarEntry["kind"], string> = {
  payment: "Pagamento agendado",
  bill: "Conta recorrente",
  card: "Fatura do cartão",
  inflow: "Entrada prevista",
};
const signed = (e: CalendarEntry) =>
  e.kind === "inflow" ? `+${money(e.amount)}` : money(e.amount);
const launchedAmount = (t: Transaction) =>
  t.amount > 0 ? `+${money(t.amount)}` : money(-t.amount);
const launchedCount = (count: number) =>
  `${count} ${count === 1 ? "lançamento" : "lançamentos"}`;
const itemsLabel = (count: number) =>
  count ? `, ${count} ${count === 1 ? "item" : "itens"}` : "";
const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function CalendarTools({
  state,
  month,
  today,
  privateMode,
  save,
  savePersonal,
  markPaid,
}: {
  state: State;
  month: string;
  today: string;
  privateMode: boolean;
  save: (planning: Planning) => Promise<boolean>;
  savePersonal: (schedule: PersonalSchedule) => Promise<boolean>;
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
    [message, setMessage] = useState(""),
    [scheduleKind, setScheduleKind] = useState<"payment" | "inflow">("payment"),
    [showLaunched, setShowLaunched] = useState(true);
  const personalSchedule = state.personalSchedule ?? emptyPersonalSchedule(),
    launched = showLaunched ? launchedOfMonth(state, month) : [],
    warranties = warrantiesOfMonth(state, month),
    categoryName = (id: string) =>
      state.categories.find((c) => c.id === id)?.name ?? "Sem categoria",
    launchedOn = (date: string) => launched.filter((t) => t.date === date),
    netOf = (rows: Transaction[]) => rows.reduce((sum, t) => sum + t.amount, 0),
    signedNet = (value: number) =>
      value > 0 ? `+${money(value)}` : money(-value);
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
    outgoing = entries.filter((e) => e.kind !== "inflow"),
    incoming = entries.filter((e) => e.kind === "inflow"),
    open = outgoing.filter((e) => e.status !== "paid"),
    dayEntries = entries.filter((e) => e.date === selected),
    dayLaunched = launchedOn(selected),
    dayWarranties = warranties.filter((w) => w.date === selected);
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
  async function persistPersonal(next: PersonalSchedule, done: string) {
    setBusy(true);
    setMessage("");
    try {
      if (await savePersonal(next)) {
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
    const date = String(f.get("date")),
      name = String(f.get("name") ?? "").trim(),
      mine = f.get("visibility") === "me";
    const done =
      scheduleKind === "inflow"
        ? f.get("monthly")
          ? `Entrada mensal a partir de ${longDate(date)}.`
          : `Entrada prevista para ${longDate(date)}.`
        : `Pagamento agendado para ${longDate(date)}.`;
    if (mine) {
      const item = { id: crypto.randomUUID(), name, amount, date };
      if (
        await persistPersonal(
          scheduleKind === "inflow"
            ? {
                ...personalSchedule,
                inflows: [
                  ...personalSchedule.inflows,
                  {
                    ...item,
                    repeat: f.get("monthly") ? "monthly" : "once",
                    received: [],
                  },
                ],
              }
            : {
                ...personalSchedule,
                payments: [
                  ...personalSchedule.payments,
                  { ...item, paid: false },
                ],
              },
          `${done} Só você vê este item.`,
        )
      ) {
        form.reset();
        setPicked(date);
      }
      return;
    }
    const next: Planning =
      scheduleKind === "inflow"
        ? {
            ...planning,
            inflows: [
              ...(planning.inflows ?? []),
              {
                id: crypto.randomUUID(),
                name,
                amount,
                date,
                repeat: f.get("monthly") ? "monthly" : "once",
                received: [],
              },
            ],
          }
        : {
            ...planning,
            payments: [
              ...(planning.payments ?? []),
              { id: crypto.randomUUID(), name, amount, date, paid: false },
            ],
          };
    if (await persist(next, done)) {
      form.reset();
      setPicked(date);
    }
  }
  /**
   * Paying (or receiving) records the expense (or income) in Transações unless
   * `record` is off; unmarking removes what it recorded.
   */
  async function toggle(entry: CalendarEntry, record = true) {
    const paying = entry.status !== "paid",
      inflow = entry.kind === "inflow";
    setBusy(true);
    setMessage("");
    try {
      if (await markPaid(entry, paying, record))
        setMessage(
          inflow
            ? !paying
              ? "Recebimento desmarcado. A receita que ele lançou foi removida de Transações."
              : record
                ? "Recebido e lançado em Transações: a receita já entrou no saldo do período."
                : "Marcado como recebido, sem lançar receita."
            : !paying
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
    const monthly =
      entry.kind === "inflow" &&
      (entry.personal ? personalSchedule.inflows : (planning.inflows ?? [])).find(
        (i) => i.id === entry.sourceId,
      )?.repeat === "monthly";
    if (
      !window.confirm(
        monthly
          ? `Remover "${entry.name}" de todos os meses?`
          : `Remover "${entry.name}" do calendário?`,
      )
    )
      return;
    if (entry.personal)
      return persistPersonal(
        entry.kind === "inflow"
          ? {
              ...personalSchedule,
              inflows: personalSchedule.inflows.filter(
                (i) => i.id !== entry.sourceId,
              ),
            }
          : {
              ...personalSchedule,
              payments: personalSchedule.payments.filter(
                (p) => p.id !== entry.sourceId,
              ),
            },
        entry.kind === "inflow" ? "Entrada removida." : "Pagamento removido.",
      );
    return persist(
      entry.kind === "inflow"
        ? {
            ...planning,
            inflows: (planning.inflows ?? []).filter(
              (i) => i.id !== entry.sourceId,
            ),
          }
        : {
            ...planning,
            payments: (planning.payments ?? []).filter(
              (p) => p.id !== entry.sourceId,
            ),
          },
      entry.kind === "inflow" ? "Entrada removida." : "Pagamento removido.",
    );
  }

  return (
    <div className="calendar-page">
      {message && (
        <p role="status" className="inline-note">
          {message}
        </p>
      )}
      <label className="calendar-toggle">
        <input
          type="checkbox"
          checked={showLaunched}
          onChange={(e) => setShowLaunched(e.target.checked)}
        />
        Mostrar lançamentos do mês no calendário
        {showLaunched && launched.length > 0 && (
          <small>
            {launchedCount(launched.length)} · {signedNet(netOf(launched))}
          </small>
        )}
      </label>
      <section className="panel calendar-summary" aria-label="Resumo do mês">
        <div>
          <small>A pagar no mês</small>
          <strong>{money(open.reduce((s, e) => s + e.amount, 0))}</strong>
        </div>
        <div>
          <small>A receber no mês</small>
          <strong className="inflow">
            {money(
              incoming
                .filter((e) => e.status !== "paid")
                .reduce((s, e) => s + e.amount, 0),
            )}
          </strong>
        </div>
        <div>
          <small>Já pago</small>
          <strong>
            {money(
              outgoing
                .filter((e) => e.status === "paid")
                .reduce((s, e) => s + e.amount, 0),
            )}
          </strong>
        </div>
        <div>
          <small>Vencidos</small>
          <strong>
            {outgoing.filter((e) => e.status === "overdue").length}
          </strong>
        </div>
      </section>
      <section className="panel calendar-weeks" aria-label="Semanas do mês">
        {weeks.map((week) => {
          const items = entries.filter((e) => week.includes(e.date)),
            weekLaunched = week.filter((date) => launchedOn(date).length),
            weekWarranties = warranties.filter((w) => week.includes(w.date)),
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
                    dayCount =
                      dayItems.length +
                      launchedOn(date).length +
                      warranties.filter((w) => w.date === date).length,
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
                      aria-label={`${longDate(date)}${itemsLabel(dayCount)}`}
                      onClick={() => pickDay(date, true)}
                    >
                      <small>{weekdays[weekday].slice(0, 1)}</small>
                      <strong>{Number(date.slice(8))}</strong>
                      <span className="calendar-dots" aria-hidden="true">
                        {dayItems.slice(0, 3).map((e) => (
                          <i key={e.id} className={`${e.kind} ${e.status}`} />
                        ))}
                        {launchedOn(date).length > 0 && dayItems.length < 3 && (
                          <i className="launched" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(items.length > 0 ||
                weekLaunched.length > 0 ||
                weekWarranties.length > 0) && (
                <ul className="calendar-list">
                  {items.map((e) => (
                    <li
                      key={e.id}
                      className={`calendar-entry ${e.kind} ${e.status}`}
                    >
                      <button
                        type="button"
                        className="calendar-jump"
                        onClick={() => pickDay(e.date, true)}
                      >
                        <span>
                          {e.date.split("-").reverse().slice(0, 2).join("/")}
                        </span>
                        <strong>
                          {e.name}
                          {e.personal && <em className="calendar-mine">Pessoal</em>}
                        </strong>
                        <small>{statusText(e)}</small>
                      </button>
                      <span className="calendar-amount">{signed(e)}</span>
                    </li>
                  ))}
                  {weekWarranties.map((w) => (
                    <li key={w.id} className="calendar-entry warranty">
                      <button
                        type="button"
                        className="calendar-jump"
                        onClick={() => pickDay(w.date, true)}
                      >
                        <span>
                          {w.date.split("-").reverse().slice(0, 2).join("/")}
                        </span>
                        <strong>Garantia: {w.name}</strong>
                        <small>Termina neste dia</small>
                      </button>
                    </li>
                  ))}
                  {weekLaunched.map((date) => {
                    const rows = launchedOn(date);
                    return (
                      <li key={`launched-${date}`} className="calendar-entry launched">
                        <button
                          type="button"
                          className="calendar-jump"
                          onClick={() => pickDay(date, true)}
                        >
                          <span>
                            {date.split("-").reverse().slice(0, 2).join("/")}
                          </span>
                          <strong>
                            {rows.length === 1
                              ? rows[0].description
                              : launchedCount(rows.length)}
                          </strong>
                          <small>Lançado</small>
                        </button>
                        <span className="calendar-amount">
                          {signedNet(netOf(rows))}
                        </span>
                      </li>
                    );
                  })}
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
              const items = entries.filter((e) => e.date === date),
                dayRows = launchedOn(date),
                dayWarranty = warranties.filter((w) => w.date === date);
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
                  aria-label={`${longDate(date)}${itemsLabel(
                    items.length + dayRows.length + dayWarranty.length,
                  )}`}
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
                  {dayWarranty.length > 0 && items.length < 2 && (
                    <span className="calendar-chip warranty">
                      Garantia: {dayWarranty[0].name}
                    </span>
                  )}
                  {dayRows.length > 0 && (
                    <span
                      className={`calendar-launched ${netOf(dayRows) > 0 ? "in" : "out"}`}
                    >
                      {signedNet(netOf(dayRows))}
                      <small>
                        {dayRows.length > 1 ? ` · ${dayRows.length}` : ""}
                      </small>
                    </span>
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
            <span className="inflow">Entrada</span>
            <span className="launched">Lançado</span>
            <span className="warranty">Garantia</span>
          </p>
        </section>
        <section className="panel calendar-side">
          <h2>{longDate(selected)}</h2>
          {dayEntries.length ? (
            <ul className="calendar-list">
              {dayEntries.map((e) => (
                <li
                  key={e.id}
                  className={`calendar-entry ${e.kind} ${e.status}`}
                >
                  <div>
                    <strong>
                      {e.name}
                      {e.personal && <em className="calendar-mine">Pessoal</em>}
                    </strong>
                    <small>
                      {e.kind === "inflow" &&
                      (e.personal
                        ? personalSchedule.inflows
                        : (planning.inflows ?? [])
                      ).find((i) => i.id === e.sourceId)?.repeat === "monthly"
                        ? "Entrada mensal"
                        : kindLabel[e.kind]}{" "}
                      · {statusText(e)}
                    </small>
                  </div>
                  <span className="calendar-amount">{signed(e)}</span>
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
                        {e.status === "paid"
                          ? "Desmarcar"
                          : e.kind === "inflow"
                            ? "Receber e lançar"
                            : "Pagar e lançar"}
                      </Button>
                      {e.status !== "paid" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          title={
                            e.kind === "inflow"
                              ? "Use se essa receita já está em Transações"
                              : "Use se você já lançou essa despesa em Transações"
                          }
                          onClick={() => toggle(e, false)}
                        >
                          {e.kind === "inflow"
                            ? "Só marcar como recebido"
                            : "Só marcar como pago"}
                        </Button>
                      )}
                      {(e.kind === "payment" || e.kind === "inflow") && (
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
            <p className="muted">Nada agendado neste dia.</p>
          )}
          {dayWarranties.length > 0 && (
            <ul className="calendar-list">
              {dayWarranties.map((w) => (
                <li key={w.id} className="calendar-entry warranty">
                  <div>
                    <strong>Garantia: {w.name}</strong>
                    <small>Termina neste dia · veja em Compras do casal</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {dayLaunched.length > 0 && (
            <div className="calendar-launched-day">
              <h3>
                Lançados neste dia
                <span>{signedNet(netOf(dayLaunched))}</span>
              </h3>
              <ul className="calendar-list">
                {dayLaunched.map((t) => (
                  <li key={t.id} className="calendar-entry launched">
                    <div>
                      <strong>
                        {t.description}
                        {t.owner !== "shared" && (
                          <em className="calendar-mine">Pessoal</em>
                        )}
                      </strong>
                      <small>
                        {categoryName(t.category)}
                        {t.installments && t.installments > 1
                          ? ` · parcela ${t.installment}/${t.installments}`
                          : ""}
                      </small>
                    </div>
                    <span
                      className={`calendar-amount ${t.amount > 0 ? "in" : ""}`}
                    >
                      {launchedAmount(t)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form
            className="tool-form calendar-form"
            key={selected}
            onSubmit={schedule}
          >
            <h3>Agendar</h3>
            <div
              className="calendar-kind"
              role="radiogroup"
              aria-label="O que agendar"
            >
              <button
                type="button"
                role="radio"
                aria-checked={scheduleKind === "payment"}
                onClick={() => setScheduleKind("payment")}
              >
                Pagamento
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={scheduleKind === "inflow"}
                onClick={() => setScheduleKind("inflow")}
              >
                Entrada
              </button>
            </div>
            <label>
              Descrição
              <input
                name="name"
                required
                maxLength={80}
                placeholder={
                  scheduleKind === "inflow"
                    ? "Ex.: Salário, freela, 13º"
                    : "Ex.: IPVA, consulta"
                }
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
            <label>
              Visibilidade
              <select name="visibility" defaultValue="shared">
                <option value="shared">Da casa (os dois veem)</option>
                <option value="me">Pessoal (só você vê)</option>
              </select>
            </label>
            {scheduleKind === "inflow" && (
              <label className="calendar-repeat">
                <input type="checkbox" name="monthly" />
                Repete todo mês neste dia (ex.: salário)
              </label>
            )}
            <Button disabled={busy}>
              {scheduleKind === "inflow"
                ? "Agendar entrada"
                : "Agendar pagamento"}
            </Button>
          </form>
          <p className="muted calendar-note">
            Itens da casa aparecem para os dois membros; os pessoais, só para
            você. &ldquo;Pagar e lançar&rdquo; registra a despesa em Transações
            com a mesma visibilidade; &ldquo;Receber e lançar&rdquo; registra a
            receita. Se já estiver lançado (ou veio do extrato), use &ldquo;Só
            marcar&rdquo;. Lançamentos com data futura feitos em &ldquo;Nova
            transação&rdquo; também chegam aqui.
          </p>
        </section>
      </div>
      {privateMode && <CalendarFeed />}
      <section className="panel calendar-month-list">
        <h2>Agenda do mês</h2>
        {entries.length ? (
          <ul className="calendar-list">
            {entries.map((e) => (
              <li key={e.id} className={`calendar-entry ${e.kind} ${e.status}`}>
                <button
                  type="button"
                  className="calendar-jump"
                  onClick={() => setPicked(e.date)}
                >
                  <span>
                    {e.date.split("-").reverse().slice(0, 2).join("/")}
                  </span>
                  <strong>
                    {e.name}
                    {e.personal && <em className="calendar-mine">Pessoal</em>}
                  </strong>
                  <small>{statusText(e)}</small>
                </button>
                <span className="calendar-amount">{signed(e)}</span>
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
