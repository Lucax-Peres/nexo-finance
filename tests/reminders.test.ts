import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import {
  dueLabel,
  dueReminders,
  reminderMessage,
  upcomingDues,
} from "../lib/reminders";

const withPlanning = () => {
  const s = emptyState();
  s.planning = emptyPlanning();
  return s;
};
const payment = (id: string, date: string, paid = false, amount = 12000) => ({
  id,
  name: `Pagamento ${id}`,
  amount,
  date,
  paid,
});

test("lembrete só no dia e na véspera, sem pagos", () => {
  const s = withPlanning();
  s.planning!.payments = [
    payment("hoje", "2026-11-10"),
    payment("amanha", "2026-11-11"),
    payment("depois", "2026-11-12"),
    payment("pago", "2026-11-10", true),
    payment("ontem", "2026-11-09"),
  ];
  assert.deepEqual(
    dueReminders(s, "2026-11-10").map((d) => [d.id, d.daysLeft]),
    [
      ["payment-hoje", 0],
      ["payment-amanha", 1],
    ],
  );
});

test("véspera atravessa o fim do mês, inclusive para contas recorrentes", () => {
  const s = withPlanning();
  s.planning!.bills.push({
    id: "aluguel",
    name: "Aluguel",
    amount: 150000,
    day: 1,
    paidMonths: ["2026-11"],
  });
  // November is paid; the December 1st bill is tomorrow on November 30.
  assert.deepEqual(
    dueReminders(s, "2026-11-30").map((d) => [d.id, d.date, d.daysLeft]),
    [["bill-aluguel", "2026-12-01", 1]],
  );
  assert.equal(dueReminders(s, "2026-11-29").length, 0);
});

test("acompanhamento lista 7 dias e vencidos, do mais urgente para o menos", () => {
  const s = withPlanning();
  s.planning!.payments = [
    payment("semana", "2026-11-17"),
    payment("longe", "2026-11-18"),
    payment("atrasado", "2026-10-02"),
  ];
  assert.deepEqual(
    upcomingDues(s, "2026-11-10").map((d) => d.id),
    ["payment-atrasado", "payment-semana"],
  );
});

test("texto da notificação diz quando e lista nome e valor", () => {
  const s = withPlanning();
  s.planning!.payments = [
    payment("Luz", "2026-11-10", false, 18990),
    payment("Japa", "2026-11-11", false, 12000),
  ];
  const message = reminderMessage(dueReminders(s, "2026-11-10"));
  assert.equal(message.title, "Oikonomos · 1 conta vence hoje");
  assert.match(message.body, /^Hoje: Pagamento Luz · R\$\s?189,90/);
  assert.match(message.body, /\nAmanhã: Pagamento Japa · R\$\s?120,00$/);
  assert.equal(dueLabel(-1), "venceu ontem");
  assert.equal(dueLabel(3), "vence em 3 dias");
});
