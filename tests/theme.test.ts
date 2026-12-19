import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast, parseHex, type Rgb } from "../lib/oklch";
import { palette, roles, type Role } from "../lib/palette";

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

const themes = ["dark", "light"] as const;
const rgb = (h: string) => parseHex(h).rgb as Rgb;
const cr = (a: string, b: string) => contrast(rgb(a), rgb(b));

test("paleta: todo papel tem valor nos dois temas", () => {
  for (const t of themes) {
    for (const r of roles) assert.match(palette[t][r] ?? "", /^#[0-9a-fA-F]{6}$/, `${t}/${r}`);
    assert.equal(Object.keys(palette[t]).length, roles.length);
  }
});

test("paleta: contraste de texto (WCAG)", () => {
  for (const t of themes) {
    const p = palette[t];
    for (const bg of ["bg", "surface", "surface-2"] as const) {
      const min: [Role, number][] = [
        ["text", 12], ["text-2", 7], ["text-3", 4.5], ["accent", 4.5],
        ["expense", 4.5], ["warning", 4.5], ["info", 4.5],
      ];
      for (const [fg, n] of min) assert.ok(cr(p[fg], p[bg]) >= n, `${t}: ${fg} sobre ${bg} = ${cr(p[fg], p[bg]).toFixed(2)}`);
    }
    assert.ok(cr(p["on-accent"], p.accent) >= 4.5, `${t}: on-accent sobre accent`);
  }
});

test("paleta: texto sobre fundos suaves", () => {
  for (const t of themes) {
    const p = palette[t];
    const soft = ["income", "expense", "warning", "info"] as const;
    for (const k of soft) {
      assert.ok(cr(p[k], p[`${k}-soft`]) >= 4.5, `${t}: ${k} sobre ${k}-soft = ${cr(p[k], p[`${k}-soft`]).toFixed(2)}`);
    }
    for (const s of ["accent-soft", "income-soft", "expense-soft", "warning-soft", "info-soft"] as const)
      assert.ok(cr(p.text, p[s]) >= 4.5, `${t}: text sobre ${s}`);
  }
});

test("paleta: séries de gráfico se distinguem do fundo", () => {
  for (const t of themes)
    for (let n = 1; n <= 8; n++) {
      const c = palette[t][`chart-${n}` as Role];
      assert.ok(cr(c, palette[t].surface) >= 3, `${t}: chart-${n} = ${cr(c, palette[t].surface).toFixed(2)}`);
    }
});

test("tema: theme.css está em dia com a paleta", () => {
  const [dark, light] = theme.split(':root[data-theme="light"]');
  for (const [t, block] of [["dark", dark], ["light", light]] as const)
    for (const r of roles) {
      const [R, G, B] = rgb(palette[t][r]);
      assert.ok(block.includes(`--${r}: ${R} ${G} ${B};`), `${t}: --${r} desatualizado`);
    }
});
