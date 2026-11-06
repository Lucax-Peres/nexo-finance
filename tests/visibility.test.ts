import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
const { db, transaction } = await import("../lib/db");
const {
  membership,
  insertTransactions,
  readStateWithIds,
  setDeleted,
  setTransactionOwner,
} = await import("../lib/store");
const { recordChanges, listHistory, undoHistory, HistoryConflict } =
  await import("../lib/history");
import type { Membership } from "../lib/store";
import type { Transaction } from "../lib/domain";

db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY,name TEXT)');
db.prepare("INSERT INTO household VALUES (?,?)").run("home", "Casa");
db.prepare("INSERT INTO member VALUES (?,?,?)").run("a", "home", 1);
db.prepare("INSERT INTO member VALUES (?,?,?)").run("b", "home", 2);
const a = (await membership("a"))!,
  b = (await membership("b"))!;

let sequence = 0;
const entry = (description: string, owner: "me" | "shared"): Transaction => ({
  id: "ignored",
  date: "2026-11-03",
  description,
  amount: -1000 - sequence++,
  category: "other",
  owner,
  account: "Conta",
});
const find = async (member: Membership, description: string) =>
  (await readStateWithIds(member)).transactions.find(
    (t) => t.description === description,
  );
// Same path as the API route: move inside a transaction and record it in the history.
const move = (member: Membership, tx: Transaction, owner: "me" | "shared") =>
  transaction(async (connection) => {
    const before = await readStateWithIds(member, connection);
    const moved = await setTransactionOwner(member, tx, owner, connection);
    await recordChanges(
      member,
      before,
      await readStateWithIds(member, connection),
      "visibility",
      connection,
    );
    return moved;
  });
// Entries written in the same millisecond have no stable order, so match by description.
const latestUndo = async (member: Membership, description: string) =>
  (await listHistory(member)).find(
    (e) => e.action === "visibility" && e.description === description,
  )!;

test("pessoal vira compartilhado sem trocar de identificador e o outro membro passa a ver", async () => {
  const tx = entry("Pessoal para casa", "me");
  await insertTransactions(a, [tx]);
  const stored = (await find(a, tx.description))!;
  assert.equal(await find(b, tx.description), undefined);
  assert.equal(await move(a, stored, "shared"), true);
  const seen = (await find(b, tx.description))!;
  assert.equal(seen.owner, "shared");
  assert.equal(seen.id, stored.id);
  assert.equal(seen.amount, tx.amount);
});

test("compartilhado vira pessoal de quem alterou e some para o outro membro", async () => {
  const tx = entry("Casa para pessoal", "shared");
  await insertTransactions(a, [tx]);
  const stored = (await find(b, tx.description))!;
  assert.equal(await move(b, stored, "me"), true);
  assert.equal((await find(b, tx.description))!.owner, "me");
  assert.equal(await find(a, tx.description), undefined);
});

test("membro não altera lançamento pessoal do outro, mesmo conhecendo o identificador", async () => {
  const tx = entry("Segredo de A", "me");
  await insertTransactions(a, [tx]);
  const stored = (await find(a, tx.description))!;
  await transaction((c) => setTransactionOwner(b, stored, "shared", c));
  assert.equal((await find(a, tx.description))!.owner, "me");
  assert.equal(await find(b, tx.description), undefined);
});

test("reimportar depois da mudança continua reconhecendo a duplicata", async () => {
  const tx = entry("Extrato movido", "me");
  await insertTransactions(a, [tx]);
  await move(a, (await find(a, tx.description))!, "shared");
  assert.equal(await insertTransactions(a, [{ ...tx, owner: "shared" }]), 0);
  assert.equal(await insertTransactions(b, [{ ...tx, owner: "shared" }]), 0);
});

test("lançamento ativo igual bloqueia a mudança sem alterar nada", async () => {
  const tx = entry("Duplicado ativo", "me");
  await insertTransactions(a, [tx, { ...tx, owner: "shared" }]);
  const personal = (await readStateWithIds(a)).transactions.find(
    (t) => t.description === tx.description && t.owner === "me",
  )!;
  assert.equal(await move(a, personal, "shared"), false);
  const copies = (await readStateWithIds(a)).transactions.filter(
    (t) => t.description === tx.description,
  );
  assert.deepEqual(copies.map((t) => t.owner).sort(), ["me", "shared"]);
});

test("lançamento igual já excluído não bloqueia, como depois de apagar e relançar", async () => {
  const tx = entry("Apagado e relançado", "me");
  await insertTransactions(a, [tx]);
  const deleted = (await find(a, tx.description))!;
  await setDeleted(a, deleted.id, true);
  await insertTransactions(a, [{ ...tx, owner: "shared" }]);
  const current = (await find(a, tx.description))!;
  assert.equal(current.owner, "shared");
  assert.equal(await move(a, current, "me"), true);
  assert.equal((await find(a, tx.description))!.owner, "me");
  assert.equal(await find(b, tx.description), undefined);
  // The deleted entry can still be restored.
  await setDeleted(a, deleted.id, false);
  assert.equal(
    (await readStateWithIds(a)).transactions.filter(
      (t) => t.description === tx.description,
    ).length,
    2,
  );
});

test("desfazer devolve a visibilidade, a identidade e a privacidade", async () => {
  const tx = entry("Compartilhado por engano", "me");
  await insertTransactions(a, [tx]);
  await move(a, (await find(a, tx.description))!, "shared");
  assert.ok(await find(b, tx.description));
  const undo = await latestUndo(a, tx.description);
  await transaction((c) => undoHistory(a, undo.id, c));
  assert.equal((await find(a, tx.description))!.owner, "me");
  assert.equal(await find(b, tx.description), undefined);
  assert.equal(await insertTransactions(a, [tx]), 0);
});

test("histórico da mudança de pessoal para compartilhado continua privado do autor", async () => {
  const tx = entry("Histórico privado", "me");
  await insertTransactions(a, [tx]);
  await move(a, (await find(a, tx.description))!, "shared");
  const history = await listHistory(a);
  const own = history.find((e) => e.description === tx.description)!;
  assert.ok(own);
  assert.ok(
    !(await listHistory(b)).some((e) => e.description === tx.description),
  );
  await assert.rejects(() => transaction((c) => undoHistory(b, own.id, c)));
  assert.equal((await find(a, tx.description))!.owner, "shared");
});

test("outro membro vê o registro de quando um compartilhado vira pessoal, mas não o desfaz", async () => {
  const tx = entry("Retirado da casa", "shared");
  await insertTransactions(a, [tx]);
  await move(a, (await find(a, tx.description))!, "me");
  const record = (await listHistory(b)).find(
    (e) => e.description === tx.description,
  )!;
  assert.equal(record.action, "visibility");
  await assert.rejects(
    () => transaction((c) => undoHistory(b, record.id, c)),
    HistoryConflict,
  );
  assert.equal((await find(a, tx.description))!.owner, "me");
  assert.equal(await find(b, tx.description), undefined);
});

test("desfazer é recusado por inteiro quando já existe um igual na visibilidade anterior", async () => {
  const tx = entry("Conflito ao desfazer", "me");
  await insertTransactions(a, [tx]);
  await move(a, (await find(a, tx.description))!, "shared");
  const undo = await latestUndo(a, tx.description);
  await insertTransactions(a, [tx]);
  await assert.rejects(
    () => transaction((c) => undoHistory(a, undo.id, c)),
    HistoryConflict,
  );
  const copies = (await readStateWithIds(a)).transactions.filter(
    (t) => t.description === tx.description,
  );
  assert.deepEqual(copies.map((t) => t.owner).sort(), ["me", "shared"]);
});
