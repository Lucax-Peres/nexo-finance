import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { toCSV } from "../lib/export";
import { createXLSX, parseXLSX } from "../lib/xlsx";
import {
  parseCSV,
  parseMappedRows,
  detectColumns,
  readCSVRows,
} from "../lib/import";
import { demoState, deduplicate } from "../lib/domain";
test("mapeamento manual aceita nomes de colunas do banco e rejeita seleção repetida", () => {
  const s = demoState(),
    options = { owner: "shared" as const, account: "Teste", rules: s.rules };
  const raw = readCSVRows(
    "Quando;Detalhe da compra;Quantia\n23/10/2026;Mercado;-123,45",
  );
  assert.equal(detectColumns(raw[0]), null);
  assert.equal(
    parseMappedRows(raw, options, { date: 0, description: 1, amount: 2 })[0]
      .amount,
    -12345,
  );
  assert.throws(
    () => parseMappedRows(raw, options, { date: 0, description: 0, amount: 2 }),
    /diferentes/,
  );
  assert.equal(
    parseCSV(
      "sep=;\nData de lançamento;Lançamento;Valor (R$)\n23/10/2026;Uber;-20,50",
      options,
    )[0].amount,
    -2050,
  );
});
test("CSV exportado pode ser relido com centavos e IDs preservados", () => {
  const state = demoState();
  const txs = state.transactions.slice(0, 4).map((t, i) => ({
    ...t,
    owner: "shared" as const,
    externalId: `bank-${i}`,
  }));
  const rows = parseCSV(toCSV(txs, state.categories), {
    owner: "shared",
    account: "Conta principal",
    rules: state.rules,
  });
  assert.deepEqual(
    rows.map((t) => t.amount),
    txs.map((t) => t.amount),
  );
  assert.equal(deduplicate(rows, txs).duplicates, 4);
  assert(
    toCSV(
      [{ ...txs[0], description: '=HYPERLINK("x")' }],
      state.categories,
    ).includes("'=HYPERLINK"),
  );
});
test("Excel exportado mantém números, texto seguro, IDs e permite releitura", async () => {
  const state = demoState();
  const txs = state.transactions.slice(0, 3).map((t, i) => ({
    ...t,
    owner: "shared" as const,
    externalId: `xlsx-${i}`,
  }));
  const buffer = await createXLSX(txs, state.categories);
  const rows = await parseXLSX(buffer as unknown as ArrayBuffer, {
    owner: "shared",
    account: "Conta principal",
    rules: state.rules,
  });
  assert.deepEqual(
    rows.map((t) => t.amount),
    txs.map((t) => t.amount),
  );
  assert.equal(deduplicate(rows, txs).duplicates, 3);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    await createXLSX([{ ...txs[0], description: "=1+1" }], state.categories),
  );
  assert.equal(book.worksheets[0].getCell("B2").type, ExcelJS.ValueType.String);
});
