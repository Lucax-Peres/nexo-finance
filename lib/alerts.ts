import type { State } from "./domain";
import { bucketLabels, personalBudgetSummary } from "./personal-budget";
export function financialAlerts(state: State, today: string) {
  const month = today.slice(0, 7),
    alerts: {
      id: string;
      text: string;
      page: "planning" | "budgets" | "calendar";
    }[] = [];
  const budget = state.personalBudget;
  if (budget?.income) {
    const summary = personalBudgetSummary(state, budget, month);
    for (const id of ["needs", "wants"] as const) {
      const planned = summary.planned[id];
      if (planned > 0 && summary.spent[id] >= planned * 0.8)
        alerts.push({
          id: `personal-${id}`,
          text: `${bucketLabels[id]}: ${Math.round((summary.spent[id] / planned) * 100)}% do seu orçamento pessoal utilizado.`,
          page: "budgets",
        });
    }
  }
  for (const bill of state.planning?.bills ?? []) {
    if (bill.paidMonths.includes(month)) continue;
    const last = new Date(
      Number(month.slice(0, 4)),
      Number(month.slice(5)),
      0,
    ).getDate();
    const due = `${month}-${String(Math.min(last, bill.day)).padStart(2, "0")}`;
    const days = Math.round(
      (Date.parse(due + "T12:00:00Z") - Date.parse(today + "T12:00:00Z")) /
        86400000,
    );
    if (days <= 7)
      alerts.push({
        id: bill.id,
        text: `${bill.name}: ${days < 0 ? "vencida" : days === 0 ? "vence hoje" : `vence em ${days} dia(s)`}.`,
        page: "planning",
      });
  }
  for (const payment of state.planning?.payments ?? []) {
    if (payment.paid) continue;
    const days = Math.round(
      (Date.parse(payment.date + "T12:00:00Z") -
        Date.parse(today + "T12:00:00Z")) /
        86400000,
    );
    if (days <= 7)
      alerts.push({
        id: `payment-${payment.id}`,
        text: `${payment.name}: ${days < 0 ? "vencido" : days === 0 ? "vence hoje" : `vence em ${days} dia(s)`}.`,
        page: "calendar",
      });
  }
  return alerts;
}
