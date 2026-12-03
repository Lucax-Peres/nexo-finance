"use client";
import { useEffect, useSyncExternalStore } from "react";
import { devicePrefs, useDevicePref, writeDevicePref } from "./device-prefs";

export type ThemePref = "system" | "light" | "dark";
export type Theme = "light" | "dark";

import { themeChrome as chrome } from "./theme-boot";
import { hex, lightCounterpart, parseHex } from "./oklch";
import { awayFromIncome } from "./chart-colors";

const prefersLight = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-color-scheme: light)").matches;

export const resolveTheme = (pref: string): Theme =>
  pref === "light" || pref === "dark" ? pref : prefersLight() ? "light" : "dark";

function apply(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", chrome[theme]);
  window.dispatchEvent(new Event("oika-theme"));
}

/**
 * Changes the theme. Where the browser has View Transitions, the new theme
 * opens as a circle from the point that was tapped.
 */
export function setTheme(pref: ThemePref, from?: { x: number; y: number }) {
  writeDevicePref(devicePrefs.theme, pref);
  const next = resolveTheme(pref),
    root = document.documentElement;
  if (root.dataset.theme === next) return;
  const doc = document as Document & {
    startViewTransition?: (update: () => void) => { finished: Promise<void> };
  };
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!doc.startViewTransition || reduced) {
    apply(next);
    return;
  }
  const x = from?.x ?? window.innerWidth / 2,
    y = from?.y ?? 0,
    r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  root.style.setProperty("--reveal-x", `${x}px`);
  root.style.setProperty("--reveal-y", `${y}px`);
  root.style.setProperty("--reveal-r", `${r}px`);
  root.dataset.themeSwitch = "1";
  void doc
    .startViewTransition(() => apply(next))
    .finished.finally(() => delete root.dataset.themeSwitch);
}

const subscribeTheme = (change: () => void) => {
  window.addEventListener("oika-theme", change);
  return () => window.removeEventListener("oika-theme", change);
};
/** The theme on screen right now. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribeTheme,
    () => (document.documentElement.dataset.theme === "light" ? "light" : "dark"),
    () => "dark",
  );
}

/**
 * Keeps the page in sync with the preference: "Automático" follows the system
 * when it changes (sunset on the phone, for example).
 */
export function useThemeSync() {
  const pref = useDevicePref(devicePrefs.theme);
  useEffect(() => {
    if (resolveTheme(pref) !== document.documentElement.dataset.theme)
      apply(resolveTheme(pref));
    if (pref !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const change = () => apply(resolveTheme("system"));
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [pref]);
  return pref as ThemePref;
}

const inkCache = new Map<string, string>();
/**
 * Category colours come from the data (pastels made for the dark theme). On
 * the light theme they are drawn with a deeper version of the same hue, the
 * same OKLCH mapping as the stylesheet, so icons, rings and bars stay legible.
 */
export function useInk() {
  const theme = useTheme();
  return (color?: string, fallback = "#8899aa") => {
    const value = color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : fallback;
    if (theme === "dark") return value;
    let ink = inkCache.get(value);
    if (!ink) {
      ink = hex(lightCounterpart(parseHex(value).rgb));
      inkCache.set(value, ink);
    }
    return ink;
  };
}

/** Category colours inside charts: as `useInk`, kept away from the income hue. */
export function useChartInk() {
  const ink = useInk();
  return (color?: string, fallback?: string) =>
    ink(color && awayFromIncome(color), fallback);
}
