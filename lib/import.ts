import Papa from "papaparse";
import {
  classify,
  dateSchema,
  normalize,
  transactionSchema,
  type Transaction,
  type Rule,
} from "./domain";

export function parseAmount(raw: unknown): number {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) throw Error("Valor inválido");
    return Math.round(raw * 100);
  }
  let s = String(raw ?? "")
    .trim()
    .replace(/R\$|\s/g, "");
  const negative = /^\(.*\)$/.test(s);
  s = s.replace(/[()]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) throw Error(`Valor inválido: ${raw}`);
  const n = Number(s);
  if (!Number.isFinite(n)) throw Error("Valor inválido");
  return Math.round(n * 100) * (negative ? -1 : 1);
}
export function parseDate(raw: unknown): string {
  if (raw instanceof Date)
    return dateSchema.parse(raw.toISOString().slice(0, 10));
  const s = String(raw ?? "").trim();
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const ofx = s.match(/^(\d{4})(\d{2})(\d{2})/);
  return dateSchema.parse(
    br
      ? `${br[3]}-${br[2]}-${br[1]}`
      : ofx
        ? `${ofx[1]}-${ofx[2]}-${ofx[3]}`
        : s.slice(0, 10),
  );
}
export type Options = {
  owner: Transaction["owner"];
  account: string;
  rules: Rule[];
};
function make(
  date: unknown,
  description: unknown,
  amount: unknown,
  id: unknown,
  options: Options,
  balance?: unknown,
): Transaction {
  const desc = String(description ?? "").trim();
  return transactionSchema.parse({
    id: crypto.randomUUID(),
    date: parseDate(date),
    description: desc,
    amount: parseAmount(amount),
    category: classify(desc, options.rules),
    owner: options.owner,
    account: options.account,
    externalId: id ? String(id).trim() : undefined,
    statementBalance:
      balance === undefined || balance === null || balance === ""
        ? undefined
        : parseAmount(balance),
  });
}
export type ColumnMapping = {
  date: number;
  description: number;
  amount: number;
  id?: number;
  balance?: number;
};
export function detectColumns(row: unknown[]): ColumnMapping | null {
  const headers = row.map((v) =>
    normalize(String(v ?? ""))
      .replace(/\s*\(r\$\)\s*/g, "")
      .trim(),
  );
  const index = (names: string[]) =>
    headers.findIndex((v) => names.includes(v));
  const date = index([
    "data",
    "date",
    "dtposted",
    "data do lancamento",
    "data de lancamento",
    "data lancamento",
    "data da transacao",
    "data de compra",
  ]);
  const description = index([
    "descricao",
    "description",
    "historico",
    "memo",
    "lancamento",
    "detalhes",
    "estabelecimento",
    "titulo",
  ]);
  const amount = index([
    "valor",
    "amount",
    "trnamt",
    "valor da transacao",
    "valor do lancamento",
    "valor em reais",
  ]);
  const id = index([
    "id",
    "fitid",
    "identificador",
    "identificador da transacao",
  ]);
  const balance = index([
    "saldo",
    "saldo apos lancamento",
    "saldo do lancamento",
    "balance",
  ]);
  return date < 0 || description < 0 || amount < 0
    ? null
    : {
        date,
        description,
        amount,
        id: id < 0 ? undefined : id,
        balance: balance < 0 ? undefined : balance,
      };
}
export function findHeaderRow(rows: unknown[][]) {
  return rows.slice(0, 50).findIndex((row) => Boolean(detectColumns(row)));
}
export function parseMappedRows(
  rows: unknown[][],
  options: Options,
  columns: ColumnMapping,
): Transaction[] {
  if (rows.length < 2) throw Error("Arquivo vazio ou sem lançamentos.");
  if (rows.length > 5001)
    throw Error("Limite de 5.000 lançamentos por arquivo.");
  const required = [columns.date, columns.description, columns.amount];
  if (
    new Set(required).size !== 3 ||
    required.some(
      (i) => !Number.isInteger(i) || i < 0 || i >= rows[0].length,
    ) ||
    [columns.id, columns.balance].some(
      (index) =>
        index !== undefined &&
        (!Number.isInteger(index) ||
          index < 0 ||
          index >= rows[0].length ||
          required.includes(index)),
    ) ||
    (columns.id !== undefined && columns.id === columns.balance)
  )
    throw Error(
      "Selecione colunas diferentes para data, descrição, valor e ID.",
    );
  const headers = rows[0].map((value) => normalize(String(value ?? "")));
  return rows.slice(1).flatMap((row, i) => {
    if (!row.some((v) => v !== "" && v != null)) return [];
    try {
      const transaction = make(
        row[columns.date],
        row[columns.description],
        row[columns.amount],
        columns.id === undefined ? undefined : row[columns.id],
        options,
        columns.balance === undefined ? undefined : row[columns.balance],
      );
      const metadata: Record<string, unknown> = {};
      for (const [header, key, numeric] of [
        ["tipo nexo", "kind", false],
        ["cartao nexo", "cardId", false],
        ["parcela nexo", "installment", true],
        ["parcelas nexo", "installments", true],
        ["ciclo nexo", "statementMonth", false],
      ] as const) {
        // Files exported under earlier names still say "nexo" or "oikonomos".
        const names = [" oika", " oikonomos", " nexo"].map((n) =>
          header.replace(" nexo", n),
        );
        const index = names
          .map((h) => headers.indexOf(h))
          .find((i) => i >= 0) ?? -1;
        if (
          index >= 0 &&
          row[index] !== undefined &&
          row[index] !== null &&
          row[index] !== ""
        )
          metadata[key] = numeric ? Number(row[index]) : String(row[index]);
      }
      return [transactionSchema.parse({ ...transaction, ...metadata })];
    } catch {
      throw Error(
        `Linha ${i + 2}: data, descrição ou valor inválido. Nenhuma linha foi importada.`,
      );
    }
  });
}
export function parseRows(rows: unknown[][], options: Options) {
  if (rows.length > 5050)
    throw Error("Limite de 5.000 lançamentos por arquivo.");
  if (!rows.length) throw Error("Arquivo vazio ou sem lançamentos.");
  const header = findHeaderRow(rows);
  if (header < 0 && rows.length > 5001)
    throw Error("Limite de 5.000 lançamentos por arquivo.");
  const columns = header < 0 ? null : detectColumns(rows[header]);
  if (!columns)
    throw Error(
      "Use as colunas Data, Descrição e Valor. A coluna ID é opcional.",
    );
  return parseMappedRows(rows.slice(header), options, columns);
}
export function readCSVRows(text: string): unknown[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const separator = clean.match(/^sep=(.)\r?\n/i);
  let delimiter = separator?.[1];
  if (!delimiter) {
    // A statement's account details can be ragged; sniff its table header,
    // then parse the whole CSV so quoted multiline descriptions remain intact.
    for (const line of clean.split(/\r?\n/).slice(0, 50)) {
      delimiter = [";", ",", "\t"].find((candidate) => {
        const parsed = Papa.parse<string[]>(line, { delimiter: candidate });
        return parsed.data[0] && Boolean(detectColumns(parsed.data[0]));
      });
      if (delimiter) break;
    }
  }
  const result = Papa.parse<string[]>(
    separator ? clean.slice(separator[0].length) : clean,
    {
      skipEmptyLines: "greedy",
      ...(delimiter ? { delimiter } : {}),
    },
  );
  if (result.errors.length)
    throw Error("CSV inválido. Verifique as aspas e os separadores.");
  if (result.data.length > 5050)
    throw Error("Limite de 5.000 lançamentos por arquivo.");
  return result.data;
}
export function parseCSV(text: string, options: Options) {
  return parseRows(readCSVRows(text), options);
}
export function parseOFX(text: string, options: Options) {
  const blocks = text.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? [];
  if (!blocks.length)
    throw Error("Nenhum lançamento STMTTRN encontrado no OFX.");
  if (blocks.length > 5000)
    throw Error("Limite de 5.000 lançamentos por arquivo.");
  return blocks.map((block, i) => {
    const get = (tag: string) =>
      block.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"))?.[1].trim();
    try {
      return make(
        get("DTPOSTED"),
        get("MEMO") || get("NAME"),
        get("TRNAMT"),
        get("FITID"),
        options,
      );
    } catch {
      throw Error(
        `Lançamento OFX ${i + 1} inválido. Nenhum lançamento foi importado.`,
      );
    }
  });
}
