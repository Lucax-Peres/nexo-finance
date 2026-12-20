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

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const canAsk = () =>
  typeof window !== "undefined" && typeof window.matchMedia === "function";

/**
 * True when the person asked the system for less motion. The one definition
 * of "reduced motion" in the app: counting numbers and charts both read it.
 */
export function prefersReducedMotion(): boolean {
  return canAsk() && window.matchMedia(REDUCED_MOTION).matches;
}

/** Calls `change` whenever that preference flips. Returns the unsubscribe. */
export function onReducedMotionChange(change: () => void): () => void {
  if (!canAsk()) return () => {};
  const media = window.matchMedia(REDUCED_MOTION);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

/**
 * What a counting number shows: in discreet mode or with reduced motion, the
 * final value only (never the half-counted one); otherwise the count's frame.
 */
export function displayCents(
  instant: boolean,
  cents: number,
  shown: number,
): number {
  return instant ? cents : shown;
}

/** The clock and scheduler a count runs on (requestAnimationFrame in the app). */
export type Clock = {
  now: () => number;
  request: (cb: (now: number) => void) => number;
  cancel: (id: number) => void;
};

/**
 * Runs one count from `from` to `to`, calling `emit` with each frame. Stops
 * the moment `instant()` is true (discreet mode, reduced motion) by emitting
 * the final value once. Returns a function that cancels it.
 */
export function runCount(opts: {
  from: number;
  to: number;
  duration: number;
  instant: () => boolean;
  emit: (cents: number) => void;
  clock: Clock;
}): () => void {
  const { from, to, duration, instant, emit, clock } = opts;
  if (from === to) return () => {};
  if (instant()) {
    emit(to);
    return () => {};
  }
  const frames = countUpFrames(from, to, duration),
    began = clock.now();
  let id = 0;
  const tick = (now: number) => {
    if (instant()) return emit(to);
    const i = Math.min(
      frames.length - 1,
      Math.floor(((now - began) / duration) * frames.length),
    );
    emit(frames[i]);
    if (i < frames.length - 1) id = clock.request(tick);
  };
  id = clock.request(tick);
  return () => clock.cancel(id);
}
