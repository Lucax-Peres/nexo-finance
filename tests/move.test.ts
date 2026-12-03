import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { calendarEntries, type CalendarEntry } from "../lib/calendar";
import { moveEntry, whyNotMovable, whyTransactionFixed } from "../lib/move";
import { monthEndForecast } from "../lib/month-end";
import { recurringItems } from "../lib/recurring";

const today = "2026-12-03";
const base = (): State => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    payments: [{ id: "p1", name: "Aluguel", amount: 100000, date: "2026-12-04", paid: false }],
    bills: [{ id: "b1", name: "Internet", amount: 12990, day: 10, paidMonths: [] }],
    inflows: [
      { id: "i1", name: "Salário", amount: 500000, date: "2026-11-05", repeat: "monthly", received: [] },
      { id: "i2", name: "Freela", amount: 30000, date: "2026-12-07", repeat: "once", received: [] },
    ],
  };
  s.personalSchedule = {
    payments: [{ id: "mp", name: "Academia", amount: 9000, date: "2026-12-08", paid: false }],
    inflows: [],
  };
  return s;
};
const entry = (s: State, month: string, id: string) =>
  calendarEntries(s, month, today).find((e) => e.id === id)!;
const apply = (s: State, r: ReturnType<typeof moveEntry>): State => {
  assert.ok(!("error" in r), "error" in r ? r.error : "");
  return {
    ...s,
    ...(r.planning ? { planning: r.planning } : {}),
    ...(r.personalSchedule ? { personalSchedule: r.personalSchedule } : {}),
  };
};

test("mover: pagamento avulso muda de data, até de mês", () => {
  let s = base();
  s = apply(s, moveEntry(s, entry(s, "2026-12", "payment-p1"), "2027-01-02"));
  assert.equal(s.planning!.payments![0].date, "2027-01-02");
  assert.equal(entry(s, "2026-12", "payment-p1"), undefined);
  assert.ok(entry(s, "2027-01", "payment-p1"));
});

test("mover: conta recorrente muda só naquele mês e volta ao dia de sempre", () => {
  let s = base();
  s = apply(s, moveEntry(s, entry(s, "2026-12", "bill-b1"), "2026-12-15"));
  assert.equal(entry(s, "2026-12", "bill-b1").date, "2026-12-15");
  assert.equal(entry(s, "2027-01", "bill-b1").date, "2027-01-10");
  assert.deepEqual(s.planning!.bills[0].moved, { "2026-12": 15 });
  // The forecast and the recurring list follow the moved date.
  assert.ok(
    monthEndForecast(s, [], "2026-12", today).bills.some(
      (b) => b.id === "b1" && b.date === "2026-12-15",
    ),
  );
  assert.equal(recurringItems(s.planning!, "2026-12", today)[0].date, "2026-12-15");
  // Back to its usual day: nothing stored.
  s = apply(s, moveEntry(s, entry(s, "2026-12", "bill-b1"), "2026-12-10"));
  assert.equal(s.planning!.bills[0].moved, undefined);
  // Another month is refused for a monthly item.
  const other = moveEntry(s, entry(s, "2026-12", "bill-b1"), "2027-01-03");
  assert.ok("error" in other);
});

test("mover: entrada mensal muda só no mês; entrada única muda a data", () => {
  let s = base();
  s = apply(s, moveEntry(s, entry(s, "2026-12", "inflow-i1"), "2026-12-02"));
  assert.equal(entry(s, "2026-12", "inflow-i1").date, "2026-12-02");
  assert.equal(entry(s, "2027-01", "inflow-i1").date, "2027-01-05");
  assert.equal(entry(s, "2026-11", "inflow-i1").date, "2026-11-05");
  s = apply(s, moveEntry(s, entry(s, "2026-12", "inflow-i2"), "2026-12-20"));
  assert.equal(s.planning!.inflows!.find((i) => i.id === "i2")!.date, "2026-12-20");
});

test("mover: o pessoal continua pessoal", () => {
  let s = base();
  s = apply(s, moveEntry(s, entry(s, "2026-12", "mine-payment-mp"), "2026-12-09"));
  assert.equal(s.personalSchedule!.payments[0].date, "2026-12-09");
  assert.equal(s.planning!.payments![0].date, "2026-12-04");
});

test("mover: fatura e o que já foi pago não mudam; compra no cartão e conciliado também não", () => {
  const card = { id: "card-x", kind: "card", status: "upcoming" } as CalendarEntry;
  assert.ok(whyNotMovable(card));
  assert.ok(whyNotMovable({ ...card, kind: "payment", status: "paid" }));
  assert.equal(whyNotMovable({ ...card, kind: "payment", status: "overdue" }), null);
  const s = base();
  assert.ok("error" in moveEntry(s, entry(s, "2026-12", "payment-p1"), "2026-12-04"));
  const tx = { id: "t", date: today, description: "X", amount: -1, category: "food", owner: "shared" as const, account: "C" };
  assert.equal(whyTransactionFixed(tx), null);
  assert.ok(whyTransactionFixed({ ...tx, cardId: "nu", kind: "card_purchase" }));
  assert.ok(whyTransactionFixed({ ...tx, reconciliationId: "r" }));
});
