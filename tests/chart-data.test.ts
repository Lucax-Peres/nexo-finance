import test from "node:test";
import assert from "node:assert/strict";
import { dailySpending, heatmapDays, spendingByGroup, waterfallSteps } from "../lib/chart-data";
import { categories as builtIn, type Transaction } from "../lib/domain";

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
