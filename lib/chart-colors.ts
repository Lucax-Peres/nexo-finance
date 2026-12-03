import type { Theme } from "./theme";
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
export const chartColors = (theme: Theme) =>
  theme === "light"
    ? {
        income: "#0f8a7f",
        incomeFill: "#0f8a7f",
        expense: "#6e61b1",
        expenseFill: "#6e61b1",
        grid: "#e3e8ef",
        tick: "#5f6b7c",
        tooltip: { background: "#ffffff", border: "1px solid #d9e0e8", color: "#1b2027" },
      }
    : {
        income: "#28d8ca",
        incomeFill: "#25d5cb",
        expense: "#9790ef",
        expenseFill: "#8f8ae8",
        grid: "#233044",
        tick: "#7b8ba3",
        tooltip: { background: "#131f31", border: "1px solid #2a3b52", color: "#eaf2ff" },
      };
