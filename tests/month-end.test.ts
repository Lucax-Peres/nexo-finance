import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import {
  dailyAllowance,
  daysInMonth,
  detectSeries,
  forecastAssumptionsSchema,
  forecastTone,
  monthEndForecast,
  seriesKey,
  splitAssumptions,
} from "../lib/month-end";
import { monthTimeline } from "../lib/reports";
import { settingsOf } from "../lib/history";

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

// Three months of a household with a salary on day 5, rent paid by hand on day
// 10, a gym on day 16 and groceries several times a month.
const habits = (): Transaction[] =>
  ["2026-08", "2026-09", "2026-10"].flatMap((m, k) => [
    tx(`sal-${m}`, `${m}-0${5 + (k % 2)}`, 650000, {
      description: k === 1 ? "SALÁRIO 09/2026" : "Salário",
    }),
    tx(`rent-${m}`, `${m}-10`, -200000, { description: "Aluguel" }),
    tx(`gym-${m}`, `${m}-16`, -14990, { description: "Academia" }),
    ...[3, 12, 21, 28].map((d) =>
      tx(`mkt-${m}-${d}`, `${m}-${d}`, -(30000 + d * 100), {
        description: "Mercado",
      }),
    ),
  ]);

test("chave da série: sem acento, caixa, números e pontuação", () => {
  assert.equal(seriesKey("PIX Salário 11/2026"), "pix salario");
  assert.equal(seriesKey("Netflix (3/12)"), "netflix");
  assert.equal(seriesKey("2026"), "");
});

test("detecta renda e contas que se repetem; mercado várias vezes no mês é dia a dia", () => {
  const months = ["2026-08", "2026-09", "2026-10"];
  const income = detectSeries(habits(), months, 1);
  assert.equal(income.length, 1);
  assert.equal(income[0].id, "in:salario");
  assert.equal(income[0].amount, 650000);
  assert.equal(income[0].day, 5);
  assert.equal(income[0].seen, 3);
  const out = detectSeries(habits(), months, -1);
  assert.deepEqual(
    out.map((s) => [s.id, s.day, s.amount]),
    [
      ["out:aluguel", 10, 200000],
      ["out:academia", 16, 14990],
    ],
  );
  // Only once in three months: not a habit.
  assert.equal(
    detectSeries([tx("x", "2026-10-05", 90000, { description: "Bônus" })], months, 1)
      .length,
    0,
  );
  // Same name, very different amounts: transfers, not a salary.
  assert.equal(
    detectSeries(
      [
        tx("a", "2026-09-07", 5000, { description: "Pix recebido" }),
        tx("b", "2026-10-07", 90000, { description: "Pix recebido" }),
      ],
      months,
      1,
    ).length,
    0,
  );
  // Days far apart in each month: no usual day.
  assert.equal(
    detectSeries(
      [
        tx("a", "2026-09-02", -5000, { description: "Farmácia" }),
        tx("b", "2026-10-25", -5000, { description: "Farmácia" }),
      ],
      months,
      -1,
    ).length,
    0,
  );
});

test("salário em duas partes (adiantamento e restante) vira duas séries", () => {
  const rows = ["2026-09", "2026-10"].flatMap((m) => [
    tx(`a-${m}`, `${m}-20`, 260000, { description: "Salário" }),
    tx(`b-${m}`, `${m}-05`, 390000, { description: "Salário" }),
  ]);
  const series = detectSeries(rows, ["2026-08", "2026-09", "2026-10"], 1);
  assert.deepEqual(
    series.map((s) => [s.id, s.day, s.amount]),
    [
      ["in:salario", 5, 390000],
      ["in:salario#2", 20, 260000],
    ],
  );
  // On day 10 the first part came in: only the advance is still expected.
  const s = emptyState();
  const f = monthEndForecast(
    s,
    [...rows, tx("b-nov", "2026-11-05", 390000, { description: "Salário" })],
    "2026-11",
    "2026-11-10",
  );
  assert.deepEqual(
    f.inflows.map((i) => [i.name, i.date, i.amount]),
    [["Salário", "2026-11-20", 260000]],
  );
});

test("salário detectado entra como renda esperada mesmo com outra entrada no calendário", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    inflows: [
      {
        id: "free",
        name: "Freela",
        amount: 30000,
        date: "2026-11-07",
        repeat: "once",
        received: [],
      },
    ],
  };
  const f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  const salary = f.inflows.find((i) => i.detected);
  assert.equal(salary?.name, "Salário");
  assert.equal(salary?.date, "2026-11-05");
  assert.equal(salary?.amount, 650000);
  assert.equal(f.inflowsPending, 680000);
  assert.equal(f.incomeKnown, true);
  assert.deepEqual(
    f.assumptions.map((a) => [a.id, a.kind, a.on]),
    [
      ["in:salario", "income", true],
      ["out:aluguel", "bill", true],
      ["out:academia", "bill", true],
      ["daily", "daily", true],
    ],
  );
  // Received this month: no longer expected.
  const later = monthEndForecast(
    s,
    [...habits(), tx("sal-nov", "2026-11-05", 648000, { description: "Salario" })],
    "2026-11",
    "2026-11-06",
  );
  assert.equal(later.inflows.some((i) => i.detected), false);
  assert.equal(later.received, 648000);
  // Scheduled in the calendar under its own name: the calendar's counts, once.
  s.planning.inflows!.push({
    id: "cal-sal",
    name: "Salário Lucas",
    amount: 640000,
    date: "2026-11-05",
    repeat: "monthly",
    received: [],
  });
  const scheduled = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  assert.deepEqual(
    scheduled.inflows.map((i) => i.name),
    ["Salário Lucas", "Freela"],
  );
});

test("dois salários e só um no calendário: o outro continua esperado", () => {
  const rows = ["2026-09", "2026-10"].flatMap((m) => [
    tx(`a-${m}`, `${m}-05`, 500000, { description: "Salário Ana" }),
    tx(`b-${m}`, `${m}-06`, 400000, { description: "Salário Lucas" }),
  ]);
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    inflows: [
      {
        id: "sal",
        name: "Salário",
        amount: 500000,
        date: "2026-11-05",
        repeat: "monthly",
        received: [],
      },
    ],
  };
  const f = monthEndForecast(s, rows, "2026-11", "2026-11-01");
  assert.deepEqual(
    f.inflows.map((i) => [i.name, i.amount]),
    [
      ["Salário", 500000],
      ["Salário Lucas", 400000],
    ],
  );
});

test("sem contar duas vezes: aluguel pago à mão antes e agendado agora sai do dia a dia", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    payments: [
      { id: "rent", name: "Aluguel", amount: 200000, date: "2026-11-10", paid: false },
    ],
  };
  const f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  // Only the market is day-to-day: (30300+31200+32100+32800) a month.
  const market = 30300 + 31200 + 32100 + 32800;
  const expected = Math.round(
    (market / 31 + market / 30 + market / 31) / 3,
  );
  assert.equal(f.daily, expected);
  // The rent counts once (the calendar's), the gym is a detected bill.
  assert.deepEqual(
    f.bills.map((b) => [b.name, b.date, b.detected ?? false]),
    [
      ["Aluguel", "2026-11-10", false],
      ["Academia", "2026-11-16", true],
    ],
  );
  // A bill of the calendar with the name of past spending also leaves the pace.
  const t = emptyState();
  t.planning = {
    ...emptyPlanning(),
    bills: [{ id: "net", name: "Internet", amount: 10000, day: 20, paidMonths: [] }],
  };
  const once = [
    tx("n1", "2026-10-20", -10000, { description: "Internet fibra" }),
    tx("m1", "2026-10-03", -31000, { description: "Mercado" }),
  ];
  assert.equal(
    monthEndForecast(t, once, "2026-11", "2026-11-02").daily,
    Math.round(31000 / 31 / 1),
  );
});

test("premissas desligadas: renda, conta detectada e dia a dia saem da conta", () => {
  const s = emptyState();
  const on = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  s.forecastAssumptions = { off: ["in:salario", "daily", "out:academia"] };
  const off = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  assert.equal(off.inflows.length, 0);
  assert.equal(off.variable, 0);
  assert.equal(off.dailyOn, false);
  assert.deepEqual(
    off.assumptions.map((a) => [a.id, a.on]),
    [
      ["in:salario", false],
      ["out:aluguel", true],
      ["out:academia", false],
      ["daily", false],
    ],
  );
  assert.deepEqual(
    off.bills.map((b) => b.name),
    ["Aluguel"],
  );
  // A detected bill switched off is day-to-day again.
  assert.ok(off.daily > on.daily);
  assert.equal(off.incomeKnown, false);
  assert.ok(forecastAssumptionsSchema.safeParse(s.forecastAssumptions).success);
  // Kept apart from the settings history: the store saves them on their own.
  assert.equal("forecastAssumptions" in settingsOf(s), false);
});

test("premissas: dia a dia e séries da casa valem para os dois; série só de lançamento pessoal fica com quem desligou", () => {
  const shared = [
    tx("a", "2026-10-05", -150000, { description: "Aluguel Casa" }),
    tx("s", "2026-10-05", 300000, { description: "Salário" }),
  ];
  assert.deepEqual(
    splitAssumptions(
      ["daily", "out:aluguel casa", "in:salario#2", "in:freela secreto", "daily"],
      shared,
    ),
    {
      household: ["daily", "out:aluguel casa", "in:salario#2"],
      personal: ["in:freela secreto"],
    },
  );
});

test("cor do resultado: verde sobra, âmbar se a renda não entrou, vermelho só se falta mesmo", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    bills: [{ id: "b", name: "Aluguel", amount: 300000, day: 20, paidMonths: [] }],
  };
  // Nothing known about income: attention, not alarm.
  let f = monthEndForecast(s, [], "2026-11", "2026-11-02");
  assert.ok(f.projected < 0);
  assert.equal(forecastTone(f), "warn");
  // Salary expected but not in yet.
  f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  s.forecastAssumptions = { off: ["daily"] };
  s.planning.bills[0].amount = 900000;
  f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  assert.ok(f.projected < 0);
  assert.equal(forecastTone(f), "warn");
  // The salary came in and it is still short: red.
  f = monthEndForecast(
    s,
    [...habits(), tx("sal-nov", "2026-11-05", 650000, { description: "Salário" })],
    "2026-11",
    "2026-11-06",
  );
  assert.ok(f.projected < 0);
  assert.equal(forecastTone(f), "neg");
  s.planning.bills[0].amount = 1000;
  f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  assert.equal(forecastTone(f), "pos");
});

test("quanto dá para gastar por dia até o fim do mês, coerente com a previsão", () => {
  const s = emptyState();
  s.forecastAssumptions = { off: ["daily"] };
  s.planning = {
    ...emptyPlanning(),
    payments: [
      { id: "p1", name: "Luz", amount: 20000, date: "2026-11-03", paid: false },
      { id: "p2", name: "Aluguel", amount: 300000, date: "2026-11-15", paid: false },
    ],
    inflows: [
      { id: "sal", name: "Salário", amount: 900000, date: "2026-11-05", repeat: "monthly", received: [] },
    ],
  };
  const rows = [
    tx("in", "2026-11-01", 100000, { description: "Sobra de outubro" }),
    tx("out", "2026-11-01", -20000, { description: "Padaria" }),
  ];
  // Day 2: 1000 in + 9000 still expected − 200 out − 3200 of open bills,
  // over the 29 days left (today included).
  let f = monthEndForecast(s, rows, "2026-11", "2026-11-02");
  let a = dailyAllowance(f, "2026-11-02")!;
  assert.equal(a.available, 100000 + 900000 - 20000 - 320000);
  assert.equal(a.days, 29);
  assert.equal(a.perDay, Math.floor(660000 / 29 / 100) * 100);
  assert.equal(a.until, null);
  // The same money as the forecast (daily pace switched off): before the
  // salary the month still closes positive, so there is room every day.
  assert.equal(f.projected, a.available);
  assert.ok(a.perDay > 0);
  // When the month cannot close: zero, never negative.
  const heavy = [...rows, tx("big", "2026-11-02", -700000, { description: "Conserto" })];
  f = monthEndForecast(s, heavy, "2026-11", "2026-11-02");
  a = dailyAllowance(f, "2026-11-02")!;
  assert.equal(a.perDay, 0);
  assert.equal(a.share, 0);
  assert.ok(a.available < 0);
  // After the salary, until the end of the month, after the rent.
  rows.push(tx("sal", "2026-11-05", 900000, { description: "Salário" }));
  s.planning.inflows![0].received = ["2026-11"];
  s.planning.payments![0].paid = true;
  f = monthEndForecast(s, rows, "2026-11", "2026-11-10");
  a = dailyAllowance(f, "2026-11-10")!;
  assert.equal(a.days, 21);
  // 1000 + 9000 − 200 − 3000 (rent still open) = 6800 over 21 days.
  assert.equal(a.perDay, Math.floor(680000 / 21 / 100) * 100);
  // A month that is not today's has no daily amount.
  assert.equal(dailyAllowance(monthEndForecast(s, rows, "2026-12", "2026-11-10"), "2026-11-10"), null);
});

test("quanto dá por dia conta a entrada atrasada como ainda por vir", () => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    payments: [
      { id: "p", name: "Aluguel", amount: 500000, date: "2026-11-20", paid: false },
    ],
    inflows: [
      { id: "sal", name: "Salário", amount: 300000, date: "2026-11-05", repeat: "monthly", received: [] },
    ],
  };
  s.forecastAssumptions = { off: ["daily"] };
  const rows = [tx("in", "2026-11-01", 400000, { description: "Saldo" })];
  // Day 8, salary late but still expected: 4000 + 3000 − 5000 = 2000 for 23 days.
  const f = monthEndForecast(s, rows, "2026-11", "2026-11-08");
  const a = dailyAllowance(f, "2026-11-08")!;
  assert.equal(a.days, 23);
  assert.equal(a.limitedBy, "month");
  assert.equal(a.perDay, Math.floor(200000 / 23 / 100) * 100);
});

test("linha do mês acompanha a previsão com a renda detectada", () => {
  const s = emptyState();
  const f = monthEndForecast(s, habits(), "2026-11", "2026-11-02");
  const t = monthTimeline(s, habits(), "2026-11", "2026-11-02");
  assert.equal(t.points[t.points.length - 1].value, f.projected);
  // The salary lifts the line on day 5.
  assert.ok(t.points[4].value - t.points[3].value > 600000);
});
