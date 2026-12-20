"use client";
import { useState } from "react";
import { brl, brlCompact, moneyHidden } from "@/lib/money";
import { axisTicks, type monthTimeline } from "@/lib/reports";
import { END_LABEL_ROOM, endLabelSide } from "@/lib/chart-data";

type Timeline = ReturnType<typeof monthTimeline>;

const WIDTH = 640,
  HEIGHT = 150,
  PAD_X = 6,
  PAD_Y = 14;
const dayMonth = (date: string) => date.split("-").reverse().slice(0, 2).join("/");

/**
 * The month's running result as a line: solid up to today, dashed for the
 * forecast. Marks the tightest day and, on hover or touch, the day's value.
 */
export default function MonthTimeline({ timeline }: { timeline: Timeline }) {
  const { points, low, elapsed } = timeline;
  const [active, setActive] = useState<number | null>(null);
  if (points.length < 2) return null;
  const values = points.map((p) => p.value),
    // The scale runs between round values, written on the left.
    ticks = axisTicks(Math.min(...values), Math.max(...values), 4),
    min = ticks[0],
    max = ticks[ticks.length - 1],
    span = Math.max(max - min, 1);
  const x = (i: number) => PAD_X + (i / (points.length - 1)) * (WIDTH - PAD_X * 2),
    y = (v: number) => PAD_Y + ((max - v) / span) * (HEIGHT - PAD_Y * 2);
  const path = (from: number, to: number) =>
    points
      .slice(from, to + 1)
      .map((p, i) => `${i ? "L" : "M"}${x(from + i).toFixed(1)} ${y(p.value).toFixed(1)}`)
      .join(" ");
  // The last day that already happened joins both lines.
  const split = Math.min(Math.max(elapsed - 1, 0), points.length - 1),
    hasPast = elapsed > 0,
    hasFuture = elapsed < points.length,
    lowIndex = low.day - 1,
    shown = active === null ? null : points[active],
    end = points[points.length - 1],
    endTop = (y(end.value) / HEIGHT) * 100,
    // The end label sits off the point on a short leader, on the side the line
    // does not cross under it. The line under the label is the last days of
    // the month (END_LABEL_ROOM.stretch: the label spans about the last 40% of
    // the plot on a phone); gap and reach are the leader and label heights as
    // shares of the plot height (see END_LABEL_ROOM).
    endSide = endLabelSide(
      points
        .slice(Math.floor((points.length - 1) * (1 - END_LABEL_ROOM.stretch)))
        .map((p) => y(p.value) / HEIGHT),
      endTop / 100,
      END_LABEL_ROOM,
    ),
    hidden = moneyHidden(),
    labels = ticks.map((t) => (t === 0 ? "0" : brlCompact(t))),
    longest = Math.max(...labels.map((l) => l.length)),
    todayAt = hasPast && hasFuture ? split / (points.length - 1) : 0.5;
  const pick = (clientX: number, rect: DOMRect) => {
    const ratio = (clientX - rect.left) / rect.width;
    setActive(Math.round(Math.min(1, Math.max(0, ratio)) * (points.length - 1)));
  };

  return (
    <div className="timeline">
      <div className="timeline-head">
        <span>
          <strong>Saldo do mês, dia a dia</strong>
          <small>
            {shown
              ? `${dayMonth(shown.date)}${shown.forecast ? " (previsto)" : ""}: ${shown.value < 0 ? "−" : ""}${brl(Math.abs(shown.value))}`
              : "Entradas menos saídas, acumulado desde o dia 1"}
          </small>
        </span>
        {/* On the last day it only repeats "Pode faltar". */}
        {low.value < 0 && low.day < points.length && (
          <span className="timeline-low">
            Dia mais apertado: <b>{dayMonth(low.date)}</b>
            <small>{brl(-low.value)} a mais saindo do que entrando</small>
          </span>
        )}
      </div>
      <div className="timeline-chart">
        <div
          className="timeline-yaxis"
          aria-hidden="true"
          style={{ width: hidden ? 0 : `calc(${longest}ch + 8px)` }}
        >
          {!hidden &&
            labels.map((label, i) => (
              <span key={ticks[i]} style={{ top: `${(y(ticks[i]) / HEIGHT) * 100}%` }}>
                {label}
              </span>
            ))}
        </div>
        <div className="timeline-plot">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={`Saldo do mês dia a dia. ${low.value < 0 ? `Dia mais apertado: ${dayMonth(low.date)}, ${brl(-low.value)} negativos.` : "O saldo do mês não fica negativo."} Fim do mês: ${brl(timeline.projected)}.`}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setActive(null)}
          >
            {ticks
              .filter((t) => t !== 0)
              .map((t) => (
                <line key={t} className="timeline-grid" x1={0} x2={WIDTH} y1={y(t)} y2={y(t)} />
              ))}
            <line className="timeline-zero" x1={0} x2={WIDTH} y1={y(0)} y2={y(0)} />
            {/* Lines only, no fill, as in "Últimos seis meses". */}
            {hasPast && <path className="timeline-line" d={path(0, split)} />}
            {hasFuture && (
              <path className="timeline-line forecast" d={path(hasPast ? split : 0, points.length - 1)} />
            )}
            {hasPast && hasFuture && (
              <line className="timeline-today" x1={x(split)} x2={x(split)} y1={PAD_Y / 2} y2={HEIGHT - PAD_Y / 2} />
            )}
          </svg>
          {/* Dots in HTML: the chart stretches to the width and circles would not stay round. */}
          {low.value < 0 && (
            <i
              className="timeline-dot low"
              style={{ left: `${(x(lowIndex) / WIDTH) * 100}%`, top: `${(y(low.value) / HEIGHT) * 100}%` }}
            />
          )}
          {shown && (
            <i
              className="timeline-dot cursor"
              style={{ left: `${(x(active!) / WIDTH) * 100}%`, top: `${(y(shown.value) / HEIGHT) * 100}%` }}
            />
          )}
          {/* Where the month ends, written off the last point on a leader. */}
          <i
            className={`timeline-dot end ${end.value < 0 ? "neg" : "pos"}`}
            style={{ left: `${(x(points.length - 1) / WIDTH) * 100}%`, top: `${endTop}%` }}
          />
          <i
            className={`timeline-leader ${endSide}`}
            style={{ left: `${(x(points.length - 1) / WIDTH) * 100}%`, top: `${endTop}%` }}
          />
          <span
            className={`timeline-end ${end.value < 0 ? "neg" : "pos"} ${endSide}`}
            style={{ top: `${endTop}%` }}
            aria-hidden="true"
          >
            {end.forecast ? "Fim do mês" : "Fechou em"}{" "}
            <b>{end.value < 0 ? "−" : ""}{brlCompact(Math.abs(end.value))}</b>
          </span>
        </div>
        <span aria-hidden="true" />
        <div className="timeline-axis" aria-hidden="true">
          {/* The first and last day give way to "Hoje" when it is close. */}
          <span style={{ visibility: todayAt < 0.08 ? "hidden" : undefined }}>1</span>
          {hasPast && hasFuture && (
            <span
              className="timeline-axis-today"
              style={{ left: `${(x(split) / WIDTH) * 100}%` }}
            >
              Hoje
            </span>
          )}
          <span style={{ visibility: todayAt > 0.92 ? "hidden" : undefined }}>
            {points.length}
          </span>
        </div>
      </div>
    </div>
  );
}
