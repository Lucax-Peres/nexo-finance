import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseAmount,
  parseDate,
  parseCSV,
  parseOFX,
  parseRows,
} from "../lib/import";
import {
  classify,
  deduplicate,
  demoState,
  fingerprint,
  summarize,
  defaultRules,
  type Transaction,
} from "../lib/domain";
const opts = {
  owner: "shared" as const,
  account: "Conta teste",
  rules: defaultRules,
};
const tx: Transaction = {
  id: "a",
  date: "2026-10-23",
  description: "Mercado Natural",
  amount: -12345,
  category: "food",
  owner: "shared",
  account: "Conta teste",
};

test("valores BRL, negativos, decimais OFX e arredondamento", () => {
  assert.equal(parseAmount("R$ 1.234,56"), 123456);
  assert.equal(parseAmount("-123.45"), -12345);
  assert.equal(parseAmount("(18,20)"), -1820);
  assert.equal(parseAmount(12.34), 1234);
  assert.throws(() => parseAmount("abc"));
  assert.throws(() => parseAmount("12.3.4"));
});
test("datas brasileiras, ISO e OFX, rejeitando dias inexistentes", () => {
  assert.equal(parseDate("23/10/2026"), "2026-10-23");
  assert.equal(parseDate("20261023120000[-3:BRT]"), "2026-10-23");
  assert.equal(parseDate("2026-10-23"), "2026-10-23");
  assert.throws(() => parseDate("31/02/2026"));
});
test("CSV com separador brasileiro, aspas e regras sem acentos", () => {
  const rows = parseCSV(
    'Data;Descrição;Valor;ID\r\n23/10/2026;"MERCADO; natural";-123,45;id1\r\n24/10/2026;Salario;8500,00;id2',
    opts,
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].amount, -12345);
  assert.equal(rows[0].category, "food");
  assert.equal(rows[1].category, "income");
  assert.equal(rows[0].externalId, "id1");
});
test("importação rejeita arquivo completo se qualquer linha for inválida", () => {
  assert.throws(
    () =>
      parseCSV(
        "Data;Descrição;Valor\n23/10/2026;Café;-12,50\n31/02/2026;inválida;20",
        opts,
      ),
    /Linha 3/,
  );
  assert.throws(() => parseCSV("x;y\n1;2", opts), /colunas/);
  assert.throws(
    () =>
      parseRows(
        Array.from({ length: 5002 }, () => []),
        opts,
      ),
    /5.000/,
  );
});
test("OFX SGML e XML com ID e descrição", () => {
  const ofx =
    "<OFX><STMTTRN><DTPOSTED>20261023<TRNAMT>-123.45<FITID>x1<MEMO>Mercado Natural</STMTTRN><STMTTRN><DTPOSTED>20261024</DTPOSTED><TRNAMT>8500.00</TRNAMT><FITID>x2</FITID><NAME>Salário</NAME></STMTTRN></OFX>";
  const rows = parseOFX(ofx, opts);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].amount, -12345);
  assert.equal(rows[1].category, "income");
  assert.throws(() => parseOFX("<OFX/>", opts));
});
test("deduplica no lote e contra existentes, preservando contas e IDs distintos", () => {
  const result = deduplicate(
    [
      tx,
      { ...tx, id: "b" },
      { ...tx, id: "c", account: "Outra conta" },
      { ...tx, id: "d", externalId: "bank-1" },
      { ...tx, id: "e", externalId: "bank-2" },
    ],
    [],
  );
  assert.equal(result.fresh.length, 4);
  assert.equal(result.duplicates, 1);
  assert.equal(deduplicate([tx], [{ ...tx, id: "other" }]).fresh.length, 0);
  assert.notEqual(fingerprint(tx), fingerprint({ ...tx, owner: "me" }));
  assert.equal(
    deduplicate(
      [{ ...tx, externalId: "bank-1", description: "Outro nome" }],
      [{ ...tx, externalId: "bank-1" }],
    ).duplicates,
    1,
  );
});
test("regra mais recente prevalece e receitas não viram despesas", () => {
  assert.equal(classify("MERCÁDO", defaultRules), "food");
  assert.equal(
    classify("Uber Mercado", [
      { id: "x", keyword: "uber", category: "transport" },
      ...defaultRules,
    ]),
    "transport",
  );
  assert.deepEqual(
    summarize([
      { ...tx, amount: 10000 },
      { ...tx, amount: -2500 },
    ]),
    { income: 10000, expenses: 2500, balance: 7500, savings: 75 },
  );
});
test("demo reproduzível, seis meses e cálculos sem ponto flutuante monetário", () => {
  const s = demoState();
  assert.equal(new Set(s.transactions.map((t) => t.date.slice(0, 7))).size, 6);
  assert.equal(s.transactions.length, 168);
  assert(s.transactions.every((t) => Number.isSafeInteger(t.amount)));
  assert.equal(
    summarize(s.transactions.filter((t) => t.date.startsWith("2026-10")))
      .income,
    1595000,
  );
});
test("importação lê os cabeçalhos de qualquer nome do app (Oika, Oikonomos, NEXO)", () => {
  for (const name of ["Oika", "Oikonomos", "NEXO"]) {
    const rows = parseRows(
      [
        ["Data", "Descrição", "Valor", `Tipo ${name}`, `Parcela ${name}`, `Parcelas ${name}`],
        ["2026-10-23", "Geladeira", "-500,00", "expense", "2", "10"],
      ],
      opts,
    );
    assert.equal(rows[0].kind, "expense", name);
    assert.equal(rows[0].installment, 2, name);
    assert.equal(rows[0].installments, 10, name);
  }
});
