import { classify, type State, type Transaction } from "./domain";
import { addMonths, emptyPlanning, invoice, type Planning } from "./planning";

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

/** externalId prefix of the expense a calendar item created, so unmarking can find and remove it. */
export const calendarEntryPrefix = (
  kind: "payment" | "bill",
  sourceId: string,
  date: string,
) =>
  kind === "bill"
    ? `calendar:bill:${sourceId}:${date.slice(0, 7)}:`
    : `calendar:payment:${sourceId}:`;

/**
 * Marks a scheduled payment, or a recurring bill for the month of `date`, as
 * paid or unpaid. Paying with `record` also returns the household expense to
 * add (dated on the due day, or today if paid early); unpaying returns the ids
 * of the expenses this item had recorded. Returns null if the item is gone.
 */
export function setCalendarPaid(
  state: State,
  item: { kind: "payment" | "bill"; sourceId: string; date: string },
  paid: boolean,
  options: { record: boolean; today: string; id: string; uuid: string },
): { planning: Planning; add?: Transaction; remove: string[] } | null {
  const planning = state.planning ?? emptyPlanning();
  const payment =
      item.kind === "payment"
        ? planning.payments?.find((p) => p.id === item.sourceId)
        : undefined,
    bill =
      item.kind === "bill"
        ? planning.bills.find((b) => b.id === item.sourceId)
        : undefined,
    source = payment ?? bill;
  if (!source) return null;
  const month = item.date.slice(0, 7),
    date = payment ? payment.date : dueDate(month, bill!.day),
    prefix = calendarEntryPrefix(item.kind, item.sourceId, date);
  const next: Planning = payment
    ? {
        ...planning,
        payments: (planning.payments ?? []).map((p) =>
          p.id === payment.id ? { ...p, paid } : p,
        ),
      }
    : {
        ...planning,
        bills: planning.bills.map((b) =>
          b.id === bill!.id
            ? {
                ...b,
                paidMonths: paid
                  ? [...new Set([...b.paidMonths, month])]
                  : b.paidMonths.filter((m) => m !== month),
              }
            : b,
        ),
      };
  const recorded = state.transactions.filter((t) =>
    t.externalId?.startsWith(prefix),
  );
  if (!paid) return { planning: next, remove: recorded.map((t) => t.id) };
  if (!options.record || recorded.length) return { planning: next, remove: [] };
  const suggested = classify(source.name, state.rules),
    category = state.categories.some((c) => c.id === suggested)
      ? suggested
      : (state.categories.find((c) => c.id === "other") ??
          state.categories.find((c) => c.id !== "income"))!.id;
  return {
    planning: next,
    remove: [],
    add: {
      id: options.id,
      date: date <= options.today ? date : options.today,
      description: source.name,
      amount: -source.amount,
      category,
      kind: "expense",
      owner: "shared",
      account: "Conta principal",
      externalId: `${prefix}${options.uuid}`,
      ...(bill ? { recurringBillId: bill.id } : {}),
    },
  };
}
