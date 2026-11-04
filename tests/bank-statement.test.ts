import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseCSV, parseRows, readCSVRows, findHeaderRow } from "../lib/import";
import { parseXLSX, createXLSX } from "../lib/xlsx";
import {
  defaultRules,
  categories,
  deduplicate,
  fingerprint,
  summarize,
} from "../lib/domain";
import { toCSV } from "../lib/export";

const options = {
  owner: "me" as const,
  account: "Conta teste",
  rules: defaultRules,
};
const csv =
  '\uFEFFExtrato de conta corrente\r\nNome;Pessoa de teste\r\nAgência;0001\r\nConta;000000\r\nPeríodo do extrato;25/09/2026 a 24/10/2026\r\n\r\nLançamentos:\r\nData;Descrição;Valor;Saldo\r\n23/10/2026;"Débito no cartão\n23/10 mercado";-18,00;2,00\r\n23/10/2026;"Débito no cartão\n23/10 mercado";-18,00;20,00\r\n23/10/2026;Pix recebido;50,00;38,00';
test("extrato bancário reconhece cabeçalho após identificação e descrições multilinha", () => {
  const raw = readCSVRows(csv);
  assert(findHeaderRow(raw) > 0);
  const rows = parseCSV(csv, options);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].description, "Débito no cartão\n23/10 mercado");
  assert.equal(rows[0].amount, -1800);
  assert.equal(rows[0].statementBalance, 200);
  assert.deepEqual(summarize(rows), {
    income: 5000,
    expenses: 3600,
    balance: 1400,
    savings: 28,
  });
  assert.equal(deduplicate(rows, []).fresh.length, 3);
  assert.equal(deduplicate(rows, rows).duplicates, 3);
});
test("mesmo extrato em XLSX e CSV preserva valores, saldos e chaves de duplicação", async () => {
  const raw = readCSVRows(csv),
    header = findHeaderRow(raw),
    book = new ExcelJS.Workbook(),
    sheet = book.addWorksheet("Extrato");
  for (let i = 0; i < header; i++) sheet.addRow(raw[i]);
  sheet.addRow(raw[header]);
  for (const row of raw.slice(header + 1))
    sheet.addRow([
      row[0],
      row[1],
      Number(String(row[2]).replace(",", ".")),
      Number(String(row[3]).replace(",", ".")),
    ]);
  const rows = await parseXLSX(
      (await book.xlsx.writeBuffer()) as unknown as ArrayBuffer,
      options,
    ),
    original = parseCSV(csv, options);
  assert.deepEqual(rows.map(fingerprint), original.map(fingerprint));
  assert.equal(deduplicate(rows, original).duplicates, 3);
  const excel = await parseXLSX(
    (await createXLSX(rows, categories)) as unknown as ArrayBuffer,
    options,
  );
  const csvAgain = parseCSV(toCSV(rows, categories), options);
  assert.deepEqual(excel.map(fingerprint), rows.map(fingerprint));
  assert.deepEqual(csvAgain.map(fingerprint), rows.map(fingerprint));
});
test("saldo inválido ou linha incompleta impede importação sem descartar silenciosamente movimentos", () => {
  assert.throws(
    () => parseCSV(csv.replace(";2,00", ";saldo inválido"), options),
    /inválido/,
  );
  assert.throws(
    () =>
      parseRows(
        [
          ["Nome", "Teste"],
          ["Data", "Descrição", "Valor", "Saldo"],
          ["23/10/2026", "Compra", "-10,00", "20,00"],
          ["24/10/2026", "Compra inválida", "abc", "30,00"],
        ],
        options,
      ),
    /inválido/,
  );
});
