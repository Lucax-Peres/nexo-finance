import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
delete process.env.DATABASE_URL;
const { db, transaction } = await import("../lib/db");
const { membership, readStateWithIds, savePreferences, saveSettings } =
  await import("../lib/store");
const { recordChanges, listHistory } = await import("../lib/history");
const {
  bucketOf,
  emptyPersonalBudget,
  personalBudgetSchema,
  personalBudgetSummary,
  plannedAmounts,
} = await import("../lib/personal-budget");
import { emptyState, type Transaction } from "../lib/domain";

const budget = (overrides = {}) => ({
  ...emptyPersonalBudget(),
  income: 500000,
  ...overrides,
});
const tx = (
  id: string,
  amount: number,
  category: string,
  owner: Transaction["owner"] = "me",
  extra: Partial<Transaction> = {},
): Transaction => ({
  id,
  date: "2026-11-05",
  description: id,
  amount,
  category,
  owner,
  account: "Conta",
  ...extra,
});

test("divisão começa em 50/30/20 e as partes sempre somam a renda", () => {
  assert.deepEqual(emptyPersonalBudget().split, {
    needs: 50,
    wants: 30,
    savings: 20,
  });
  assert.deepEqual(
    plannedAmounts(500000, { needs: 50, wants: 30, savings: 20 }),
    {
      needs: 250000,
      wants: 150000,
      savings: 100000,
    },
  );
  const odd = plannedAmounts(333333, { needs: 33, wants: 33, savings: 34 });
  assert.equal(odd.needs + odd.wants + odd.savings, 333333);
});

test("porcentagens precisam somar 100% e a renda não pode ser negativa", () => {
  const ok = budget({ split: { needs: 60, wants: 25, savings: 15 } });
  assert.equal(personalBudgetSchema.safeParse(ok).success, true);
  for (const bad of [
    budget({ split: { needs: 50, wants: 30, savings: 10 } }),
    budget({ split: { needs: 120, wants: -20, savings: 0 } }),
    budget({ split: { needs: 50.5, wants: 29.5, savings: 20 } }),
    budget({ income: -1 }),
  ])
    assert.equal(personalBudgetSchema.safeParse(bad).success, false);
});

test("categorias essenciais começam como necessidade e podem ser trocadas", () => {
  const b = budget();
  assert.equal(bucketOf(b, "home"), "needs");
  assert.equal(bucketOf(b, "food"), "needs");
  assert.equal(bucketOf(b, "leisure"), "wants");
  assert.equal(bucketOf(b, "categoria-criada"), "wants");
  assert.equal(
    bucketOf(budget({ categories: { food: "wants" } }), "food"),
    "wants",
  );
});

test("gastos contam só os pessoais do mês, sem transferências nem fatura", () => {
  const s = emptyState();
  s.transactions = [
    tx("mercado", -30000, "food"),
    tx("cinema", -8000, "leisure"),
    tx("aluguel-casa", -200000, "home", "shared"),
    tx("transferencia", -50000, "other", "me", {
      kind: "transfer",
      reconciliationId: "par",
    }),
    tx("fatura", -40000, "other", "me", { kind: "card_payment" }),
    tx("salario", 500000, "income"),
    tx("mes-passado", -9999, "food", "me", { date: "2026-10-30" }),
  ];
  const only = personalBudgetSummary(s, budget(), "2026-11");
  assert.deepEqual(only.spent, { needs: 30000, wants: 8000 });
  assert.equal(only.left, 500000 - 38000);
  const withShared = personalBudgetSummary(
    s,
    budget({ includeShared: true }),
    "2026-11",
  );
  assert.deepEqual(withShared.spent, { needs: 230000, wants: 8000 });
});

test("orçamento pessoal é privado: o outro membro não lê e ele não entra na casa nem no histórico", async () => {
  db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY,name TEXT)');
  db.prepare("INSERT INTO household VALUES (?,?)").run("home", "Casa");
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("a", "home", 1);
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("b", "home", 2);
  const a = (await membership("a"))!,
    b = (await membership("b"))!;
  const secret = budget({ income: 987654 });
  await transaction(async (connection) => {
    const before = await readStateWithIds(a, connection);
    await savePreferences(a, { personalBudget: secret }, connection);
    const after = await readStateWithIds(a, connection);
    // Saving household settings with the viewer's state must not copy the budget.
    await saveSettings(a, after, connection);
    await recordChanges(a, before, after, "personalBudget", connection);
  });
  assert.deepEqual((await readStateWithIds(a)).personalBudget, secret);
  assert.equal((await readStateWithIds(b)).personalBudget, undefined);
  const household = db
    .prepare("SELECT payload FROM household_settings")
    .all() as { payload: string }[];
  assert.ok(!household.some((r) => r.payload.includes("987654")));
  const audit = db.prepare("SELECT payload FROM finance_audit").all() as {
    payload: string;
  }[];
  assert.ok(!audit.some((r) => r.payload.includes("987654")));
  assert.equal((await listHistory(b)).length, 0);
});

test("preferência salva com formato inválido é ignorada em vez de quebrar a leitura", async () => {
  const a = (await membership("a"))!;
  await savePreferences(a, {
    personalBudget: { income: 100, split: { needs: 90 } },
  });
  assert.equal((await readStateWithIds(a)).personalBudget, undefined);
});
