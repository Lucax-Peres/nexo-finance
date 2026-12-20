import { test } from "node:test";
import assert from "node:assert/strict";
import { categories, type Transaction } from "../lib/domain";
import {
  emptyFilters,
  entryType,
  extraFilterCount,
  filterEntries,
  dayLabel,
  dayTotal,
  groupByDay,
  hasAnyFilter,
  parseReais,
  sortEntries,
} from "../lib/transaction-filters";

const tx = (id: string, extra: Partial<Transaction>): Transaction => ({
  id,
  date: "2026-11-09",
  description: id,
  amount: -1000,
  category: "other",
  owner: "me",
  account: "Conta principal",
  ...extra,
});
const rows = [
  tx("Pão de açúcar", { amount: -6000, category: "food", date: "2026-11-09" }),
  tx("Salário", { amount: 600000, category: "income", date: "2026-11-05" }),
  tx("Pix pedreiro", {
    amount: -20000,
    kind: "transfer_out",
    date: "2026-11-07",
  }),
  tx("Poupança", { amount: -50000, kind: "transfer", date: "2026-11-07" }),
  tx("Fatura Nubank", {
    amount: -120000,
    kind: "card_payment",
    account: "Nubank",
    date: "2026-11-10",
  }),
  tx("Perfumaria", {
    amount: -20000,
    category: "shopping",
    date: "2026-11-09",
  }),
];
const run = (filters: Partial<typeof emptyFilters>) =>
  filterEntries(rows, { ...emptyFilters, ...filters }, categories).map(
    (t) => t.id,
  );

test("tipo separa despesas, receitas, transferências de saída e o que fica fora do saldo", () => {
  assert.deepEqual(rows.map(entryType), [
    "expense",
    "income",
    "transfer_out",
    "internal",
    "internal",
    "expense",
  ]);
  assert.deepEqual(run({ type: "expense" }), ["Pão de açúcar", "Perfumaria"]);
  assert.deepEqual(run({ type: "internal" }), ["Poupança", "Fatura Nubank"]);
});

test("busca ignora acentos e acha por descrição, categoria, conta e valor", () => {
  assert.deepEqual(run({ query: "pao de acucar" }), ["Pão de açúcar"]);
  assert.deepEqual(run({ query: "alimentação" }), ["Pão de açúcar"]);
  assert.deepEqual(run({ query: "nubank" }), ["Fatura Nubank"]);
  assert.deepEqual(run({ query: "200" }), [
    "Pix pedreiro",
    "Fatura Nubank",
    "Perfumaria",
  ]);
});

test("faixa de valor usa o valor absoluto, e faixa de dias é inclusiva", () => {
  assert.equal(parseReais("1.250,90"), 125090);
  assert.equal(parseReais("50"), 5000);
  assert.equal(parseReais("R$ 7,5"), 750);
  assert.equal(parseReais("abc"), null);
  assert.equal(parseReais(""), null);
  assert.deepEqual(run({ min: "100", max: "500" }), [
    "Pix pedreiro",
    "Poupança",
    "Perfumaria",
  ]);
  assert.deepEqual(run({ from: "2026-11-07", to: "2026-11-09" }), [
    "Pão de açúcar",
    "Pix pedreiro",
    "Poupança",
    "Perfumaria",
  ]);
  assert.deepEqual(run({ account: "Nubank" }), ["Fatura Nubank"]);
});

test("ordenação por valor, descrição e data, com desempate estável", () => {
  const ids = (key: "amount" | "description" | "date", dir: "asc" | "desc") =>
    sortEntries(rows, { key, dir }, categories).map((t) => t.id);
  assert.deepEqual(ids("amount", "desc").slice(0, 2), [
    "Salário",
    "Fatura Nubank",
  ]);
  // Perfumaria and Pix pedreiro are both R$ 200: the newer one comes first.
  assert.deepEqual(ids("amount", "asc").slice(0, 3), [
    "Pão de açúcar",
    "Perfumaria",
    "Pix pedreiro",
  ]);
  assert.equal(ids("description", "asc")[0], "Fatura Nubank");
  assert.deepEqual(ids("date", "desc")[0], "Fatura Nubank");
  assert.deepEqual(ids("date", "asc")[0], "Salário");
});

test("agrupamento por dia soma só o que entra no saldo", () => {
  const groups = groupByDay(
    sortEntries(rows, { key: "date", dir: "desc" }, categories),
  );
  assert.deepEqual(
    groups.map((g) => [g.date, g.rows.length, g.expenses, g.income]),
    [
      ["2026-11-10", 1, 0, 0],
      ["2026-11-09", 2, 26000, 0],
      ["2026-11-07", 2, 20000, 0],
      ["2026-11-05", 1, 0, 600000],
    ],
  );
  assert.equal(extraFilterCount(emptyFilters), 0);
  assert.equal(
    extraFilterCount({
      ...emptyFilters,
      type: "expense",
      min: "10",
      from: "2026-11-01",
    }),
    3,
  );
  assert.equal(hasAnyFilter({ ...emptyFilters, query: "  " }), false);
  assert.equal(hasAnyFilter({ ...emptyFilters, category: "food" }), true);
});

test("divisor do dia: só a data, curta", () => {
  const today = "2026-10-29";
  assert.equal(dayLabel("2026-10-29", today), "Hoje");
  assert.equal(dayLabel("2026-10-28", today), "Ontem");
  assert.equal(dayLabel("2026-10-27", today), "Ter, 27 out");
  assert.equal(dayLabel("2026-10-04", today), "Dom, 4 out");
  assert.equal(dayLabel("2026-03-07", today), "Sáb, 7 mar");
  // Ontem across a month and a year boundary.
  assert.equal(dayLabel("2026-12-31", "2027-01-01"), "Ontem");
  assert.equal(dayLabel("2026-12-30", "2027-01-01"), "Qua, 30 dez");
  // A day ahead is just its date.
  assert.equal(dayLabel("2026-10-30", today), "Sex, 30 out");
});

test("total do dia: só com dois lançamentos ou mais, somando o que conta no saldo", () => {
  const groups = groupByDay(
    sortEntries(rows, { key: "date", dir: "desc" }, categories),
  );
  const byDate = new Map(groups.map((g) => [g.date, g]));
  // One entry: the row already shows the amount.
  assert.equal(dayTotal(byDate.get("2026-11-10")!), null);
  assert.equal(dayTotal(byDate.get("2026-11-05")!), null);
  // Two expenses: what went out, negative.
  assert.equal(dayTotal(byDate.get("2026-11-09")!), -26000);
  // A transfer does not count: only the R$ 200 that does.
  assert.equal(dayTotal(byDate.get("2026-11-07")!), -20000);
  // Income and expense on the same day: the net.
  assert.equal(
    dayTotal({ date: "2026-11-01", rows: [rows[0], rows[1]], expenses: 6000, income: 600000 }),
    594000,
  );
  // Two entries that do not count in the balance: nothing to add up.
  assert.equal(
    dayTotal({ date: "2026-11-01", rows: [rows[0], rows[1]], expenses: 0, income: 0 }),
    null,
  );
});
