"use client";
import { useEffect, type RefObject } from "react";

/** Areas that already use a sideways gesture or scroll sideways. */
const OWN_GESTURE =
  "input, select, textarea, [contenteditable], .tx-table tr, .calendar-entry, .entry-chips, [data-no-month-swipe]";
function scrollsSideways(el: Element | null) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (
      /(auto|scroll)/.test(style.overflowX) &&
      node.scrollWidth > node.clientWidth + 1
    )
      return true;
  }
  return false;
}

/**
 * On the phone, a sideways swipe over the page changes the month: to the left
 * goes forward, to the right goes back. Ignored where a sideways gesture
 * already means something else.
 */
export function useMonthSwipe(
  area: RefObject<HTMLElement | null>,
  enabled: boolean,
  step: (direction: 1 | -1) => void,
) {
  useEffect(() => {
    const el = area.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number; t: number } | null = null;
    const down = (e: TouchEvent) => {
      const target = e.target as Element;
      if (
        e.touches.length !== 1 ||
        !window.matchMedia("(max-width: 760px)").matches ||
        target.closest(OWN_GESTURE) ||
        scrollsSideways(target)
      ) {
        start = null;
        return;
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() };
    };
    const up = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.x,
        dy = e.changedTouches[0].clientY - start.y,
        quick = Date.now() - start.t < 700;
      start = null;
      if (quick && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2)
        step(dx < 0 ? 1 : -1);
    };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up, { passive: true });
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchend", up);
    };
  }, [area, enabled, step]);
}
