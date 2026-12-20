import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  countUpFrames,
  displayCents,
  onReducedMotionChange,
  prefersReducedMotion,
  runCount,
  type Clock,
} from "../lib/motion";
import { setMoneyHidden } from "../lib/money";
import AnimatedNumber from "../components/animated-number";

test("contagem: termina no valor exato", () => {
  const f = countUpFrames(0, 123456, 600);
  assert.equal(f.at(-1), 123456);
  assert.ok(f.every(Number.isInteger));
  assert.ok(f.every((v, i) => i === 0 || v > f[i - 1]));
});

test("contagem: valor negativo", () => {
  const f = countUpFrames(1000, -5000, 600);
  assert.equal(f.at(-1), -5000);
  assert.ok(f.every((v, i) => i === 0 || v < f[i - 1]));
});

test("contagem: sem mudança", () => {
  assert.deepEqual(countUpFrames(500, 500, 600), [500]);
});

test("contagem: desacelera no fim (ease-out)", () => {
  const f = countUpFrames(0, 100000, 600);
  assert.ok(f[1] - f[0] > f.at(-1)! - f.at(-2)!);
});

/** A clock driven by hand: each `step` runs the pending frame 16ms later. */
function manualClock() {
  let t = 0,
    next: ((now: number) => void) | null = null;
  const clock: Clock = {
    now: () => t,
    request: (cb) => ((next = cb), 1),
    cancel: () => {
      next = null;
    },
  };
  return {
    clock,
    step() {
      const cb = next;
      next = null;
      t += 16;
      cb?.(t);
      return !!cb;
    },
  };
}

test("discreto: nenhum quadro mostra valor, mesmo com formatador que não sabe do modo", () => {
  const plain = (c: number) => `v${c}`;
  try {
    setMoneyHidden(true);
    // The component picks the final cents while hidden, whatever the frame.
    assert.equal(plain(displayCents(true, 99999, 12345)), "v99999");
    const html = renderToStaticMarkup(
      createElement(AnimatedNumber, { cents: 99999, format: plain }),
    );
    assert.equal(html, "v99999");
    // Hidden from the start: the count emits the end once and schedules nothing.
    const m = manualClock(),
      out: number[] = [];
    runCount({ from: 0, to: 99999, duration: 600, instant: () => true, emit: (c) => out.push(c), clock: m.clock });
    assert.deepEqual(out, [99999]);
    assert.equal(m.step(), false);
  } finally {
    setMoneyHidden(false);
  }
});

test("discreto ligado no meio da contagem: pula direto para o valor final", () => {
  const m = manualClock(),
    out: number[] = [];
  let hidden = false;
  runCount({ from: 0, to: 99999, duration: 600, instant: () => hidden, emit: (c) => out.push(c), clock: m.clock });
  m.step();
  m.step();
  const before = out.length;
  assert.ok(before >= 2 && out.every((c) => c < 99999));
  hidden = true;
  m.step();
  assert.deepEqual(out.slice(before), [99999]);
  assert.equal(m.step(), false);
});

test("contagem normal: passa por valores intermediários e termina no final", () => {
  const m = manualClock(),
    out: number[] = [];
  runCount({ from: 0, to: 99999, duration: 600, instant: () => false, emit: (c) => out.push(c), clock: m.clock });
  while (m.step());
  assert.ok(out.length > 5);
  assert.equal(out.at(-1), 99999);
});

test("movimento reduzido: uma fonte só, que segue a preferência do sistema", () => {
  // On the server there is no window: no preference, nothing to listen to.
  assert.equal(prefersReducedMotion(), false);
  assert.doesNotThrow(onReducedMotionChange(() => {}));

  let matches = true;
  const listeners = new Set<() => void>();
  const g = globalThis as { window?: unknown };
  g.window = {
    matchMedia: (query: string) => ({
      get matches() {
        return query === "(prefers-reduced-motion: reduce)" && matches;
      },
      addEventListener: (_: string, cb: () => void) => listeners.add(cb),
      removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
    }),
  };
  try {
    assert.equal(prefersReducedMotion(), true);
    let calls = 0;
    const stop = onReducedMotionChange(() => calls++);
    matches = false;
    listeners.forEach((cb) => cb());
    assert.equal(calls, 1);
    assert.equal(prefersReducedMotion(), false);
    stop();
    assert.equal(listeners.size, 0);
  } finally {
    delete g.window;
  }
});
