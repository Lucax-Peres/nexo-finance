import { z } from "zod";
import { categorySchema, transactionSchema } from "./domain";
import { importProfileSchema, settlementSchema } from "./preferences";
import { planningSchema } from "./planning";
export const backupStateSchema = z
  .object({
    transactions: z
      .array(transactionSchema.extend({ owner: z.enum(["me", "shared"]) }))
      .max(5000),
    categories: z.array(categorySchema).min(1).max(200),
    rules: z
      .array(
        z.object({
          id: z.string().max(100),
          keyword: z.string().trim().min(1).max(80),
          category: z.string().max(80),
        }),
      )
      .max(1000),
    budgets: z.record(
      z.string().max(80),
      z.number().int().safe().min(0).max(100000000000),
    ),
    planning: planningSchema.optional(),
    importProfiles: z.array(importProfileSchema).max(50).optional(),
    settlements: z.array(settlementSchema).max(2000).optional(),
  })
  .refine(
    (s) =>
      new Set(s.categories.map((c) => c.id)).size === s.categories.length &&
      s.transactions.every((t) =>
        s.categories.some((c) => c.id === t.category),
      ) &&
      s.rules.every((r) => s.categories.some((c) => c.id === r.category)) &&
      Object.keys(s.budgets).every((id) =>
        s.categories.some((c) => c.id === id),
      ),
    "Referência de categoria inválida.",
  );
const encode = (data: Uint8Array) =>
  btoa(Array.from(data, (b) => String.fromCharCode(b)).join(""));
function decode(text: string) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 12)
    throw Error("Use uma senha de backup com pelo menos 12 caracteres.");
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 310000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function encryptBackup(state: unknown, password: string) {
  const data = backupStateSchema.parse(state),
    salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    new TextEncoder().encode(JSON.stringify(data)),
  );
  return JSON.stringify({
    format: "nexo-encrypted",
    version: 1,
    salt: encode(salt),
    iv: encode(iv),
    data: encode(new Uint8Array(encrypted)),
  });
}
export async function decryptBackup(text: string, password: string) {
  if (text.length > 6000000) throw Error("Backup muito grande.");
  const envelope = z
    .object({
      format: z.literal("nexo-encrypted"),
      version: z.literal(1),
      salt: z.string().max(24),
      iv: z.string().max(16),
      data: z.string().max(6000000),
    })
    .parse(JSON.parse(text));
  const salt = decode(envelope.salt),
    iv = decode(envelope.iv);
  if (salt.length !== 16 || iv.length !== 12) throw Error("Backup inválido.");
  const clear = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    decode(envelope.data),
  );
  return backupStateSchema.parse(JSON.parse(new TextDecoder().decode(clear)));
}
