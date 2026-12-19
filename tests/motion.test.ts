import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { countUpFrames, framesToShow } from "../lib/motion";
import { brl, setMoneyHidden } from "../lib/money";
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

test("discreto: nenhum quadro mostra valor", () => {
  const frames = countUpFrames(0, 123456, 600).map(brl);
  try {
    setMoneyHidden(true);
    const shown = framesToShow(true, countUpFrames(0, 123456, 600), brl);
    assert.deepEqual(shown, ["R$ •••"]);
    assert.ok(framesToShow(true, [1, 2, 3], brl).every((t) => t === "R$ •••"));
    // Rendering with a changed value never prints digits while hidden.
    const html = renderToStaticMarkup(
      createElement(AnimatedNumber, { cents: 99999, format: brl }),
    );
    assert.equal(html.replace(/<[^>]+>/g, ""), "R$ •••");
  } finally {
    setMoneyHidden(false);
  }
  assert.ok(frames.length > 1);
  assert.equal(framesToShow(false, [1, 2], (c) => `v${c}`).length, 2);
});
