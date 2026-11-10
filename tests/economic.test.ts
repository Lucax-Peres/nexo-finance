import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categories,
  emptyState,
  isEconomic,
  summarize,
  withDefaultCategories,
  type Transaction,
} from "../lib/domain";

const tx = (extra: Partial<Transaction>): Transaction => ({
  id: "t",
  date: "2026-11-10",
  description: "Lançamento",
  amount: -10000,
  category: "other",
  owner: "shared",
  account: "Conta",
  ...extra,
});

test("transferência de saída reduz o saldo; transferência entre contas e fatura não", () => {
  assert.equal(isEconomic(tx({ kind: "transfer_out" })), true);
  assert.equal(isEconomic(tx({ kind: "transfer" })), false);
  assert.equal(
    isEconomic(tx({ kind: "transfer", reconciliationId: "par" })),
    false,
  );
  assert.equal(isEconomic(tx({ kind: "card_payment" })), false);
  assert.equal(isEconomic(tx({ kind: "expense" })), true);
  const totals = summarize([
    tx({ id: "a", kind: "expense", amount: -5000 }),
    tx({ id: "b", kind: "transfer_out", amount: -20000 }),
    // Existing transfers keep the old rule: moving money between own accounts.
    tx({ id: "c", kind: "transfer", amount: -70000 }),
    tx({ id: "d", kind: "card_payment", amount: -9000 }),
  ]);
  assert.equal(totals.expenses, 25000);
  assert.equal(totals.balance, -25000);
});

test("gastos esporádicos é uma categoria padrão e entra em casas antigas antes de Outros", () => {
  assert.ok(emptyState().categories.some((c) => c.id === "sporadic"));
  const old = categories.filter((c) => c.id !== "sporadic");
  const merged = withDefaultCategories(old);
  assert.deepEqual(merged.map((c) => c.id).slice(-3), [
    "income",
    "sporadic",
    "other",
  ]);
  assert.equal(withDefaultCategories(merged), merged);
  const custom = [...categories, { id: "pets", name: "Pets", color: "#fff" }];
  assert.equal(withDefaultCategories(custom), custom);
});
