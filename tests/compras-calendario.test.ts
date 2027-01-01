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
  installmentPlan,
  newGood,
  purchasesMonth,
  buyPurchase,
  householdGoods,
  plannedPurchases,
  purchasesSummary,
  orphanPurchaseEntries,
  savingPlan,
  unrecordPurchase,
  warrantyState,
} from "../lib/purchases";
import { recordedMonths } from "../lib/period";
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
    bought: { date: "2025-12-20", price: 240000, warrantyUntil: "2026-12-20", remindWarranty: true },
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

test("marcar compra como feita, pedindo para lançar, lança a despesa e move o item para os bens da casa", () => {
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
      record: true,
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
      record: true,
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
    purchase({ id: "tv", name: "TV", price: 1, bought: { date: "2026-01-01", price: 1, warrantyUntil: "2027-01-01", remindWarranty: true } }),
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
  assert.ok(of("u")?.includes("· só meu ·"));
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

test("plano comprado não vira gasto nem entra no Calendário, a menos que se peça", () => {
  const s = base();
  s.planning!.cards = [{ id: "nu", name: "Nubank", closingDay: 5, dueDay: 12, limit: 1000000 }];
  s.planning!.purchases = [purchase({ id: "g", name: "Geladeira", price: 450000 })];
  const result = buyPurchase(
    s,
    "g",
    {
      date: "2026-12-01",
      price: 450000,
      warrantyUntil: "2027-12-01",
      owner: "shared",
      // A card picked without asking to record does nothing in Transações.
      payment: { method: "card", cardId: "nu", installments: 1 },
    },
    uuid,
  )!;
  assert.equal(result.transactions.length, 0);
  const good = householdGoods(result.planning)[0];
  assert.equal(good.bought.recorded, false);
  assert.equal(good.bought.remindWarranty, undefined);
  // The warranty's end stays out of the calendar unless asked.
  s.planning = result.planning;
  assert.deepEqual(warrantiesOfMonth(s, "2027-12"), []);
  s.planning.purchases![0].bought!.remindWarranty = true;
  assert.equal(warrantiesOfMonth(s, "2027-12").length, 1);
});

test("parcelas: valor de cada uma, pagas, atrasadas e o controle do mês", () => {
  const s = base();
  s.planning!.purchases = [
    purchase({ id: "sofa", name: "Sofá", price: 100001 }),
    purchase({ id: "tv", name: "TV", price: 200000, saved: 50000 }),
  ];
  const bought = buyPurchase(
    s,
    "sofa",
    {
      date: "2026-10-15",
      price: 100001,
      installments: 10,
      firstDue: "2026-11-10",
      installmentsPaid: 0,
      owner: "shared",
      payment: { method: "account" },
    },
    uuid,
  )!;
  assert.equal(bought.transactions.length, 0);
  const sofa = householdGoods(bought.planning)[0];
  assert.deepEqual(
    [sofa.bought.installments, sofa.bought.installmentsPaid, sofa.bought.firstDue],
    [10, 0, "2026-11-10"],
  );
  // Day 15/12: the November and December parts are due, none marked paid.
  let plan = installmentPlan(sofa, "2026-12-15")!;
  assert.equal(plan.count, 10);
  // Cents split so the parts add up to the price: 10001 + 9 × 10000.
  assert.equal(plan.amount, 10001);
  assert.equal(plan.late, 2);
  assert.equal(plan.thisMonth, 20001);
  assert.equal(plan.thisMonthCount, 2);
  assert.equal(plan.remaining, 100001);
  // Three parts paid (Nov, Dec and Jan ahead): nothing late, the next in February.
  sofa.bought.installmentsPaid = 3;
  plan = installmentPlan(sofa, "2026-12-15")!;
  assert.equal(plan.late, 0);
  assert.equal(plan.paidAmount, 30001);
  assert.equal(plan.remaining, 70000);
  assert.equal(plan.next?.date, "2027-02-10");
  assert.equal(plan.thisMonth, 0);
  // The month's control adds the parts up and keeps the plans' savings.
  const control = purchasesMonth(bought.planning, "2026-12-15");
  assert.equal(control.activeCount, 1);
  assert.equal(control.paid, 30001);
  assert.equal(control.remaining, 70000);
  assert.equal(control.saved, 50000);
  assert.equal(control.plannedTotal, 200000);
  // Paid in full: done, out of what is still to pay.
  sofa.bought.installmentsPaid = 10;
  assert.equal(installmentPlan(sofa, "2026-12-15")!.done, true);
  assert.equal(purchasesMonth(bought.planning, "2026-12-15").remaining, 0);
  // Paid at once: no plan.
  assert.equal(installmentPlan(purchase({ id: "x", name: "X", price: 1, bought: { date: "2026-12-01", price: 1 } }), "2026-12-15"), null);
});

test("plano parcelado no cartão e lançado usa as parcelas do cartão no controle", () => {
  const s = base();
  s.planning!.cards = [{ id: "nu", name: "Nubank", closingDay: 5, dueDay: 12, limit: 1000000 }];
  s.planning!.purchases = [purchase({ id: "n", name: "Notebook", price: 600000 })];
  const result = buyPurchase(
    s,
    "n",
    {
      date: "2026-12-10",
      price: 600000,
      record: true,
      installments: 6,
      owner: "shared",
      payment: { method: "card", cardId: "nu", installments: 6 },
    },
    uuid,
  )!;
  assert.equal(result.transactions.length, 6);
  const good = householdGoods(result.planning)[0];
  assert.equal(good.bought.recorded, true);
  assert.equal(good.bought.installments, 6);
});

test("compra antiga lançada sai dos gastos e do Calendário e guarda as parcelas", () => {
  const s = base();
  s.planning!.cards = [{ id: "nu", name: "Nubank", closingDay: 5, dueDay: 12, limit: 1000000 }];
  s.planning!.purchases = [purchase({ id: "e", name: "Escrivaninha", price: 120000 })];
  const bought = buyPurchase(
    s,
    "e",
    {
      date: "2026-10-10",
      price: 120000,
      record: true,
      owner: "shared",
      payment: { method: "card", cardId: "nu", installments: 4 },
    },
    uuid,
  )!;
  // Bought before the choice existed: no "recorded" and no parts of its own.
  const legacy = bought.planning.purchases!.map((p) => {
    const { recorded: _r, installments: _i, installmentsPaid: _p, firstDue: _f, ...rest } = p.bought!;
    return { ...p, bought: rest };
  });
  s.planning = { ...bought.planning, purchases: legacy };
  s.transactions = [...bought.transactions, tx({ date: "2026-12-01", amount: -5000 })];
  assert.ok(launchedOfMonth(s, "2027-01").some((t) => t.description.startsWith("Escrivaninha")));
  const result = unrecordPurchase(s, "e", "2026-12-10")!;
  assert.equal(result.remove.length, 4);
  const next: State = {
    ...s,
    planning: result.planning,
    transactions: s.transactions.filter((t) => !result.remove.includes(t.id)),
  };
  assert.equal(next.transactions.length, 1);
  assert.equal(launchedOfMonth(next, "2027-01").length, 0);
  assert.equal(calendarEntries(next, "2027-01", "2026-12-10").length, 0);
  const good = householdGoods(next.planning)[0];
  assert.equal(good.bought.recorded, false);
  assert.equal(good.bought.installments, 4);
  // October, November and December's parts are already due.
  assert.equal(good.bought.installmentsPaid, 3);
  assert.equal(installmentPlan(good, "2026-12-10")!.remaining, 30000);
  // Already out: nothing to do.
  assert.equal(unrecordPurchase(next, "e", "2026-12-10"), null);
});

test("lista de meses: inclui meses com itens do Calendário e compras, não só lançamentos", () => {
  const s = base();
  s.transactions = [tx({ date: "2026-11-03", amount: -100 })];
  s.planning!.payments = [{ id: "p", name: "IPTU", amount: 1000, date: "2026-06-10", paid: true }];
  s.personalSchedule = { payments: [], inflows: [{ id: "i", name: "Freela", amount: 500, date: "2026-08-01", repeat: "once", received: [] }] };
  assert.deepEqual(recordedMonths(s).sort(), ["2026-06", "2026-08", "2026-11"]);
});

test("lançamentos de bens removidos ficam órfãos e são achados para sair dos gastos", () => {
  const s = base();
  s.planning!.purchases = [
    purchase({ id: "plan", name: "Escrivaninha", price: 96300 }),
    { ...purchase({ id: "good", name: "Geladeira", price: 300000 }), bought: { date: "2026-12-01", price: 300000 } },
  ];
  s.transactions = [
    tx({ date: "2026-12-03", amount: -96300, description: "Escrivaninha", externalId: "purchase:gone-1:abc" }),
    tx({ date: "2026-12-01", amount: -300000, description: "Geladeira", externalId: "purchase:good:def" }),
    tx({ date: "2026-12-02", amount: -5000, description: "Mercado" }),
  ];
  assert.deepEqual(orphanPurchaseEntries(s).map((t) => t.description), ["Escrivaninha"]);
});

test("bem adicionado direto entra nos bens, fora dos gastos, e conta no total", () => {
  const planning = emptyPlanning();
  const good = newGood(
    "Geladeira",
    { date: "2026-06-10", price: 350000, installments: 10, installmentsPaid: 4, firstDue: "2026-07-10", store: " Loja " },
    "g",
    "2026-12-15",
  );
  assert.equal(good.bought?.recorded, false);
  assert.equal(good.bought?.installments, 10);
  assert.equal(good.bought?.installmentsPaid, 4);
  assert.equal(good.bought?.store, "Loja");
  assert.equal(good.createdAt, "2026-12-15");
  planning.purchases = [good, purchase({ id: "p", name: "Sofá", price: 200000, saved: 50000 })];
  assert.equal(planningSchema.safeParse(planning).success, true);
  const control = purchasesMonth(planning, "2026-12-15");
  assert.equal(control.spent, 350000);
  assert.equal(control.spentCount, 1);
  assert.equal(control.remaining, 210000);
  assert.equal(control.plannedTotal, 200000);
  assert.equal(control.toSave, 150000);
  // At once: no parts.
  const once = newGood("Mesa", { date: "2026-12-01", price: 80000, installments: 1 }, "m", "2026-12-15");
  assert.equal(once.bought?.installments, undefined);
  assert.equal(purchasesMonth({ ...planning, purchases: [once] }, "2026-12-15").spent, 80000);
  // Nothing yet: zeros, never NaN.
  const empty = purchasesMonth(emptyPlanning(), "2026-12-15");
  assert.deepEqual([empty.spent, empty.spentCount, empty.toSave], [0, 0, 0]);
});
