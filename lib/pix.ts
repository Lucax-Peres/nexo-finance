import { z } from "zod";

/**
 * Pix for the couple's settlement: each member's key, validated and written
 * the way the DICT stores it, and the static BR Code ("Pix copia e cola")
 * that pays an exact amount to it, as the Banco Central's "Manual de Padrões
 * para Iniciação do Pix" describes it (EMV QRCPS-MPM fields with a CRC16).
 */
export type PixKeyType = "cpf" | "cnpj" | "phone" | "email" | "evp";
export type PixKey = { type: PixKeyType; key: string };

export const pixTypeLabel: Record<PixKeyType, string> = {
  cpf: "CPF",
  cnpj: "CNPJ",
  phone: "Celular",
  email: "E-mail",
  evp: "Chave aleatória",
};

const cpfValid = (d: string) => {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(d[i]) * (length + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(d[9]) && check(10) === Number(d[10]);
};

/** Numeric CNPJ, and the alphanumeric one issued from July 2026 (letters count as their code minus 48). */
const cnpjValid = (v: string) => {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(v) || /^(\d)\1{13}$/.test(v)) return false;
  const check = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++)
      sum += (v.charCodeAt(i) - 48) * (((length - 1 - i) % 8) + 2);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return check(12) === Number(v[12]) && check(13) === Number(v[13]);
};

const emailPattern =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const evpPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Reads a key as typed ("529.982.247-25", "+55 (65) 99999-8888", an e-mail
 * or a random key) and returns it normalized, or what is wrong with it.
 */
export function parsePixKey(input: string): PixKey | { error: string } {
  const text = input.trim();
  if (!text) return { error: "Informe a chave Pix." };
  if (text.includes("@")) {
    const key = text.toLowerCase();
    return key.length <= 77 && emailPattern.test(key)
      ? { type: "email", key }
      : { error: "Confira o e-mail." };
  }
  if (evpPattern.test(text.toLowerCase()))
    return { type: "evp", key: text.toLowerCase() };
  const digits = text.replace(/\D/g, "");
  // A phone key always carries the country code: +55, area code and number.
  if (
    text.startsWith("+") ||
    (/^55\d{10,11}$/.test(digits) && !/[./]/.test(text))
  ) {
    return /^55[1-9][0-9]\d{8,9}$/.test(digits)
      ? { type: "phone", key: `+${digits}` }
      : { error: "Use o celular com +55 e o DDD, como +55 65 99999-8888." };
  }
  const plain = text.toUpperCase().replace(/[\s.\-/]/g, "");
  if (/^\d{11}$/.test(plain))
    return cpfValid(plain)
      ? { type: "cpf", key: plain }
      : {
          error: "Confira o CPF. Se for celular, comece com +55 e o DDD.",
        };
  if (/^[0-9A-Z]{14}$/.test(plain))
    return cnpjValid(plain)
      ? { type: "cnpj", key: plain }
      : { error: "Confira o CNPJ." };
  return {
    error:
      "Use CPF, CNPJ, e-mail, celular com +55 ou a chave aleatória do banco.",
  };
}

/** A key as people read it: "529.982.247-25", "+55 (65) 99999-8888". */
export function formatPixKey({ type, key }: PixKey) {
  if (type === "cpf")
    return key.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (type === "cnpj")
    return key.replace(
      /^(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})$/,
      "$1.$2.$3/$4-$5",
    );
  if (type === "phone")
    return key.replace(/^\+55(\d{2})(\d{4,5})(\d{4})$/, "+55 ($1) $2-$3");
  return key;
}

/** Stored as typed by the app (already normalized): anything else is refused. */
export const pixKeyValue = z
  .string()
  .max(77)
  .refine((v) => {
    const parsed = parsePixKey(v);
    return "key" in parsed && parsed.key === v;
  }, "Chave Pix inválida.");
/** Each member's key, a household setting both members see. */
export const pixKeySchema = z.object({
  slot: z.union([z.literal(1), z.literal(2)]),
  key: pixKeyValue,
  // The BR Code carries the receiver's city; optional, "BRASIL" otherwise.
  city: z.string().trim().max(40).optional(),
});
export type PixKeyEntry = z.infer<typeof pixKeySchema>;
export const pixKeysSchema = z
  .array(pixKeySchema)
  .max(2)
  .refine(
    (keys) => new Set(keys.map((k) => k.slot)).size === keys.length,
    "Uma chave por pessoa.",
  );

/** The entry of `slot` with its type, or null when that member has none. */
export function pixKeyOf(keys: PixKeyEntry[] | undefined, slot: 1 | 2) {
  const entry = keys?.find((k) => k.slot === slot);
  if (!entry) return null;
  const parsed = parsePixKey(entry.key);
  return "key" in parsed ? { ...entry, type: parsed.type } : null;
}

/**
 * Name and city as the BR Code allows them: no accents, only letters, digits
 * and spaces, cut to the field's size (25 for the name, 15 for the city).
 */
export function pixText(value: string, max: number) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

/** CRC16-CCITT (polynomial 0x1021, start 0xFFFF), as four uppercase hex digits. */
export function crc16(text: string) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** One EMV field: id, two-digit length and value. */
const field = (id: string, value: string) =>
  `${id}${String(value.length).padStart(2, "0")}${value}`;

/**
 * The static BR Code ("Pix copia e cola") paying `amount` cents to `key`.
 * Without an amount the payer types it. `txid` "***" means no identifier.
 */
export function pixPayload({
  key,
  name,
  city,
  amount,
  txid = "***",
}: {
  key: string;
  name: string;
  city?: string;
  amount?: number;
  txid?: string;
}) {
  if (amount !== undefined && (!Number.isInteger(amount) || amount <= 0))
    throw Error("Valor do Pix inválido.");
  const body =
    field("00", "01") +
    field("26", field("00", "br.gov.bcb.pix") + field("01", key)) +
    field("52", "0000") +
    field("53", "986") +
    (amount ? field("54", (amount / 100).toFixed(2)) : "") +
    field("58", "BR") +
    field("59", pixText(name, 25) || "Recebedor") +
    field("60", pixText(city ?? "", 15) || "BRASIL") +
    field("62", field("05", txid)) +
    "6304";
  return body + crc16(body);
}
