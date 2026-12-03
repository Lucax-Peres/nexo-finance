import { normalize, type Transaction } from "./domain";

export type FrequentEntry = {
  description: string;
  /** Last amount used, positive, in cents. */
  amount: number;
  category: string;
  owner: "me" | "shared";
  type: "expense" | "income";
  count: number;
};

/**
 * The spending (and income) typed most often in the last `days`, for one-tap
 * shortcuts in "Novo lançamento". Imported statements count too, so the usual
 * places show up from the start. Each keeps the last amount, category and
 * visibility used. At least two occurrences; most frequent, then most recent.
 */
export function frequentEntries(
  transactions: Transaction[],
  today: string,
  limit = 6,
  days = 120,
): FrequentEntry[] {
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - days * 86400000)
    .toISOString()
    .slice(0, 10);
  const groups = new Map<string, { last: Transaction; count: number }>();
  for (const t of transactions) {
    if (t.date < since || t.date > today) continue;
    if (t.kind && t.kind !== "expense" && t.kind !== "income") continue;
    if (t.cardId || t.recurringBillId || t.externalId?.startsWith("calendar:"))
      continue;
    const key = `${normalize(t.description)}|${t.amount > 0 ? "in" : "out"}`;
    const group = groups.get(key);
    if (!group) groups.set(key, { last: t, count: 1 });
    else {
      group.count++;
      if (t.date >= group.last.date) group.last = t;
    }
  }
  return [...groups.values()]
    .filter((g) => g.count >= 2)
    .sort(
      (a, b) =>
        b.count - a.count || b.last.date.localeCompare(a.last.date),
    )
    .slice(0, limit)
    .map(({ last, count }) => ({
      description: last.description,
      amount: Math.abs(last.amount),
      category: last.category,
      owner: last.owner === "me" ? "me" : "shared",
      type: last.amount > 0 ? "income" : "expense",
      count,
    }));
}
