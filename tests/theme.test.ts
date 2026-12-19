import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { contrast, parseHex, type Rgb } from "../lib/oklch";
import { palette, roles, type Role } from "../lib/palette";

const theme = readFileSync("app/theme.css", "utf8");

/** Every file under `dir` (recursively) whose name passes `keep`. */
function files(dir: string, keep: (f: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : files(f, keep);
    return keep(f) ? [f] : [];
  });
}
/** The stylesheets written by hand: every app CSS but the generated theme. */
const sheets = files("app", (f) => f.endsWith(".css") && !f.endsWith("theme.css")).map((f) => ({
  f,
  css: readFileSync(f, "utf8"),
}));
const declarations = (css: string) =>
  [...css.matchAll(/([-a-zA-Z]+)\s*:\s*([^;{}]+?)\s*;/g)].map((m) => ({ prop: m[1], value: m[2] }));
const literal = /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d|hsla?\(\s*\d/;

test("tema: nenhum token antigo --c-xxxxxx", () => {
  for (const { f, css } of [...sheets, { f: "app/theme.css", css: theme }])
    assert.deepEqual([...new Set(css.match(/--c-[0-9a-f]{6}\b/g) ?? [])], [], f);
});

test("tema: só papéis conhecidos", () => {
  const all = sheets.map((s) => s.css).join("\n");
  const tsx = files("components", (f) => f.endsWith(".tsx"))
    .concat(files("app", (f) => f.endsWith(".tsx")))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  const isRole = (n: string) => (roles as string[]).includes(n);
  // Inside rgb() only a role makes sense: roles are "r g b" triples.
  const inRgb = [...all.matchAll(/rgb\(\s*var\(--([a-z0-9-]+)\)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(inRgb.filter((n) => !isRole(n)))], [], "rgb(var(--x)) com x que não é papel");
  // A role is only defined by the generated theme.css; redefining one hides it.
  const redefined = [...all.matchAll(/(?:^|[;{\s])--([a-z0-9-]+)\s*:/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(redefined.filter(isRole))], [], "papel redefinido fora de theme.css");
  // The old aliases of the navy palette are gone.
  const legacy = ["cyan", "purple", "muted", "panel", "hairline", "hairline-strong", "focus-ring", "surface-sheen", "timeline-line"];
  const used = [...all.matchAll(/var\(--([a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(used.filter((n) => legacy.includes(n)))], [], "apelido antigo de cor");
  // Every other variable in a colour property is a local one defined in the
  // CSS or set from TSX.
  const defined = new Set([...redefined, ...[...theme.matchAll(/--([a-z0-9-]+)\s*:/g)].map((m) => m[1])]);
  const fromTsx = new Set([...tsx.matchAll(/["'`]--([a-z0-9-]+)["'`]/g)].map((m) => m[1]));
  const colorProp = /^(color|background|background-color|background-image|border(-[a-z]+)*|outline(-color)?|fill|stroke|stop-color|caret-color|accent-color|box-shadow|text-shadow|text-decoration-color|filter|--[a-z0-9-]+)$/;
  const unknown = declarations(all)
    .filter((d) => colorProp.test(d.prop))
    .flatMap((d) => [...d.value.matchAll(/var\(--([a-zA-Z0-9-]+)/g)].map((m) => m[1]))
    .filter((n) => !isRole(n) && !defined.has(n) && !fromTsx.has(n));
  assert.deepEqual([...new Set(unknown)], [], "variável de cor desconhecida");
});

test("tema: nenhuma cor literal no CSS", () => {
  for (const { f, css } of sheets) {
    const raw = declarations(css).filter((d) => literal.test(d.value));
    assert.deepEqual(raw, [], f);
  }
});

test("tema: nenhum degradê decorativo (cônico ou radial)", () => {
  for (const { f, css } of sheets) {
    const found = declarations(css).filter(
      (d) =>
        /conic-gradient\(/.test(d.value) ||
        // A radial gradient only masks or draws a hard-edged dot (the radio).
        (/radial-gradient\(/.test(d.value) &&
          !/mask/.test(d.prop) &&
          !/^radial-gradient\(circle, rgb\(var\(--[a-z0-9-]+\)\) 0 \d+px, transparent \d+px\)$/.test(d.value)),
    );
    assert.deepEqual(found, [], f);
  }
});

test("tema: nenhuma cor literal nos componentes", () => {
  const sources = files("components", (f) => f.endsWith(".tsx"))
    .concat(files("app", (f) => /\.tsx?$/.test(f)))
    .concat(files("lib", (f) => /\.tsx?$/.test(f) && !f.endsWith("palette.ts")));
  const found = sources.flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .map((line, i) => ({ at: `${f}:${i + 1}`, line: line.trim() }))
      .filter(({ line }) => /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*\d/.test(line)),
  );
  assert.deepEqual(found, []);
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
  const [dark, rest] = theme.split(':root[data-theme="light"]');
  const [light, media] = rest.split("@media (prefers-color-scheme: light)");
  assert.ok(media?.includes(":root:not([data-theme])"), "bloco do prefers-color-scheme");
  for (const [t, block] of [["dark", dark], ["light", light], ["light", media]] as const)
    for (const r of roles) {
      const [R, G, B] = rgb(palette[t][r]);
      assert.ok(block.includes(`--${r}: ${R} ${G} ${B};`), `${t}: --${r} desatualizado`);
    }
});
