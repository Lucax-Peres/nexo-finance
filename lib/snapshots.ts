import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { put, get, del } from "@vercel/blob";
import { execute, query, transaction } from "./db";
import { readStateWithIds, type Membership } from "./store";
import { backupStateSchema } from "./backup";
export function sealSnapshot(value: unknown, userId: string) {
  const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY ?? "", "base64url");
  if (key.length !== 32) throw Error("Chave de backup não configurada.");
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(userId));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return JSON.stringify({
    version: 1,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: body.toString("base64url"),
  });
}
export function openSnapshot(text: string, userId: string) {
  const envelope = JSON.parse(text);
  if (envelope.version !== 1) throw Error("Versão inválida.");
  const key = Buffer.from(process.env.BACKUP_ENCRYPTION_KEY ?? "", "base64url"),
    decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(envelope.iv, "base64url"),
    );
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
  const clear = Buffer.concat([
    decipher.update(Buffer.from(envelope.data, "base64url")),
    decipher.final(),
  ]);
  return backupStateSchema.parse(JSON.parse(clear.toString("utf8")));
}
export function snapshotsConfigured() {
  return Boolean(
    process.env.BACKUP_ENCRYPTION_KEY &&
    (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN),
  );
}
export async function createSnapshot(member: Membership, kind = "manual") {
  if (!snapshotsConfigured())
    throw Error("Armazenamento de backups não configurado.");
  const state = await transaction(async (connection) => {
    if (process.env.DATABASE_URL)
      await query(
        "SELECT id FROM household WHERE id=? FOR UPDATE",
        [member.household_id],
        connection,
      );
    return readStateWithIds(member, connection);
  });
  const id = crypto.randomUUID(),
    created = Date.now(),
    path = `nexo/${member.household_id}/${member.user_id}/${id}.json`;
  await put(
    path,
    sealSnapshot(backupStateSchema.parse(state), member.user_id),
    {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
    },
  );
  try {
    const check = await get(path, { access: "private", useCache: false });
    if (!check || check.statusCode !== 200)
      throw Error("Arquivo de backup indisponível.");
    openSnapshot(await new Response(check.stream).text(), member.user_id);
  } catch (error) {
    try {
      await del(path);
    } catch {
      /* Keep the original verification error. */
    }
    throw error;
  }
  await execute(
    "INSERT INTO finance_backup(id,household_id,user_id,created_at,path,kind) VALUES (?,?,?,?,?,?)",
    [id, member.household_id, member.user_id, created, path, kind],
  );
  // Retain thirty snapshots per member; remove only this member's oldest copies.
  const old = await query<{ id: string; path: string }>(
    "SELECT id,path FROM finance_backup WHERE user_id=? AND household_id=? ORDER BY created_at DESC,id DESC LIMIT 100 OFFSET 30",
    [member.user_id, member.household_id],
  );
  for (const row of old) {
    try {
      await del(row.path);
      await execute("DELETE FROM finance_backup WHERE id=? AND user_id=?", [
        row.id,
        member.user_id,
      ]);
    } catch {
      console.warn(
        "A limpeza de um backup antigo será tentada novamente na próxima execução.",
      );
    }
  }
  return { id, date: created, kind };
}
export async function listSnapshots(member: Membership) {
  return (
    await query<{ id: string; created_at: number | string; kind: string }>(
      "SELECT id,created_at,kind FROM finance_backup WHERE user_id=? AND household_id=? ORDER BY created_at DESC LIMIT 30",
      [member.user_id, member.household_id],
    )
  ).map((r) => ({ id: r.id, date: Number(r.created_at), kind: r.kind }));
}
export async function readSnapshot(member: Membership, id: string) {
  const [row] = await query<{ path: string }>(
    "SELECT path FROM finance_backup WHERE id=? AND user_id=? AND household_id=?",
    [id, member.user_id, member.household_id],
  );
  if (!row) throw Error("Backup não encontrado.");
  const result = await get(row.path, { access: "private" });
  if (!result || result.statusCode !== 200)
    throw Error("Arquivo indisponível.");
  return openSnapshot(await new Response(result.stream).text(), member.user_id);
}
