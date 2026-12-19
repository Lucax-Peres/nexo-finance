import type { Theme } from "./theme";
import { palette, type Role } from "./palette";
import { parseHex, rgbToOklch } from "./oklch";

/**
 * Each built-in category is drawn with one chart series of the palette.
 * Income ("Rendimentos") takes chart-1, which is the accent and income green;
 * spending categories use the other seven series, so spending never reads as
 * money coming in. "Outros" is the neutral ink.
 */
const builtIn: Record<string, Role> = {
  income: "chart-1",
  food: "chart-2",
  transport: "chart-3",
  home: "chart-4",
  shopping: "chart-5",
  health: "chart-6",
  leisure: "chart-7",
  sporadic: "chart-8",
  other: "text-3",
};
/** Series a category the household created can take: never the income green. */
const spending: Role[] = ["chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];
const oklchOf = (hex: string) => rgbToOklch(parseHex(hex).rgb);
const spendingHues = spending.map((r) => ({ r, h: oklchOf(palette.dark[r]).h }));

/**
 * The role that draws a category. Built-in categories have a fixed series; a
 * category the household created keeps the hue it was given, snapped to the
 * nearest spending series (greys and missing colours are the neutral ink).
 */
export function categoryRole(category?: { id?: string; color?: string }): Role {
  const fixed = category?.id ? builtIn[category.id] : undefined;
  if (fixed) return fixed;
  const color = category?.color;
  if (!color || !/^#([0-9a-fA-F]{3}){1,2}$/.test(color)) return "text-3";
  const { c, h } = oklchOf(color);
  if (c < 0.04) return "text-3";
  const gap = (a: number) => Math.min(Math.abs(a - h), 360 - Math.abs(a - h));
  return spendingHues.reduce((best, s) => (gap(s.h) < gap(best.h) ? s : best)).r;
}

/** The colour stored with a built-in category: its series in the dark theme. */
export const defaultCategoryColor = (id: string) => palette.dark[builtIn[id] ?? "text-3"];

/** Starting colour of the picker for a new category (a spending series). */
export const newCategoryColor = palette.dark["chart-4"];

/**
 * Colours for the Recharts charts, which take them as SVG attributes (where
 * CSS variables do not apply), one set per theme.
 */
export const chartColors = (theme: Theme) => {
  const p = palette[theme === "light" ? "light" : "dark"];
  return {
    income: p.income,
    incomeFill: p.income,
    expense: p.expense,
    expenseFill: p.expense,
    grid: p.border,
    tick: p["text-3"],
    tooltip: { background: p["surface-2"], border: `1px solid ${p["border-strong"]}`, color: p.text },
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => p[`chart-${n}` as Role]),
  };
};
