import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, type Transaction } from "../lib/domain";
import {
  addMonths,
  cardInstallments,
  invoice,
  proportionalSplit,
} from "../lib/planning";
const tx: Transaction = {
  id: "purchase",
  date: "2028-01-31",
  description: "Compra",
  amount: -10001,
  category: "other",
  owner: "shared",
  account: "Cartão",
  cardId: "card",
};
test("transferências e pagamento de fatura não duplicam receitas e despesas", () => {
  assert.deepEqual(
    summarize([
      { ...tx, kind: "card_purchase" },
      { ...tx, id: "pay", kind: "card_payment" },
      { ...tx, id: "transfer", kind: "transfer", amount: 10001 },
    ]),
    { income: 0, expenses: 10001, balance: -10001, savings: 0 },
  );
});
test("parcelas mantêm todos os centavos e ajustam fevereiro sem desviar os próximos meses", () => {
  const rows = cardInstallments(tx, 3, 25);
  assert.equal(
    rows.reduce((n, t) => n + t.amount, 0),
    -10001,
  );
  assert.deepEqual(
    rows.map((t) => t.date),
    ["2028-01-31", "2028-02-29", "2028-03-31"],
  );
  assert.deepEqual(
    rows.map((t) => t.statementMonth),
    ["2028-02", "2028-03", "2028-04"],
  );
  assert.equal(addMonths("2026-12-31", 2), "2027-02-28");
});
test("fatura associa pagamentos ao ciclo escolhido e divisão fecha os centavos", () => {
  const rows = cardInstallments(tx, 1, 25);
  const result = invoice(
    [
      ...rows,
      {
        ...tx,
        id: "pay",
        kind: "card_payment",
        amount: -5000,
        statementMonth: "2028-02",
      },
    ],
    "card",
    "2028-02",
    25,
  );
  assert.deepEqual(result, { purchases: 10001, paid: 5000, outstanding: 5001 });
  assert.deepEqual(proportionalSplit(10001, [2, 1]), [6667, 3334]);
  assert.deepEqual(proportionalSplit(1, [0, 0]), [1, 0]);
});

test("exportações CSV e Excel preservam tipo, ciclo e parcelas sem duplicar fatura ao reler", async () => {
  const { toCSV } = await import("../lib/export");
  const { parseCSV } = await import("../lib/import");
  const { createXLSX, parseXLSX } = await import("../lib/xlsx");
  const { categories, defaultRules } = await import("../lib/domain");
  const rows = cardInstallments(tx, 3, 25),
    options = {
      owner: "shared" as const,
      account: "Cartão",
      rules: defaultRules,
    };
  const csv = parseCSV(toCSV(rows, categories), options);
  const xlsx = await parseXLSX(
    (await createXLSX(rows, categories)) as ArrayBuffer,
    options,
  );
  for (const parsed of [csv, xlsx]) {
    assert.deepEqual(
      parsed.map((t) => [
        t.amount,
        t.kind,
        t.cardId,
        t.installment,
        t.installments,
        t.statementMonth,
      ]),
      rows.map((t) => [
        t.amount,
        t.kind,
        t.cardId,
        t.installment,
        t.installments,
        t.statementMonth,
      ]),
    );
  }
});
