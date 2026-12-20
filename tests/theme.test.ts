import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { contrast, parseHex, rgbToOklch, type Rgb } from "../lib/oklch";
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
    for (const fill of ["accent-fill", "accent-fill-strong"] as const)
      assert.ok(cr(p["on-accent-fill"], p[fill]) >= 4.5, `${t}: on-accent-fill sobre ${fill} = ${cr(p["on-accent-fill"], p[fill]).toFixed(2)}`);
  }
});

test("paleta: no escuro o botão cheio é verde fundo, não a sálvia do texto", () => {
  const d = palette.dark;
  // The fill is darker than the text-and-lines accent and carries light text.
  assert.ok(parseHex(d["accent-fill"]).rgb.every((v, i) => v < parseHex(d.accent).rgb[i]), "accent-fill mais escuro que accent");
  assert.ok(cr(d["on-accent-fill"], d["accent-fill"]) >= 4.5);
  // In light the fill is the bottle green itself.
  assert.equal(palette.light["accent-fill"], palette.light.accent);
});

/** Distance in OKLab, where 0.02 is about the smallest step the eye tells apart. */
const oklabGap = (a: string, b: string) => {
  const [x, y] = [a, b].map((h) => {
    const { l, c, h: hue } = rgbToOklch(rgb(h));
    const r = (hue * Math.PI) / 180;
    return [l, c * Math.cos(r), c * Math.sin(r)];
  });
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

test("paleta: cada série se distingue das outras e de entrada, aviso, despesa e Outros", () => {
  // 0.07 in OKLab: well past a just-noticeable step, so two slices of the donut
  // or two bars never read as the same colour. chart-1 is the income green
  // itself; terracotta (expense) is never a category.
  const floor = 0.07;
  for (const t of themes) {
    const p = palette[t];
    const series = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `chart-${n}` as Role);
    const others: Role[] = ["income", "info", "expense", "text-3"];
    for (const [i, a] of series.entries()) {
      for (const b of series.slice(i + 1))
        assert.ok(oklabGap(p[a], p[b]) >= floor, `${t}: ${a}~${b} = ${oklabGap(p[a], p[b]).toFixed(3)}`);
      for (const b of others) {
        if (a === "chart-1" && b === "income") continue;
        assert.ok(oklabGap(p[a], p[b]) >= floor, `${t}: ${a}~${b} = ${oklabGap(p[a], p[b]).toFixed(3)}`);
      }
    }
  }
});

test("paleta: nenhuma série roxa ou rosa (lilás, malva, ameixa)", () => {
  for (const t of themes)
    for (let n = 1; n <= 8; n++) {
      const { c, h } = rgbToOklch(rgb(palette[t][`chart-${n}` as Role]));
      assert.ok(c < 0.03 || (h >= 10 && h < 285), `${t}: chart-${n} matiz ${h.toFixed(0)}`);
    }
});

test("paleta: séries escuras = séries claras com mais luz, mesmo croma e matiz", () => {
  for (let n = 2; n <= 8; n++) {
    const r = `chart-${n}` as Role;
    const light = rgbToOklch(rgb(palette.light[r])), dark = rgbToOklch(rgb(palette.dark[r]));
    assert.ok(dark.l > light.l, `chart-${n}: mais claro no escuro`);
    assert.ok(Math.abs(dark.c - light.c) <= 0.006, `chart-${n}: croma ${light.c.toFixed(3)} → ${dark.c.toFixed(3)}`);
    const dh = Math.abs(((dark.h - light.h + 540) % 360) - 180);
    assert.ok(dh <= 3, `chart-${n}: matiz ${light.h.toFixed(0)} → ${dark.h.toFixed(0)}`);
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

/** `top` at `alpha` over `under`, as the browser composites it. */
const over = (top: string, alpha: number, under: string): Rgb => {
  const [a, b] = [rgb(top), rgb(under)];
  return a.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha))) as Rgb;
};

test("paleta: séries de gráfico se distinguem de todo fundo em que aparecem", () => {
  // 3:1 for a graphic, plus a little margin. The series are drawn on:
  // surface (charts, legends), surface-2 (recurring icon tile, progress
  // track, the split bar), bg (the recap's biggest category) and their own
  // 7–8% tint over surface (transaction icon). A pressed category chip
  // draws its icon in accent instead.
  const min = 3.1;
  for (const t of themes) {
    const p = palette[t];
    for (let n = 1; n <= 8; n++) {
      const c = p[`chart-${n}` as Role];
      const grounds: [string, Rgb][] = [
        ["surface", rgb(p.surface)],
        ["surface-2", rgb(p["surface-2"])],
        ["bg", rgb(p.bg)],
        ["tinta própria 8%", over(c, 0.085, p.surface)],
      ];
      for (const [name, g] of grounds) {
        const k = contrast(rgb(c), g);
        assert.ok(k >= min, `${t}: chart-${n} sobre ${name} = ${k.toFixed(2)}`);
      }
    }
  }
});

test("paleta: texto sobre as séries que viram fundo", () => {
  // chart-5 fills the "Desejos" part of the split bar and the second
  // partner's initial (cream text), and tints the tags (info text).
  for (const t of themes) {
    const p = palette[t];
    const fill = cr(p["on-accent-fill"], p["chart-5"]);
    assert.ok(fill >= 4.5, `${t}: on-accent-fill sobre chart-5 = ${fill.toFixed(2)}`);
    const tag = contrast(rgb(p.info), over(p["chart-5"], 0.14, p.surface));
    assert.ok(tag >= 4.5, `${t}: info sobre a etiqueta = ${tag.toFixed(2)}`);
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

/** Each innermost rule as its selector (or keyframe step) and its body. */
const rules = (css: string) =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]*)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2],
  }));
/** Splits a box-shadow value into its layers (commas outside parentheses). */
const layers = (value: string) => {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of value) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
  }
  return [...out, cur.trim()].filter(Boolean);
};

test("superfícies: nenhum raio acima de 14px em cartões", () => {
  for (const { f, css } of sheets) {
    const big = declarations(css)
      .filter((d) => /^border(-[a-z]+)*-radius$/.test(d.prop))
      .filter((d) =>
        [...d.value.matchAll(/(\d+(?:\.\d+)?)(px|%|rem|em)/g)].some(
          ([tok, n, unit]) => tok !== "999px" && tok !== "50%" && (unit !== "px" || Number(n) > 14),
        ),
      )
      .map((d) => `${d.prop}: ${d.value}`);
    assert.deepEqual([...new Set(big)], [], f);
  }
});

test("superfícies: sem halo", () => {
  // Neutral colours draw a shadow or a solid ring; any other colour is a halo
  // unless it is a drawn line (inset, no blur) or a focus indication.
  const neutral = /^rgb\(var\(--(shadow|bg|surface|surface-2|sunken|border|border-strong)\)|^var\(--shadow-[12]\)$/;
  for (const { f, css } of sheets) {
    const found: string[] = [];
    for (const { selector, body } of rules(css))
      for (const { prop, value } of declarations(body)) {
        if (prop === "box-shadow" && value !== "none")
          for (const layer of layers(value)) {
            const color = layer.match(/(rgb|color-mix)\(.*\)|var\(--[a-z0-9-]+\)|currentColor/)?.[0] ?? "";
            const lengths = layer.replace(color, "").replace("inset", "").trim().split(/\s+/);
            const blur = lengths[2] ?? "0";
            const drawn = /\binset\b/.test(layer) && /^0(px)?$/.test(blur);
            if (!neutral.test(color) && !drawn && !selector.includes(":focus"))
              found.push(`${selector} { box-shadow: ${layer} }`);
          }
        if (prop === "text-shadow" && value !== "none") found.push(`${selector} { text-shadow: ${value} }`);
        if (prop === "filter" && /drop-shadow\(|blur\(/.test(value)) found.push(`${selector} { filter: ${value} }`);
        // Translucent blur is glass; only the phone's bottom menu keeps it.
        if (/backdrop-filter$/.test(prop) && value !== "none" && !/^\.bottom-nav$/.test(selector))
          found.push(`${selector} { ${prop}: ${value} }`);
      }
    assert.deepEqual(found, [], f);
  }
});

test("superfícies: sombra neutra só pelas variáveis --shadow-1 e --shadow-2", () => {
  for (const { f, css } of sheets) {
    if (f.endsWith("base.css")) continue;
    const raw = declarations(css)
      .filter((d) => d.prop === "box-shadow" && /var\(--shadow\)/.test(d.value))
      .map((d) => d.value);
    assert.deepEqual(raw, [], f);
  }
});

test("superfícies: base.css define o contrato de tipo, raio, sombra e movimento", () => {
  const base = readFileSync("app/styles/base.css", "utf8");
  for (const v of [
    "--font-serif:", "--font-sans:",
    "--radius-sm: 6px;", "--radius: 10px;", "--radius-lg: 14px;",
    "--shadow-1:", "--shadow-2:",
    "--ease-out: cubic-bezier(0.2, 0.7, 0.2, 1);",
    "--dur-1: 120ms;", "--dur-2: 220ms;", "--dur-3: 420ms;",
  ])
    assert.ok(base.includes(v), v);
  assert.match(base, /\.num\s*\{[^}]*font-family:\s*var\(--font-serif\)[^}]*font-variant-numeric:\s*lining-nums tabular-nums/);
  const layout = readFileSync("app/layout.tsx", "utf8");
  assert.ok(layout.indexOf('"./globals.css"') < layout.indexOf('"./styles/base.css"'), "base.css depois de globals.css");
  assert.match(layout, /Newsreader/);
  assert.match(layout, /IBM_Plex_Sans/);
  assert.doesNotMatch(layout, /\bInter\b/);
});
