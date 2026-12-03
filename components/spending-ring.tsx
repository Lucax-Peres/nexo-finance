"use client";
import { useChartInk } from "@/lib/theme";
import { useState } from "react";
import { brl } from "@/lib/money";

type Slice = { id: string; name: string; color: string; value: number };

const SIZE = 196,
  STROKE = 16,
  RADIUS = (SIZE - STROKE) / 2,
  CIRCUMFERENCE = 2 * Math.PI * RADIUS,
  // Gap between slices, in the same unit as the circumference.
  GAP = 3;

/**
 * Spending by category as a single ring: one arc per category, a small gap
 * between them, the total in the middle. Hovering (or focusing) a category,
 * here or in the legend, shows its share in the middle instead. Tapping one
 * opens its entries (`onPick`).
 */
export default function SpendingRing({
  slices,
  total,
  caption,
  onPick,
}: {
  slices: Slice[];
  total: number;
  caption: string;
  onPick?: (id: string) => void;
}) {
  // Charts keep spending away from the green-teal of income.
  const ink = useChartInk();
  const [active, setActive] = useState<string | null>(null);
  const sum = slices.reduce((s, c) => s + c.value, 0);
  const visible = slices.filter((c) => c.value / Math.max(sum, 1) > 0.004);
  const gap = visible.length > 1 ? GAP : 0;
  let offset = 0;
  const arcs = visible.map((c) => {
    const length = (c.value / sum) * CIRCUMFERENCE;
    const arc = {
      ...c,
      dash: Math.max(length - gap, 0.5),
      offset,
      share: Math.round((c.value / sum) * 100),
    };
    offset += length;
    return arc;
  });
  const focus = arcs.find((a) => a.id === active);
  // The legend keeps the four largest; the rest add up under "Outros".
  const legend = arcs.slice(0, 4);
  const rest = arcs.slice(4).reduce((s, c) => s + c.value, 0);

  return (
    <div className="spend-ring-block">
      <div className="spend-ring" onMouseLeave={() => setActive(null)}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Despesas por categoria: total ${brl(total)}`}>
          <circle
            className="spend-ring-track"
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            strokeWidth={STROKE}
          />
          {arcs.map((a, i) => (
            <circle
              key={a.id}
              className={
                active && active !== a.id ? "spend-ring-arc dim" : "spend-ring-arc"
              }
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              stroke={ink(a.color)}
              strokeWidth={active === a.id ? STROKE + 4 : STROKE}
              strokeDasharray={`${a.dash} ${CIRCUMFERENCE}`}
              strokeDashoffset={-a.offset}
              onMouseEnter={() => setActive(a.id)}
              onClick={() => onPick?.(a.id)}
              style={{ animationDelay: `${i * 70}ms`, cursor: onPick ? "pointer" : undefined }}
            >
              <title>{`${a.name}: ${brl(a.value)} (${a.share}%)`}</title>
            </circle>
          ))}
        </svg>
        <div className="spend-ring-center" aria-hidden="true">
          <small>{focus ? focus.name : "Total de despesas"}</small>
          <strong>{brl(focus ? focus.value : total)}</strong>
          <span>{focus ? `${focus.share}% do total` : caption}</span>
        </div>
      </div>
      {arcs.length > 0 ? (
        <ul className="spend-ring-legend">
          {legend.map((a) => (
            <li
              key={a.id}
              className={active === a.id ? "active" : undefined}
              onMouseEnter={() => setActive(a.id)}
              onMouseLeave={() => setActive(null)}
            >
              <button
                type="button"
                disabled={!onPick}
                onClick={() => onPick?.(a.id)}
                onFocus={() => setActive(a.id)}
                onBlur={() => setActive(null)}
                aria-label={`${a.name}: ${brl(a.value)}, ${a.share}%. Ver lançamentos`}
              >
                <i style={{ background: ink(a.color) }} />
                <span>{a.name}</span>
                <strong>{brl(a.value)}</strong>
                <small>{a.share}%</small>
              </button>
            </li>
          ))}
          {rest > 0 && (
            <li className="spend-ring-legend-rest">
              <span className="spend-ring-legend-row">
                <i />
                <span>Demais categorias</span>
                <strong>{brl(rest)}</strong>
                <small>{Math.round((rest / sum) * 100)}%</small>
              </span>
            </li>
          )}
        </ul>
      ) : (
        <p className="muted spend-ring-empty">Adicione despesas para ver o gráfico.</p>
      )}
    </div>
  );
}

/** The month's running balance, day by day, as a thin line. */
export function BalanceTrend({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const min = Math.min(0, ...points),
    max = Math.max(...points, min + 1),
    width = 150,
    height = 40;
  const xy = points.map((p, i) => [
    (i / (points.length - 1)) * width,
    height - 2 - ((p - min) / (max - min)) * (height - 4),
  ]);
  const line = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg className="stat-sparkline" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: "var(--cyan)" }} stopOpacity="0.28" />
          <stop offset="100%" style={{ stopColor: "var(--cyan)" }} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${width} ${height} L0 ${height} Z`} fill="url(#trend-fill)" />
      <path d={line} fill="none" style={{ stroke: "var(--cyan)" }} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
