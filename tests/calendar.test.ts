import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import { emptyPlanning, planningSchema } from "../lib/planning";
import { calendarEntries, dueDate, paymentStatus } from "../lib/calendar";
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
