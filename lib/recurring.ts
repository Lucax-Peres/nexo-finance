import { isEconomic, normalize, type State } from "./domain";
import { billDate, paymentStatus } from "./calendar";
import { emptyPlanning, type Planning } from "./planning";

export type Bill = Planning["bills"][number];
export type RecurringType = NonNullable<Bill["type"]>;

/** Bills saved before the type existed are fixed bills. */
export const billType = (b: Bill): RecurringType => b.type ?? "bill";

/** Common subscriptions and household bills, to add in one tap. */
export const presets: Record<
  RecurringType,
  { name: string; category: string }[]
> = {
  subscription: [
    { name: "Netflix", category: "leisure" },
    { name: "Spotify", category: "leisure" },
    { name: "Amazon Prime", category: "leisure" },
    { name: "Disney+", category: "leisure" },
    { name: "Max", category: "leisure" },
    { name: "Globoplay", category: "leisure" },
    { name: "YouTube Premium", category: "leisure" },
    { name: "iCloud", category: "other" },
    { name: "Google One", category: "other" },
    { name: "Academia", category: "health" },
  ],
  bill: [
    { name: "Aluguel", category: "home" },
    { name: "Condomínio", category: "home" },
    { name: "Energia", category: "home" },
    { name: "Água", category: "home" },
    { name: "Internet", category: "home" },
    { name: "Gás", category: "home" },
    { name: "Celular", category: "home" },
    { name: "Plano de saúde", category: "health" },
  ],
};

/** Each recurring item in `month`, with its due date and whether it is paid. */
export function recurringItems(
  planning: Planning,
  month: string,
  today: string,
) {
  return planning.bills
    .map((b) => {
      const date = billDate(b, month);
      return {
        ...b,
        type: billType(b),
        date,
        status: paymentStatus(date, b.paidMonths.includes(month), today),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

/** Monthly and yearly totals, by type, and how much of this month is already paid. */
export function recurringSummary(
  planning: Planning,
  month: string,
  today: string,
) {
  const items = recurringItems(planning, month, today);
  const sum = (list: typeof items) => list.reduce((s, b) => s + b.amount, 0);
  const subscriptions = items.filter((b) => b.type === "subscription"),
    bills = items.filter((b) => b.type === "bill"),
    paid = items.filter((b) => b.status === "paid");
  return {
    monthly: sum(items),
    yearly: sum(items) * 12,
    subscriptions: { count: subscriptions.length, total: sum(subscriptions) },
    bills: { count: bills.length, total: sum(bills) },
    paid: { count: paid.length, total: sum(paid) },
    count: items.length,
  };
}

/**
 * Spending that repeats in the household's entries (same description in at
 * least three different months) and is not registered yet: likely
 * subscriptions or fixed bills. Uses the latest occurrence for amount, day
 * and category. Most frequent first.
 */
export function recurringSuggestions(state: State, limit = 6) {
  const planning = state.planning ?? emptyPlanning();
  const registered = planning.bills.map((b) => normalize(b.name));
  const groups = new Map<string, typeof state.transactions>();
  for (const t of state.transactions)
    if (
      t.amount < 0 &&
      isEconomic(t) &&
      !t.installments &&
      !t.recurringBillId
    ) {
      const key = normalize(t.description);
      groups.set(key, [...(groups.get(key) ?? []), t]);
    }
  return [...groups.entries()]
    .filter(
      ([key, rows]) =>
        new Set(rows.map((t) => t.date.slice(0, 7))).size >= 3 &&
        !registered.some((name) => key.includes(name) || name.includes(key)),
    )
    .map(([, rows]) => {
      const latest = [...rows].sort((a, b) => b.date.localeCompare(a.date))[0];
      return {
        name: latest.description,
        amount: -latest.amount,
        day: Number(latest.date.slice(8)),
        category: latest.category,
        months: new Set(rows.map((t) => t.date.slice(0, 7))).size,
      };
    })
    .sort((a, b) => b.months - a.months || b.amount - a.amount)
    .slice(0, limit);
}
