import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../lib/domain";
import { emptyPlanning } from "../lib/planning";
import { financialAlerts } from "../lib/alerts";
test("alertas do orçamento pessoal ignoram transferências; contas pagas não avisam; dia 31 ajusta fevereiro", () => {
  const s = emptyState();
  // Necessidades = 50% de R$ 200,00 = R$ 100,00; R$ 80,00 gastos em Alimentação.
  s.personalBudget = {
    income: 20000,
    split: { needs: 50, wants: 30, savings: 20 },
    categories: {},
    includeShared: true,
  };
  s.transactions.push(
    {
      id: "1",
      description: "Mercado",
      date: "2027-02-01",
      amount: -8000,
      category: "food",
      owner: "shared",
      account: "Conta",
    },
    {
      id: "2",
      description: "Transferência",
      date: "2027-02-01",
      amount: -90000,
      category: "food",
      owner: "shared",
      account: "Conta",
      kind: "transfer",
      reconciliationId: "par",
    },
  );
  s.planning = emptyPlanning();
  s.planning.bills.push(
    {
      id: "due",
      name: "Conta fim do mês",
      amount: 5000,
      day: 31,
      paidMonths: [],
    },
    {
      // Paid for February; its March due date (day 10) is beyond the 7-day window.
      id: "paid",
      name: "Já paga",
      amount: 5000,
      day: 10,
      paidMonths: ["2027-02"],
    },
  );
  const alerts = financialAlerts(s, "2027-02-23");
  assert.equal(alerts.length, 2);
  assert.match(alerts[0].text, /80%/);
  assert.match(alerts[1].text, /5 dia/);
});
