"use client";
import { useSyncExternalStore } from "react";
import { cn } from "../ui/button";

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (change: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};

/**
 * Whether charts may animate their entry: false when the system asks for
 * reduced motion (and on the server, so nothing animates before hydration
 * decides). Pass it to Recharts' `isAnimationActive`.
 */
export function useChartMotion() {
  return useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(query).matches,
    () => false,
  );
}

export type TooltipRow = {
  label: string;
  /** Already formatted (brl, brlSigned…), so discreet mode applies. */
  value: string;
  /** Series colour, from chartColors/palette; shown as a short stroke. */
  color?: string;
  /** Dashed stroke, for the month still running. */
  dashed?: boolean;
  /** The row that sums the others, set apart by a rule. */
  total?: boolean;
};

/**
 * The tooltip every chart uses: the date written out ("quinta-feira, 12 de
 * março", "outubro de 2026") and the values in the serif `.num`. The colour
 * stays on the small stroke; text is always ink. For Recharts, render it from
 * `<Tooltip content={…}>` when `active`.
 */
export function ChartTooltip({
  title,
  note,
  rows,
  className,
}: {
  title: string;
  note?: string;
  rows: TooltipRow[];
  className?: string;
}) {
  return (
    <div className={cn("chart-tooltip", className)} role="presentation">
      <p className="chart-tooltip-title">
        {title}
        {note && <small> · {note}</small>}
      </p>
      <dl>
        {rows.map((r) => (
          <div key={r.label} className={r.total ? "total" : undefined}>
            <dt>
              {r.color && (
                <i
                  aria-hidden="true"
                  className={r.dashed ? "dashed" : undefined}
                  style={{ borderColor: r.color }}
                />
              )}
              {r.label}
            </dt>
            <dd className="num">{r.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
