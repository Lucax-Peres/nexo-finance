import type { State } from "./domain";
import { bucketLabels, personalBudgetSummary } from "./personal-budget";
import { dueLabel, upcomingDues } from "./reminders";

export type FinancialAlert = {
  id: string;
  text: string;
  page: "budgets" | "calendar";
};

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
  return [
    ...budgetAlerts(state, today),
    ...upcomingDues(state, today).map((d) => ({
      id: d.id,
      text: `${d.name}: ${dueLabel(d.daysLeft)}.`,
      page: "calendar" as const,
    })),
  ];
}
