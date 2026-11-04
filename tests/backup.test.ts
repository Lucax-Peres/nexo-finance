import { test } from "node:test";
import assert from "node:assert/strict";
import { encryptBackup, decryptBackup, backupStateSchema } from "../lib/backup";
import { emptyState } from "../lib/domain";
test("backup criptografado restaura os dados; senha incorreta e adulteração falham", async () => {
  const state = emptyState();
  state.transactions.push({
    id: "test",
    date: "2026-11-03",
    description: "Dado privado",
    amount: -12345,
    category: "other",
    owner: "me",
    account: "Conta",
  });
  const password = "Backup-only-long-password";
  const text = await encryptBackup(state, password);
  assert.ok(!text.includes("Dado privado"));
  assert.deepEqual(await decryptBackup(text, password), state);
  await assert.rejects(() => decryptBackup(text, "Incorrect-long-password"));
  const corrupt = JSON.parse(text);
  corrupt.data = (corrupt.data[0] === "A" ? "B" : "A") + corrupt.data.slice(1);
  await assert.rejects(() => decryptBackup(JSON.stringify(corrupt), password));
});
test("backup recusa dados do outro membro e referências de categoria inexistentes", () => {
  const state = emptyState();
  state.transactions.push({
    id: "test",
    date: "2026-11-03",
    description: "Inválido",
    amount: 100,
    category: "other",
    owner: "partner",
    account: "Conta",
  });
  assert.equal(backupStateSchema.safeParse(state).success, false);
  state.transactions[0].owner = "me";
  state.transactions[0].category = "missing";
  assert.equal(backupStateSchema.safeParse(state).success, false);
});
