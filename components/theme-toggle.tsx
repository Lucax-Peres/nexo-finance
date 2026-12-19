"use client";
import { Moon, Sun } from "@/components/icons";
import { setTheme, useTheme, useThemeSync } from "@/lib/theme";

/** Keeps the page's theme in sync with the device preference and the system. */
export function ThemeSync() {
  useThemeSync();
  return null;
}

/** Sun / moon in the top bar: switches between light and dark. */
export default function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme(),
    next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className={className}
      aria-label={next === "light" ? "Usar tema claro" : "Usar tema escuro"}
      title={next === "light" ? "Tema claro" : "Tema escuro"}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setTheme(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
      }}
    >
      <span className="theme-icon" data-theme-icon={theme} aria-hidden="true">
        <Sun size={18} className="theme-sun" />
        <Moon size={18} className="theme-moon" />
      </span>
    </button>
  );
}
