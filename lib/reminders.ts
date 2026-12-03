import type { State } from "./domain";
import { calendarEntries, type CalendarEntry } from "./calendar";
import { addMonths } from "./planning";

export type DueItem = CalendarEntry & { daysLeft: number };

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86400000,
  );

/**
 * Unpaid scheduled payments, recurring bills and card invoices due within
 * `horizon` days, plus what is overdue (bills and invoices of this month, and
 * one-off payments of any month). The next month is included so "tomorrow"
 * still works on the last day of a month. Most urgent first.
 */
export function upcomingDues(
  state: State,
  today: string,
  horizon = 7,
): DueItem[] {
  const month = today.slice(0, 7),
    next = addMonths(`${month}-01`, 1).slice(0, 7);
  // A one-off payment stays pending until marked as paid, even after its month ends.
  const older = (
    payments: { id: string; name: string; amount: number; date: string; paid: boolean }[],
    personal: boolean,
  ): CalendarEntry[] =>
    payments
      .filter((p) => !p.paid && p.date < `${month}-01`)
      .map((p) => ({
        id: `${personal ? "mine-" : ""}payment-${p.id}`,
        kind: "payment",
        sourceId: p.id,
        name: p.name,
        amount: p.amount,
        date: p.date,
        status: "overdue",
        ...(personal ? { personal } : {}),
      }));
  const olderPayments = [
    ...older(state.planning?.payments ?? [], false),
    ...older(state.personalSchedule?.payments ?? [], true),
  ];
  return (
    [
      ...olderPayments,
      ...calendarEntries(state, month, today),
      ...calendarEntries(state, next, today),
    ]
      // Money coming in is never a due date to warn about.
      .filter((e) => e.status !== "paid" && e.kind !== "inflow")
      .map((e) => ({ ...e, daysLeft: daysBetween(today, e.date) }))
      .filter(
        (e) =>
          e.daysLeft <= horizon &&
          (e.daysLeft >= 0 || e.kind === "payment" || e.date >= `${month}-01`),
      )
      .sort(
        (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
      )
  );
}

/** What deserves a notification: due today or tomorrow, not yet paid. */
export function dueReminders(state: State, today: string) {
  return upcomingDues(state, today, 1).filter((e) => e.daysLeft >= 0);
}

export function dueLabel(daysLeft: number) {
  if (daysLeft === 0) return "vence hoje";
  if (daysLeft === 1) return "vence amanhã";
  if (daysLeft > 1) return `vence em ${daysLeft} dias`;
  return daysLeft === -1 ? "venceu ontem" : `venceu há ${-daysLeft} dias`;
}

const money = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** One notification for the day: title says when, body lists what. */
export function reminderMessage(items: DueItem[]) {
  const today = items.filter((i) => i.daysLeft === 0),
    tomorrow = items.filter((i) => i.daysLeft === 1),
    line = (i: DueItem) => `${i.name} · ${money(i.amount)}`;
  const title = today.length
    ? `Oikonomos · ${today.length === 1 ? "1 conta vence hoje" : `${today.length} contas vencem hoje`}`
    : `Oikonomos · ${tomorrow.length === 1 ? "1 conta vence amanhã" : `${tomorrow.length} contas vencem amanhã`}`;
  const body = [
    ...(today.length ? [`Hoje: ${today.map(line).join("; ")}`] : []),
    ...(tomorrow.length ? [`Amanhã: ${tomorrow.map(line).join("; ")}`] : []),
  ].join("\n");
  return { title, body };
}
