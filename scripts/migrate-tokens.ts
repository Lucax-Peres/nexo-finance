/**
 * One-off migration (kept as a record): the ~600 colour tokens of the old
 * navy palette (`rgb(var(--c-0b1220))`) become the semantic roles of
 * lib/palette.ts (`rgb(var(--surface))`).
 *
 * Each token is classified in OKLCH (lib/oklch.ts), taking into account the
 * property it is used in (see `classify` for the exact steps):
 *  - black is `shadow`; dark text (L < 0.33) of any hue is `on-accent`;
 *  - low-chroma tints (C ≥ 0.02, hue outside the navy/steel 215–282°) used as
 *    backgrounds become their family's `*-soft`;
 *  - neutrals (C < 0.06) as backgrounds go by lightness, calibrated on the
 *    old page (L 0.18) and panels (0.22): < 0.172 sunken, < 0.212 bg,
 *    < 0.25 surface, < 0.33 surface-2, < 0.39 border, < 0.45 border-strong,
 *    < 0.62 text-3, < 0.78 text-2, then text; as borders/outlines/shadows:
 *    < 0.36 border, < 0.47 border-strong, then the text steps; white with
 *    transparency is `text` with the same alpha;
 *  - chromatic colours go by hue: 140–175° income, 175–215° accent,
 *    215–320° info, 30–115° warning, 115–140° income, the rest expense;
 *    as backgrounds below L 0.45 (borders, shadows below 0.35) they become
 *    the `*-soft` role; accent above L 0.85 is `accent-strong`; accent or
 *    income outlines are `focus`.
 * Hand corrections, found by looking at the screenshots, live in `fix` and
 * `fixBySelector` below.
 *
 * Decorative gradients (glows, sheens, two-tone surfaces) become the solid
 * role of their first stop; coloured glows in box-shadow are dropped; focus
 * rings drawn with box-shadow become an outline in the focus colour.
 *
 * It must run on the globals.css of commit 31eec58 (the last one with the
 * `--c-` tokens):
 *   git show 31eec58:app/globals.css > app/globals.css
 *   npx tsx scripts/migrate-tokens.ts          (writes work/token-map.json
 *                                               and work/token-report.txt)
 *   npx tsx scripts/migrate-tokens.ts --apply  (also rewrites globals.css)
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseHex, rgbToOklch } from "../lib/oklch";
import type { Role } from "../lib/palette";

const CSS = "app/globals.css";
const apply = process.argv.includes("--apply");
const source = readFileSync(CSS, "utf8");

type Kind = "bg" | "text" | "border" | "outline" | "shadow" | "fill" | "var";
const kindOf = (prop: string): Kind => {
  if (prop.startsWith("--")) return "var";
  if (/^(color|-webkit-text-fill-color|caret-color|text-decoration-color|accent-color)$/.test(prop)) return "text";
  if (/^outline/.test(prop)) return "outline";
  if (/^(border|column-rule)/.test(prop)) return "border";
  if (/(box-shadow|text-shadow|filter)$/.test(prop)) return "shadow";
  if (/^(fill|stroke|stop-color|flood-color)$/.test(prop)) return "fill";
  return "bg";
};

/* ------------------------------------------------------------------ */
/* Classification                                                      */
/* ------------------------------------------------------------------ */

type Family = "accent" | "income" | "expense" | "warning" | "info";
const familyOf = (h: number): Family => {
  if (h >= 140 && h < 175) return "income";
  if (h >= 175 && h < 215) return "accent";
  if (h >= 215 && h < 320) return "info";
  if (h >= 30 && h < 115) return "warning";
  if (h >= 115 && h < 140) return "income";
  return "expense";
};

/**
 * The rule from the plan, before hand corrections. The lightness steps are
 * calibrated on the old palette, whose page sat at L 0.18 and panels at 0.22
 * (the plan's round numbers put the page and the panels in one role).
 * Low-chroma colours whose hue is not the navy or steel of the neutrals (215–282°) are
 * tints of a state (a teal selected chip, a rose warning row): as backgrounds
 * they become that state's `*-soft` role.
 */
function classify(hex: string, kind: Kind, alpha: boolean): Role {
  const { l, c, h } = rgbToOklch(parseHex(hex).rgb);
  if (hex === "000000" || (kind === "shadow" && l < 0.2 && c < 0.06)) return "shadow";
  const tint = c >= 0.02 && (h < 215 || h > 282);
  if (c < 0.06 && tint && l < 0.45 && (kind === "bg" || kind === "var" || kind === "fill"))
    return `${familyOf(h)}-soft` as Role;
  // Dark text only ever sits on a bright fill (button, chip, bar label).
  if (kind === "text" && l < 0.33) return "on-accent";
  if (c < 0.06) {
    if (hex === "ffffff" && alpha) return "text";
    if (kind === "border" || kind === "outline" || kind === "shadow")
      return l < 0.36 ? "border" : l < 0.47 ? "border-strong" : l < 0.62 ? "text-3" : l < 0.78 ? "text-2" : "text";
    if (l < 0.172) return "sunken";
    if (l < 0.212) return "bg";
    if (l < 0.25) return "surface";
    if (l < 0.33) return "surface-2";
    if (l < 0.45) return l < 0.39 ? "border" : "border-strong";
    if (l < 0.62) return "text-3";
    if (l < 0.78) return "text-2";
    return "text";
  }
  const family = familyOf(h);
  if (kind === "outline" && (family === "accent" || family === "income")) return "focus";
  if (kind !== "text" && l < (kind === "bg" || kind === "var" || kind === "fill" ? 0.45 : 0.35)) return `${family}-soft` as Role;
  if (l > 0.85 && family === "accent") return "accent-strong";
  return family;
}

/**
 * Hand corrections. Key: `hex` (every use) or `hex@kind`. Found by reading
 * the report and comparing the screenshots with work/screens/antes/.
 */
const fix: Record<string, Role> = {
  // Purple was the second decorative colour of the navy palette (calendar
  // bills, the "secondary" series): it has no role of its own, chart-5 is it.
  "a69aef@fill": "chart-5",
  "a69aef@var": "chart-5",
  "a69aef@bg": "chart-5",
  "a69aef@text": "chart-5",
  "a69aef@border": "chart-5",
  // Bright teal fill behind dark text (primary button, selected chip): accent.
  "3ae0d0": "accent",
  "22b9ac": "accent",
  "45e3d6": "accent",
  "5eeadf": "accent",
  "22c4b6": "accent",
  "2fd0c2": "accent",
  "25d5cb": "accent",
  // Teal-steel tints behind the highlighted cards (stat-accent, insight panel).
  "12262c@bg": "accent-soft",
  "12262e@bg": "accent-soft",
};

/** Hand corrections by selector: [selector test, hex or "*", kind or "*", role]. */
const fixBySelector: [RegExp, string, Kind | "*", Role][] = [
  // Text and icons on the accent fill keep the on-accent ink.
  [/\.btn-primary(?![-\w])(?!:disabled)/, "*", "text", "on-accent"],
  // Chart legend dots follow the chart lines: income and expense.
  [/\.cyan-dot/, "*", "*", "income"],
  [/\.purple-dot/, "*", "*", "expense"],
  // Selected tab in Planos de compra: the selected tint of the nav.
  [/\.purchases-tabs button\[aria-selected="true"\]/, "*", "bg", "accent-soft"],
  // The loading shimmer and the empty-day stripes need two tones.
  [/^\.skeleton$/, "22344b", "bg", "border"],
  [/^\.calendar-blank$/, "0c1420", "bg", "sunken"],
  // Switch knobs sit on the accent track when on.
  [/:checked \+ \.cal-switch::after/, "*", "bg", "on-accent"],
];

/* ------------------------------------------------------------------ */
/* CSS walking                                                         */
/* ------------------------------------------------------------------ */

type Decl = { start: number; end: number; prop: string; value: string; selector: string };

/** Declarations with the selector of the rule they sit in. */
function declarations(css: string): Decl[] {
  const out: Decl[] = [];
  const stack: string[] = [];
  let i = 0,
    mark = 0;
  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const e = css.indexOf("*/", i + 2);
      i = e < 0 ? css.length : e + 2;
      mark = i;
      continue;
    }
    const ch = css[i];
    if (ch === "{") {
      stack.push(css.slice(mark, i).trim());
      mark = i + 1;
    } else if (ch === "}" || ch === ";") {
      const text = css.slice(mark, i);
      const m = /^(\s*)([-a-zA-Z]+)(\s*:\s*)([\s\S]+?)\s*$/.exec(text);
      if (m && stack.length && !stack[stack.length - 1].startsWith("@media")) {
        const start = mark + m[1].length + m[2].length + m[3].length;
        out.push({ start, end: start + m[4].length, prop: m[2], value: m[4], selector: stack[stack.length - 1] });
      }
      if (ch === "}") stack.pop();
      mark = i + 1;
    } else if (ch === "(") {
      // Skip over parentheses so ";" inside url() or data never splits.
      let depth = 1,
        j = i + 1;
      while (j < css.length && depth) {
        if (css[j] === "(") depth++;
        else if (css[j] === ")") depth--;
        j++;
      }
      i = j;
      continue;
    }
    i++;
  }
  return out;
}

/** Splits at top-level commas. */
function layers(value: string): string[] {
  const out: string[] = [];
  let depth = 0,
    from = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    else if (value[i] === ")") depth--;
    else if (value[i] === "," && depth === 0) {
      out.push(value.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(value.slice(from).trim());
  return out;
}

const COLOR = /rgb\(var\(--c-([0-9a-f]{6})\)(?:\s*\/\s*(calc\((?:[^()]|\([^()]*\))*\)|[\d.]+%?))?\)/g;
const isFocus = (selector: string) => /:focus/.test(selector);
const chromatic = (r: Role) => !/^(bg|surface|surface-2|sunken|border|border-strong|text|text-2|text-3|shadow|on-accent)$/.test(r);

function roleFor(hex: string, kind: Kind, alpha: boolean, selector: string): Role {
  for (const [re, h, k, role] of fixBySelector)
    if (re.test(selector) && (h === "*" || h === hex) && (k === "*" || k === kind)) return role;
  return fix[`${hex}@${kind}`] ?? fix[hex] ?? classify(hex, kind, alpha);
}

/* ------------------------------------------------------------------ */
/* 1. Aliases of the old palette are inlined, then removed.            */
/* ------------------------------------------------------------------ */

let css = source;
// Transações' stat cards had a local --accent, which would hide the role.
css = css.replace(/--accent:/g, "--stat-tone:").replace(/var\(--accent\)/g, "var(--stat-tone)");
const alias: Record<string, string> = {
  bg: "rgb(var(--c-0b1220))",
  panel: "rgb(var(--c-111b2b))",
  border: "rgb(var(--c-223044))",
  text: "rgb(var(--c-eaf0fa))",
  muted: "rgb(var(--c-8191a9))",
  cyan: "rgb(var(--c-31d7cb))",
  purple: "rgb(var(--c-a69aef))",
  "timeline-line": "rgb(var(--c-31d7cb))",
  "surface-sheen": "inset 0 1px 0 rgb(var(--c-ffffff) / 0.035)",
};
// Definitions of the aliases (and of --hairline*, --focus-ring) go away.
css = css.replace(
  /\n\s*--(bg|panel|border|text|muted|cyan|purple|hairline|hairline-strong|focus-ring|surface-sheen|timeline-line):[^;]*;/g,
  "",
);
css = css.replace(/var\(--hairline,\s*rgb\(var\(--c-[0-9a-f]{6}\)\)\)/g, "var(--hairline)");
for (const [name, value] of Object.entries(alias))
  css = css.replace(new RegExp(`var\\(--${name}\\)`, "g"), value);
// --negative was never defined: its fallback is what showed.
css = css.replace(/var\(--negative,\s*(rgb\(var\(--c-[0-9a-f]{6}\)\))\)/g, "$1");
// The hero's coloured glow (a radial gradient) goes with the gradient.
css = css.replace(/\n\s*--hero-glow:[^;]*;/g, "");
// A halo around coloured icons.
css = css.replace(/filter: drop-shadow\(0 0 6px color-mix\(in srgb, currentColor 35%, transparent\)\);/g, "filter: none;");
// Hairlines were white at 7% / 12%: the palette has borders made for that.
css = css.replace(/var\(--hairline\)/g, "rgb(var(--border))").replace(/var\(--hairline-strong\)/g, "rgb(var(--border-strong))");
// The focus ring becomes an outline (box-shadow rings stay for :focus only).
css = css.replace(/box-shadow:\s*var\(--focus-ring\)/g, "outline: 2px solid rgb(var(--focus));\n  outline-offset: 2px");
// Tailwind's colour names follow the roles.
css = css.replace("--color-background: rgb(var(--c-0b1220))", "--color-background: rgb(var(--bg))");
css = css.replace("--color-foreground: rgb(var(--c-eaf0fa))", "--color-foreground: rgb(var(--text))");

/* ------------------------------------------------------------------ */
/* 2. Gradients, glows and colours, declaration by declaration.        */
/* ------------------------------------------------------------------ */

const uses = new Map<string, { role: Role; count: number; props: Set<string> }>();
const removed: string[] = [];

function mapColors(value: string, kind: Kind, selector: string) {
  return value.replace(COLOR, (_m, hex: string, alpha?: string) => {
    const role = roleFor(hex, kind, alpha !== undefined, selector);
    const key = `${hex}@${kind}`;
    const u = uses.get(key) ?? { role, count: 0, props: new Set<string>() };
    u.count++;
    uses.set(key, u);
    if (!alpha) return `rgb(var(--${role}))`;
    if (role === "shadow" && !alpha.includes("shadow-k")) return `rgb(var(--shadow) / calc(${alpha} * var(--shadow-k)))`;
    return `rgb(var(--${role}) / ${alpha})`;
  });
}

/** The first visible colour stop of a gradient (a fade from nothing starts later). */
const firstStop = (gradient: string) => {
  const inner = gradient.slice(gradient.indexOf("(") + 1, -1);
  const parts = layers(inner);
  const stop = parts.find((p) => /rgb\(|color-mix\(|var\(/.test(p) && !/\/\s*0\)/.test(p));
  return stop?.replace(/\s+-?[\d.]+(%|px)?(\s+-?[\d.]+(%|px)?)?$/, "").trim();
};
/** Gradients that carry information or draw a shape: kept, with roles. */
const functional = (layer: string, selector: string) =>
  /^repeating-linear-gradient\(/.test(layer) ||
  /var\(--heat\)/.test(layer) || // calendar heat map
  /input:checked \+ span::before/.test(selector); // radio dot

/** Background with gradients: glows go, two-tone surfaces become solid. */
function flattenBackground(value: string, selector: string): string {
  if (!/gradient\(/.test(value)) return value;
  const kept: string[] = [];
  let solid: string | undefined;
  for (const layer of layers(value)) {
    if (functional(layer, selector)) {
      kept.push(layer);
      continue;
    }
    if (/^radial-gradient\(/.test(layer)) {
      removed.push(`${selector} :: ${layer}`);
      continue;
    }
    if (/^(linear|conic)-gradient\(/.test(layer)) {
      const inner = layer.slice(layer.indexOf("(") + 1, -1);
      const stops = layers(inner).filter((p) => /rgb\(|color-mix\(|transparent/.test(p));
      const colors = stops.map((s) => s.replace(/\s+-?[\d.]+(%|px)?(\s+-?[\d.]+(%|px)?)?$/, "").trim());
      // An animated shimmer (a → b → a) is motion, not ornament.
      if (
        /^linear-gradient\(/.test(layer) &&
        animated.has(selector) &&
        colors.length >= 3 &&
        colors[0] === colors[colors.length - 1] &&
        !/transparent/.test(layer)
      ) {
        kept.push(layer);
        continue;
      }
      if (/transparent/.test(layer)) {
        removed.push(`${selector} :: ${layer}`);
        continue;
      }
      removed.push(`${selector} :: ${layer}`);
      solid = firstStop(layer);
      continue;
    }
    // A plain colour (or url, none): the last layer.
    if (/rgb\(|color-mix\(|var\(/.test(layer)) solid = layer;
    else kept.push(layer);
  }
  const out = [...kept];
  if (solid) out.push(solid);
  return out.length ? out.join(", ") : "none";
}

/** The lengths of a shadow layer: x, y, blur, spread. */
const lengths = (layer: string) =>
  layer.replace(/rgb\([^()]*(\([^()]*\)[^()]*)*\)|calc\([^()]*\)/g, "").replace("inset", "").trim().split(/\s+/).map(parseFloat);
/** A ring (focus, outline) has no offset and no blur. */
const isRing = (layer: string) => {
  const [x, y, blur = 0, spread = 0] = lengths(layer);
  return x === 0 && y === 0 && blur === 0 && spread > 0;
};
/** A glow is a blurred shadow; a hard edge (inset stripe, ring) is drawing. */
const isGlow = (layer: string) => (lengths(layer)[2] ?? 0) > 0;

function cleanShadow(value: string, prop: string, selector: string): string | null {
  if (!/rgb\(var\(--/.test(value)) return value;
  const out: string[] = [];
  for (const layer of layers(value)) {
    const m = /rgb\(var\(--([a-z0-9-]+)\)/.exec(layer);
    const role = m?.[1] as Role | undefined;
    if (role && chromatic(role) && (prop !== "box-shadow" || isGlow(layer))) {
      removed.push(`${selector} :: ${prop}: ${layer}`);
      continue;
    }
    out.push(layer);
  }
  if (out.length === 0) return "none";
  return out.join(", ");
}

/** Rules with an animation: a gradient there may be the moving part. */
const animated = new Set(declarations(css).filter((d) => /^animation(-name)?$/.test(d.prop)).map((d) => d.selector));

const edits: { start: number; end: number; text: string }[] = [];
for (const d of declarations(css)) {
  const kind = kindOf(d.prop);
  let value = d.value;
  if (/^background(-image)?$/.test(d.prop)) value = flattenBackground(value, d.selector);
  value = mapColors(value, kind, d.selector);
  if (/^(box-shadow|text-shadow|filter)$/.test(d.prop)) {
    // Focus drawn as a coloured ring becomes the focus outline.
    if (d.prop === "box-shadow" && isFocus(d.selector) && layers(value).every((l) => isRing(l) && /rgb\(var\(--(accent|income|focus)/.test(l))) {
      edits.push({ start: d.start - "box-shadow: ".length, end: d.end, text: "outline: 2px solid rgb(var(--focus));\n  outline-offset: 2px" });
      continue;
    }
    value = cleanShadow(value, d.prop, d.selector) ?? value;
  }
  if (value !== d.value) edits.push({ start: d.start, end: d.end, text: value });
}
// Sanity check: the outline edit replaces "box-shadow: " exactly.
for (const e of edits)
  if (e.text.startsWith("outline: 2px solid rgb(var(--focus));") && !css.slice(e.start, e.start + 12).startsWith("box-shadow"))
    throw new Error(`focus edit misplaced at ${e.start}: ${css.slice(e.start, e.start + 40)}`);
edits.sort((a, b) => b.start - a.start);
for (const e of edits) css = css.slice(0, e.start) + e.text + css.slice(e.end);

/** Removes a whole block, `header { … }`, nested braces included. */
function removeBlock(text: string, header: string) {
  const at = text.indexOf(`\n${header} {`);
  if (at < 0) throw new Error(`block not found: ${header}`);
  let depth = 0,
    i = text.indexOf("{", at);
  for (; i < text.length; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) break;
  }
  return text.slice(0, at) + text.slice(i + 1);
}
// The sheen sweeping over the sign-in button lost its gradient: rule and
// animation go.
css = removeBlock(css, ".auth-submit::before");
css = removeBlock(css, "@keyframes auth-shine");

const left = css.match(/--c-[0-9a-f]{6}/g);
if (left) throw new Error(`tokens not migrated: ${[...new Set(left)].join(", ")}`);

/* ------------------------------------------------------------------ */
/* 3. Map and report.                                                  */
/* ------------------------------------------------------------------ */

mkdirSync("work", { recursive: true });
const map: Record<string, Role> = {};
for (const [key, u] of [...uses.entries()].sort()) map[key] = u.role;
writeFileSync("work/token-map.json", JSON.stringify(map, null, 2) + "\n");

const byRole = new Map<Role, { tokens: Set<string>; uses: number; keys: string[] }>();
for (const [key, u] of uses) {
  const r = byRole.get(u.role) ?? { tokens: new Set<string>(), uses: 0, keys: [] };
  r.tokens.add(key.split("@")[0]);
  r.uses += u.count;
  r.keys.push(`${key}×${u.count}`);
  byRole.set(u.role, r);
}
const lines = [...byRole.entries()]
  .sort((a, b) => b[1].uses - a[1].uses)
  .map(([role, r]) => `${role.padEnd(14)} ${String(r.tokens.size).padStart(4)} tokens ${String(r.uses).padStart(5)} uses  ${r.keys.sort().join(" ")}`);
const distinct = new Set([...uses.keys()].map((k) => k.split("@")[0]));
const report = [
  `${distinct.size} old tokens, ${[...uses.values()].reduce((n, u) => n + u.count, 0)} uses, ${byRole.size} roles`,
  "",
  ...lines,
  "",
  `Removed (decorative gradients and glows): ${removed.length}`,
  ...removed.map((r) => `  ${r.replace(/\s+/g, " ")}`),
].join("\n");
writeFileSync("work/token-report.txt", report + "\n");
console.log(report.split("\n").slice(0, byRole.size + 3).join("\n"));
if (apply) {
  writeFileSync(CSS, css);
  console.log(`\n${CSS} rewritten`);
}
