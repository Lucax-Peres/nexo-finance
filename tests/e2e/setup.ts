import { origin } from "./origin";

export default async function setup() {
  if (process.env.DATABASE_URL)
    throw Error(
      "Os testes exigem SQLite isolado. Não carregue credenciais do banco online.",
    );
  process.env.DATABASE_PATH = "./work/e2e.sqlite";
  process.env.BETTER_AUTH_URL = origin;
  process.env.BETTER_AUTH_SECRET =
    "test-only-secret-never-use-outside-isolated-tests-123456789";
  const { db } = await import("../../lib/db");
  const { createAuth } = await import("../../lib/auth");
  const { getMigrations } = await import("better-auth/db/migration");
  const auth = createAuth(true);
  await (await getMigrations(auth.options)).runMigrations();
  db.prepare('DELETE FROM "twoFactor"').run();
  db.prepare('UPDATE "user" SET "twoFactorEnabled"=0').run();
  if (db.prepare("SELECT name FROM sqlite_master WHERE name='rateLimit'").get())
    db.prepare('DELETE FROM "rateLimit"').run();
  db.prepare("DELETE FROM finance_transaction").run();
  db.prepare("DELETE FROM household_settings").run();
  db.prepare("DELETE FROM finance_preferences").run();
  db.prepare("DELETE FROM finance_audit").run();
  db.prepare("DELETE FROM finance_jobs").run();
  if (!db.prepare("SELECT 1 FROM member LIMIT 1").get()) {
    const a = await auth.api.signUpEmail({
      body: {
        email: "test-a@example.test",
        password: "TestOnly-Long-Password-2026",
        name: "Pessoa A",
      },
    });
    const b = await auth.api.signUpEmail({
      body: {
        email: "test-b@example.test",
        password: "TestOnly-Long-Password-2026",
        name: "Pessoa B",
      },
    });
    db.prepare("INSERT INTO household VALUES (?,?)").run(
      "test-house",
      "Casa de teste",
    );
    db.prepare("INSERT INTO member VALUES (?,?,?)").run(
      a.user.id,
      "test-house",
      1,
    );
    db.prepare("INSERT INTO member VALUES (?,?,?)").run(
      b.user.id,
      "test-house",
      2,
    );
  }
  const existingGuest = db
    .prepare('SELECT id FROM "user" WHERE email=?')
    .get("test-c@example.test") as { id: string } | undefined;
  const guest =
    existingGuest ??
    (
      await auth.api.signUpEmail({
        body: {
          email: "test-c@example.test",
          password: "TestOnly-Long-Password-2026",
          name: "Pessoa Convidada",
        },
      })
    ).user;
  db.prepare(
    "INSERT INTO household_guest(user_id,household_id) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING",
  ).run(guest.id, "test-house");
}
