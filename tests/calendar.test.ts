import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning, planningSchema } from "../lib/planning";
import {
  calendarMonthHorizon,
  calendarEntries,
  dueDate,
  inflowsOfMonth,
  paymentStatus,
  setCalendarPaid,
} from "../lib/calendar";
import { financialAlerts } from "../lib/alerts";

const state = () => {
  const s = emptyState();
  s.planning = emptyPlanning();
  return s;
};
const payment = (id: string, date: string, paid = false) => ({
  id,
  name: `Pagamento ${id}`,
  amount: 10000,
  date,
  paid,
});

test("calendário oferece meses do período atual até junho do próximo ano", () => {
  assert.deepEqual(calendarMonthHorizon("2026-11"), [
    "2026-11",
    "2026-12",
    "2027-01",
    "2027-02",
    "2027-03",
    "2027-04",
    "2027-05",
    "2027-06",
  ]);
});

test("vencimento mensal se ajusta ao último dia do mês", () => {
  assert.equal(dueDate("2027-02", 31), "2027-02-28");
  assert.equal(dueDate("2028-02", 31), "2028-02-29");
  assert.equal(dueDate("2026-11", 31), "2026-11-30");
  assert.equal(dueDate("2026-11", 5), "2026-11-05");
});

test("situação do pagamento depende da data e de estar pago", () => {
  assert.equal(paymentStatus("2026-11-01", false, "2026-11-10"), "overdue");
  assert.equal(paymentStatus("2026-11-10", false, "2026-11-10"), "today");
  assert.equal(paymentStatus("2026-11-20", false, "2026-11-10"), "upcoming");
  assert.equal(paymentStatus("2026-11-01", true, "2026-11-10"), "paid");
});

test("calendário mostra só os pagamentos agendados do mês, em ordem de data", () => {
  const s = state();
  s.planning!.payments = [
    payment("b", "2026-11-20"),
    payment("a", "2026-11-03", true),
    payment("outro-mes", "2026-12-01"),
  ];
  const entries = calendarEntries(s, "2026-11", "2026-11-10");
  assert.deepEqual(
    entries.map((e) => [e.sourceId, e.date, e.status]),
    [
      ["a", "2026-11-03", "paid"],
      ["b", "2026-11-20", "upcoming"],
    ],
  );
});

test("conta recorrente aparece em todo mês e respeita o mês marcado como pago", () => {
  const s = state();
  s.planning!.bills = [
    {
      id: "aluguel",
      name: "Aluguel",
      amount: 250000,
      day: 31,
      paidMonths: ["2027-01"],
    },
  ];
  const [jan] = calendarEntries(s, "2027-01", "2027-02-10");
  assert.equal(jan.date, "2027-01-31");
  assert.equal(jan.status, "paid");
  const [feb] = calendarEntries(s, "2027-02", "2027-02-10");
  assert.equal(feb.date, "2027-02-28");
  assert.equal(feb.status, "upcoming");
});

test("fatura do ciclo anterior vence no mês seguinte e fica paga quando quitada", () => {
  const s = state();
  s.planning!.cards = [
    { id: "nu", name: "Nubank", closingDay: 25, dueDay: 5, limit: 0 },
  ];
  const purchase: Transaction = {
    id: "p",
    date: "2026-10-10",
    description: "Compra",
    amount: -30000,
    category: "shopping",
    owner: "shared",
    account: "Nubank",
    kind: "card_purchase",
    cardId: "nu",
    statementMonth: "2026-10",
  };
  s.transactions = [purchase];
  assert.equal(calendarEntries(s, "2026-10", "2026-11-03").length, 0);
  const [open] = calendarEntries(s, "2026-11", "2026-11-03");
  assert.deepEqual(
    [open.kind, open.name, open.date, open.amount, open.status],
    ["card", "Fatura Nubank", "2026-11-05", 30000, "upcoming"],
  );
  s.transactions.push({
    ...purchase,
    id: "pg",
    amount: -30000,
    kind: "card_payment",
    date: "2026-11-04",
  });
  const [paid] = calendarEntries(s, "2026-11", "2026-11-06");
  assert.equal(paid.status, "paid");
  assert.equal(paid.amount, 30000);
});

test("alerta avisa pagamento agendado próximo ou vencido e ignora pago ou distante", () => {
  const s = state();
  s.planning!.payments = [
    payment("hoje", "2026-11-10"),
    payment("semana", "2026-11-17"),
    payment("vencido", "2026-10-30"),
    payment("pago", "2026-11-11", true),
    payment("longe", "2026-11-18"),
  ];
  const alerts = financialAlerts(s, "2026-11-10");
  assert.deepEqual(
    alerts.map((a) => [a.id, a.page, a.text]),
    // Most urgent first; an unpaid one-off payment from last month is still listed.
    [
      ["payment-vencido", "calendar", "Pagamento vencido: venceu há 11 dias."],
      ["payment-hoje", "calendar", "Pagamento hoje: vence hoje."],
      ["payment-semana", "calendar", "Pagamento semana: vence em 7 dias."],
    ],
  );
});

test("planejamento salvo antes do calendário continua válido; data inválida é recusada", () => {
  const old = { incomes: [0, 0], goals: [], bills: [], cards: [] };
  assert.equal(planningSchema.safeParse(old).success, true);
  assert.equal(
    calendarEntries(
      { ...state(), planning: planningSchema.parse(old) },
      "2026-11",
      "2026-11-10",
    ).length,
    0,
  );
  assert.equal(
    planningSchema.safeParse({ ...old, payments: [payment("x", "2026-02-31")] })
      .success,
    false,
  );
  assert.equal(
    planningSchema.safeParse({
      ...old,
      payments: [{ ...payment("x", "2026-11-12"), amount: 0 }],
    }).success,
    false,
  );
});

test("pagar pelo calendário lança a despesa da casa; desmarcar remove; não duplica", async () => {
  const { setCalendarPaid } = await import("../lib/calendar");
  const s = state();
  s.rules = [{ id: "r", keyword: "farmácia", category: "health" }];
  s.planning!.payments = [
    {
      id: "p1",
      name: "Farmácia",
      amount: 4590,
      date: "2026-11-08",
      paid: false,
    },
    { id: "p2", name: "IPVA", amount: 85000, date: "2026-11-20", paid: false },
  ];
  const opts = (n: number) => ({
    record: true,
    today: "2026-11-10",
    id: `tx-${n}`,
    uuid: `u${n}`,
  });
  const paid = setCalendarPaid(
    s,
    { kind: "payment", sourceId: "p1", date: "2026-11-08" },
    true,
    opts(1),
  )!;
  assert.equal(paid.planning.payments![0].paid, true);
  assert.deepEqual(paid.add, {
    id: "tx-1",
    date: "2026-11-08",
    description: "Farmácia",
    amount: -4590,
    category: "health",
    kind: "expense",
    owner: "shared",
    account: "Conta principal",
    externalId: "calendar:payment:p1:u1",
  });
  // Paid early: the expense is dated today, not on the future due date.
  const early = setCalendarPaid(
    s,
    { kind: "payment", sourceId: "p2", date: "2026-11-20" },
    true,
    opts(2),
  )!;
  assert.equal(early.add!.date, "2026-11-10");
  assert.equal(early.add!.category, "other");
  // With the expense already recorded, paying again does not add a second one.
  s.transactions = [paid.add!];
  assert.equal(
    setCalendarPaid(
      s,
      { kind: "payment", sourceId: "p1", date: "2026-11-08" },
      true,
      opts(3),
    )!.add,
    undefined,
  );
  const unpaid = setCalendarPaid(
    s,
    { kind: "payment", sourceId: "p1", date: "2026-11-08" },
    false,
    opts(4),
  )!;
  assert.deepEqual(unpaid.remove, ["tx-1"]);
  assert.equal(unpaid.planning.payments![0].paid, false);
  // "Só marcar como pago" keeps Transações untouched.
  assert.equal(
    setCalendarPaid(
      s,
      { kind: "payment", sourceId: "p2", date: "2026-11-20" },
      true,
      { ...opts(5), record: false },
    )!.add,
    undefined,
  );
  assert.equal(
    setCalendarPaid(
      s,
      { kind: "payment", sourceId: "sumiu", date: "2026-11-20" },
      true,
      opts(6),
    ),
    null,
  );
});

test("conta recorrente paga no mês lança a despesa ligada à conta", async () => {
  const { setCalendarPaid } = await import("../lib/calendar");
  const s = state();
  s.planning!.bills = [
    { id: "luz", name: "Conta de luz", amount: 18990, day: 31, paidMonths: [] },
  ];
  const result = setCalendarPaid(
    s,
    { kind: "bill", sourceId: "luz", date: "2027-02-28" },
    true,
    { record: true, today: "2027-03-02", id: "t", uuid: "u" },
  )!;
  assert.deepEqual(result.planning.bills[0].paidMonths, ["2027-02"]);
  assert.equal(result.add!.date, "2027-02-28");
  assert.equal(result.add!.recurringBillId, "luz");
  assert.equal(result.add!.externalId, "calendar:bill:luz:2027-02:u");
});

test("entradas previstas: única só no seu mês, mensal a partir do primeiro mês", () => {
  const s = state();
  s.planning!.inflows = [
    {
      id: "freela",
      name: "Freela",
      amount: 150000,
      date: "2026-11-20",
      repeat: "once",
      received: [],
    },
    {
      id: "salario",
      name: "Salário",
      amount: 600000,
      date: "2026-10-31",
      repeat: "monthly",
      received: ["2026-10"],
    },
  ];
  assert.deepEqual(inflowsOfMonth(s.planning!, "2026-09"), []);
  const nov = calendarEntries(s, "2026-11", "2026-11-25").filter(
    (e) => e.kind === "inflow",
  );
  assert.deepEqual(
    nov.map((e) => [e.name, e.date, e.status]),
    [
      ["Freela", "2026-11-20", "overdue"],
      ["Salário", "2026-11-30", "upcoming"],
    ],
  );
  const oct = calendarEntries(s, "2026-10", "2026-11-25").filter(
    (e) => e.kind === "inflow",
  );
  assert.deepEqual(
    oct.map((e) => [e.name, e.status]),
    [["Salário", "paid"]],
  );
  // Money coming in never becomes a due-date alert.
  assert.ok(
    financialAlerts(s, "2026-11-25").every(
      (a) => !/Freela|Salário/.test(a.text),
    ),
  );
});

test("receber pelo calendário lança a receita; desmarcar remove; só marcar não lança", () => {
  const s = state();
  s.rules = [];
  s.planning!.inflows = [
    {
      id: "salario",
      name: "Salário",
      amount: 600000,
      date: "2026-10-05",
      repeat: "monthly",
      received: [],
    },
  ];
  const options = { record: true, today: "2026-11-03", id: "tx", uuid: "u" };
  const item = {
    kind: "inflow" as const,
    sourceId: "salario",
    date: "2026-11-05",
  };
  const received = setCalendarPaid(s, item, true, options)!;
  assert.deepEqual(received.planning.inflows![0].received, ["2026-11"]);
  // Received early: dated today, positive, in "Rendimentos".
  assert.deepEqual(
    {
      date: received.add!.date,
      amount: received.add!.amount,
      kind: received.add!.kind,
      category: received.add!.category,
      owner: received.add!.owner,
    },
    {
      date: "2026-11-03",
      amount: 600000,
      kind: "income",
      category: "income",
      owner: "shared",
    },
  );
  assert.ok(
    received.add!.externalId!.startsWith("calendar:inflow:salario:2026-11:"),
  );
  s.planning = received.planning;
  s.transactions = [received.add!];
  const undone = setCalendarPaid(s, item, false, options)!;
  assert.deepEqual(undone.remove, ["tx"]);
  assert.deepEqual(undone.planning.inflows![0].received, []);
  const onlyMark = setCalendarPaid({ ...s, transactions: [] }, item, true, {
    ...options,
    record: false,
  })!;
  assert.equal(onlyMark.add, undefined);
  assert.equal(
    setCalendarPaid(s, { ...item, sourceId: "nao-existe" }, true, options),
    null,
  );
  // A one-off entry outside its month cannot be marked.
  s.planning!.inflows![0].repeat = "once";
  assert.equal(
    setCalendarPaid(s, { ...item, date: "2026-12-05" }, true, options),
    null,
  );
});
