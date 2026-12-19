import type { Theme } from "./theme";
import { palette, type Role } from "./palette";
import { hex, oklchToRgb, parseHex, rgbToOklch } from "./oklch";

/**
 * Green and teal mean money coming in. A category whose colour has one of
 * those hues (Alimentação is teal) is drawn sky blue in charts, with the same
 * lightness and strength, so spending never reads as income there.
 */
export function awayFromIncome(color: string) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) return color;
  const o = rgbToOklch(parseHex(color).rgb);
  if (o.c < 0.05 || o.h < 130 || o.h > 205) return color;
  return hex(oklchToRgb({ ...o, h: 218 + ((o.h - 130) / 75) * 14 }));
}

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
