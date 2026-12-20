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

/**
 * The Calendário month grid uses the same five levels, lighter: its cells are
 * large and carry the day number, amounts and status dots, so the full tone
 * would shout. Each value is the expense colour's alpha over the card; every
 * text a cell shows (`text`, `text-2`, `income`) keeps AA on every level.
 * app/styles/layout.css mirrors them in `.calendar-day[data-level]` and in the
 * key under the grid; tests/calendar-heat.test.ts checks both.
 */
export const calendarHeatAlphas = [0, 0.07, 0.13, 0.2, 0.28];
