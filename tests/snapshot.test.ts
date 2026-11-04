import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { emptyState } from "../lib/domain";
process.env.BACKUP_ENCRYPTION_KEY = randomBytes(32).toString("base64url");
process.env.DATABASE_PATH = ":memory:";
const { sealSnapshot, openSnapshot } = await import("../lib/snapshots");
const { encryptSecret, decryptSecret } = await import("../lib/secrets");
test("snapshot e credenciais cifradas são vinculados ao destinatário e propósito", () => {
  const state = emptyState(),
    text = sealSnapshot(state, "a");
  assert.deepEqual(openSnapshot(text, "a"), state);
  assert.throws(() => openSnapshot(text, "b"));
  const secret = encryptSecret({ pass: "sensitive-value" }, "smtp:home");
  assert.ok(!secret.includes("sensitive-value"));
  assert.deepEqual(decryptSecret(secret, "smtp:home"), {
    pass: "sensitive-value",
  });
  assert.throws(() => decryptSecret(secret, "other-purpose"));
  const payload = JSON.parse(text);
  payload.tag = Buffer.alloc(16).toString("base64url");
  assert.throws(() => openSnapshot(JSON.stringify(payload), "a"));
});
