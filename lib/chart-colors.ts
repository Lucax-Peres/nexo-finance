import type { Theme } from "./theme";
import { earlierSeries, palette, type Role } from "./palette";
import { parseHex, rgbToOklch } from "./oklch";

/**
 * Each built-in category is drawn with one chart series of the palette.
 * Income ("Rendimentos") takes chart-1, which is the accent and income green;
 * spending categories use the other seven series, so spending never reads as
 * money coming in. "Outros" is the neutral ink. Moradia (petrol) and
 * Alimentação, usually the two largest slices of the donut, sit far apart in
 * hue: food takes the warm ochre, not the teal next to petrol.
 */
const builtIn: Record<string, Role> = {
  income: "chart-1",
  food: "chart-3",
  transport: "chart-2",
  home: "chart-4",
  shopping: "chart-5",
  health: "chart-6",
  leisure: "chart-7",
  sporadic: "chart-8",
  other: "text-3",
};
/** Series a category the household created can take: never the income green. */
const spending: Role[] = ["chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"];
const oklab = (hex: string) => {
  const { l, c, h } = rgbToOklch(parseHex(hex).rgb);
  const r = (h * Math.PI) / 180;
  return { l, c, a: c * Math.cos(r), b: c * Math.sin(r) };
};
/** Every spending series, in both themes: a stored colour is one of them or near one. */
const series = spending.flatMap((r) =>
  (["dark", "light"] as const).map((t) => ({ r, hex: palette[t][r].toLowerCase(), ...oklab(palette[t][r]) })),
);

/**
 * The role that draws a category. Built-in categories have a fixed series; a
 * category the household created keeps the colour it was given, as the
 * spending series it equals or is nearest to in OKLab (greys and missing
 * colours are the neutral ink).
 */
export function categoryRole(category?: { id?: string; color?: string }): Role {
  const fixed = category?.id ? builtIn[category.id] : undefined;
  if (fixed) return fixed;
  const color = category?.color?.toLowerCase();
  if (!color || !/^#([0-9a-f]{3}){1,2}$/.test(color)) return "text-3";
  const exact = series.find((s) => s.hex === color);
  if (exact) return exact.r;
  const earlier = earlierSeries[color];
  if (earlier) return earlier;
  const o = oklab(color);
  if (o.c < 0.03) return "text-3";
  const distance = (s: (typeof series)[number]) => Math.hypot(s.l - o.l, s.a - o.a, s.b - o.b);
  return series.reduce((best, s) => (distance(s) < distance(best) ? s : best)).r;
}

/** The colour stored with a built-in category: its series in the dark theme. */
export const defaultCategoryColor = (id: string) => palette.dark[builtIn[id] ?? "text-3"];

/** Starting colour of the picker for a new category (a spending series). */
export const newCategoryColor = palette.dark["chart-4"];

const swatchNames: Record<string, string> = {
  "chart-2": "Verde-azulado",
  "chart-3": "Ocre",
  "chart-4": "Azul-petróleo",
  "chart-5": "Azul-tinta",
  "chart-6": "Oliva",
  "chart-7": "Argila",
  "chart-8": "Cáqui",
};
/**
 * The colours a new category can take: the seven spending series, since any
 * other colour would be drawn as the nearest of them anyway. `color` is what
 * is stored (the dark hex, like the built-in defaults); `role` draws the
 * swatch in the theme on screen.
 */
export const categorySwatches = spending.map((role) => ({
  role,
  name: swatchNames[role],
  color: palette.dark[role],
}));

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
    grid: p.border,
    tick: p["text-3"],
    tooltip: { background: p["surface-2"], border: `1px solid ${p["border-strong"]}`, color: p.text },
    series: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => p[`chart-${n}` as Role]),
  };
};
