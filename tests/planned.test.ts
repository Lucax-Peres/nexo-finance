import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State, type Transaction } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { isPlannedLaunch, moveToSchedule, realized } from "../lib/planned";
import { monthEndForecast } from "../lib/month-end";

const today = "2026-12-02";
let n = 0;
const tx = (t: Partial<Transaction> & Pick<Transaction, "date" | "amount">): Transaction => ({
  id: `t${++n}`,
  description: "Lançamento",
  category: "home",
  owner: "shared",
  account: "Conta principal",
  ...t,
});
const base = (): State => {
  const s = emptyState();
  s.planning = emptyPlanning();
  return s;
};

test("previsto: despesa ou receita com data depois de hoje; cartão, transferência e o que o calendário lançou não", () => {
  assert.equal(isPlannedLaunch(tx({ date: "2026-12-04", amount: -1000 }), today), true);
  assert.equal(isPlannedLaunch(tx({ date: "2026-12-08", amount: 50000, kind: "income" }), today), true);
  assert.equal(isPlannedLaunch(tx({ date: today, amount: -1000 }), today), false);
  assert.equal(isPlannedLaunch(tx({ date: "2026-11-30", amount: -1000 }), today), false);
  assert.equal(isPlannedLaunch(tx({ date: "2027-01-05", amount: -1000, cardId: "nu", kind: "card_purchase" }), today), false);
  assert.equal(isPlannedLaunch(tx({ date: "2026-12-10", amount: -1000, kind: "transfer_out" }), today), false);
  assert.equal(isPlannedLaunch(tx({ date: "2026-12-10", amount: -1000, recurringBillId: "b1" }), today), false);
  assert.equal(isPlannedLaunch(tx({ date: "2026-12-10", amount: -1000, externalId: "calendar:payment:x:2026-12" }), today), false);
  const rows = [tx({ date: "2026-12-01", amount: -500 }), tx({ date: "2026-12-20", amount: -700 })];
  assert.deepEqual(realized(rows, today).map((t) => t.amount), [-500]);
});

test("mover para A pagar: despesa da casa vira pagamento com categoria e pagador; receita pessoal vira entrada só sua", () => {
  const s = base();
  const rent = tx({ date: "2026-12-04", amount: -150000, description: "Aluguel", category: "home", paidBy: 2 });
  const job = tx({ date: "2026-12-08", amount: 50000, description: "San Oriental", category: "income", kind: "income", owner: "me" });
  const past = tx({ date: "2026-12-01", amount: -2000, description: "Padaria" });
  s.transactions = [rent, job, past];
  const r = moveToSchedule(s, [rent.id, job.id, past.id], today, () => `id-${++n}`);
  assert.deepEqual(r.moved.map((t) => t.description), ["Aluguel", "San Oriental"]);
  const payment = r.planning!.payments![0];
  assert.equal(payment.name, "Aluguel");
  assert.equal(payment.amount, 150000);
  assert.equal(payment.date, "2026-12-04");
  assert.equal(payment.paid, false);
  assert.equal(payment.category, "home");
  assert.equal(payment.paidBy, 2);
  const inflow = r.personalSchedule!.inflows[0];
  assert.equal(inflow.name, "San Oriental");
  assert.equal(inflow.amount, 50000);
  assert.equal(inflow.repeat, "once");
  // Only personal entries moved: the household calendar is left untouched.
  const onlyMine = moveToSchedule(s, [job.id], today, () => `id-${++n}`);
  assert.equal(onlyMine.planning, undefined);
});

test("previsão do mês: o previsto entra em contas a vencer e a receber, não no que já saiu", () => {
  const s = base();
  s.transactions = [
    tx({ date: "2026-12-01", amount: -30000, description: "Mercado" }),
    tx({ date: "2026-12-04", amount: -150000, description: "Aluguel" }),
    tx({ date: "2026-12-08", amount: 50000, description: "San Oriental", kind: "income", category: "income" }),
  ];
  const f = monthEndForecast(s, s.transactions, "2026-12", today);
  assert.equal(f.spent, 30000);
  assert.equal(f.received, 0);
  assert.ok(f.bills.some((b) => b.name === "Aluguel" && b.amount === 150000));
  assert.ok(f.inflows.some((i) => i.name === "San Oriental" && i.amount === 50000));
  assert.equal(f.billsPending, 150000);
});

test("previsão do mês conta também as contas e entradas pessoais da agenda", () => {
  const s = base();
  s.personalSchedule = {
    payments: [{ id: "p", name: "Perfumes", amount: 9000, date: "2026-12-07", paid: false }],
    inflows: [{ id: "i", name: "Freela", amount: 40000, date: "2026-12-09", repeat: "once", received: [] }],
  };
  const f = monthEndForecast(s, [], "2026-12", today);
  assert.ok(f.bills.some((b) => b.name === "Perfumes" && b.amount === 9000));
  assert.ok(f.inflows.some((i) => i.name === "Freela" && i.amount === 40000));
});
