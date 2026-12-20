import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast, parseHex, type Rgb } from "../lib/oklch";
import { palette } from "../lib/palette";
import { calendarHeatAlphas, heatLevels } from "../lib/heatmap-levels";

// The Calendário's heat: the month grid's own tones (calendarHeatAlphas) and,
// on the phone's small grid, the Reports ramp (heatLevels), both mirrored in
// app/styles/layout.css.
const css = readFileSync("app/styles/layout.css", "utf8");
const rgb = (h: string) => parseHex(h).rgb;
const themes = ["dark", "light"] as const;
/** The expense colour at `alpha` over the card, as painted. */
const tone = (t: (typeof themes)[number], alpha: number): Rgb => {
  const fg = rgb(palette[t].expense),
    bg = rgb(palette[t].surface);
  return fg.map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha))) as Rgb;
};
/** The declarations of the rule whose selector list holds `selector`. */
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}[^{]*\\{([^}]*)\\}`))?.[1];
};
const background = (body: string) =>
  body.match(/background:\s*rgb\(var\(--([a-z0-9-]+)\)(?:\s*\/\s*([\d.]+))?\)/);

test("calendário: cinco níveis, do nada ao mais forte", () => {
  assert.equal(calendarHeatAlphas.length, heatLevels.length);
  assert.equal(calendarHeatAlphas[0], 0);
  for (let level = 1; level < calendarHeatAlphas.length; level++)
    assert.ok(calendarHeatAlphas[level] > calendarHeatAlphas[level - 1], `nível ${level}`);
});

test("calendário: o CSS da grade e da legenda repete os tons", () => {
  calendarHeatAlphas.forEach((alpha, level) => {
    if (!level) return;
    for (const selector of [
      `.calendar-day[data-level="${level}"]`,
      `.cal-heat-key i[data-level="${level}"]`,
    ]) {
      const body = rule(selector);
      assert.ok(body, `${selector} sem regra`);
      const bg = background(body)!;
      assert.equal(bg[1], "expense", selector);
      assert.equal(Number(bg[2]), alpha, `alfa de ${selector}`);
    }
  });
});

test("calendário: número, valor e entrada com contraste AA em todo nível", () => {
  for (const t of themes)
    calendarHeatAlphas.forEach((alpha, level) => {
      for (const ink of ["text", "text-2", "income"] as const) {
        const c = contrast(rgb(palette[t][ink]), tone(t, alpha));
        assert.ok(c >= 4.5, `${t}, nível ${level}: ${ink} = ${c.toFixed(2)}:1`);
      }
    });
});

test("calendário: cada nível se vê ao lado do anterior, nos dois temas", () => {
  // Weaker than the Reports floor (1.2:1): these tones sit behind text. The
  // whole ramp still has to read as a ramp.
  for (const t of themes) {
    for (let level = 1; level < calendarHeatAlphas.length; level++) {
      const c = contrast(tone(t, calendarHeatAlphas[level]), tone(t, calendarHeatAlphas[level - 1]));
      assert.ok(c >= 1.08, `${t}, nível ${level}: ${c.toFixed(3)}:1`);
    }
    const span = contrast(tone(t, calendarHeatAlphas.at(-1)!), tone(t, 0));
    assert.ok(span >= 1.45, `${t}, do nada ao mais forte: ${span.toFixed(2)}:1`);
  }
});

test("celular: o mapa pequeno usa os tons de Relatórios", () => {
  heatLevels.forEach((l, level) => {
    if (!level) return;
    const body = rule(`.cal-heat-day[data-level="${level}"]`);
    assert.ok(body, `nível ${level} sem regra`);
    const bg = background(body)!;
    assert.equal(bg[1], "expense");
    assert.equal(Number(bg[2] ?? 1), l.alpha, `alfa do nível ${level}`);
    assert.equal(body.match(/color:\s*rgb\(var\(--([a-z0-9-]+)\)\)/)?.[1], l.ink, `tinta do nível ${level}`);
  });
});
