"use client";
import { useEffect, useRef, useState } from "react";
import { countUpFrames, prefersReducedMotion } from "@/lib/motion";
import { moneyHidden } from "@/lib/money";

/**
 * An amount that counts to its new value when it changes. With reduced motion
 * or discreet mode on, the final value is what renders, on the first frame:
 * the text is computed from `cents` during render, never from an animation
 * state.
 */
export default function AnimatedNumber({
  cents,
  format,
  duration = 600,
}: {
  cents: number;
  format: (cents: number) => string;
  duration?: number;
}) {
  const [shown, setShown] = useState(cents),
    current = useRef(cents);
  const show = (value: number) => {
    current.current = value;
    setShown(value);
  };
  useEffect(() => {
    // From where the number is now, even if a count was still running.
    const from = current.current;
    if (from === cents) return;
    if (prefersReducedMotion() || moneyHidden()) {
      show(cents);
      return;
    }
    const frames = countUpFrames(from, cents, duration),
      began = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      // Discreet mode can be turned on mid-count: jump to the end at once.
      const i = moneyHidden()
        ? frames.length - 1
        : Math.min(frames.length - 1, Math.floor(((now - began) / duration) * frames.length));
      show(frames[i]);
      if (i < frames.length - 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cents, duration]);
  const instant = prefersReducedMotion() || moneyHidden();
  return <>{format(instant ? cents : shown)}</>;
}
