import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
if (!existsSync(".env.local") && !process.env.DATABASE_URL)
  writeFileSync(
    ".env.local",
    `BETTER_AUTH_SECRET=${randomBytes(48).toString("base64url")}\nBETTER_AUTH_URL=http://127.0.0.1:3000\nDATABASE_PATH=./data/nexo.sqlite\n`,
    { mode: 0o600 },
  );
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
async function main() {
  if (process.env.DATABASE_URL_UNPOOLED)
    process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
  const { auth } = await import("../lib/auth");
  const { getMigrations } = await import("better-auth/db/migration");
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  const { initializeDatabase, closeDatabase } = await import("../lib/db");
  await initializeDatabase();
  await closeDatabase();
  console.log("Banco e autenticação preparados.");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
