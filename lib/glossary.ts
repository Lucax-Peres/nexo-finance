import { brl } from "./money";

/**
 * The app's words, in one place: "Da casa" and "Só meu" for who sees an
 * entry, "Entrou", "Saiu" and "Sobrou" for the month's money.
 */
export const ownerLabel = { shared: "Da casa", me: "Só meu" } as const;
export const ownerFilters = [
  { id: "all", name: "Tudo" },
  { id: "shared", name: ownerLabel.shared },
  { id: "me", name: ownerLabel.me },
] as const;

/** "Sobrou R$ 50,00", or "Faltou R$ 50,00" when more went out than came in. */
export function resultText(balance: number) {
  return `${balance < 0 ? "Faltou" : "Sobrou"} ${brl(Math.abs(balance))}`;
}

/** The one summary line of a page: "Saiu R$ … · Entrou R$ … · Sobrou R$ …". */
export function summaryParts(totals: {
  income: number;
  expenses: number;
  balance: number;
}) {
  const part = (id: string, label: string, cents: number) => ({
    id,
    label,
    cents,
    text: `${label} ${brl(cents)}`,
  });
  return [
    part("out", "Saiu", totals.expenses),
    part("in", "Entrou", totals.income),
    part(
      totals.balance < 0 ? "result neg" : "result",
      totals.balance < 0 ? "Faltou" : "Sobrou",
      Math.abs(totals.balance),
    ),
  ];
}
