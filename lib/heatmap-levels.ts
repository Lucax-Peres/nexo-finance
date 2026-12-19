import type { Role } from "./palette";

/**
 * The tones of "Gastos por dia" (components/charts/spending-heatmap.tsx), one
 * per level of `heatmapDays`. Level 0 (a day without spending) is the `sunken`
 * role; levels 1 to 4 are the expense colour at `alpha` over the card
 * (`surface`). `ink` is the role of the day number on that tone.
 *
 * app/styles/charts.css mirrors these values in `.heat-day[data-level]`;
 * tests/chart-data.test.ts checks the two agree, that every day number has
 * AA contrast (4.5:1) on its tone and that each tone stands apart from the one
 * before (1.2:1), in both themes.
 */
export const heatLevels: { alpha: number; ink: Role }[] = [
  { alpha: 0, ink: "text-2" },
  { alpha: 0.24, ink: "text" },
  { alpha: 0.38, ink: "text" },
  { alpha: 0.52, ink: "text" },
  { alpha: 1, ink: "bg" },
];
