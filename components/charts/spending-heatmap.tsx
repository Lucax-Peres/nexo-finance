"use client";
import { useState } from "react";
import { CalendarDays } from "@/components/icons";
import EmptyState from "../empty-state";
import { fullDate, fullMonth, type HeatmapDay } from "@/lib/chart-data";
import { brl, moneyHidden } from "@/lib/money";

const weekdays = ["D", "S", "T", "Q", "Q", "S", "S"];
const weekdayNames = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/**
 * The month's spending as a calendar: one square per day, a darker tone of
 * the expense colour the more went out (four steps, by quartile of the days
 * with spending; see `heatmapDays`). Hovering or focusing a day writes it out
 * beside the grid; tapping it opens the Calendário on that day. Days still to
 * come are outlined only, so they do not read as days without spending.
 */
export function SpendingHeatmap({
  days,
  onPickDay,
  today,
}: {
  days: HeatmapDay[];
  onPickDay: (date: string) => void;
  /** "YYYY-MM-DD": days after it are still to come. */
  today?: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const spent = days.filter((d) => d.cents > 0);
  if (!days.length || !spent.length)
    return (
      <EmptyState icon={CalendarDays} title="Nenhum gasto neste mês" className="heat-empty">
        Quando algo sair, cada dia do mês ganha um tom: quanto mais escuro,
        mais saiu naquele dia.
      </EmptyState>
    );

  const month = days[0].date.slice(0, 7);
  const lead = weekdayOf(days[0].date);
  const isFuture = (date: string) => !!today && date > today;
  const elapsed = days.filter((d) => !isFuture(d.date));
  const total = spent.reduce((s, d) => s + d.cents, 0);
  const heaviest = spent.reduce((a, b) => (b.cents > a.cents ? b : a));
  const quiet = elapsed.filter((d) => d.cents === 0).length;
  // The day of the week that weighs most, summed over the month.
  const byWeekday = Array.from({ length: 7 }, (_, w) =>
    spent.filter((d) => weekdayOf(d.date) === w).reduce((s, d) => s + d.cents, 0),
  );
  const heavyWeekday = byWeekday.indexOf(Math.max(...byWeekday));
  const shown = days.find((d) => d.date === active) ?? null;

  return (
    <section className="panel heat-panel" aria-labelledby="heat-title">
      <div className="panel-heading">
        <div>
          <h2 id="heat-title">Gastos por dia</h2>
          <p>
            {fullMonth(month).replace(/^./, (c) => c.toUpperCase())}, dia a dia.
            Toque num dia para abri-lo no Calendário.
          </p>
        </div>
      </div>
      <div className="heat-body">
        <div className="heat-calendar">
          <div className="heat-weekdays" aria-hidden="true">
            {weekdays.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <ol className="heat-grid" onMouseLeave={() => setActive(null)}>
            {Array.from({ length: lead }, (_, i) => (
              <li key={`lead-${i}`} className="heat-blank" aria-hidden="true" />
            ))}
            {days.map((d) => {
              const future = isFuture(d.date);
              return (
                <li key={d.date}>
                  <button
                    type="button"
                    className={[
                      "heat-day",
                      future && "future",
                      d.date === today && "today",
                      active === d.date && "active",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    data-level={future ? undefined : d.level}
                    onMouseEnter={() => setActive(d.date)}
                    onFocus={() => setActive(d.date)}
                    onBlur={() => setActive(null)}
                    onClick={() => onPickDay(d.date)}
                    aria-label={`${fullDate(d.date)}: ${
                      future ? "ainda não chegou" : d.cents ? `saiu ${brl(d.cents)}` : "nada saiu"
                    }. Abrir no Calendário`}
                  >
                    {Number(d.date.slice(8, 10))}
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="heat-scale" aria-hidden="true">
            <span>Menos</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <i key={l} data-level={l} />
            ))}
            <span>Mais</span>
          </div>
        </div>
        <div className="heat-side">
          <div className="heat-readout">
            <small>{shown ? fullDate(shown.date) : "Dia mais pesado"}</small>
            <strong className="num">
              {shown
                ? isFuture(shown.date)
                  ? "Ainda não chegou"
                  : brl(shown.cents)
                : brl(heaviest.cents)}
            </strong>
            <span>
              {shown
                ? shown.cents
                  ? moneyHidden()
                    ? "Saiu neste dia"
                    : `${Math.round((shown.cents / total) * 100)}% do que saiu no mês`
                  : isFuture(shown.date)
                    ? "O Calendário mostra o que vence nele"
                    : "Nada saiu neste dia"
                : fullDate(heaviest.date)}
            </span>
          </div>
          <dl className="heat-facts">
            <div>
              <dt>Dias com gasto</dt>
              <dd>
                <span className="num">{spent.length}</span> de {elapsed.length}
              </dd>
            </div>
            <div>
              <dt>Média nesses dias</dt>
              <dd className="num">{brl(Math.round(total / spent.length))}</dd>
            </div>
            <div>
              <dt>Dias sem gastar</dt>
              <dd className="num">{quiet}</dd>
            </div>
            <div>
              <dt>Dia da semana que mais pesa</dt>
              <dd>{weekdayNames[heavyWeekday]}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export default SpendingHeatmap;
