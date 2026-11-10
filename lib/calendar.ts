import type { State } from "./domain";
import { addMonths, emptyPlanning, invoice } from "./planning";

export type CalendarStatus = "paid" | "overdue" | "today" | "upcoming";
export type CalendarEntry = {
  id: string;
  kind: "payment" | "bill" | "card";
  sourceId: string;
  name: string;
  amount: number;
  date: string;
  status: CalendarStatus;
};

/** Due date for a monthly day, clamped to the month's last day (day 31 in February → 28/29). */
export function dueDate(month: string, day: number) {
  const last = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

export function paymentStatus(
  date: string,
  paid: boolean,
  today: string,
): CalendarStatus {
  if (paid) return "paid";
  if (date < today) return "overdue";
  return date === today ? "today" : "upcoming";
}

/**
 * Everything due in `month`: one-off scheduled payments, recurring bills and
 * card invoices. A card invoice for cycle M is due on the card's due day of M+1.
 */
export function calendarEntries(
  state: State,
  month: string,
  today: string,
): CalendarEntry[] {
  const planning = state.planning ?? emptyPlanning(),
    entries: CalendarEntry[] = [];
  for (const p of planning.payments ?? [])
    if (p.date.startsWith(month))
      entries.push({
        id: `payment-${p.id}`,
        kind: "payment",
        sourceId: p.id,
        name: p.name,
        amount: p.amount,
        date: p.date,
        status: paymentStatus(p.date, p.paid, today),
      });
  for (const b of planning.bills) {
    const date = dueDate(month, b.day);
    entries.push({
      id: `bill-${b.id}`,
      kind: "bill",
      sourceId: b.id,
      name: b.name,
      amount: b.amount,
      date,
      status: paymentStatus(date, b.paidMonths.includes(month), today),
    });
  }
  const cycle = addMonths(`${month}-01`, -1).slice(0, 7);
  for (const c of planning.cards) {
    const bill = invoice(state.transactions, c.id, cycle, c.closingDay);
    if (!bill.purchases) continue;
    const date = dueDate(month, c.dueDay);
    entries.push({
      id: `card-${c.id}`,
      kind: "card",
      sourceId: c.id,
      name: `Fatura ${c.name}`,
      amount: bill.outstanding || bill.purchases,
      date,
      status: paymentStatus(date, bill.outstanding === 0, today),
    });
  }
  return entries.sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name),
  );
}
