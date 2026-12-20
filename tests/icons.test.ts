import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sources(f);
    return /\.(ts|tsx)$/.test(f) ? [f] : [];
  });

test("ícones: nenhum import de lucide-react", () => {
  const offenders = ["components", "app", "lib"]
    .flatMap(sources)
    .filter((f) => readFileSync(f, "utf8").includes("lucide-react"));
  assert.deepEqual(offenders, []);
});

test("ícones: categorias têm ícone próprio", () => {
  const src = readFileSync("components/category-icons.ts", "utf8");
  assert.match(src, /from "@\/components\/icons\/category"/);
  const own = readFileSync("components/icons/category.tsx", "utf8");
  for (const id of ["home", "food", "transport", "shopping", "health", "leisure", "sporadic", "income"]) {
    assert.match(src, new RegExp(`\\b${id}\\b[:,]`), `categoryIcons.${id}`);
    assert.match(own, new RegExp(`export const \\w+ = .*`), "exports");
  }
  assert.equal((own.match(/export const /g) ?? []).length, 8);
  assert.match(own, /"1\.5"/);
  assert.match(own, /currentColor/);
});

test("ícones: lucide-react saiu do package.json", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  assert.equal(pkg.dependencies["lucide-react"], undefined);
  assert.ok(pkg.dependencies["@phosphor-icons/react"]);
});

test("ícones: decorativos por padrão, nomeados quando têm aria-label", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Bell, CalendarClock, PackageCheck } = await import("../components/icons");
  const plain = renderToStaticMarkup(createElement(Bell));
  assert.match(plain, /aria-hidden="true"/);
  const named = renderToStaticMarkup(createElement(Bell, { "aria-label": "Avisos" }));
  assert.doesNotMatch(named, /aria-hidden/);
  assert.match(named, /aria-label="Avisos"/);
  const shown = renderToStaticMarkup(createElement(Bell, { "aria-hidden": false }));
  assert.match(shown, /aria-hidden="false"/);
  // The calendar cue stays on "scheduled", the check stays on "bought".
  const src = readFileSync("components/icons.tsx", "utf8");
  assert.match(src, /CalendarClock = icon\(PCalendar\w+,/);
  assert.match(src, /PackageCheck = icon\(P\w*Check,/);
  assert.ok(CalendarClock && PackageCheck);
});
