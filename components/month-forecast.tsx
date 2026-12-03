"use client";
import { useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Pencil,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Button, cn } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import {
  dailyAllowance,
  forecastTone,
  monthEndForecast,
  type Assumption,
} from "@/lib/month-end";
import { parseReais } from "@/lib/transaction-filters";
import { brl } from "@/lib/money";
import { monthTimeline } from "@/lib/reports";
import MonthTimeline from "./month-timeline";
import DailyAllowance from "./daily-allowance";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const dayMonth = (date: string) =>
  date.split("-").reverse().slice(0, 2).join("/");
const names = (items: { name: string; date: string }[]) =>
  items
    .slice(0, 3)
    .map((i) => `${i.name} ${dayMonth(i.date)}`)
    .join(" · ") + (items.length > 3 ? " …" : "");

/**
 * Where the month is heading, for the whole household: income so far and still
 * expected, spending so far, open bills and the usual day-to-day pace, with
 * how much can be spent per day from today. What was guessed from the history
 * (a salary, a bill, the day-to-day pace) is listed and can be switched off.
 */
export default function MonthForecast({
  state,
  rows,
  month,
  today,
  busy,
  onSaveIncome,
  onSaveAssumptions,
  onOpenCalendar,
}: {
  state: State;
  rows: Transaction[];
  month: string;
  today: string;
  busy: boolean;
  onSaveIncome: (cents: number) => Promise<boolean>;
  onSaveAssumptions: (off: string[]) => Promise<boolean>;
  onOpenCalendar: () => void;
}) {
  // A switch moves at once; the saved list takes over when the save ends.
  const [draftOff, setDraftOff] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false),
    [invalid, setInvalid] = useState(false);
  const view: State = draftOff
    ? { ...state, forecastAssumptions: { off: draftOff } }
    : state;
  const f = monthEndForecast(view, rows, month, today);
  if (f.status === "past") return null;
  // A regular income (calendar, history or estimate) is enough to forecast.
  const askIncome = editing || !f.incomeKnown;
  const tone = forecastTone(f),
    allowance = dailyAllowance(f, today);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cents = parseReais(
      String(new FormData(e.currentTarget).get("income")),
    );
    if (cents === null) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    if (await onSaveIncome(cents)) setEditing(false);
  }
  async function toggle(a: Assumption) {
    const current = view.forecastAssumptions?.off ?? [];
    // The oldest go first when the list is full.
    const next = a.on
      ? [...current.filter((id) => id !== a.id), a.id].slice(-90)
      : current.filter((id) => id !== a.id);
    setDraftOff(next);
    await onSaveAssumptions(next);
    setDraftOff(null);
  }

  return (
    <section className="panel forecast-card" aria-labelledby="forecast-title">
      <div className="forecast-main">
        <div className="panel-heading">
          <div>
            <h2 id="forecast-title">Previsão para o fim do mês</h2>
            <p>
              {f.status === "future"
                ? "Estimativa · o mês ainda não começou"
                : `Estimativa · faltam ${f.remainingDays} ${f.remainingDays === 1 ? "dia" : "dias"}`}
            </p>
          </div>
        </div>
        <div className={cn("forecast-result", tone)}>
          <span>
            {tone === "pos" ? (
              <TrendingUp size={16} aria-hidden="true" />
            ) : tone === "warn" ? (
              <AlertTriangle size={16} aria-hidden="true" />
            ) : (
              <TrendingDown size={16} aria-hidden="true" />
            )}
            {tone === "pos"
              ? "Deve sobrar"
              : tone === "warn"
                ? "Atenção: pode faltar"
                : "Pode faltar"}
          </span>
          <strong>{money(Math.abs(f.projected))}</strong>
          <small>
            {tone !== "warn"
              ? "se o mês seguir no ritmo de hoje"
              : f.incomeKnown || f.incomePending
                ? "a renda do mês ainda não entrou: a conta pode mudar"
                : "falta dizer quanto a casa recebe por mês"}
          </small>
        </div>
        {allowance && <DailyAllowance allowance={allowance} />}
      </div>
      <div className="forecast-side">
        {askIncome && (
          <form className="forecast-income-form" onSubmit={save}>
            <label>
              Quanto a casa espera receber por mês?
              <input
                name="income"
                inputMode="decimal"
                placeholder="Ex.: 8.500,00"
                aria-invalid={invalid}
                defaultValue={
                  f.expectedIncome
                    ? (f.expectedIncome / 100).toLocaleString("pt-BR", {
                        minimumFractionDigits: 2,
                      })
                    : ""
                }
              />
            </label>
            <Button size="sm" disabled={busy}>
              Salvar
            </Button>
            {editing && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setEditing(false)}
              >
                Cancelar
              </Button>
            )}
          </form>
        )}
        <dl className="forecast-lines">
          <div>
            <dt>Já entrou</dt>
            <dd className="pos">+{money(f.received)}</dd>
          </div>
          <div>
            <dt>
              Ainda deve entrar
              {!askIncome && (
                <button
                  type="button"
                  className="forecast-edit"
                  aria-label="Alterar renda prevista do mês"
                  onClick={() => setEditing(true)}
                >
                  <Pencil size={12} />
                </button>
              )}
              {(f.inflows.length > 0 || f.expectedIncome > 0) && (
                <small>
                  {f.inflows.length
                    ? names(f.inflows) +
                      (f.expectedIncome
                        ? ` · renda prevista ${money(f.expectedIncome)}`
                        : "")
                    : `de ${money(f.expectedIncome)} previstos`}
                </small>
              )}
            </dt>
            <dd className="pos">+{money(f.incomePending)}</dd>
          </div>
          <div>
            <dt>Já saiu</dt>
            <dd className="neg">−{money(f.spent)}</dd>
          </div>
          <div>
            <dt>
              Contas a vencer
              <small>
                {f.bills.length
                  ? names(f.bills)
                  : "Nenhuma conta aberta no Calendário"}
              </small>
            </dt>
            <dd className="neg">−{money(f.billsPending)}</dd>
          </div>
          <div>
            <dt>
              Dia a dia estimado
              <small>
                {f.basis === "none"
                  ? "Sem histórico suficiente ainda"
                  : !f.dailyOn
                    ? "Desligado nas premissas abaixo"
                    : `${money(f.daily)}/dia × ${f.remainingDays} dias · ${f.basis === "history" ? "média dos últimos meses, sem as contas" : "ritmo deste mês"}`}
              </small>
            </dt>
            <dd className="neg">−{money(f.variable)}</dd>
          </div>
        </dl>
        {f.assumptions.length > 0 && (
          <fieldset className="forecast-assumptions">
            <legend>Premissas da previsão</legend>
            <p>Tiradas do histórico. Desligue o que não deve entrar na conta.</p>
            <ul>
              {f.assumptions.map((a) => (
                <li key={a.id}>
                  <label className={cn("assumption", !a.on && "off")}>
                    <span className="assumption-text">
                      <b>{a.name}</b>
                      <small>
                        {a.kind === "daily"
                          ? `${money(f.daily)}/dia até o fim do mês`
                          : `${a.kind === "income" ? "Entra" : "Sai"} todo dia ${a.day} · visto no histórico`}
                      </small>
                    </span>
                    <span
                      className={cn(
                        "assumption-amount",
                        a.kind === "income" ? "pos" : "neg",
                      )}
                    >
                      {a.kind === "income" ? "+" : "−"}
                      {money(a.amount)}
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      checked={a.on}
                      onChange={() => void toggle(a)}
                    />
                    <span className="cal-switch" aria-hidden="true" />
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <button type="button" className="text-button" onClick={onOpenCalendar}>
          <CalendarDays size={14} /> Ver contas no Calendário
        </button>
      </div>
      <MonthTimeline timeline={monthTimeline(view, rows, month, today)} />
    </section>
  );
}
