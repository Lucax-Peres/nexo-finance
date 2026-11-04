import ExcelJS from "exceljs";
import JSZip from "jszip";
import { parseRows, type Options } from "./import";
import { exportHeaders, exportRows } from "./export";
import type { Category, Transaction } from "./domain";
export async function createXLSX(
  transactions: Transaction[],
  categories: Category[],
) {
  const book = new ExcelJS.Workbook();
  book.creator = "NEXO Finance";
  const sheet = book.addWorksheet("Lançamentos", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  sheet.addRow(exportHeaders);
  sheet.addRows(exportRows(transactions, categories));
  sheet.columns = [
    { width: 15 },
    { width: 42 },
    { width: 19 },
    { width: 22 },
    { width: 20 },
    { width: 26 },
    { width: 35 },
    { width: 19 },
  ];
  sheet.getRow(1).height = 26;
  sheet.getRow(1).font = { bold: true, color: { argb: "FFEAF0FA" } };
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF111B2B" },
  };
  sheet.getColumn(3).numFmt = "#,##0.00;[Red]-#,##0.00";
  sheet.getColumn(8).numFmt = "#,##0.00;[Red]-#,##0.00";
  for (let column = 9; column <= 13; column++)
    sheet.getColumn(column).width = 22;
  sheet.autoFilter = "A1:M1";
  return book.xlsx.writeBuffer();
}
export async function readXLSXRows(buffer: ArrayBuffer) {
  const archive = await JSZip.loadAsync(buffer);
  const files = Object.values(archive.files);
  if (files.length > 512)
    throw Error(
      "XLSX com muitos arquivos internos. Exporte uma planilha simples.",
    );
  let total = 0;
  for (const file of files) {
    if (file.dir) continue;
    // Inspect ZIP directory sizes before any entry is decompressed.
    const size = (file as unknown as { _data?: { uncompressedSize?: number } })
      ._data?.uncompressedSize;
    if (
      size === undefined ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      size > 10 * 1024 * 1024
    )
      throw Error("Arquivo XLSX excede o limite de descompressão.");
    total += size;
  }
  if (total > 20 * 1024 * 1024)
    throw Error("Arquivo XLSX excede o limite de descompressão.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 5050)
    throw Error("Use a primeira aba com até 5.000 lançamentos.");
  const values: unknown[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row) => {
    values.push(
      (row.values as unknown[]).slice(1).map((value) => {
        if (value && typeof value === "object" && "formula" in value)
          throw Error("Use valores simples em vez de fórmulas no extrato.");
        return value && typeof value === "object" && "text" in value
          ? value.text
          : value;
      }),
    );
  });
  return values;
}
export async function parseXLSX(buffer: ArrayBuffer, options: Options) {
  return parseRows(await readXLSXRows(buffer), options);
}
