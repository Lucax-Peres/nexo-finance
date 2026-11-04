import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, summarize } from "../lib/domain";
test("novo espaço começa vazio e sem limites ou receitas fictícias", () => {
  const state = emptyState();
  assert.equal(state.transactions.length, 0);
  assert.deepEqual(state.budgets, {});
  assert.equal(summarize(state.transactions).income, 0);
  assert.equal(summarize(state.transactions).balance, 0);
  assert(state.categories.length > 0);
  const other = emptyState();
  state.categories[0].name = "Alterada";
  assert.notEqual(state.categories[0].name, other.categories[0].name);
});
