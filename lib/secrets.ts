import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
function key() {
  const value = Buffer.from(
    process.env.BACKUP_ENCRYPTION_KEY ?? "",
    "base64url",
  );
  if (value.length !== 32) throw Error("Chave privada indisponível.");
  return value;
}
export function encryptSecret(value: unknown, purpose: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(purpose));
  return JSON.stringify({
    version: 1,
    iv: iv.toString("base64url"),
    data: Buffer.concat([
      cipher.update(JSON.stringify(value), "utf8"),
      cipher.final(),
    ]).toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
  });
}
export function decryptSecret(text: string, purpose: string): unknown {
  const data = JSON.parse(text);
  if (data.version !== 1) throw Error("Versão inválida.");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    Buffer.from(data.iv, "base64url"),
  );
  decipher.setAAD(Buffer.from(purpose));
  decipher.setAuthTag(Buffer.from(data.tag, "base64url"));
  return JSON.parse(
    Buffer.concat([
      decipher.update(Buffer.from(data.data, "base64url")),
      decipher.final(),
    ]).toString("utf8"),
  );
}
