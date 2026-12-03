"use client";
import { useState, type FormEvent } from "react";
import { CalendarDays, Pencil, TrendingDown, TrendingUp } from "lucide-react";
import { Button, cn } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import { monthEndForecast } from "@/lib/month-end";
import { parseReais } from "@/lib/transaction-filters";
import { brl } from "@/lib/money";
import { monthTimeline } from "@/lib/reports";
import MonthTimeline from "./month-timeline";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const dayMonth = (date: string) =>
  date.split("-").reverse().slice(0, 2).join("/");

/**
 * Where the month is heading, for the whole household: income so far and still
 * expected, spending so far, open bills and the usual day-to-day pace.
 */
export default function MonthForecast({
  state,
  rows,
  month,
  today,
  busy,
  onSaveIncome,
  onOpenCalendar,
}: {
  state: State;
  rows: Transaction[];
  month: string;
  today: string;
  busy: boolean;
  onSaveIncome: (cents: number) => Promise<boolean>;
  onOpenCalendar: () => void;
}) {
  const f = monthEndForecast(state, rows, month, today);
  const [editing, setEditing] = useState(false),
    [invalid, setInvalid] = useState(false);
  if (f.status === "past") return null;
  // Entries scheduled in the calendar are enough to forecast without a monthly estimate.
  const askIncome =
    editing || (f.expectedIncome === 0 && f.inflows.length === 0);
  const positive = f.projected >= 0;
  const inflow = f.received + f.incomePending,
    outflow = f.spent + f.billsPending + f.variable,
    scale = Math.max(inflow, outflow, 1);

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

  return (
    <section className="panel forecast-card" aria-labelledby="forecast-title">
      <div className="forecast-main">
        <div className="panel-heading">
          <div>
            <h2 id="forecast-title">Previsão para o fim do mês</h2>
            <p>
              {f.status === "future"
                ? "Mês ainda não começou: tudo é estimativa."
                : `Faltam ${f.remainingDays} ${f.remainingDays === 1 ? "dia" : "dias"}. Considera todos os lançamentos visíveis.`}
            </p>
          </div>
          <span className="subtle-chip">Estimativa</span>
        </div>
        <div className={cn("forecast-result", positive ? "pos" : "neg")}>
          <span>
            {positive ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            {positive ? "Deve sobrar" : "Pode faltar"}
          </span>
          <strong>{money(Math.abs(f.projected))}</strong>
          <small>se o mês seguir no ritmo de hoje</small>
        </div>
        <div className="forecast-bars" aria-hidden="true">
          <div>
            <span>Entradas</span>
            <i className="in" style={{ width: `${(inflow / scale) * 100}%` }} />
          </div>
          <div>
            <span>Saídas</span>
            <i
              className="out"
              style={{ width: `${(outflow / scale) * 100}%` }}
            />
          </div>
        </div>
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
              {!askIncome && (
                <small>
                  {f.inflows.length
                    ? f.inflows
                        .slice(0, 3)
                        .map((i) => `${i.name} ${dayMonth(i.date)}`)
                        .join(" · ") +
                      (f.inflows.length > 3 ? " …" : "") +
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
                  ? f.bills
                      .slice(0, 3)
                      .map((b) => `${b.name} ${dayMonth(b.date)}`)
                      .join(" · ") + (f.bills.length > 3 ? " …" : "")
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
                  : `${money(f.daily)}/dia × ${f.remainingDays} dias · ${f.basis === "history" ? "média dos últimos meses" : "ritmo deste mês"}`}
              </small>
            </dt>
            <dd className="neg">−{money(f.variable)}</dd>
          </div>
        </dl>
        <button type="button" className="text-button" onClick={onOpenCalendar}>
          <CalendarDays size={14} /> Ver contas no Calendário
        </button>
      </div>
      <MonthTimeline timeline={monthTimeline(state, rows, month, today)} />
    </section>
  );
}
