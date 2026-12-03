import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State, type Transaction } from "../lib/domain";
import {
  emptyPlanning,
  personalScheduleSchema,
  planningSchema,
  type Purchase,
} from "../lib/planning";
import {
  calendarEntries,
  launchedOfMonth,
  scheduleFutureEntry,
  setScheduledPaid,
  warrantiesOfMonth,
} from "../lib/calendar";
import { upcomingDues } from "../lib/reminders";
import {
  buyPurchase,
  householdGoods,
  plannedPurchases,
  purchasesSummary,
  savingPlan,
  warrantyState,
} from "../lib/purchases";
import { buildCalendarFeed } from "../lib/calendar-feed";
import { coupleMonthSummary } from "../lib/couple";
import { warrantyAlerts } from "../lib/alerts";
import { settingsOf } from "../lib/history";

const base = (): State => {
  const s = emptyState();
  s.planning = emptyPlanning();
  s.viewerSlot = 1;
  s.members = [
    { slot: 1, name: "Lucas" },
    { slot: 2, name: "Ana" },
  ];
  return s;
};
let n = 0;
const uuid = () => `id-${++n}`;
const tx = (t: Partial<Transaction> & Pick<Transaction, "date" | "amount">): Transaction => ({
  id: uuid(),
  description: "Lançamento",
  category: "food",
  owner: "shared",
  account: "Conta principal",
  ...t,
});
const purchase = (p: Partial<Purchase> & Pick<Purchase, "id" | "name" | "price">): Purchase => ({
  priority: "medium",
  wantedBy: 0,
  saved: 0,
  createdAt: "2026-12-01",
  ...p,
});

test("lançamento futuro da casa vira pagamento agendado com categoria, conta e pagador", () => {
  const s = base();
  const plan = scheduleFutureEntry(
    s,
    {
      description: "IPVA",
      amount: -150000,
      date: "2027-01-20",
      category: "transport",
      account: "Conta principal",
      owner: "shared",
      paidBy: 2,
    },
    "p1",
  );
  assert.equal(plan.target, "household");
  if (plan.target !== "household") return;
  assert.deepEqual(plan.planning.payments, [
    {
      id: "p1",
      name: "IPVA",
      amount: 150000,
      date: "2027-01-20",
      paid: false,
      category: "transport",
      account: "Conta principal",
      paidBy: 2,
    },
  ]);
  planningSchema.parse(plan.planning);
  // Paying it records the expense exactly as it was launched.
  s.planning = plan.planning;
  const paid = setScheduledPaid(
    s,
    { kind: "payment", sourceId: "p1", date: "2027-01-20" },
    true,
    { record: true, today: "2027-01-20", id: "t1", uuid: "u1" },
  );
  assert.equal(paid?.add?.category, "transport");
  assert.equal(paid?.add?.paidBy, 2);
  assert.equal(paid?.add?.owner, "shared");
  assert.equal(paid?.add?.amount, -150000);
});

test("receita futura pessoal fica na agenda pessoal e, ao receber, vira lançamento pessoal", () => {
  const s = base();
  const plan = scheduleFutureEntry(
    s,
    {
      description: "Freela",
      amount: 80000,
      date: "2027-02-05",
      category: "income",
      account: "Conta principal",
      owner: "me",
    },
    "i1",
  );
  assert.equal(plan.target, "personal");
  if (plan.target !== "personal") return;
  personalScheduleSchema.parse(plan.personalSchedule);
  s.personalSchedule = plan.personalSchedule;
  // The household planning is untouched, and the entry shows as personal.
  assert.deepEqual(s.planning?.inflows ?? [], []);
  const entries = calendarEntries(s, "2027-02", "2027-01-10");
  assert.deepEqual(
    entries.map((e) => [e.id, e.kind, e.personal]),
    [["mine-inflow-i1", "inflow", true]],
  );
  const received = setScheduledPaid(
    s,
    { kind: "inflow", sourceId: "i1", date: "2027-02-05", personal: true },
    true,
    { record: true, today: "2027-02-05", id: "t2", uuid: "u2" },
  );
  assert.equal(received?.planning, undefined);
  assert.equal(received?.add?.owner, "me");
  assert.equal(received?.add?.amount, 80000);
  assert.deepEqual(received?.personalSchedule?.inflows[0].received, ["2027-02"]);
  // Unmarking removes what it recorded.
  s.personalSchedule = received!.personalSchedule;
  s.transactions = [received!.add!];
  const undone = setScheduledPaid(
    s,
    { kind: "inflow", sourceId: "i1", date: "2027-02-05", personal: true },
    false,
    { record: true, today: "2027-02-06", id: "t3", uuid: "u3" },
  );
  assert.deepEqual(undone?.remove, ["t2"]);
  // A personal schedule never reaches household settings or the shared history.
  assert.equal("personalSchedule" in settingsOf(s), false);
});

test("lembretes incluem pagamentos pessoais, inclusive os atrasados de meses anteriores", () => {
  const s = base();
  s.personalSchedule = {
    payments: [
      { id: "old", name: "Dentista", amount: 20000, date: "2026-11-10", paid: false },
      { id: "soon", name: "Curso", amount: 30000, date: "2026-12-03", paid: false },
    ],
    inflows: [],
  };
  const dues = upcomingDues(s, "2026-12-01");
  assert.deepEqual(
    dues.map((d) => [d.id, d.personal]),
    [
      ["mine-payment-old", true],
      ["mine-payment-soon", true],
    ],
  );
});

test("calendário mostra lançamentos do mês, sem transferências nem o que um item agendado já registrou", () => {
  const s = base();
  s.transactions = [
    tx({ date: "2026-12-02", amount: -5000, description: "Mercado" }),
    tx({ date: "2026-12-02", amount: 300000, description: "Salário", kind: "income", category: "income" }),
    tx({ date: "2026-12-03", amount: -10000, kind: "transfer" }),
    tx({ date: "2026-12-03", amount: -10000, kind: "card_payment" }),
    tx({ date: "2026-12-04", amount: -9000, externalId: "calendar:payment:x:abc" }),
    tx({ date: "2026-12-05", amount: -9000, recurringBillId: "bill-1" }),
    tx({ date: "2027-01-02", amount: -5000 }),
  ];
  assert.deepEqual(
    launchedOfMonth(s, "2026-12").map((t) => t.description),
    ["Mercado", "Salário"],
  );
});

test("compras planejadas: ordem, sugestão mensal e garantia", () => {
  const s = base();
  s.planning!.purchases = [
    purchase({ id: "a", name: "Sofá", price: 300000, priority: "low" }),
    purchase({ id: "b", name: "Geladeira", price: 450000, priority: "high", saved: 50000, targetDate: "2027-03-15" }),
    purchase({ id: "c", name: "Cafeteira", price: 60000, priority: "high", targetDate: "2027-01-10" }),
  ];
  planningSchema.parse(s.planning);
  assert.deepEqual(plannedPurchases(s.planning).map((p) => p.id), ["c", "b", "a"]);
  // Dezembro a março: 4 meses para os R$ 4.000 que faltam.
  assert.deepEqual(savingPlan(s.planning!.purchases[1], "2026-12-01"), {
    remaining: 400000,
    months: 4,
    monthly: 100000,
    late: false,
  });
  assert.equal(savingPlan(s.planning!.purchases[0], "2026-12-01"), null);
  const bought = purchase({
    id: "d",
    name: "TV",
    price: 250000,
    bought: { date: "2025-12-20", price: 240000, warrantyUntil: "2026-12-20" },
  });
  assert.deepEqual(warrantyState(bought, "2026-12-01"), {
    kind: "ending",
    until: "2026-12-20",
    daysLeft: 19,
  });
  assert.equal(warrantyState(bought, "2026-12-21").kind, "ended");
  s.planning!.purchases.push(bought);
  assert.deepEqual(warrantiesOfMonth(s, "2026-12").map((w) => w.name), ["TV"]);
  assert.deepEqual(warrantyAlerts(s, "2026-12-01").map((a) => a.page), ["purchases"]);
  const summary = purchasesSummary(s.planning, "2026-12-01");
  assert.equal(summary.plannedTotal, 810000);
  assert.equal(summary.saved, 50000);
  assert.equal(summary.goodsTotal, 240000);
  assert.equal(summary.next?.id, "c");
});

test("links de produto aceitam só endereços web", () => {
  const planning = emptyPlanning();
  planning.purchases = [purchase({ id: "x", name: "X", price: 100, link: "javascript:alert(1)" })];
  assert.equal(planningSchema.safeParse(planning).success, false);
  planning.purchases[0].link = "https://loja.example/produto";
  assert.equal(planningSchema.safeParse(planning).success, true);
});

test("marcar compra como feita lança a despesa e move o item para os bens da casa", () => {
  const s = base();
  s.planning!.purchases = [purchase({ id: "g", name: "Geladeira", price: 450000, saved: 450000 })];
  const result = buyPurchase(
    s,
    "g",
    {
      date: "2026-12-01",
      price: 439900,
      store: "Loja X",
      warrantyUntil: "2027-12-01",
      owner: "shared",
      paidBy: 1,
      payment: { method: "account" },
    },
    uuid,
  )!;
  assert.equal(result.transactions.length, 1);
  assert.deepEqual(
    {
      amount: result.transactions[0].amount,
      category: result.transactions[0].category,
      kind: result.transactions[0].kind,
      paidBy: result.transactions[0].paidBy,
    },
    { amount: -439900, category: "shopping", kind: "expense", paidBy: 1 },
  );
  assert.deepEqual(householdGoods(result.planning).map((p) => p.bought.price), [439900]);
  // An item already bought cannot be bought again.
  s.planning = result.planning;
  assert.equal(
    buyPurchase(s, "g", { date: "2026-12-01", price: 1, owner: "shared", payment: { method: "account" } }, uuid),
    null,
  );
});

test("compra no cartão em 10x distribui os centavos pelas faturas", () => {
  const s = base();
  s.planning!.cards = [{ id: "nu", name: "Nubank", closingDay: 5, dueDay: 12, limit: 1000000 }];
  s.planning!.purchases = [purchase({ id: "s", name: "Sofá", price: 300000 })];
  const result = buyPurchase(
    s,
    "s",
    {
      date: "2026-12-10",
      price: 299999,
      owner: "shared",
      payment: { method: "card", cardId: "nu", installments: 10 },
    },
    uuid,
  )!;
  assert.equal(result.transactions.length, 10);
  assert.equal(result.transactions.reduce((sum, t) => sum + t.amount, 0), -299999);
  assert.deepEqual(
    result.transactions.slice(0, 2).map((t) => [t.kind, t.cardId, t.statementMonth, t.installment]),
    [
      ["card_purchase", "nu", "2027-01", 1],
      ["card_purchase", "nu", "2027-02", 2],
    ],
  );
  assert.equal(new Set(result.transactions.map((t) => t.id)).size, 10);
});

test("arquivo de agenda segue o formato iCalendar, com lembrete e garantia", () => {
  const s = base();
  s.planning!.payments = [
    { id: "p", name: "Aluguel, condomínio; e taxa extra de manutenção do prédio", amount: 250000, date: "2026-12-10", paid: false },
  ];
  s.planning!.purchases = [
    purchase({ id: "tv", name: "TV", price: 1, bought: { date: "2026-01-01", price: 1, warrantyUntil: "2027-01-01" } }),
  ];
  const ics = buildCalendarFeed(s, "2026-12-01", new Date("2026-12-01T12:00:00Z"));
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  // Long lines continue on the next one after a space ("folding").
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("DTSTART;VALUE=DATE:20261210"));
  assert.ok(unfolded.includes("Aluguel\\, condomínio\\; e taxa"));
  assert.ok(unfolded.includes("TRIGGER:-PT15H"));
  assert.ok(unfolded.includes("SUMMARY:Fim da garantia: TV"));
  for (const line of ics.split("\r\n"))
    assert.ok(Buffer.byteLength(line, "utf8") <= 75, line);
});

test("link da agenda traz os lançamentos do mês, sem alerta e sem o que veio do calendário", () => {
  const s = base();
  s.transactions = [
    tx({ id: "m", date: "2026-12-03", amount: -64250, description: "Mercado", category: "food" }),
    tx({ id: "s", date: "2026-12-05", amount: 650000, description: "Salário", category: "income", kind: "income" }),
    tx({ id: "u", date: "2026-12-04", amount: -3100, description: "Uber", owner: "me" }),
    // Recorded by paying a calendar item: the item already shows it as paid.
    tx({ id: "c", date: "2026-12-06", amount: -9000, description: "Conta paga", externalId: "calendar:payment:x:2026-12" }),
    tx({ id: "t", date: "2026-12-07", amount: -50000, description: "Transferência", kind: "transfer" }),
  ];
  const ics = buildCalendarFeed(s, "2026-12-10", new Date("2026-12-10T12:00:00Z")).replace(/\r\n /g, "");
  const events = ics.split("BEGIN:VEVENT").slice(1);
  const of = (uid: string) => events.find((e) => e.includes(`UID:launched-${uid}@`));
  assert.ok(of("m")?.includes("SUMMARY:Gasto: Mercado (R$"));
  assert.ok(of("m")?.includes("DTSTART;VALUE=DATE:20261203"));
  assert.ok(!of("m")?.includes("BEGIN:VALARM"));
  assert.ok(of("s")?.includes("SUMMARY:Recebido: Salário (+R$"));
  assert.ok(of("u")?.includes("· pessoal ·"));
  assert.equal(of("c"), undefined);
  assert.equal(of("t"), undefined);
});

test("fechamento do mês do casal resume pagamentos, acerto, gastos, meta e próxima compra", () => {
  const s = base();
  s.planning!.goals = [
    { id: "g", name: "Viagem", target: 500000, saved: 100000, deadline: "2027-06-01" },
  ];
  s.planning!.purchases = [purchase({ id: "c", name: "Cafeteira", price: 60000, saved: 30000 })];
  s.transactions = [
    tx({ date: "2026-11-05", amount: -40000, category: "food", paidBy: 1 }),
    tx({ date: "2026-12-02", amount: -60000, category: "food", paidBy: 1 }),
    tx({ date: "2026-12-03", amount: -40000, category: "home", paidBy: 2 }),
  ];
  const summary = coupleMonthSummary(s, "2026-12", "2026-12-15");
  assert.equal(summary.total, 100000);
  assert.deepEqual(summary.paid, [60000, 40000]);
  assert.equal(summary.change, 60000);
  assert.deepEqual(summary.direction, { from: 2, to: 1, amount: 10000 });
  assert.deepEqual(summary.categories.map((c) => c.id), ["food", "home"]);
  assert.equal(summary.goal?.progress, 20);
  assert.equal(summary.purchase?.name, "Cafeteira");
  assert.equal(summary.closed, false);
  // Sent to the other person: real names, never "Você".
  assert.match(summary.text, /Acerto: Ana deve R\$\s?100,00 para Lucas/);
  assert.match(summary.text, /Lucas pagou R\$\s?600,00 · Ana pagou R\$\s?400,00/);
  assert.match(summary.text, /R\$\s?600,00 a mais que em novembro, até o dia 15/);
  assert.doesNotMatch(summary.text, /Você/);
});
