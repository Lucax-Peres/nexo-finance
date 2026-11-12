import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { daysInMonth, monthEndForecast } from "../lib/month-end";

const tx = (
  id: string,
  date: string,
  amount: number,
  extra: Partial<Transaction> = {},
): Transaction => ({
  id,
  date,
  description: id,
  amount,
  category: "other",
  owner: "shared",
  account: "Conta principal",
  ...extra,
});

test("dias do mês, inclusive fevereiro bissexto", () => {
  assert.equal(daysInMonth("2026-11"), 30);
  assert.equal(daysInMonth("2028-02"), 29);
});

test("previsão soma o que falta receber e tira contas abertas e o dia a dia", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    expectedIncome: 1000000,
    bills: [
      { id: "rent", name: "Aluguel", amount: 300000, day: 10, paidMonths: [] },
      { id: "net", name: "Internet", amount: 10000, day: 25, paidMonths: [] },
      {
        id: "gym",
        name: "Academia",
        amount: 9000,
        day: 5,
        paidMonths: ["2026-11"],
      },
    ],
    payments: [
      {
        id: "ipva",
        name: "IPVA",
        amount: 50000,
        date: "2026-11-28",
        paid: false,
      },
      {
        id: "old",
        name: "Antigo",
        amount: 7000,
        date: "2026-10-28",
        paid: false,
      },
    ],
  };
  // October: 31 days of 3100 a day, plus a bill payment that is not day-to-day.
  const october = Array.from({ length: 31 }, (_, i) =>
    tx(`o${i}`, `2026-10-${String(i + 1).padStart(2, "0")}`, -3100),
  );
  const rows = [
    ...october,
    tx("rent-oct", "2026-10-10", -300000, { recurringBillId: "rent" }),
    tx("salary", "2026-11-05", 600000),
    tx("market", "2026-11-08", -40000),
    // The internet bill was already paid through the statement and linked.
    tx("net-paid", "2026-11-09", -10000, { recurringBillId: "net" }),
  ];
  const f = monthEndForecast(s, rows, "2026-11", "2026-11-10");
  assert.equal(f.status, "current");
  assert.equal(f.received, 600000);
  assert.equal(f.incomePending, 400000);
  assert.equal(f.spent, 50000);
  assert.deepEqual(
    f.bills.map((b) => b.id),
    ["rent", "ipva"],
  );
  assert.equal(f.billsPending, 350000);
  assert.equal(f.basis, "history");
  assert.equal(f.daily, 3100);
  assert.equal(f.remainingDays, 20);
  assert.equal(f.variable, 62000);
  assert.equal(f.projected, 600000 + 400000 - 50000 - 350000 - 62000);
});

test("sem histórico usa o ritmo do mês; mês encerrado mostra só o resultado", () => {
  const s = emptyState();
  const rows = [tx("a", "2026-11-02", -10000), tx("b", "2026-11-03", 50000)];
  const early = monthEndForecast(s, rows, "2026-11", "2026-11-03");
  assert.equal(early.basis, "none");
  assert.equal(early.variable, 0);
  const later = monthEndForecast(s, rows, "2026-11", "2026-11-10");
  assert.equal(later.basis, "pace");
  assert.equal(later.daily, 1000);
  assert.equal(later.variable, 20000);
  const past = monthEndForecast(s, rows, "2026-11", "2026-12-15");
  assert.equal(past.status, "past");
  assert.equal(past.variable, 0);
  assert.equal(past.projected, 40000);
});

test("entradas do calendário entram em 'ainda deve entrar' sem somar com a renda prevista", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    inflows: [
      {
        id: "sal",
        name: "Salário",
        amount: 600000,
        date: "2026-11-05",
        repeat: "monthly",
        received: [],
      },
      {
        id: "freela",
        name: "Freela",
        amount: 100000,
        date: "2026-11-25",
        repeat: "once",
        received: [],
      },
    ],
  };
  // Only the calendar: both entries are still to come.
  let f = monthEndForecast(s, [], "2026-11", "2026-11-03");
  assert.equal(f.inflowsPending, 700000);
  assert.equal(f.incomePending, 700000);
  assert.deepEqual(
    f.inflows.map((i) => i.name),
    ["Salário", "Freela"],
  );
  // With a monthly estimate too, the larger of the two counts.
  s.planning.expectedIncome = 900000;
  f = monthEndForecast(s, [], "2026-11", "2026-11-03");
  assert.equal(f.incomePending, 900000);
  // A received entry leaves the list.
  s.planning.inflows![0].received = ["2026-11"];
  s.planning.expectedIncome = 0;
  f = monthEndForecast(
    s,
    [tx("sal", "2026-11-05", 600000)],
    "2026-11",
    "2026-11-10",
  );
  assert.equal(f.received, 600000);
  assert.equal(f.incomePending, 100000);
});
