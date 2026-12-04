import { summarize, type State } from "./domain";
import { upcomingDues } from "./reminders";

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const minusDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) - days * 86400000)
    .toISOString()
    .slice(0, 10);

/**
 * Sunday's push: what came in, went out and was left in the last 7 days
 * (today included), in the app's words (Entrou, Saiu, Sobrou or Faltou), and
 * what is due in the next 7. Same totals as the overview.
 */
export function weeklySummary(state: State, today: string) {
  const since = minusDays(today, 6),
    week = summarize(
      state.transactions.filter((t) => t.date >= since && t.date <= today),
    ),
    dues = upcomingDues(state, today, 7).filter((d) => d.daysLeft >= 1),
    dueTotal = dues.reduce((sum, d) => sum + d.amount, 0);
  const lines = [
    week.expenses || week.income
      ? `Últimos 7 dias: entrou ${money(week.income)}, saiu ${money(week.expenses)} e ${week.balance >= 0 ? `sobrou ${money(week.balance)}` : `faltou ${money(-week.balance)}`}.`
      : "Nenhum lançamento nos últimos 7 dias.",
    dues.length
      ? `Próximos 7 dias: ${dues.length} ${dues.length === 1 ? "conta" : "contas"} (${money(dueTotal)}), a primeira ${dues[0].name} em ${dues[0].date.slice(8)}/${dues[0].date.slice(5, 7)}.`
      : "Nada vence nos próximos 7 dias.",
  ];
  return { title: "Oika · Sua semana", body: lines.join("\n") };
}
