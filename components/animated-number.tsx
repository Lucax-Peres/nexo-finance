"use client";
import { useEffect, useRef, useState } from "react";
import {
  displayCents,
  prefersReducedMotion,
  runCount,
} from "@/lib/motion";
import { moneyHidden } from "@/lib/money";

/**
 * An amount that counts to its new value when it changes. With reduced motion
 * or discreet mode on, the final value is what renders, on the first frame,
 * whatever the formatter does: the cents shown are chosen by `displayCents`
 * during render, never taken from the animation state alone.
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
  useEffect(() => {
    // From where the number is now, even if a count was still running.
    const from = current.current;
    return runCount({
      from,
      to: cents,
      duration,
      instant: () => prefersReducedMotion() || moneyHidden(),
      emit: (value) => {
        current.current = value;
        setShown(value);
      },
      clock: {
        now: () => performance.now(),
        request: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
      },
    });
  }, [cents, duration]);
  return (
    <>
      {format(
        displayCents(prefersReducedMotion() || moneyHidden(), cents, shown),
      )}
    </>
  );
}
