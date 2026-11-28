import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Transaction } from "../lib/domain";
import {
  transferCandidates,
  forecast,
  monthComparison,
  householdSettlement,
  categorySuggestion,
  recurringBreakdown,
  duplicateCandidates,
  annualReport,
} from "../lib/analysis";
import { emptyPlanning } from "../lib/planning";
import { profileHeader, importProfileSchema } from "../lib/preferences";
const tx: Transaction = {
  id: "out",
  date: "2026-11-03",
  description: "Pix entre contas",
  amount: -10001,
  category: "other",
  account: "A",
  owner: "me",
};
test("conciliação exige contas distintas, valores opostos e mesma visibilidade", () => {
  const income = { ...tx, id: "in", amount: 10001, account: "B" };
  assert.equal(transferCandidates([tx, income]).length, 1);
  assert.equal(
    transferCandidates([tx, { ...income, owner: "shared" }]).length,
    0,
  );
  assert.equal(
    transferCandidates([tx, { ...income, date: "2026-11-10" }]).length,
    0,
  );
  assert.equal(transferCandidates([tx, { ...income, account: "A" }]).length, 0);
  assert.equal(
    transferCandidates([tx, income, { ...income, id: "ambiguous" }]).length,
    0,
  );
});
test("duplicidades exigem descrição, conta, visibilidade e valor iguais", () => {
  const duplicate = { ...tx, id: "duplicate", date: "2026-11-04" };
  assert.equal(duplicateCandidates([tx, duplicate]).length, 1);
  assert.equal(
    duplicateCandidates([tx, { ...duplicate, date: "2026-11-10" }]).length,
    0,
  );
});
test("previsão não soma pagamento de fatura, transferência ou recorrência já vinculada", () => {
  const s = emptyState();
  s.planning = emptyPlanning();
  s.planning.bills.push({
    id: "bill",
    name: "Internet",
    amount: 5000,
    day: 5,
    paidMonths: [],
  });
  s.transactions.push(
    { ...tx, amount: -5000, recurringBillId: "bill" },
    { ...tx, id: "payment", amount: -9000, kind: "card_payment" },
    // Reconciled: money moved between the household's own accounts.
    { ...tx, id: "transfer", kind: "transfer", reconciliationId: "par" },
  );
  const row = forecast(s, "2026-11", 30000)[0];
  assert.equal(row.registered, 5000);
  assert.equal(row.recurring, 0);
  assert.equal(row.projected, 25000);
});
test("comparação trata ausência de base e identifica recorrência em três meses", () => {
  const s = emptyState();
  s.transactions = [
    { ...tx, date: "2026-09-03" },
    { ...tx, id: "oct", date: "2026-10-03" },
    { ...tx, id: "nov" },
  ];
  assert.equal(monthComparison(s, "2026-09").categories[0].percent, null);
  assert.equal(recurringBreakdown(s, "2026-11").total, 10001);
  assert.equal(recurringBreakdown(s, "2026-11").occasional, 0);
});
test("acerto do casal considera pagador, divisão exata e transferências já registradas", () => {
  const s = emptyState();
  s.planning = { ...emptyPlanning(), incomes: [2, 1] };
  s.transactions = [{ ...tx, owner: "shared", paidBy: 2 }];
  let result = householdSettlement(s, "2026-11");
  assert.deepEqual(result.shares, [6667, 3334]);
  assert.equal(result.memberOneOwes, 6667);
  s.settlements = [
    { id: "settled", date: "2026-11-04", amount: 6667, from: 1, note: "" },
  ];
  assert.equal(householdSettlement(s, "2026-11").memberOneOwes, 0);
  s.transactions[0].paidBy = undefined;
  assert.equal(householdSettlement(s, "2026-11").unassigned, 10001);
});
test("sugestões usam apenas regras e histórico fornecido, com nível de confiança", () => {
  const s = emptyState();
  s.transactions = [
    { ...tx, description: "Cafeteria", category: "food" },
    { ...tx, id: "2", description: "Cafeteria", category: "food" },
  ];
  assert.equal(categorySuggestion("Cafeteria", s).confidence, "média");
  assert.equal(categorySuggestion("Uber viagem", s).confidence, "alta");
  assert.equal(
    categorySuggestion("Estabelecimento desconhecido", s).confidence,
    "revisar",
  );
});
test("padrão salvo não é aplicado a um cabeçalho diferente e rejeita colunas sobrepostas", () => {
  const p = importProfileSchema.parse({
    id: "p",
    name: "Banco",
    account: "A",
    headers: ["Quando", "Texto", "Montante"],
    columns: { date: 0, description: 1, amount: 2 },
  });
  assert.equal(
    profileHeader([["preâmbulo"], ["Quando", "Texto", "Montante"]], p),
    1,
  );
  assert.equal(profileHeader([["Quando", "Texto", "Saldo"]], p), -1);
  assert.equal(
    importProfileSchema.safeParse({
      ...p,
      columns: { date: 0, description: 0, amount: 2 },
    }).success,
    false,
  );
});
