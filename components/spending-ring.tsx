"use client";
import { useInk } from "@/lib/theme";
import { useState } from "react";
import { brl } from "@/lib/money";

type Slice = { id: string; name: string; color: string; value: number };

// A thin ring (editorial: little ink); the hovered slice thickens a little.
const SIZE = 196,
  STROKE = 11,
  RADIUS = (SIZE - STROKE) / 2,
  CIRCUMFERENCE = 2 * Math.PI * RADIUS,
  // Gap between slices, in the same unit as the circumference.
  GAP = 4;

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
  // Category colours come from the palette series (lib/chart-colors.ts).
  const ink = useInk();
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
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Saiu por categoria: total ${brl(total)}`}>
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
              stroke={ink(a)}
              strokeWidth={active === a.id ? STROKE + 5 : STROKE}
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
          <small>{focus ? focus.name : "Saiu no mês"}</small>
          <strong className="num">{brl(focus ? focus.value : total)}</strong>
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
                <i style={{ background: ink(a) }} />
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
        <p className="muted spend-ring-empty">Quando algo sair no mês, o gráfico aparece aqui.</p>
      )}
    </div>
  );
}
