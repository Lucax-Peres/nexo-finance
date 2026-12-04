import type { State } from "./domain";
import { bucketLabels, personalBudgetSummary } from "./personal-budget";
import { dueLabel, upcomingDues } from "./reminders";
import { householdGoods, warrantyState } from "./purchases";

export type FinancialAlert = {
  id: string;
  text: string;
  page: "budgets" | "calendar" | "transactions" | "purchases";
};

/** Household goods whose warranty ends within 30 days (including today). */
export function warrantyAlerts(state: State, today: string): FinancialAlert[] {
  return householdGoods(state.planning).flatMap((p) => {
    const w = warrantyState(p, today);
    if (w.kind !== "ending" || w.daysLeft > 30) return [];
    return [
      {
        id: `warranty-${p.id}-${w.until}`,
        text:
          w.daysLeft === 0
            ? `${p.name}: a garantia termina hoje.`
            : `${p.name}: a garantia termina em ${w.daysLeft} ${w.daysLeft === 1 ? "dia" : "dias"}.`,
        page: "purchases" as const,
      },
    ];
  });
}

/** Personal budget parts that already used 80% or more of the month's plan. */
export function budgetAlerts(state: State, today: string): FinancialAlert[] {
  const budget = state.personalBudget,
    alerts: FinancialAlert[] = [];
  if (!budget?.income) return alerts;
  const summary = personalBudgetSummary(state, budget, today.slice(0, 7));
  for (const id of ["needs", "wants"] as const) {
    const planned = summary.planned[id];
    if (planned > 0 && summary.spent[id] >= planned * 0.8)
      alerts.push({
        id: `personal-${id}`,
        text: `${bucketLabels[id]}: ${Math.round((summary.spent[id] / planned) * 100)}% do seu orçamento pessoal utilizado.`,
        page: "budgets",
      });
  }
  return alerts;
}

/** Everything worth following: budget warnings plus dues in the next 7 days (and overdue this month). */
export function financialAlerts(state: State, today: string): FinancialAlert[] {
  const month = today.slice(0, 7);
  const [year, number] = month.split("-").map(Number);
  const previous = Array.from({ length: 3 }, (_, index) => {
    const date = new Date(Date.UTC(year, number - 2 - index, 1, 12));
    return date.toISOString().slice(0, 7);
  });
  const abnormal: FinancialAlert[] = [];
  // Before day 10 a month is too short to compare: one market trip already
  // reads as "52% above the average".
  const categories = Number(today.slice(8, 10)) >= 10 ? state.categories : [];
  for (const category of categories) {
    const now = state.transactions
      .filter(
        (t) =>
          t.date.startsWith(month) &&
          t.category === category.id &&
          t.amount < 0,
      )
      .reduce((sum, t) => sum - t.amount, 0);
    const historical = previous
      .map((m) =>
        state.transactions
          .filter(
            (t) =>
              t.date.startsWith(m) &&
              t.category === category.id &&
              t.amount < 0,
          )
          .reduce((sum, t) => sum - t.amount, 0),
      )
      .filter((amount) => amount > 0);
    if (!historical.length) continue;
    const average =
      historical.reduce((sum, amount) => sum + amount, 0) /
      historical.length;
    if (now > average * 1.5) {
      abnormal.push({
        id: `unusual-${category.id}`,
        text: `${category.name}: os gastos estão ${Math.round((now / average - 1) * 100)}% acima da média dos últimos meses.`,
        page: "transactions",
      });
    }
  }
  return [
    ...budgetAlerts(state, today),
    ...abnormal,
    ...warrantyAlerts(state, today),
    ...upcomingDues(state, today).map((d) => ({
      id: d.id,
      text: `${d.name}: ${dueLabel(d.daysLeft)}.`,
      page: "calendar" as const,
    })),
  ];
}
