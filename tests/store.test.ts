import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
const { db } = await import("../lib/db");
const { membership, insertTransactions, readStateWithIds } =
  await import("../lib/store");
const { demoState } = await import("../lib/domain");
test("membros só leem lançamentos próprios e compartilhados e dedup persistente", async () => {
  // Owned by Better Auth in the app; the store reads members' names from it.
  db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY,name TEXT)');
  db.prepare('INSERT INTO "user" VALUES (?,?)').run("u1", "Ana");
  db.prepare('INSERT INTO "user" VALUES (?,?)').run("u2", "Bruno");
  db.prepare('INSERT INTO "user" VALUES (?,?)').run("u3", "Convidado");
  db.prepare("INSERT INTO household VALUES (?,?)").run("home", "Casa");
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("u1", "home", 1);
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("u2", "home", 2);
  db.prepare("INSERT INTO household_guest VALUES (?,?)").run("u3", "home");
  const a = (await membership("u1"))!,
    b = (await membership("u2"))!;
  const tx = demoState().transactions[0];
  await insertTransactions(a, [
    { ...tx, id: "a", description: "Privado A", owner: "me" },
  ]);
  await insertTransactions(b, [
    { ...tx, id: "b", description: "Privado B", owner: "me" },
  ]);
  assert.equal(
    await insertTransactions(a, [
      { ...tx, id: "c", description: "Casa", owner: "shared" },
    ]),
    1,
  );
  assert.equal(
    await insertTransactions(a, [
      { ...tx, id: "d", description: "Casa", owner: "shared" },
    ]),
    0,
  );
  assert.deepEqual(
    (await readStateWithIds(a)).transactions.map((t) => t.description).sort(),
    ["Casa", "Privado A"],
  );
  assert.deepEqual(
    (await readStateWithIds(b)).transactions.map((t) => t.description).sort(),
    ["Casa", "Privado B"],
  );
  const guest = (await membership("u3"))!;
  assert.equal(guest.slot, 0);
  assert.equal((await readStateWithIds(guest)).viewerSlot, 0);
  assert.deepEqual(
    (await readStateWithIds(guest)).members?.map((m) => m.slot),
    [1, 2],
  );
  await insertTransactions(guest, [
    { ...tx, id: "guest-private", description: "Privado C", owner: "me" },
    { ...tx, id: "guest-shared", description: "Casa do convidado", owner: "shared" },
  ]);
  assert.deepEqual(
    (await readStateWithIds(guest)).transactions.map((t) => t.description).sort(),
    ["Casa", "Casa do convidado", "Privado C"],
  );
  assert.ok(
    !(await readStateWithIds(a)).transactions.some(
      (t) => t.description === "Privado C",
    ),
  );
  assert.ok(
    (await readStateWithIds(b)).transactions.some(
      (t) => t.description === "Casa do convidado",
    ),
  );
  assert.throws(() =>
    db.prepare("INSERT INTO member VALUES (?,?,?)").run("u3", "home", 3),
  );
  assert.equal(await membership("intruder"), undefined);
});

test("restauração por identidade bancária recupera tombstones mesmo quando o ID da cópia é diferente", async () => {
  const { transaction } = await import("../lib/db"),
    { restoreTransactions, setDeleted } = await import("../lib/store");
  const a = (await membership("u1"))!,
    row = {
      id: "old-backup-id",
      date: "2026-11-03",
      description: "Restaurar",
      amount: -1000,
      category: "other",
      owner: "me" as const,
      account: "Restore test",
      externalId: "stable-bank-id",
    };
  await insertTransactions(a, [row]);
  const original = (await readStateWithIds(a)).transactions.find(
    (t) => t.externalId === "stable-bank-id",
  )!;
  assert.notEqual(original.id, row.id);
  await setDeleted(a, original.id, true);
  await transaction((c) => restoreTransactions(a, [row], c));
  assert.equal(
    (await readStateWithIds(a)).transactions.filter(
      (t) => t.externalId === "stable-bank-id",
    ).length,
    1,
  );
  await setDeleted(a, original.id, true);
  await transaction((c) => restoreTransactions(a, [row], c));
  assert.equal(
    (await readStateWithIds(a)).transactions.filter(
      (t) => t.externalId === "stable-bank-id",
    ).length,
    1,
  );
});

test("configuração restaurada preserva categorias e cartões adicionais que podem ter referências privadas", async () => {
  const { restoreConfiguration } = await import("../lib/store"),
    { emptyPlanning } = await import("../lib/planning"),
    { emptyState } = await import("../lib/domain");
  const current = emptyState();
  current.categories.push({
    id: "later",
    name: "Criada depois",
    color: "#123456",
  });
  current.planning = emptyPlanning();
  current.planning.cards.push({
    id: "later-card",
    name: "Cartão posterior",
    closingDay: 20,
    dueDay: 5,
    limit: 10000,
  });
  const old = emptyState();
  old.planning = emptyPlanning();
  const restored = restoreConfiguration(current, old);
  assert.ok(restored.categories.some((c) => c.id === "later"));
  assert.ok(restored.planning?.cards.some((c) => c.id === "later-card"));
});
