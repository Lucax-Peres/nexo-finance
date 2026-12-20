import test from "node:test";
import assert from "node:assert/strict";
import {
  dailySpending,
  endLabelSide,
  heatmapDays,
  investAxis,
  spendingByGroup,
  waterfallSteps,
  yearSpendingMean,
} from "../lib/chart-data";
import { categories as builtIn, type Transaction } from "../lib/domain";
import { readFileSync } from "node:fs";
import { contrast, parseHex, type Rgb } from "../lib/oklch";
import { palette } from "../lib/palette";
import { heatLevels } from "../lib/heatmap-levels";

test("cascata: receita, despesas e total", () => {
  const steps = waterfallSteps(500000, [
    { id: "food", label: "Alimentação", cents: 120000 },
    { id: "home", label: "Casa", cents: 200000 },
  ]);
  assert.equal(steps.length, 4);
  assert.deepEqual(steps[0], { label: "Entrou", start: 0, end: 500000, kind: "income" });
  // Each expense starts where the one before ended and steps down by its size,
  // largest first.
  assert.deepEqual(steps[1], { label: "Casa", start: 500000, end: 300000, kind: "expense" });
  assert.deepEqual(steps[2], { label: "Alimentação", start: 300000, end: 180000, kind: "expense" });
  assert.deepEqual(steps.at(-1), { label: "Sobrou", start: 0, end: 180000, kind: "total" });
});

test("cascata: mês negativo", () => {
  const steps = waterfallSteps(100000, [
    { id: "home", label: "Casa", cents: 150000 },
  ]);
  const total = steps.at(-1)!;
  assert.equal(total.kind, "total");
  assert.equal(total.start, 0);
  assert.equal(total.end, -50000);
  assert.equal(total.label, "Faltou");
  // The expense bar crosses zero: it ends below it.
  assert.deepEqual(steps[1], { label: "Casa", start: 100000, end: -50000, kind: "expense" });
});

test("cascata: agrupa em Outros", () => {
  const cats = Array.from({ length: 8 }, (_, i) => ({
    id: `c${i}`,
    label: `Categoria ${i}`,
    cents: (8 - i) * 1000,
  }));
  const steps = waterfallSteps(100000, cats, 6);
  const bars = steps.filter((s) => s.kind === "expense");
  assert.equal(bars.length, 6);
  assert.equal(bars.at(-1)!.label, "Outros");
  // Five kept as they are (8, 7, 6, 5, 4 mil), the last three summed: 3 + 2 + 1.
  assert.equal(bars.at(-1)!.start - bars.at(-1)!.end, 6000);
  assert.equal(steps.at(-1)!.end, 100000 - 36000);
  // The default is 6 bars too.
  assert.equal(waterfallSteps(100000, cats).filter((s) => s.kind === "expense").length, 6);
});

test("cascata: categoria Outros se junta ao grupo Outros", () => {
  const cats = [
    ...Array.from({ length: 7 }, (_, i) => ({ id: `c${i}`, label: `C${i}`, cents: 10000 - i })),
    { id: "other", label: "Outros", cents: 50 },
  ];
  const bars = waterfallSteps(200000, cats, 6).filter((s) => s.kind === "expense");
  assert.equal(bars.filter((b) => b.label === "Outros").length, 1);
});

test("cascata: mês vazio", () => {
  assert.deepEqual(waterfallSteps(0, []), []);
  // Zero-valued categories do not draw bars either.
  assert.deepEqual(waterfallSteps(0, [{ id: "food", label: "Alimentação", cents: 0 }]), []);
});

test("cascata: só receita, sem despesa", () => {
  const steps = waterfallSteps(300000, []);
  assert.deepEqual(steps, [
    { label: "Entrou", start: 0, end: 300000, kind: "income" },
    { label: "Sobrou", start: 0, end: 300000, kind: "total" },
  ]);
});

test("calor: um dia por dia do mês", () => {
  const days = heatmapDays("2026-02", []);
  assert.equal(days.length, 28);
  assert.equal(days[0].date, "2026-02-01");
  assert.equal(days[27].date, "2026-02-28");
  assert.ok(days.every((d) => d.level === 0 && d.cents === 0));
  assert.equal(heatmapDays("2028-02", []).length, 29);
  assert.equal(heatmapDays("2026-12", []).length, 31);
});

test("calor: níveis por quantis", () => {
  const days = heatmapDays("2026-03", [
    { date: "2026-03-02", cents: 1000 },
    { date: "2026-03-05", cents: 5000 },
    { date: "2026-03-09", cents: 20000 },
    { date: "2026-03-09", cents: 10000 }, // same day: summed (30000)
    { date: "2026-03-20", cents: 90000 },
    { date: "2026-04-01", cents: 99999 }, // another month: ignored
  ]);
  assert.equal(days.length, 31);
  const at = (d: string) => days.find((x) => x.date === d)!;
  assert.equal(at("2026-03-02").level, 1);
  assert.equal(at("2026-03-05").level, 2);
  assert.equal(at("2026-03-09").level, 3);
  assert.equal(at("2026-03-09").cents, 30000);
  assert.equal(at("2026-03-20").level, 4);
  assert.equal(at("2026-03-01").level, 0);
  assert.ok(days.every((d) => Number.isFinite(d.cents) && !Number.isNaN(d.level)));
});

test("calor: um só dia com gasto, ou todos iguais, sem NaN", () => {
  const one = heatmapDays("2026-03", [{ date: "2026-03-10", cents: 500 }]);
  assert.equal(one.find((d) => d.date === "2026-03-10")!.level, 4);
  const same = heatmapDays("2026-03", [
    { date: "2026-03-01", cents: 500 },
    { date: "2026-03-02", cents: 500 },
    { date: "2026-03-03", cents: 500 },
  ]);
  assert.ok(same.slice(0, 3).every((d) => d.level === 4));
  assert.ok(same.every((d) => !Number.isNaN(d.level)));
  // Amounts arrive as positive spending; a negative (a refund) never lowers below 0.
  const refund = heatmapDays("2026-03", [{ date: "2026-03-04", cents: -300 }]);
  assert.ok(refund.every((d) => d.level === 0));
});

// The rows behind the two charts: spending by category group and by day.

const tx = (over: Partial<Transaction>): Transaction =>
  ({
    id: Math.random().toString(36).slice(2),
    date: "2026-03-10",
    description: "x",
    amount: -1000,
    category: "food",
    owner: "shared",
    kind: "expense",
    ...over,
  }) as Transaction;

test("cascata: gastos somados por grupo de categoria", () => {
  const cats = [...builtIn, { id: "market", name: "Mercado", color: "#E39A7F", parent: "food" }];
  const rows = [
    tx({ category: "food", amount: -1000 }),
    tx({ category: "market", amount: -500 }), // subcategory: added to Alimentação
    tx({ category: "home", amount: -3000 }),
    tx({ category: "income", amount: 9000, kind: "income" }), // income: not spending
    tx({ category: "home", amount: -700, kind: "transfer" }), // own money moved: not spending
    tx({ category: "gone", amount: -200 }), // unknown category: still counted, as Outros
  ];
  const groups = spendingByGroup(rows, cats);
  assert.deepEqual(
    groups.map((g) => [g.id, g.label, g.cents]),
    [
      ["home", "Moradia", 3000],
      ["food", "Alimentação", 1500],
      ["other", "Outros", 200],
    ],
  );
});

test("calor: gasto por dia vem só das saídas que contam", () => {
  const rows = [
    tx({ date: "2026-03-01", amount: -1000 }),
    tx({ date: "2026-03-01", amount: 5000, kind: "income", category: "income" }),
    tx({ date: "2026-03-02", amount: -800, kind: "card_payment" }),
  ];
  assert.deepEqual(dailySpending(rows), [{ date: "2026-03-01", cents: 1000 }]);
});

// The heatmap's tones: lib/heatmap-levels.ts, mirrored in app/styles/charts.css.

const rgb = (h: string) => parseHex(h).rgb;
/** The tone of a level as painted: the expense colour at its alpha over the card. */
const tone = (t: "dark" | "light", level: number): Rgb => {
  const p = palette[t];
  if (level === 0) return rgb(p.sunken);
  const a = heatLevels[level].alpha,
    fg = rgb(p.expense),
    bg = rgb(p.surface);
  return fg.map((c, i) => Math.round(c * a + bg[i] * (1 - a))) as Rgb;
};

test("calor: o CSS repete os tons de lib/heatmap-levels.ts", () => {
  const css = readFileSync("app/styles/charts.css", "utf8");
  assert.equal(heatLevels.length, 5);
  heatLevels.forEach((l, level) => {
    const body = css.match(new RegExp(`\\.heat-day\\[data-level="${level}"\\][^{]*\\{([^}]*)\\}`))?.[1];
    assert.ok(body, `nível ${level} sem regra`);
    const bg = body.match(/background:\s*rgb\(var\(--([a-z0-9-]+)\)(?:\s*\/\s*([\d.]+))?\)/)!;
    if (level === 0) assert.equal(bg[1], "sunken");
    else {
      assert.equal(bg[1], "expense", `nível ${level}`);
      assert.equal(Number(bg[2] ?? 1), l.alpha, `alfa do nível ${level}`);
    }
    assert.equal(body.match(/color:\s*rgb\(var\(--([a-z0-9-]+)\)\)/)?.[1], l.ink, `tinta do nível ${level}`);
  });
});

test("calor: número do dia com contraste AA em todo nível, nos dois temas", () => {
  for (const t of ["dark", "light"] as const)
    heatLevels.forEach((l, level) => {
      const c = contrast(rgb(palette[t][l.ink]), tone(t, level));
      assert.ok(c >= 4.5, `${t}, nível ${level}: ${l.ink} = ${c.toFixed(2)}:1`);
    });
});

test("calor: cada nível se distingue do anterior, nos dois temas", () => {
  // No WCAG rule covers neighbouring fills; 1.2:1 is the floor at which the
  // steps of a one-hue ramp still read apart side by side (1.05:1, the old
  // light level 1 over level 0, looked identical). The day's value is always
  // in its label and readout as well, so tone is never the only cue.
  for (const t of ["dark", "light"] as const)
    for (let level = 1; level < heatLevels.length; level++) {
      const c = contrast(tone(t, level), tone(t, level - 1));
      assert.ok(c >= 1.2, `${t}, nível ${level - 1}→${level}: ${c.toFixed(2)}:1`);
    }
});

test("retrato do ano: média das saídas só dos meses fechados com lançamentos", () => {
  const months = [
    { month: "2026-01", expenses: 0, empty: true },
    { month: "2026-02", expenses: 300000, empty: false },
    { month: "2026-03", expenses: 500000, empty: false },
    // A closed month with entries but nothing spent still counts.
    { month: "2026-04", expenses: 100000, empty: false },
    // The month still running is partial: left out.
    { month: "2026-05", expenses: 50000, empty: false },
    { month: "2026-06", expenses: 0, empty: true },
  ];
  assert.equal(yearSpendingMean(months, "2026-05"), 300000);
  // Rounded to whole cents.
  assert.equal(
    yearSpendingMean(
      [
        { month: "2026-01", expenses: 100, empty: false },
        { month: "2026-02", expenses: 101, empty: false },
      ],
      "2026-12",
    ),
    101,
  );
});

test("retrato do ano: sem média com menos de dois meses fechados", () => {
  assert.equal(yearSpendingMean([], "2026-05"), null);
  assert.equal(
    yearSpendingMean(
      [
        { month: "2026-04", expenses: 300000, empty: false },
        { month: "2026-05", expenses: 500000, empty: false },
      ],
      "2026-05",
    ),
    null,
  );
});

test("investimento: prazos de dois anos ou mais marcam só os anos", () => {
  const axis = investAxis(36);
  assert.deepEqual(axis.major, [
    { month: 0, label: "0" },
    { month: 12, label: "1a" },
    { month: 24, label: "2a" },
    { month: 36, label: "3a" },
  ]);
  // Light marks every quarter between the years.
  assert.deepEqual(axis.minor, [3, 6, 9, 15, 18, 21, 27, 30, 33]);
  // The term does not need to end on a whole year.
  assert.deepEqual(
    investAxis(30).major.map((t) => t.label),
    ["0", "1a", "2a"],
  );
});

test("investimento: prazos longos pulam anos e nunca passam de onze rótulos", () => {
  for (const months of [24, 60, 61, 120, 121, 240, 359, 600]) {
    const { major, minor } = investAxis(months);
    assert.ok(major.length <= 11, `${months}: ${major.length} rótulos`);
    assert.ok(major.every((t) => t.month % 12 === 0 && t.label === (t.month ? `${t.month / 12}a` : "0")));
    // Evenly spaced.
    const gaps = new Set(major.slice(1).map((t, i) => t.month - major[i].month));
    assert.equal(gaps.size, 1, `${months}: ${[...gaps]}`);
    assert.ok(minor.every((m) => m > 0 && m < months && !major.some((t) => t.month === m)));
  }
  assert.deepEqual(investAxis(120).major.map((t) => t.label), ["0", "1a", "2a", "3a", "4a", "5a", "6a", "7a", "8a", "9a", "10a"]);
  assert.deepEqual(investAxis(240).major.map((t) => t.label), ["0", "2a", "4a", "6a", "8a", "10a", "12a", "14a", "16a", "18a", "20a"]);
  assert.deepEqual(investAxis(240).minor.slice(0, 3), [12, 36, 60]);
  assert.deepEqual(investAxis(600).major.map((t) => t.label), ["0", "5a", "10a", "15a", "20a", "25a", "30a", "35a", "40a", "45a", "50a"]);
});

test("investimento: menos de dois anos fica em meses, em passos iguais", () => {
  assert.deepEqual(
    investAxis(6).major.map((t) => t.label),
    ["0", "1m", "2m", "3m", "4m", "5m", "6m"],
  );
  assert.deepEqual(investAxis(6).minor, []);
  assert.deepEqual(
    investAxis(18).major.map((t) => t.label),
    ["0", "3m", "6m", "9m", "12m", "15m", "18m"],
  );
  assert.deepEqual(investAxis(18).minor, [1, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17]);
  assert.deepEqual(investAxis(12).major.map((t) => t.label), ["0", "2m", "4m", "6m", "8m", "10m", "12m"]);
  assert.deepEqual(investAxis(0).major, [{ month: 0, label: "0" }]);
});

test("rótulo do fim da linha: acima do ponto quando a linha não passa por ali", () => {
  // Heights from 0 (top) to 1 (bottom); the label and its leader reach 0.25
  // from the end, the label's near edge sits 0.1 from it.
  // The line climbs to the end: room above.
  assert.equal(endLabelSide([0.7, 0.6, 0.5], 0.5, { gap: 0.1, reach: 0.25 }), "above");
  // The line comes down to the end from above the label: below.
  assert.equal(endLabelSide([0.2, 0.3, 0.5], 0.5, { gap: 0.1, reach: 0.25 }), "below");
  // A gentle slope that stays within the gap still leaves room above.
  assert.equal(endLabelSide([0.45, 0.48, 0.5], 0.5, { gap: 0.1, reach: 0.25 }), "above");
  // At the top there is no room above.
  assert.equal(endLabelSide([0.3, 0.2, 0.1], 0.1, { gap: 0.1, reach: 0.25 }), "below");
  // At the bottom with the line coming down: above anyway (no room below).
  assert.equal(endLabelSide([0.5, 0.7, 0.9], 0.9, { gap: 0.1, reach: 0.25 }), "above");
  // Neither side is clear: the side with more room (here, below).
  assert.equal(endLabelSide([0.2, 0.6, 0.4], 0.4, { gap: 0.1, reach: 0.25 }), "below");
});
