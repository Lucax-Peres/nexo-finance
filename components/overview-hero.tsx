"use client";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  Check,
  TrendingDown,
  TrendingUp,
} from "@/components/icons";
import { Button, cn } from "./ui/button";
import DailyAllowance from "./daily-allowance";
import { DateBadge } from "./calendar-tools";
import { brl } from "@/lib/money";
import {
  dailyAllowance,
  forecastTone,
  type MonthForecast,
} from "@/lib/month-end";
import { dueLabel, type DueItem } from "@/lib/reminders";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);

/** Eases a number toward its new value so totals visibly "count" when the month or filter changes. */
export function useCountUp(target: number, duration = 550) {
  const [shown, setShown] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const start = current.current;
    if (start === target) return;
    const instant = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const began = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = instant ? 1 : Math.min(1, (now - began) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      current.current = Math.round(start + (target - start) * eased);
      setShown(current.current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return shown;
}

export type Kpi = {
  id: string;
  label: string;
  value: number;
  hint: string;
  /** Makes the whole item open a page (the Calendário, for what is due). */
  onOpen?: () => void;
};

function KpiItem({ kpi }: { kpi: Kpi }) {
  const shown = useCountUp(kpi.value);
  return (
    <div
      role="listitem"
      className={cn("kpi", kpi.id, kpi.value < 0 && "negative")}
    >
      <span className="kpi-label">{kpi.label}</span>
      <strong className="kpi-value">{money(shown)}</strong>
      <small className="kpi-hint">{kpi.hint}</small>
      {kpi.onOpen && (
        <button
          type="button"
          className="kpi-link"
          aria-label={`${kpi.label}: ver no Calendário`}
          onClick={kpi.onOpen}
        />
      )}
    </div>
  );
}

/**
 * The top of Visão geral, made to answer the month in one look on the phone:
 * how much should be left, how much can go out today, the next bills (paid
 * with one tap) and the month in numbers.
 */
export default function OverviewHero({
  forecast,
  today,
  monthName,
  bills,
  busy,
  kpis,
  onPay,
  onOpenCalendar,
  onAskIncome,
}: {
  forecast: MonthForecast;
  today: string;
  /** "dezembro", for the sentences. */
  monthName: string;
  /** Open bills of the month, most urgent first. */
  bills: DueItem[];
  busy: boolean;
  kpis: Kpi[];
  onPay: (bill: DueItem) => void;
  onOpenCalendar: () => void;
  /** Takes the viewer to where the monthly income is typed. */
  onAskIncome: () => void;
}) {
  const f = forecast,
    past = f.status === "past",
    tone = forecastTone(f),
    // Without any idea of the income, "no room today" would only scare: the
    // card asks for the income instead.
    allowance =
      f.incomeKnown || f.received > 0 || f.incomePending > 0
        ? dailyAllowance(f, today)
        : null,
    amount = useCountUp(Math.abs(f.projected)),
    shownBills = bills.slice(0, 3),
    more = bills.length - shownBills.length;
  const title = past
    ? f.projected < 0
      ? "Faltou"
      : "Sobrou"
    : tone === "pos"
      ? "Deve sobrar"
      : tone === "warn"
        ? "Atenção: pode faltar"
        : "Pode faltar";
  const note = past
    ? f.received || f.spent
      ? `Mês encerrado: entrou ${money(f.received)} e saiu ${money(f.spent)}.`
      : `Nada entrou nem saiu em ${monthName}.`
    : f.status === "future"
      ? "Estimativa: o mês ainda não começou."
      : tone !== "warn"
        ? `No fim de ${monthName}, se o mês seguir no ritmo de hoje.`
        : f.incomeKnown || f.incomePending
          ? "A renda do mês ainda não entrou: a conta pode mudar."
          : "Falta dizer quanto a casa recebe por mês.";
  return (
    <section
      className={cn("panel hero", past ? (f.projected < 0 ? "neg" : "pos") : tone)}
      aria-labelledby="hero-title"
    >
      <div className="hero-answer">
        <div className="hero-result">
          <span className="hero-title" id="hero-title">
            {tone === "pos" || (past && f.projected >= 0) ? (
              <TrendingUp size={16} aria-hidden="true" />
            ) : tone === "warn" ? (
              <AlertTriangle size={16} aria-hidden="true" />
            ) : (
              <TrendingDown size={16} aria-hidden="true" />
            )}
            {title}
          </span>
          <strong className="hero-amount">{money(amount)}</strong>
          <small>{note}</small>
          {!past && !f.incomeKnown && (
            <button type="button" className="text-button" onClick={onAskIncome}>
              Informar a renda do mês <ArrowRight size={14} />
            </button>
          )}
        </div>
        {allowance && (
          <DailyAllowance allowance={allowance} className="hero-allowance" />
        )}
      </div>
      <div className="hero-bills">
        <header>
          <h2>{past ? "Ficaram em aberto" : "Próximas contas"}</h2>
          <button type="button" className="text-button" onClick={onOpenCalendar}>
            {more > 0 ? `Mais ${more} no Calendário` : "Ver no Calendário"}
            <ArrowRight size={14} />
          </button>
        </header>
        {shownBills.length ? (
          <ul>
            {shownBills.map((b) => (
              <li key={b.id} className={cn("hero-bill", b.status)}>
                <DateBadge date={b.date} today={b.date === today} />
                <span className="hero-bill-text">
                  <strong>
                    {b.name}
                    {b.personal && <em className="calendar-mine">Só meu</em>}
                  </strong>
                  <small>
                    {dueLabel(b.daysLeft)}
                    <span className="hero-bill-inline"> · {money(b.amount)}</span>
                  </small>
                </span>
                <span className="hero-bill-amount">{money(b.amount)}</span>
                {b.kind === "card" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Ver ${b.name} no Calendário`}
                    onClick={onOpenCalendar}
                  >
                    Ver
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    disabled={busy}
                    aria-label={`Pagar ${b.name}`}
                    title="Marca como pago e lança a despesa"
                    onClick={() => onPay(b)}
                  >
                    <Check size={14} aria-hidden="true" />
                    Pagar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="hero-bills-empty">
            <CalendarCheck2 size={18} aria-hidden="true" />
            {past
              ? `Nenhuma conta ficou em aberto em ${monthName}.`
              : `Nenhuma conta em aberto em ${monthName}.`}
          </p>
        )}
      </div>
      {kpis.length > 0 && (
        <div className="hero-kpis" role="list" aria-label="O mês em números">
          {kpis.map((k) => (
            <KpiItem key={k.id} kpi={k} />
          ))}
        </div>
      )}
    </section>
  );
}
