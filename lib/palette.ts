/**
 * Semantic palette ("paper and ink"): one hex per role, per theme.
 * scripts/theme.ts turns it into `--<role>: r g b;` in app/theme.css; TSX that
 * needs a literal colour (Recharts attributes) reads it from here.
 */
export type Role =
  | "bg" | "surface" | "surface-2" | "sunken" | "border" | "border-strong"
  | "text" | "text-2" | "text-3"
  | "accent" | "accent-strong" | "accent-soft" | "on-accent"
  | "income" | "income-soft" | "expense" | "expense-soft"
  | "warning" | "warning-soft" | "info" | "info-soft"
  | "focus" | "shadow"
  | "chart-1" | "chart-2" | "chart-3" | "chart-4"
  | "chart-5" | "chart-6" | "chart-7" | "chart-8";

export const roles: Role[] = [
  "bg", "surface", "surface-2", "sunken", "border", "border-strong",
  "text", "text-2", "text-3",
  "accent", "accent-strong", "accent-soft", "on-accent",
  "income", "income-soft", "expense", "expense-soft",
  "warning", "warning-soft", "info", "info-soft",
  "focus", "shadow",
  "chart-1", "chart-2", "chart-3", "chart-4",
  "chart-5", "chart-6", "chart-7", "chart-8",
];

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
    "chart-2": "#E39A7F",
    "chart-3": "#D9B26A",
    "chart-4": "#9DB4C6",
    "chart-5": "#B79AB8",
    "chart-6": "#A9B88A",
    "chart-7": "#D4A5A0",
    "chart-8": "#C9B99A",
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
    "chart-2": "#A4492F",
    "chart-3": "#8A5F14",
    "chart-4": "#3F5A6E",
    "chart-5": "#7A4A6E",
    "chart-6": "#5F7040",
    "chart-7": "#9A5A56",
    "chart-8": "#7D6B4A",
  },
};
