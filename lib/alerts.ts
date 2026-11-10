import { isEconomic, type State } from "./domain";
export function financialAlerts(state: State, today: string) {
  const month = today.slice(0, 7),
    alerts: {
      id: string;
      text: string;
      page: "planning" | "budgets" | "calendar";
    }[] = [];
  for (const [category, limit] of Object.entries(state.budgets)) {
    if (!limit) continue;
    const spent = -state.transactions
      .filter(
        (t) =>
          t.owner === "shared" &&
          t.category === category &&
          t.date.startsWith(month) &&
          t.amount < 0 &&
          isEconomic(t),
      )
      .reduce((sum, t) => sum + t.amount, 0);
    if (spent >= limit * 0.8)
      alerts.push({
        id: `budget-${category}`,
        text: `${state.categories.find((c) => c.id === category)?.name ?? category}: ${Math.round((spent / limit) * 100)}% do orçamento utilizado.`,
        page: "budgets",
      });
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
