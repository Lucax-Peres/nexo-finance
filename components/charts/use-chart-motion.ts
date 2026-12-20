"use client";
import { useSyncExternalStore } from "react";
import { onReducedMotionChange, prefersReducedMotion } from "@/lib/motion";

/**
 * Whether charts may animate their entry: false when the system asks for
 * reduced motion (and on the server, so nothing animates before hydration
 * decides). Pass it to Recharts' `isAnimationActive`.
 */
export function useChartMotion() {
  return useSyncExternalStore(
    onReducedMotionChange,
    () => !prefersReducedMotion(),
    () => false,
  );
}
