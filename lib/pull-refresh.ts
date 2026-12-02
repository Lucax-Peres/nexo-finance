"use client";
import { useEffect, type RefObject } from "react";

const PULL = 72;

/**
 * Phone gesture: at the top of the page, pulling down and letting go reloads
 * the data. The indicator follows the finger and spins while it loads.
 */
export function usePullToRefresh(
  indicator: RefObject<HTMLElement | null>,
  enabled: boolean,
  refresh: () => Promise<unknown>,
) {
  useEffect(() => {
    const el = indicator.current;
    if (!el || !enabled) return;
    let start: number | null = null,
      pulled = 0,
      loading = false;
    const show = (distance: number) => {
      el.style.setProperty("--pull", `${Math.min(distance, PULL * 1.4)}px`);
      el.style.setProperty("--pull-ready", distance >= PULL ? "1" : "0");
    };
    const down = (e: TouchEvent) => {
      if (
        loading ||
        e.touches.length !== 1 ||
        window.scrollY > 0 ||
        !window.matchMedia("(max-width: 760px)").matches ||
        (e.target as Element).closest('[role="dialog"], input, select, textarea')
      )
        return;
      start = e.touches[0].clientY;
      pulled = 0;
    };
    const move = (e: TouchEvent) => {
      if (start === null) return;
      pulled = Math.max(0, (e.touches[0].clientY - start) * 0.55);
      if (window.scrollY > 0) pulled = 0;
      el.classList.toggle("pulling", pulled > 4);
      show(pulled);
    };
    const up = async () => {
      if (start === null) return;
      start = null;
      if (pulled < PULL) {
        el.classList.remove("pulling");
        show(0);
        return;
      }
      loading = true;
      el.classList.add("loading");
      show(PULL * 0.8);
      try {
        await refresh();
      } finally {
        loading = false;
        el.classList.remove("loading", "pulling");
        show(0);
      }
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    window.addEventListener("touchcancel", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", up);
    };
  }, [indicator, enabled, refresh]);
}
