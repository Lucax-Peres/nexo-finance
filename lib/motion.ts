/**
 * Pure helpers behind the counting numbers. The frames are whole cents, eased
 * out (quick at first, settling at the end) and always end on the exact value.
 */
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export function countUpFrames(
  from: number,
  to: number,
  durationMs: number,
  fps = 60,
): number[] {
  if (from === to) return [to];
  const steps = Math.max(1, Math.round((durationMs / 1000) * fps)),
    frames: number[] = [];
  for (let i = 1; i < steps; i++) {
    const value = Math.round(from + (to - from) * easeOut(i / steps));
    // Rounding may repeat a value: a frame that changes nothing is skipped.
    if (value !== (frames.at(-1) ?? from) && value !== to) frames.push(value);
  }
  frames.push(to);
  return frames;
}

/** True when the person asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * The texts a counting number may show. In discreet mode only the final one:
 * a half-counted value would leak the amount's size ("R$ •••" never counts).
 */
export function framesToShow(
  hidden: boolean,
  frames: number[],
  format: (cents: number) => string,
): string[] {
  if (hidden) return [format(frames[frames.length - 1])];
  return frames.map(format);
}
