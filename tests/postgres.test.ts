import { test } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
process.env.DATABASE_URL = "postgresql://isolated-memory-test/nexo";
const memory = newDb(),
  adapter = memory.adapters.createPg();
(globalThis as unknown as { nexoPool: unknown }).nexoPool = new adapter.Pool();
const { execute, closeDatabase } = await import("../lib/db");
const { membership, insertTransactions, readStateWithIds, setDeleted } =
  await import("../lib/store");
test("PostgreSQL: isolamento, deduplicação, exclusão e restauração persistentes", async () => {
  try {
    // Owned by Better Auth in the app; the store reads members' names from it.
    await execute(
      'CREATE TABLE IF NOT EXISTS "user" (id TEXT PRIMARY KEY, name TEXT)',
    );
    await execute('INSERT INTO "user"(id,name) VALUES (?,?),(?,?)', [
      "a",
      "Ana Souza",
      "b",
      "Bruno",
    ]);
    await execute("INSERT INTO household(id,name) VALUES (?,?)", [
      "pg-home",
      "Casa",
    ]);
    await execute(
      "INSERT INTO member(user_id,household_id,slot) VALUES (?,?,?)",
      ["a", "pg-home", 1],
    );
    await execute(
      "INSERT INTO member(user_id,household_id,slot) VALUES (?,?,?)",
      ["b", "pg-home", 2],
    );
    const a = (await membership("a"))!,
      b = (await membership("b"))!;
    const tx = {
      id: "client-id",
      description: "Pessoal A",
      date: "2026-11-03",
      amount: -101,
      category: "other",
      owner: "me" as const,
      account: "Conta",
    };
    assert.equal(await insertTransactions(a, [tx]), 1);
    assert.equal(await insertTransactions(a, [tx]), 0);
    assert.equal((await readStateWithIds(b)).transactions.length, 0);
    // Both members see each other's name (and nothing else) for the settlement screen.
    assert.deepEqual((await readStateWithIds(b)).members, [
      { slot: 1, name: "Ana Souza" },
      { slot: 2, name: "Bruno" },
    ]);
    const saved = (await readStateWithIds(a)).transactions[0];
    assert.equal(await setDeleted(b, saved.id, true), 0);
    assert.equal(await setDeleted(a, saved.id, true), 1);
    assert.equal((await readStateWithIds(a)).transactions.length, 0);
    assert.equal(await insertTransactions(a, [tx]), 0);
    await setDeleted(a, saved.id, false);
    assert.equal((await readStateWithIds(a)).transactions.length, 1);
  } finally {
    await closeDatabase();
  }
});
