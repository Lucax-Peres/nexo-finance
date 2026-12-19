"use client";
import { useSyncExternalStore } from "react";

const query = "(prefers-reduced-motion: reduce)";
const subscribe = (change: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};

/**
 * Whether charts may animate their entry: false when the system asks for
 * reduced motion (and on the server, so nothing animates before hydration
 * decides). Pass it to Recharts' `isAnimationActive`.
 */
export function useChartMotion() {
  return useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(query).matches,
    () => false,
  );
}
