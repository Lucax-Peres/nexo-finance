import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { parseXLSX } from "../lib/xlsx";
import { defaultRules } from "../lib/domain";
test("XLSX real: primeira aba, datas, valores e categoria", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Extrato");
  sheet.addRow(["Data", "Descrição", "Valor", "ID"]);
  sheet.addRow(["23/10/2026", "Mercado Natural", -123.45, "xlsx-1"]);
  const buffer = await book.xlsx.writeBuffer();
  const rows = await parseXLSX(buffer as unknown as ArrayBuffer, {
    owner: "shared",
    account: "Teste",
    rules: defaultRules,
  });
  assert.equal(rows[0].amount, -12345);
  assert.equal(rows[0].category, "food");
  assert.equal(rows[0].externalId, "xlsx-1");
});
test("XLSX rejeita fórmulas em vez de executar ou confiar no resultado", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Extrato");
  sheet.addRow(["Data", "Descrição", "Valor"]);
  sheet.addRow(["23/10/2026", "Fórmula", { formula: "1+1", result: 2 }]);
  const buffer = await book.xlsx.writeBuffer();
  await assert.rejects(
    () =>
      parseXLSX(buffer as unknown as ArrayBuffer, {
        owner: "me",
        account: "Teste",
        rules: defaultRules,
      }),
    /fórmulas/,
  );
});
