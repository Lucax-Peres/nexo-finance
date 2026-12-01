import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import Database from "better-sqlite3";
test("provisionamento cria exatamente dois acessos e recusa reconfiguração", () => {
  mkdirSync("work", { recursive: true });
  const path = `./work/provision-${crypto.randomUUID()}.sqlite`;
  const env = {
    ...process.env,
    DATABASE_PATH: path,
    BETTER_AUTH_SECRET: "isolated-provision-test-secret-12345678901234567890",
    BETTER_AUTH_URL: "http://127.0.0.1:3000",
    NEXO_USER_EMAIL: "first@example.test",
    NEXO_PARTNER_EMAIL: "second@example.test",
    NEXO_USER_PASSWORD: "OnlyForTest-long-password1",
    NEXO_PARTNER_PASSWORD: "OnlyForTest-long-password2",
  };
  execFileSync(process.execPath, ["--import", "tsx", "scripts/setup.ts"], {
    env,
    stdio: "pipe",
  });
  execFileSync(process.execPath, ["--import", "tsx", "scripts/provision.ts"], {
    env,
    stdio: "pipe",
  });
  const db = new Database(path);
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM member").get(), {
    n: 2,
  });
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM user").get(), {
    n: 2,
  });
  assert.throws(() =>
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/provision.ts"],
      { env, stdio: "pipe" },
    ),
  );
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM member").get(), {
    n: 2,
  });
  db.close();
});

test("primeiro e segundo membros podem ser criados antes de um convidado", () => {
  const path = `./work/provision-one-${crypto.randomUUID()}.sqlite`;
  const env = {
    ...process.env,
    DATABASE_PATH: path,
    BETTER_AUTH_SECRET: "isolated-provision-test-secret-12345678901234567890",
    BETTER_AUTH_URL: "http://127.0.0.1:3000",
    NEXO_USER_EMAIL: "solo@example.test",
    NEXO_USER_PASSWORD: "OnlyForTest-long-password1",
    NEXO_PARTNER_EMAIL: "",
    NEXO_PARTNER_PASSWORD: "",
  };
  const run = (script: string, vars = env) =>
    execFileSync(process.execPath, ["--import", "tsx", script], {
      env: vars,
      stdio: "pipe",
    });
  run("scripts/setup.ts");
  run("scripts/provision.ts");
  const db = new Database(path);
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM member").get(), {
    n: 1,
  });
  run("scripts/provision.ts", {
    ...env,
    NEXO_USER_EMAIL: "later@example.test",
  });
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM member").get(), {
    n: 2,
  });
  run("scripts/provision.ts", {
    ...env,
    NEXO_USER_EMAIL: "guest@example.test",
  });
  assert.deepEqual(
    db.prepare("SELECT COUNT(*) AS n FROM household_guest").get(),
    { n: 1 },
  );
  assert.deepEqual(db.prepare("SELECT COUNT(*) AS n FROM user").get(), {
    n: 3,
  });
  assert.throws(() =>
    run("scripts/provision.ts", {
      ...env,
      NEXO_USER_EMAIL: "fourth@example.test",
    }),
  );
  db.close();
});
