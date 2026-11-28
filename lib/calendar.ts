import { classify, type State, type Transaction } from "./domain";
import { addMonths, emptyPlanning, invoice, type Planning } from "./planning";

export type CalendarStatus = "paid" | "overdue" | "today" | "upcoming";
export type CalendarEntry = {
  id: string;
  /** "inflow" is money coming in; everything else is a payment. */
  kind: "payment" | "bill" | "card" | "inflow";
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

export function calendarMonthHorizon(startMonth: string) {
  const endMonth = `${Number(startMonth.slice(0, 4)) + 1}-06`;
  const months: string[] = [];
  for (
    let month = startMonth;
    month <= endMonth;
    month = addMonths(`${month}-01`, 1).slice(0, 7)
  )
    months.push(month);
  return months;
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

/** Expected income falling in `month`: one-off ones in their month, monthly ones from their first month on. */
export function inflowsOfMonth(planning: Planning, month: string) {
  return (planning.inflows ?? []).flatMap((i) => {
    const first = i.date.slice(0, 7);
    const date =
      i.repeat === "once"
        ? first === month
          ? i.date
          : null
        : month >= first
          ? dueDate(month, Number(i.date.slice(8)))
          : null;
    return date
      ? [
          {
            sourceId: i.id,
            name: i.name,
            amount: i.amount,
            date,
            repeat: i.repeat,
            received: i.received.includes(month),
          },
        ]
      : [];
  });
}

/**
 * Everything due in `month`: one-off scheduled payments, recurring bills, card
 * invoices and expected income. A card invoice for cycle M is due on the
 * card's due day of M+1.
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
  for (const i of inflowsOfMonth(planning, month))
    entries.push({
      id: `inflow-${i.sourceId}`,
      kind: "inflow",
      sourceId: i.sourceId,
      name: i.name,
      amount: i.amount,
      date: i.date,
      status: paymentStatus(i.date, i.received, today),
    });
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

export type MarkableKind = "payment" | "bill" | "inflow";

/** externalId prefix of the entry a calendar item created, so unmarking can find and remove it. */
export const calendarEntryPrefix = (
  kind: MarkableKind,
  sourceId: string,
  date: string,
) =>
  kind === "payment"
    ? `calendar:payment:${sourceId}:`
    : `calendar:${kind}:${sourceId}:${date.slice(0, 7)}:`;

/**
 * Marks a scheduled payment, a recurring bill or an expected income (for the
 * month of `date`) as paid/received or not. Marking with `record` also returns
 * the household entry to add: an expense, or an income for money coming in
 * (dated on the due day, or today if it happened early). Unmarking returns the
 * ids of the entries this item had recorded. Returns null if the item is gone.
 */
export function setCalendarPaid(
  state: State,
  item: { kind: MarkableKind; sourceId: string; date: string },
  paid: boolean,
  options: { record: boolean; today: string; id: string; uuid: string },
): { planning: Planning; add?: Transaction; remove: string[] } | null {
  const planning = state.planning ?? emptyPlanning();
  const month = item.date.slice(0, 7);
  if (item.kind === "inflow") {
    const inflow = (planning.inflows ?? []).find((i) => i.id === item.sourceId),
      occurrence = inflowsOfMonth(planning, month).find(
        (i) => i.sourceId === item.sourceId,
      );
    if (!inflow || !occurrence) return null;
    const prefix = calendarEntryPrefix("inflow", inflow.id, occurrence.date);
    const next: Planning = {
      ...planning,
      inflows: (planning.inflows ?? []).map((i) =>
        i.id === inflow.id
          ? {
              ...i,
              received: paid
                ? [...new Set([...i.received, month])]
                : i.received.filter((m) => m !== month),
            }
          : i,
      ),
    };
    const recorded = state.transactions.filter((t) =>
      t.externalId?.startsWith(prefix),
    );
    if (!paid) return { planning: next, remove: recorded.map((t) => t.id) };
    if (!options.record || recorded.length)
      return { planning: next, remove: [] };
    // Income goes to "Rendimentos" unless a rule says otherwise.
    const suggested = classify(inflow.name, state.rules),
      category =
        suggested !== "other" &&
        state.categories.some((c) => c.id === suggested)
          ? suggested
          : state.categories.some((c) => c.id === "income")
            ? "income"
            : suggested;
    return {
      planning: next,
      remove: [],
      add: {
        id: options.id,
        date:
          occurrence.date <= options.today ? occurrence.date : options.today,
        description: inflow.name,
        amount: inflow.amount,
        category,
        kind: "income",
        owner: "shared",
        account: "Conta principal",
        externalId: `${prefix}${options.uuid}`,
      },
    };
  }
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
  const date = payment ? payment.date : dueDate(month, bill!.day),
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
  // A bill's own category wins; otherwise the rules decide.
  const suggested =
      bill?.category && state.categories.some((c) => c.id === bill.category)
        ? bill.category
        : classify(source.name, state.rules),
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
