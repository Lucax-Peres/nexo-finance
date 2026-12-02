import Database from "better-sqlite3";
import { Pool, type PoolClient } from "pg";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const globals = globalThis as unknown as {
  nexoDb?: Database.Database;
  nexoPool?: Pool;
  nexoSchema?: Promise<void>;
};
function sqlite() {
  if (process.env.VERCEL)
    throw Error(
      "A hospedagem exige DATABASE_URL PostgreSQL. SQLite não é persistente na Vercel.",
    );
  if (!globals.nexoDb) {
    const path = process.env.DATABASE_PATH || "./data/nexo.sqlite";
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    globals.nexoDb = new Database(path);
    globals.nexoDb.pragma("journal_mode = WAL");
    globals.nexoDb.pragma("foreign_keys = ON");
  }
  return globals.nexoDb;
}
export function getAuthDatabase() {
  if (!process.env.DATABASE_URL) return sqlite();
  return (globals.nexoPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  }));
}
// Retained for local scripts and isolated SQLite tests; cloud code uses query/execute.
export const db =
  process.env.DATABASE_URL || process.env.VERCEL
    ? (undefined! as Database.Database)
    : sqlite();
const passkeySchema = `
 CREATE TABLE IF NOT EXISTS "passkey" ("id" TEXT PRIMARY KEY, "name" TEXT, "publicKey" TEXT NOT NULL, "userId" TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE, "credentialID" TEXT NOT NULL, "counter" INTEGER NOT NULL, "deviceType" TEXT NOT NULL, "backedUp" BOOLEAN NOT NULL, "transports" TEXT, "createdAt" TIMESTAMPTZ, "aaguid" TEXT);
 CREATE INDEX IF NOT EXISTS "passkey_userId_idx" ON "passkey" ("userId");
 CREATE INDEX IF NOT EXISTS "passkey_credentialID_idx" ON "passkey" ("credentialID");
`;
const schema = `
 CREATE TABLE IF NOT EXISTS household (id TEXT PRIMARY KEY, name TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS member (user_id TEXT PRIMARY KEY, household_id TEXT NOT NULL REFERENCES household(id), slot INTEGER NOT NULL CHECK(slot IN (1,2)), UNIQUE(household_id,slot));
 CREATE TABLE IF NOT EXISTS household_guest (user_id TEXT PRIMARY KEY, household_id TEXT NOT NULL UNIQUE REFERENCES household(id));
 CREATE TABLE IF NOT EXISTS calendar_feed (user_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS household_settings (household_id TEXT PRIMARY KEY REFERENCES household(id), payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS finance_transaction (id TEXT PRIMARY KEY, household_id TEXT NOT NULL REFERENCES household(id), owner_id TEXT, fingerprint TEXT NOT NULL, payload TEXT NOT NULL, deleted_at BIGINT NOT NULL DEFAULT 0, UNIQUE(household_id, fingerprint));
 CREATE TABLE IF NOT EXISTS finance_secret(id TEXT PRIMARY KEY,payload TEXT NOT NULL,updated_at BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS finance_preferences(user_id TEXT PRIMARY KEY,household_id TEXT NOT NULL REFERENCES household(id),payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS finance_audit(id TEXT PRIMARY KEY,household_id TEXT NOT NULL REFERENCES household(id),owner_id TEXT,actor_id TEXT NOT NULL,action TEXT NOT NULL,created_at BIGINT NOT NULL,payload TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS audit_scope ON finance_audit(household_id,owner_id,created_at);
 CREATE TABLE IF NOT EXISTS finance_backup(id TEXT PRIMARY KEY,household_id TEXT NOT NULL REFERENCES household(id),user_id TEXT NOT NULL,created_at BIGINT NOT NULL,path TEXT NOT NULL,kind TEXT NOT NULL,UNIQUE(user_id,kind,id));
 CREATE TABLE IF NOT EXISTS finance_jobs(id TEXT PRIMARY KEY,completed_at BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS profile_photo(user_id TEXT PRIMARY KEY,household_id TEXT NOT NULL REFERENCES household(id),content_type TEXT NOT NULL,data TEXT NOT NULL,updated_at BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS finance_receipt(id TEXT PRIMARY KEY,household_id TEXT NOT NULL REFERENCES household(id),user_id TEXT NOT NULL,content_type TEXT NOT NULL,data TEXT NOT NULL,created_at BIGINT NOT NULL);
 CREATE TABLE IF NOT EXISTS push_subscription(endpoint TEXT PRIMARY KEY,user_id TEXT NOT NULL,household_id TEXT NOT NULL REFERENCES household(id),payload TEXT NOT NULL,created_at BIGINT NOT NULL);
 CREATE INDEX IF NOT EXISTS tx_household_owner ON finance_transaction(household_id,owner_id);
`;
if (db) {
  db.exec(schema);
  if (
    !(db.pragma("table_info(finance_transaction)") as { name: string }[]).some(
      (c) => c.name === "deleted_at",
    )
  )
    db.exec(
      "ALTER TABLE finance_transaction ADD COLUMN deleted_at BIGINT NOT NULL DEFAULT 0",
    );
}
export async function initializeDatabase() {
  if (!process.env.DATABASE_URL) {
    getAuthDatabase();
    return;
  }
  if (!globals.nexoSchema)
    globals.nexoSchema = (async () => {
      const pool = getAuthDatabase() as Pool;
      await pool.query(schema);
      await pool.query(
        "ALTER TABLE finance_transaction ADD COLUMN IF NOT EXISTS deleted_at BIGINT NOT NULL DEFAULT 0",
      );
      // Better Auth's passkey table (Face ID, fingerprint). Production does not
      // run the migration script, so it is created here with the same columns.
      // It needs the "user" table: on a database not yet prepared by
      // `npm run setup` this step waits for it instead of blocking the rest.
      await pool.query(passkeySchema).catch(() => undefined);
    })().catch((error) => {
      globals.nexoSchema = undefined;
      throw error;
    });
  await globals.nexoSchema;
}
export type Connection = PoolClient | Database.Database;
function postgresSQL(sql: string) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}
export async function query<T>(
  sql: string,
  params: (string | number | null)[] = [],
  connection?: Connection,
): Promise<T[]> {
  await initializeDatabase();
  if (process.env.DATABASE_URL)
    return (
      await ((connection ?? getAuthDatabase()) as Pool).query(
        postgresSQL(sql),
        params,
      )
    ).rows;
  return ((connection as Database.Database) ?? db)
    .prepare(sql)
    .all(...params) as T[];
}
export async function execute(
  sql: string,
  params: (string | number | null)[] = [],
  connection?: Connection,
): Promise<number> {
  await initializeDatabase();
  if (process.env.DATABASE_URL)
    return (
      (
        await ((connection ?? getAuthDatabase()) as Pool).query(
          postgresSQL(sql),
          params,
        )
      ).rowCount ?? 0
    );
  return ((connection as Database.Database) ?? db).prepare(sql).run(...params)
    .changes;
}
let queue = Promise.resolve();
export async function transaction<T>(
  fn: (connection: Connection) => Promise<T>,
): Promise<T> {
  await initializeDatabase();
  if (process.env.DATABASE_URL) {
    const client = await (getAuthDatabase() as Pool).connect();
    try {
      await client.query("BEGIN");
      const result = await fn(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  // No awaits that perform network work belong inside a SQLite transaction.
  const previous = queue;
  let release!: () => void;
  queue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    db.exec("BEGIN IMMEDIATE");
    const result = await fn(db);
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  } finally {
    release();
  }
}
export async function closeDatabase() {
  if (globals.nexoPool) {
    await globals.nexoPool.end();
    globals.nexoPool = undefined;
    globals.nexoSchema = undefined;
  }
}
