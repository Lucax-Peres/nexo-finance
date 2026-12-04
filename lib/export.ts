import type { Category, Transaction } from "./domain";
import { ownerLabel } from "./glossary";
export const exportHeaders = [
  "Data",
  "Descrição",
  "Valor",
  "Categoria",
  "Visibilidade",
  "Conta",
  "ID",
  "Saldo",
  "Tipo Oika",
  "Cartão Oika",
  "Parcela Oika",
  "Parcelas Oika",
  "Ciclo Oika",
];
export function exportRows(
  transactions: Transaction[],
  categories: Category[],
) {
  return transactions.map((t) => [
    t.date,
    t.description,
    t.amount / 100,
    categories.find((c) => c.id === t.category)?.name ?? "Outros",
    t.owner === "shared" ? ownerLabel.shared : ownerLabel.me,
    t.account,
    t.externalId ?? "",
    t.statementBalance === undefined ? "" : t.statementBalance / 100,
    t.kind ?? "",
    t.cardId ?? "",
    t.installment ?? "",
    t.installments ?? "",
    t.statementMonth ?? "",
  ]);
}
export function toCSV(transactions: Transaction[], categories: Category[]) {
  const rows = [exportHeaders, ...exportRows(transactions, categories)];
  return (
    "\uFEFF" +
    rows
      .map((row, i) =>
        row
          .map((value, column) => {
            let text =
              typeof value === "number" && (column === 2 || column === 7)
                ? value.toFixed(2).replace(".", ",")
                : String(value);
            if (i === 0 || (column !== 2 && column !== 7))
              text = text.replace(/^[\s]*[=+\-@]|^[\t\r]/, "'$&");
            return '"' + text.replace(/"/g, '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
