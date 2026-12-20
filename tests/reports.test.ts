import test from "node:test";
import assert from "node:assert/strict";
import {
  categories,
  emptyState,
  parseTags,
  transactionSchema,
  type Category,
  type State,
  type Transaction,
} from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import {
  categoryLabel,
  groupOf,
  inCategory,
  orderedCategories,
  parentProblem,
} from "../lib/categories";
import { categoryRole, categorySwatches, newCategoryColor } from "../lib/chart-colors";
import { palette, type Role } from "../lib/palette";
import { parseHex, rgbToOklch } from "../lib/oklch";
import {
  axisTicks,
  categoryVsAverage,
  monthTimeline,
  tagTotals,
  yearPortrait,
} from "../lib/reports";
import { monthEndForecast } from "../lib/month-end";
import { emptyFilters, filterEntries } from "../lib/transaction-filters";

const today = "2026-12-10";
let n = 0;
const tx = (
  t: Partial<Transaction> & Pick<Transaction, "date" | "amount">,
): Transaction => ({
  id: `t${++n}`,
  description: "Lançamento",
  category: "food",
  owner: "shared",
  account: "Conta principal",
  ...t,
});
const base = (): State => {
  const s = emptyState();
  s.planning = emptyPlanning();
  return s;
};
const withDelivery = (): Category[] => [
  ...emptyState().categories,
  { id: "delivery", name: "Delivery", color: "#ff8800", parent: "food" },
];

test("etiquetas: vírgula ou # separam; minúsculas, sem acento perdido, sem repetir", () => {
  assert.deepEqual(parseTags("#Viagem Floripa, reforma ,  #reforma"), [
    "viagem-floripa",
    "reforma",
  ]);
  assert.deepEqual(parseTags("  "), []);
  assert.deepEqual(parseTags("Presente São João!"), ["presente-são-joão"]);
  assert.equal(parseTags("a,b,c,d,e,f,g,h,i,j").length, 8);
  // What parseTags gives always passes the schema.
  assert.ok(
    transactionSchema.safeParse(
      tx({ date: today, amount: -100, tags: parseTags("#Viagem, obra 2026") }),
    ).success,
  );
});

test("subcategorias: somam no grupo, aparecem logo depois dele e só um nível", () => {
  const cats = withDelivery();
  assert.equal(groupOf("delivery", cats), "food");
  assert.equal(groupOf("food", cats), "food");
  assert.equal(inCategory("delivery", "food", cats), true);
  assert.equal(inCategory("food", "delivery", cats), false);
  const order = orderedCategories(cats).map((c) => c.id);
  assert.equal(order[order.indexOf("food") + 1], "delivery");
  assert.equal(
    categoryLabel(cats.find((c) => c.id === "delivery")!, cats),
    "Alimentação › Delivery",
  );
  assert.equal(parentProblem("home", "food", cats), null);
  assert.match(parentProblem("home", "delivery", cats)!, /subcategoria/);
  assert.match(parentProblem("food", "home", cats)!, /já tem subcategorias/);
  assert.ok(parentProblem("food", "food", cats));
  assert.equal(parentProblem("delivery", null, cats), null);
  // A group whose parent was removed counts as a top-level one.
  assert.equal(
    groupOf("x", [{ id: "x", name: "X", color: "#000000", parent: "gone" }]),
    "x",
  );
});

test("filtro: categoria traz as subcategorias e #etiqueta busca só nas etiquetas", () => {
  const cats = withDelivery();
  const rows = [
    tx({ date: today, amount: -100, category: "delivery", description: "iFood" }),
    tx({ date: today, amount: -200, category: "food", description: "Mercado", tags: ["viagem-floripa"] }),
    tx({ date: today, amount: -300, category: "home", description: "Viagem de Uber", note: "reembolso" }),
  ];
  const ids = (f: Partial<typeof emptyFilters>) =>
    filterEntries(rows, { ...emptyFilters, ...f }, cats).map((t) => t.description);
  assert.deepEqual(ids({ category: "food" }), ["iFood", "Mercado"]);
  assert.deepEqual(ids({ category: "delivery" }), ["iFood"]);
  assert.deepEqual(ids({ query: "#viagem" }), ["Mercado"]);
  assert.deepEqual(ids({ query: "viagem" }), ["Mercado", "Viagem de Uber"]);
  assert.deepEqual(ids({ query: "reembolso" }), ["Viagem de Uber"]);
});

test("linha do mês: termina na previsão e marca o dia mais apertado", () => {
  const s = base();
  s.planning!.payments = [
    { id: "p1", name: "Aluguel", amount: 200000, date: "2026-12-15", paid: false },
  ];
  s.planning!.inflows = [
    { id: "i1", name: "Salário", amount: 500000, date: "2026-12-20", repeat: "once", received: [] },
  ];
  s.transactions = [
    tx({ date: "2026-12-02", amount: -30000 }),
    tx({ date: "2026-12-05", amount: 10000, category: "income" }),
  ];
  const line = monthTimeline(s, s.transactions, "2026-12", today);
  const forecast = monthEndForecast(s, s.transactions, "2026-12", today);
  assert.equal(line.points.length, 31);
  assert.equal(line.points[0].value, 0);
  assert.equal(line.points[1].value, -30000);
  assert.equal(line.points[4].value, -20000);
  assert.equal(line.points[9].forecast, false);
  assert.equal(line.points[10].forecast, true);
  assert.equal(line.points[30].value, forecast.projected);
  // Rent on the 15th before the salary on the 20th: the tightest day.
  assert.equal(line.low.date, "2026-12-19");
  assert.ok(line.low.value < -200000);
});

test("linha do mês: mês passado só com o que aconteceu", () => {
  const s = base();
  s.transactions = [
    tx({ date: "2026-11-03", amount: -5000 }),
    tx({ date: "2026-11-28", amount: 9000, category: "income" }),
  ];
  const line = monthTimeline(s, s.transactions, "2026-11", today);
  assert.equal(line.points.length, 30);
  assert.ok(line.points.every((p) => !p.forecast));
  assert.equal(line.points[29].value, 4000);
  assert.equal(line.low.date, "2026-11-03");
});

test("comparado com o normal: média dos meses anteriores com lançamentos, subcategoria no grupo", () => {
  const cats = withDelivery();
  const rows = [
    tx({ date: "2026-09-10", amount: -10000 }),
    tx({ date: "2026-10-10", amount: -20000 }),
    tx({ date: "2026-11-10", amount: -30000, category: "delivery" }),
    tx({ date: "2026-12-05", amount: -40000 }),
    // Not happened yet: does not count this month.
    tx({ date: "2026-12-20", amount: -99999 }),
    tx({ date: "2026-12-06", amount: -5000, category: "home" }),
  ];
  const result = categoryVsAverage(rows, cats, "2026-12", today);
  const food = result.find((c) => c.id === "food")!;
  assert.equal(food.current, 40000);
  assert.equal(food.average, 20000);
  assert.equal(food.change, 100);
  assert.equal(food.months, 3);
  assert.equal(food.upTo, 10);
  // While the month runs, the months before count only up to the same day.
  const sameDay = categoryVsAverage(
    [tx({ date: "2026-11-25", amount: -50000, category: "home" }), tx({ date: "2026-12-02", amount: -100, category: "home" })],
    cats,
    "2026-12",
    today,
  );
  assert.equal(sameDay[0].average, 0);
  assert.equal(result.some((c) => c.id === "delivery"), false);
  const home = result.find((c) => c.id === "home")!;
  assert.equal(home.average, 0);
  assert.equal(home.change, null);
  // Months before anything was recorded do not lower the average.
  const fresh = categoryVsAverage(
    [tx({ date: "2026-11-10", amount: -30000 }), tx({ date: "2026-12-05", amount: -30000 })],
    cats,
    "2026-12",
    today,
  );
  assert.equal(fresh[0].average, 30000);
  assert.equal(fresh[0].months, 1);
});

test("retrato do ano: melhor e pior mês, só meses com lançamentos", () => {
  const rows = [
    tx({ date: "2026-03-01", amount: 500000, category: "income" }),
    tx({ date: "2026-03-05", amount: -100000 }),
    tx({ date: "2026-04-01", amount: 500000, category: "income" }),
    tx({ date: "2026-04-05", amount: -600000 }),
    tx({ date: "2026-04-06", amount: -50000, kind: "transfer" }),
  ];
  const y = yearPortrait(rows, 2026, today);
  assert.equal(y.months.length, 12);
  assert.equal(y.best?.month, "2026-03");
  assert.equal(y.worst?.month, "2026-04");
  assert.equal(y.income, 1000000);
  assert.equal(y.expenses, 700000);
  assert.equal(y.averageLeft, 150000);
  assert.equal(y.months[0].empty, true);
  assert.equal(yearPortrait([rows[0]], 2026, today).worst, null);
  // The running month is shown but never ranked.
  const running = yearPortrait([...rows, tx({ date: "2026-12-01", amount: -900000 })], 2026, today);
  assert.equal(running.worst?.month, "2026-04");
  assert.equal(running.months[11].expenses, 900000);
});

test("etiquetas: total de todos os meses, do mais caro para o mais barato", () => {
  const rows = [
    tx({ date: "2026-10-01", amount: -100000, tags: ["viagem"] }),
    tx({ date: "2026-11-01", amount: -50000, tags: ["viagem", "praia"] }),
    tx({ date: "2026-11-02", amount: 20000, tags: ["viagem"], category: "income" }),
    tx({ date: "2026-12-30", amount: -70000, tags: ["viagem"] }),
    tx({ date: "2026-11-03", amount: -9000 }),
  ];
  const tags = tagTotals(rows, today);
  assert.deepEqual(tags.map((t) => t.tag), ["viagem", "praia"]);
  assert.equal(tags[0].spent, 150000);
  assert.equal(tags[0].received, 20000);
  assert.equal(tags[0].rows.length, 4);
  assert.equal(tags[0].first, "2026-10-01");
  assert.equal(tags[0].last, "2026-12-30");
});

test("eixo: poucos valores redondos que cobrem o zero e os extremos", () => {
  assert.deepEqual(axisTicks(0, 650000), [0, 250000, 500000, 750000]);
  assert.deepEqual(axisTicks(-300000, 500000), [-500000, 0, 500000]);
  const t = axisTicks(-12000, 3000);
  assert.ok(t[0] <= -12000 && t[t.length - 1] >= 3000 && t.includes(0));
  assert.ok(t.length >= 3 && t.length <= 6);
  // Never finer than R$ 1.
  assert.deepEqual(axisTicks(0, 0), [0, 100]);
});

test("gráficos: categoria de gasto nunca usa a cor de entrada", () => {
  const income = ["chart-1", "accent", "income"];
  // Built-in spending categories: one series each, none of them the income green.
  const spending = categories.filter((c) => c.id !== "income");
  const roles = spending.map((c) => categoryRole(c));
  assert.equal(new Set(roles).size, roles.length);
  for (const r of roles) assert.ok(!income.includes(r), r);
  assert.equal(categoryRole({ id: "income" }), "chart-1");
  // Created categories keep their hue, snapped to a spending series; a teal
  // one (the old Alimentação) does not become income.
  for (const color of ["#22d3c5", "#47d9a3", "#7c91ff", "#f8b86c", "#f47ba0"])
    assert.ok(!income.includes(categoryRole({ id: "x", color })), color);
  assert.equal(categoryRole({ id: "x", color: "#888888" }), "text-3");
  // A stored series colour (the picker's default, a built-in default) draws
  // as that series, in either theme's hex.
  for (const t of ["dark", "light"] as const)
    for (let n = 2; n <= 8; n++) {
      const r = `chart-${n}` as Role;
      assert.equal(categoryRole({ id: "x", color: palette[t][r] }), r, `${t}/${r}`);
    }
  assert.equal(categoryRole({ id: "x", color: newCategoryColor }), "chart-4");
  assert.equal(categoryRole(undefined), "text-3");
  // Colours stored with the earlier palette keep their series.
  const earlier: [string, Role][] = [
    ["#E39A7F", "chart-2"], ["#A4492F", "chart-2"], ["#D9B26A", "chart-3"], ["#9DB4C6", "chart-4"],
    ["#B79AB8", "chart-5"], ["#A9B88A", "chart-6"], ["#D4A5A0", "chart-7"], ["#9A5A56", "chart-7"],
    ["#C9B99A", "chart-8"],
  ];
  for (const [color, r] of earlier) assert.equal(categoryRole({ id: "x", color }), r, color);
  // Built-in categories are drawn by id, whatever colour was stored with them.
  assert.equal(categoryRole({ id: "food", color: "#E39A7F" }), "chart-3");
});

test("categorias: Moradia e Alimentação, as duas maiores fatias, em matizes distantes", () => {
  // Petrol and teal read as one band in the donut; one of the two goes warm.
  for (const t of ["dark", "light"] as const) {
    const hue = (id: string) => rgbToOklch(parseHex(palette[t][categoryRole({ id })]).rgb).h;
    const d = Math.abs(hue("home") - hue("food")) % 360;
    assert.ok(Math.min(d, 360 - d) >= 90, `${t}: ${Math.min(d, 360 - d).toFixed(0)}°`);
  }
});

test("categorias: o seletor de cor oferece só as sete séries de gasto", () => {
  assert.deepEqual(
    categorySwatches.map((s) => s.role),
    ["chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"],
  );
  for (const s of categorySwatches) {
    assert.equal(categoryRole({ id: "x", color: s.color }), s.role, s.name);
    assert.ok(s.name.length > 0);
  }
  assert.ok(categorySwatches.some((s) => s.color === newCategoryColor), "a cor inicial está entre as opções");
});
