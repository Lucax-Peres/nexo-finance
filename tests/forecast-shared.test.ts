import { test } from "node:test";
import assert from "node:assert/strict";
process.env.DATABASE_PATH = ":memory:";
const { db } = await import("../lib/db");
const {
  membership,
  insertTransactions,
  readStateWithIds,
  savePreferences,
  saveSettings,
  saveForecastAssumptions,
} = await import("../lib/store");

const row = (description: string, owner: "shared" | "me", amount = -1000) => ({
  id: description,
  date: "2026-11-03",
  description,
  amount,
  category: "other",
  owner,
  account: "Conta principal",
});

test("previsão do mês: o casal vê os mesmos ajustes da casa; série pessoal desligada continua só de quem desligou", async () => {
  db.exec('CREATE TABLE "user" (id TEXT PRIMARY KEY,name TEXT)');
  db.prepare("INSERT INTO household VALUES (?,?)").run("home", "Casa");
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("a", "home", 1);
  db.prepare("INSERT INTO member VALUES (?,?,?)").run("b", "home", 2);
  const a = (await membership("a"))!,
    b = (await membership("b"))!;
  await insertTransactions(a, [row("Aluguel", "shared"), row("Freela secreto", "me", 5000)]);
  const off = async (m: typeof a) =>
    (await readStateWithIds(m)).forecastAssumptions?.off ?? [];

  // Saved before this change, in A's own preferences: B sees the same forecast.
  await savePreferences(a, { forecastAssumptions: { off: ["daily"] } });
  assert.deepEqual(await off(a), ["daily"]);
  assert.deepEqual(await off(b), ["daily"]);

  // A also switches off a series that only exists in A's personal entries.
  await saveForecastAssumptions(a, ["daily", "in:freela secreto", "out:aluguel"]);
  assert.deepEqual(await off(a), ["daily", "out:aluguel", "in:freela secreto"]);
  assert.deepEqual(await off(b), ["daily", "out:aluguel"]);
  assert.ok(!JSON.stringify(await readStateWithIds(b)).includes("freela"));

  // Saving any other household setting with A's view does not leak the private one.
  await saveSettings(a, await readStateWithIds(a));
  assert.ok(!JSON.stringify(await readStateWithIds(b)).includes("freela"));

  // B turns the day-to-day estimate back on: A's forecast follows.
  await saveForecastAssumptions(b, ["out:aluguel"]);
  assert.deepEqual(await off(a), ["out:aluguel", "in:freela secreto"]);
  assert.deepEqual(await off(b), ["out:aluguel"]);
});
