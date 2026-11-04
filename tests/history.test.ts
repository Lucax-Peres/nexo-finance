import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
const { db, transaction, execute } = await import("../lib/db");
const { membership, insertTransactions, readStateWithIds } =
  await import("../lib/store");
const { recordChanges, listHistory, undoHistory } =
  await import("../lib/history");
test("histórico protege lançamentos pessoais e reverte o lote da conciliação de forma atômica", async () => {
  db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY,name TEXT)');
  db.prepare("INSERT INTO household VALUES (?,?)").run("home", "Casa");
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("a", "home", 1);
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("b", "home", 2);
  const a = (await membership("a"))!,
    b = (await membership("b"))!;
  const tx = {
    id: "x",
    date: "2026-11-03",
    description: "Pessoal A",
    amount: -1000,
    category: "other",
    owner: "me" as const,
    account: "A",
  };
  await transaction(async (connection) => {
    const before = await readStateWithIds(a, connection);
    await insertTransactions(
      a,
      [tx, { ...tx, id: "y", account: "B", amount: 1000 }],
      connection,
    );
    await recordChanges(
      a,
      before,
      await readStateWithIds(a, connection),
      "transactions",
      connection,
    );
  });
  assert.equal((await listHistory(b)).length, 0);
  const entries = await listHistory(a);
  assert.equal(entries.length, 1);
  await assert.rejects(() =>
    transaction((c) => undoHistory(b, entries[0].id, c)),
  );
  await transaction((c) => undoHistory(a, entries[0].id, c));
  assert.equal((await readStateWithIds(a)).transactions.length, 0);
});

test("reversão de configuração preserva referências de lançamentos pessoais do outro membro", async () => {
  const { saveSettings } = await import("../lib/store");
  const a = (await membership("a"))!,
    b = (await membership("b"))!;
  await transaction(async (connection) => {
    const before = await readStateWithIds(a, connection),
      after = {
        ...before,
        categories: [
          ...before.categories,
          {
            id: "private-reference",
            name: "Categoria compartilhada",
            color: "#123456",
          },
        ],
      };
    await saveSettings(a, after, connection);
    await recordChanges(
      a,
      before,
      await readStateWithIds(a, connection),
      "category",
      connection,
    );
  });
  await insertTransactions(b, [
    {
      id: "hidden",
      date: "2026-11-04",
      description: "Descrição pessoal que não pode aparecer no erro",
      amount: -2500,
      category: "private-reference",
      owner: "me",
      account: "B",
    },
  ]);
  const entry = (await listHistory(a)).find((e) => e.action === "category")!;
  await assert.rejects(
    () => transaction((c) => undoHistory(a, entry.id, c)),
    (error) => {
      assert.ok(error instanceof Error);
      assert.ok(!error.message.includes("Descrição pessoal"));
      return true;
    },
  );
  assert.equal(
    (await readStateWithIds(b)).transactions.filter(
      (t) => t.category === "private-reference",
    ).length,
    1,
  );
});
