import test from "node:test";
import assert from "node:assert/strict";
import { emptyState, type State } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { brl, brlCompact, brlSigned, brlWhole } from "../lib/money";
import { periodLabel, periodMonths, shiftMonth } from "../lib/period";
import { openBills } from "../lib/dues";
import { firstSteps, hasFinanceData } from "../lib/onboarding";
import { resultText, summaryParts } from "../lib/glossary";
import { financialAlerts } from "../lib/alerts";

const plain = (s: string) => s.replace(/\s/g, " ");

test("dinheiro: zero nunca aparece com sinal de menos", () => {
  assert.equal(plain(brl(-0)), "R$ 0,00");
  assert.equal(plain(brl(-0.4)), "R$ 0,00");
  assert.equal(plain(brl(-1)), "−R$ 0,01");
  assert.equal(plain(brlWhole(-50)), "R$ 0");
  assert.equal(plain(brlCompact(-2)), "R$ 0");
  assert.equal(plain(brlSigned(0)), "R$ 0,00");
  assert.equal(plain(brlSigned(-0)), "R$ 0,00");
  assert.equal(plain(brlSigned(1250)), "+R$ 12,50");
  assert.equal(plain(brlSigned(-1250)), "−R$ 12,50");
});

test("período: mês atual, meses à frente e anteriores, sem buracos", () => {
  const p = periodMonths(["2026-08", "2026-12", "2026-10"], "2026-12", "2026-12");
  // Twelve months back always; older data reaches further.
  assert.equal(p.first, "2025-12");
  assert.equal(periodMonths(["2024-03"], "2026-12", "2026-12").first, "2024-03");
  assert.equal(p.last, "2027-06");
  assert.deepEqual(p.before.slice(0, 4), ["2026-11", "2026-10", "2026-09", "2026-08"]);
  assert.equal(p.before.length, 12);
  assert.deepEqual(p.ahead.slice(0, 2), ["2027-01", "2027-02"]);
  assert.equal(p.ahead.length, 6);
  // A month picked beyond the horizon stays reachable.
  assert.equal(periodMonths([], "2026-12", "2027-09").last, "2027-09");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2027-01", -1), "2026-12");
  assert.equal(periodLabel("2026-12", "2026-12"), "Dezembro");
  assert.equal(periodLabel("2027-01", "2026-12"), "Janeiro de 2027");
});

const today = "2026-12-03";
const withBills = (): State => {
  const s = emptyState();
  s.planning = {
    ...emptyPlanning(),
    payments: [
      { id: "old", name: "IPTU", amount: 30000, date: "2026-11-20", paid: false },
      { id: "p1", name: "Aluguel", amount: 100000, date: "2026-12-04", paid: false },
      { id: "p2", name: "Luz", amount: 20000, date: "2026-12-01", paid: true },
      { id: "p3", name: "Escola", amount: 90000, date: "2027-01-05", paid: false },
    ],
    bills: [{ id: "b1", name: "Internet", amount: 10000, day: 2, paidMonths: [] }],
    inflows: [{ id: "i1", name: "Salário", amount: 500000, date: "2026-12-05", repeat: "monthly", received: [] }],
  };
  return s;
};

test("próximas contas: atrasadas primeiro, sem as pagas e sem entradas", () => {
  const bills = openBills(withBills(), "2026-12", today);
  assert.deepEqual(
    bills.map((b) => b.name),
    ["IPTU", "Internet", "Aluguel"],
  );
  assert.equal(bills[0].daysLeft, -13);
  assert.equal(bills[2].daysLeft, 1);
  // Another month lists its own open bills only.
  const next = openBills(withBills(), "2027-01", today);
  assert.deepEqual(next.map((b) => b.name), ["Internet", "Escola"]);
  assert.equal(next[1].daysLeft, 33);
});

test("primeiros passos: renda, primeiro lançamento e contas fixas", () => {
  const s = emptyState();
  assert.equal(hasFinanceData(s), false);
  assert.deepEqual(firstSteps(s), {
    done: { income: false, entry: false, bills: false },
    count: 0,
    show: true,
  });
  s.planning = { ...emptyPlanning(), expectedIncome: 850000 };
  assert.equal(hasFinanceData(s), true);
  assert.equal(firstSteps(s).count, 1);
  s.transactions.push({
    id: "t",
    date: today,
    description: "Mercado",
    amount: -5000,
    category: "food",
    owner: "shared",
    account: "Conta",
    externalId: "manual:1",
  });
  assert.equal(firstSteps(s).done.bills, false);
  // An imported statement counts for the bills step.
  s.transactions.push({ ...s.transactions[0], id: "i", externalId: "FITID-9" });
  assert.deepEqual(firstSteps(s), {
    done: { income: true, entry: true, bills: true },
    count: 3,
    show: false,
  });
  // A household with history does not see the steps.
  const old = emptyState();
  old.transactions = Array.from({ length: 20 }, (_, i) => ({
    ...s.transactions[0],
    id: `x${i}`,
  }));
  assert.equal(firstSteps(old).show, false);
});

test("vocabulário: sobrou ou faltou numa linha só", () => {
  assert.equal(plain(resultText(5000)), "Sobrou R$ 50,00");
  assert.equal(plain(resultText(-5000)), "Faltou R$ 50,00");
  assert.deepEqual(
    summaryParts({ income: 10000, expenses: 4000, balance: 6000 }).map((p) =>
      plain(p.text),
    ),
    ["Saiu R$ 40,00", "Entrou R$ 100,00", "Sobrou R$ 60,00"],
  );
});

test("gasto fora do padrão só a partir do dia 10", () => {
  const s = emptyState();
  const row = (id: string, date: string, amount: number) => ({
    id,
    date,
    description: "Mercado",
    amount,
    category: "food",
    owner: "shared" as const,
    account: "Conta",
  });
  s.transactions = [
    row("a", "2026-11-10", -20000),
    row("b", "2026-12-02", -40000),
  ];
  const unusual = (day: string) =>
    financialAlerts(s, day).filter((a) => a.id.startsWith("unusual-"));
  assert.equal(unusual("2026-12-03").length, 0);
  assert.equal(unusual("2026-12-09").length, 0);
  assert.match(unusual("2026-12-10")[0].text, /100% acima/);
});
