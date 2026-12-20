/**
 * Semantic palette ("paper and ink"): one hex per role, per theme.
 * scripts/theme.ts turns it into `--<role>: r g b;` in app/theme.css; TSX that
 * needs a literal colour (Recharts attributes) reads it from here.
 */
export type Role =
  | "bg" | "surface" | "surface-2" | "sunken" | "border" | "border-strong"
  | "text" | "text-2" | "text-3"
  | "accent" | "accent-strong" | "accent-soft" | "on-accent"
  | "accent-fill" | "accent-fill-strong" | "on-accent-fill"
  | "income" | "income-soft" | "expense" | "expense-soft"
  | "warning" | "warning-soft" | "info" | "info-soft"
  | "focus" | "shadow"
  | "chart-1" | "chart-2" | "chart-3" | "chart-4"
  | "chart-5" | "chart-6" | "chart-7" | "chart-8";

export const roles: Role[] = [
  "bg", "surface", "surface-2", "sunken", "border", "border-strong",
  "text", "text-2", "text-3",
  "accent", "accent-strong", "accent-soft", "on-accent",
  "accent-fill", "accent-fill-strong", "on-accent-fill",
  "income", "income-soft", "expense", "expense-soft",
  "warning", "warning-soft", "info", "info-soft",
  "focus", "shadow",
  "chart-1", "chart-2", "chart-3", "chart-4",
  "chart-5", "chart-6", "chart-7", "chart-8",
];

/*
 * accent: the green for text, lines, focus and thin marks. accent-fill: the
 * green that fills a surface carrying text (primary button, checked switch,
 * today's date), with on-accent-fill on it. In light they are the same bottle
 * green; in dark the accent is a light sage, which as a fill reads as a mint
 * slab, so the fill is a deep green with cream text.
 *
 * chart-1 is the income green. chart-2..8 are the spending series: teal,
 * ochre, steel blue, ink blue, olive, clay and khaki. The dark set is the
 * light set with lightness raised by 0.16 in OKLCH, chroma and hue kept. No
 * purple and no terracotta (that is `expense`); every series stays at least
 * 0.07 apart in OKLab from the others and from income, info, expense and the
 * "Outros" ink (tests/theme.test.ts).
 */

/**
 * Google's sign-in mark, which its brand guidelines require in its own four
 * colours on any theme. Not part of the palette.
 */
export const googleMark = { blue: "#4285F4", green: "#34A853", yellow: "#FBBC05", red: "#EA4335" } as const;

export const palette: Record<"dark" | "light", Record<Role, string>> = {
  dark: {
    bg: "#141311",
    surface: "#1C1A17",
    "surface-2": "#24211D",
    sunken: "#100F0D",
    border: "#2F2B26",
    "border-strong": "#463F37",
    text: "#EEE8DD",
    "text-2": "#BDB3A4",
    "text-3": "#968D80",
    accent: "#8FC1A4",
    "accent-strong": "#B3D6C1",
    "accent-soft": "#213229",
    "on-accent": "#10140F",
    "accent-fill": "#2F5E47",
    "accent-fill-strong": "#386B52",
    "on-accent-fill": "#F3EEE4",
    income: "#8FC1A4",
    "income-soft": "#213229",
    expense: "#E39A7F",
    "expense-soft": "#3A2420",
    warning: "#D9B26A",
    "warning-soft": "#3A3020",
    info: "#9DB4C6",
    "info-soft": "#1F2A33",
    focus: "#B3D6C1",
    shadow: "#000000",
    "chart-1": "#8FC1A4",
    "chart-2": "#62ADA5",
    "chart-3": "#BD8D48",
    "chart-4": "#7F9DC2",
    "chart-5": "#616A89",
    "chart-6": "#8B9D5D",
    "chart-7": "#9C6E5D",
    "chart-8": "#C5B49F",
  },
  light: {
    bg: "#F6F2EA",
    surface: "#FCFAF6",
    "surface-2": "#FFFFFF",
    sunken: "#EFE9DE",
    border: "#E4DCCD",
    "border-strong": "#CFC4B1",
    text: "#1C1A17",
    "text-2": "#57514A",
    "text-3": "#736B5F",
    accent: "#1F5B45",
    "accent-strong": "#16432F",
    "accent-soft": "#DCE8E0",
    "on-accent": "#F6F2EA",
    "accent-fill": "#1F5B45",
    "accent-fill-strong": "#16432F",
    "on-accent-fill": "#F6F2EA",
    income: "#1F5B45",
    "income-soft": "#DCE8E0",
    expense: "#A4492F",
    "expense-soft": "#F3DDD3",
    warning: "#8A5F14",
    "warning-soft": "#F3E6C8",
    info: "#3F5A6E",
    "info-soft": "#DDE6EC",
    focus: "#1F5B45",
    // Warm umber, not black: on paper a shadow reads as brown ink.
    shadow: "#3B2A1A",
    "chart-1": "#1F5B45",
    "chart-2": "#2E7C75",
    "chart-3": "#8B5D0F",
    "chart-4": "#516D90",
    "chart-5": "#363E5A",
    "chart-6": "#5D6D2E",
    "chart-7": "#6B4131",
    "chart-8": "#93836F",
  },
};

/**
 * Series hexes of earlier palettes (lower case), so a category created with
 * one of them keeps drawing as the same series after the palette changed
 * (lib/chart-colors.ts).
 */
export const earlierSeries: Record<string, Role> = {
  // Paper and ink, before the terracotta left the categories.
  "#e39a7f": "chart-2", "#a4492f": "chart-2",
  "#d9b26a": "chart-3",
  "#9db4c6": "chart-4",
  "#b79ab8": "chart-5",
  "#a9b88a": "chart-6",
  "#d4a5a0": "chart-7", "#9a5a56": "chart-7",
  "#c9b99a": "chart-8",
};
