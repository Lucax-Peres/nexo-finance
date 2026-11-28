import {
  isEconomic,
  normalize,
  summarize,
  type State,
  type Transaction,
} from "./domain";
import { addMonths, emptyPlanning } from "./planning";
import { coupleSettlement } from "./couple";
export function transferCandidates(rows: Transaction[]) {
  const candidates: {
    outgoing: Transaction;
    incoming: Transaction;
    confidence: "alta" | "revisar";
  }[] = [];
  for (const outgoing of rows.filter(
    (t) =>
      t.amount < 0 &&
      !t.reconciliationId &&
      t.kind !== "card_purchase" &&
      t.kind !== "card_payment",
  )) {
    const matches = rows.filter(
      (t) =>
        t.amount === -outgoing.amount &&
        t.account !== outgoing.account &&
        t.owner === outgoing.owner &&
        !t.reconciliationId &&
        t.kind !== "card_purchase" &&
        t.kind !== "card_payment" &&
        Math.abs(Date.parse(t.date) - Date.parse(outgoing.date)) <=
          3 * 86400000,
    );
    if (matches.length === 1) {
      const incoming = matches[0],
        reverse = rows.filter(
          (t) =>
            t.amount === outgoing.amount &&
            t.account !== incoming.account &&
            t.owner === incoming.owner &&
            !t.reconciliationId &&
            Math.abs(Date.parse(t.date) - Date.parse(incoming.date)) <=
              3 * 86400000,
        );
      candidates.push({
        outgoing,
        incoming,
        confidence:
          reverse.length === 1 &&
          /transfer|pix|ted|doc/i.test(
            outgoing.description + " " + incoming.description,
          )
            ? "alta"
            : "revisar",
      });
    }
  }
  return candidates;
}

export function duplicateCandidates(rows: Transaction[]) {
  const active = rows.filter(
    (t) => t.kind !== "transfer" && t.kind !== "card_payment",
  );
  const candidates: {
    first: Transaction;
    second: Transaction;
    dateGap: number;
  }[] = [];
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const first = active[i],
        second = active[j];
      if (
        first.amount !== second.amount ||
        first.account !== second.account ||
        first.owner !== second.owner ||
        normalize(first.description) !== normalize(second.description)
      )
        continue;
      const dateGap =
        Math.abs(Date.parse(first.date) - Date.parse(second.date)) /
        86400000;
      if (dateGap <= 2)
        candidates.push({ first, second, dateGap });
    }
  }
  return candidates;
}
export function categorySuggestion(description: string, state: State) {
  const rule = state.rules.find((r) =>
    normalize(description).includes(normalize(r.keyword)),
  );
  if (rule)
    return {
      category: rule.category,
      confidence: "alta",
      reason: `Regra: ${rule.keyword}`,
    };
  const matches = state.transactions.filter(
    (t) => normalize(t.description) === normalize(description) && isEconomic(t),
  );
  const categories = new Set(matches.map((t) => t.category));
  if (matches.length >= 2 && categories.size === 1)
    return {
      category: matches[0].category,
      confidence: "média",
      reason: "Estabelecimento já classificado por você",
    };
  return {
    category: "other",
    confidence: "revisar",
    reason: "Sem correspondência confiável",
  };
}
export function monthComparison(state: State, month: string) {
  const previous = addMonths(month + "-01", -1).slice(0, 7),
    current = state.transactions.filter((t) => t.date.startsWith(month)),
    before = state.transactions.filter((t) => t.date.startsWith(previous));
  const categories = state.categories
    .map((c) => {
      const expense = (rows: Transaction[]) =>
        Math.abs(
          rows
            .filter((t) => t.category === c.id && t.amount < 0 && isEconomic(t))
            .reduce((sum, t) => sum + t.amount, 0),
        );
      const now = expense(current),
        past = expense(before);
      return {
        ...c,
        current: now,
        previous: past,
        difference: now - past,
        percent: past ? Math.round(((now - past) / past) * 100) : null,
      };
    })
    .filter((c) => c.current || c.previous)
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  return {
    month,
    previous,
    current: summarize(current),
    before: summarize(before),
    categories,
  };
}
export function forecast(
  state: State,
  startMonth: string,
  expectedIncome: number,
  months = 6,
) {
  const p = state.planning ?? emptyPlanning();
  return Array.from({ length: months }, (_, i) => {
    const month = addMonths(startMonth + "-01", i).slice(0, 7),
      rows = state.transactions.filter(
        (t) => t.date.startsWith(month) && isEconomic(t),
      );
    const registered = Math.abs(
        rows.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0),
      ),
      income = rows
        .filter((t) => t.amount > 0)
        .reduce((s, t) => s + t.amount, 0);
    const recurring = p.bills
      .filter(
        (b) =>
          !b.paidMonths.includes(month) &&
          !rows.some((t) => t.recurringBillId === b.id),
      )
      .reduce((s, b) => s + b.amount, 0);
    return {
      month,
      registered,
      income,
      recurring,
      expectedIncome,
      projected: Math.max(income, expectedIncome) - registered - recurring,
    };
  });
}
export function householdSettlement(state: State, month: string) {
  const { total, shares, paid, unassigned, memberOneOwes } = coupleSettlement(
    state,
    month,
  );
  return { total, shares, paid, unassigned, memberOneOwes };
}
export function closingReport(state: State, month: string) {
  const comparison = monthComparison(state, month);
  const p = state.planning ?? emptyPlanning();
  return {
    ...comparison,
    unclassified: state.transactions.filter(
      (t) =>
        t.date.startsWith(month) && t.category === "other" && isEconomic(t),
    ).length,
    upcomingInstallments: Math.abs(
      state.transactions
        .filter((t) => t.date.slice(0, 7) > month && t.kind === "card_purchase")
        .reduce((s, t) => s + t.amount, 0),
    ),
    goals: p.goals.map((g) => ({
      ...g,
      progress: Math.min(100, Math.round((g.saved / g.target) * 100)),
    })),
    settlement: householdSettlement(state, month),
  };
}
export function recurringBreakdown(state: State, month: string) {
  const groups = new Map<string, Transaction[]>();
  for (const tx of state.transactions.filter(
    (t) => t.amount < 0 && isEconomic(t) && !t.installments,
  )) {
    const key = normalize(tx.description);
    groups.set(key, [...(groups.get(key) ?? []), tx]);
  }
  const recurring = Array.from(groups.values())
    .filter((rows) => new Set(rows.map((t) => t.date.slice(0, 7))).size >= 3)
    .map((rows) => ({
      description: rows[0].description,
      months: new Set(rows.map((t) => t.date.slice(0, 7))).size,
      amount: Math.abs(
        rows
          .filter((t) => t.date.startsWith(month))
          .reduce((s, t) => s + t.amount, 0),
      ),
    }))
    .filter((item) => item.amount > 0);
  const total = recurring.reduce((s, item) => s + item.amount, 0);
  return {
    items: recurring,
    total,
    occasional: Math.max(
      0,
      summarize(state.transactions.filter((t) => t.date.startsWith(month)))
        .expenses - total,
    ),
  };
}

export function annualReport(state: State, year: number) {
  const months = Array.from({ length: 12 }, (_, index) =>
    `${year}-${String(index + 1).padStart(2, "0")}`,
  );
  const monthly = months.map((month) => {
    const summary = summarize(
      state.transactions.filter((t) => t.date.startsWith(month)),
    );
    return { month, ...summary };
  });
  return {
    year,
    monthly,
    income: monthly.reduce((sum, m) => sum + m.income, 0),
    expenses: monthly.reduce((sum, m) => sum + m.expenses, 0),
    balance: monthly.reduce((sum, m) => sum + m.balance, 0),
    categories: state.categories
      .map((category) => ({
        ...category,
        amount: Math.abs(
          state.transactions
            .filter(
              (t) =>
                t.category === category.id &&
                t.amount < 0 &&
                t.date.startsWith(String(year)) &&
                isEconomic(t),
            )
            .reduce((sum, t) => sum + t.amount, 0),
        ),
      }))
      .filter((category) => category.amount > 0)
      .sort((a, b) => b.amount - a.amount),
  };
}
