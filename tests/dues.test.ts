import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { monthDues } from "../lib/dues";

const today = "2026-12-03";
const state = (): State => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    payments: [
      { id: "p1", name: "Aluguel", amount: 100000, date: "2026-12-04", paid: false },
      { id: "p2", name: "Luz", amount: 20000, date: "2026-12-01", paid: true },
    ],
    bills: [{ id: "b1", name: "Internet", amount: 10000, day: 2, paidMonths: [] }],
    inflows: [{ id: "i1", name: "Salário", amount: 500000, date: "2026-12-05", repeat: "monthly", received: [] }],
  };
  s.personalSchedule = {
    payments: [{ id: "mp", name: "Academia", amount: 9000, date: "2026-12-10", paid: false }],
    inflows: [],
  };
  s.transactions = [
    // Launched ahead: still to pay / to receive.
    { id: "t1", date: "2026-12-20", description: "Perfume", amount: -24000, category: "shopping", owner: "shared", account: "C" },
    { id: "t2", date: "2026-12-21", description: "Freela", amount: 30000, category: "income", owner: "me", account: "C" },
    // Already happened: not due.
    { id: "t3", date: "2026-12-02", description: "Mercado", amount: -5000, category: "food", owner: "shared", account: "C" },
  ];
  return s;
};

test("a pagar e a receber: calendário em aberto mais lançamentos com data futura", () => {
  const d = monthDues(state(), "2026-12", today);
  assert.equal(d.toPay, 100000 + 10000 + 9000 + 24000);
  assert.equal(d.toPayCount, 4);
  assert.equal(d.overdue, 1);
  assert.equal(d.toReceive, 500000 + 30000);
  assert.equal(d.toReceiveCount, 2);
  assert.equal(d.paidTotal, 20000);
});

test("a pagar e a receber seguem o filtro de visibilidade", () => {
  const mine = monthDues(state(), "2026-12", today, "me");
  assert.equal(mine.toPay, 9000);
  assert.equal(mine.toReceive, 30000);
  const house = monthDues(state(), "2026-12", today, "shared");
  assert.equal(house.toPay, 100000 + 10000 + 24000);
  assert.equal(house.toReceive, 500000);
});
