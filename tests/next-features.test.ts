import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuickCapture } from "../lib/quick-capture";
import { emptyState } from "../lib/domain";
import { goalProjection } from "../lib/planning";
import { annualReport, duplicateCandidates } from "../lib/analysis";

test("captura rápida reconhece valor brasileiro e cria despesa", () => {
  const state = emptyState();
  const result = parseQuickCapture(
    "gastei 32,50 no mercado",
    "2026-11-28",
    state.rules,
  );
  assert.equal(result?.amount, -3250);
  assert.equal(result?.category, "food");
  assert.equal(result?.kind, "expense");
});

test("captura rápida reconhece receita", () => {
  const result = parseQuickCapture(
    "recebi 1.250,00 de projeto",
    "2026-11-28",
    [],
  );
  assert.equal(result?.amount, 125000);
  assert.equal(result?.category, "income");
});

test("meta calcula restante, prazo e aporte mensal exato", () => {
  const result = goalProjection(
    {
      id: "g",
      name: "Reserva",
      target: 120000,
      saved: 30000,
      deadline: "2027-05-30",
    },
    "2026-11-28",
  );
  assert.equal(result.remaining, 90000);
  assert.equal(result.months, 6);
  assert.equal(result.monthly, 15000);
});

test("relatório anual soma receita, despesa e categorias visíveis", () => {
  const state = emptyState();
  state.transactions = [
    {
      id: "1",
      date: "2026-01-10",
      description: "Salário",
      amount: 500000,
      category: "income",
      owner: "me",
      account: "Conta",
    },
    {
      id: "2",
      date: "2026-01-12",
      description: "Mercado",
      amount: -20000,
      category: "food",
      owner: "shared",
      account: "Conta",
    },
  ];
  const report = annualReport(state, 2026);
  assert.equal(report.income, 500000);
  assert.equal(report.expenses, 20000);
  assert.equal(report.balance, 480000);
  assert.equal(report.categories[0].amount, 20000);
});

test("conciliação detecta possíveis lançamentos duplicados", () => {
  const base = {
    id: "1",
    date: "2026-11-10",
    description: "Mercado",
    amount: -10000,
    category: "food",
    owner: "me" as const,
    account: "Conta",
  };
  assert.equal(
    duplicateCandidates([base, { ...base, id: "2", date: "2026-11-11" }])
      .length,
    1,
  );
});
