import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast, lightCounterpart, parseHex, type Rgb } from "../lib/oklch";

const css = readFileSync("app/globals.css", "utf8"),
  theme = readFileSync("app/theme.css", "utf8");

test("tema: o estilo não tem cor fixa, só tokens (rode scripts/theme.ts ao criar cores)", () => {
  const values = [...css.matchAll(/[-a-zA-Z]+\s*:\s*([^;{}]+?)\s*;/g)].map((m) => m[1]);
  const raw = values.filter((v) => /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/.test(v));
  assert.deepEqual(raw, []);
});

test("tema: todo token usado existe no tema escuro e no claro", () => {
  const used = new Set([...css.matchAll(/var\((--c-[0-9a-f]{6})\)/g)].map((m) => m[1]));
  const [dark, light] = theme.split(':root[data-theme="light"]');
  for (const name of used) {
    assert.ok(dark.includes(`${name}:`), `${name} sem valor escuro`);
    assert.ok(light.includes(`${name}:`), `${name} sem valor claro`);
  }
});

test("tema claro: textos legíveis sobre os fundos (WCAG)", () => {
  const rgb = (h: string) => parseHex(h).rgb as Rgb;
  const page = lightCounterpart(rgb("#0b1220")),
    card = lightCounterpart(rgb("#111b2b"));
  // Main text, secondary text and the accent on page and card backgrounds.
  for (const bg of [page, card]) {
    assert.ok(contrast(lightCounterpart(rgb("#eaf0fa")), bg) >= 12, "texto principal");
    assert.ok(contrast(lightCounterpart(rgb("#9fb0c6")), bg) >= 7, "texto secundário");
    assert.ok(contrast(lightCounterpart(rgb("#8191a9")), bg) >= 4.5, "texto apagado");
    assert.ok(contrast(lightCounterpart(rgb("#31d7cb")), bg) >= 3.9, "destaque");
    assert.ok(contrast(lightCounterpart(rgb("#f47b91")), bg) >= 4.5, "negativo");
  }
  // The page is a touch darker than the cards, as in the dark theme.
  assert.ok(contrast(card, [0, 0, 0]) > contrast(page, [0, 0, 0]));
});
