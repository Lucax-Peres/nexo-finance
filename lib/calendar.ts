import { classify, isEconomic, type State, type Transaction } from "./domain";
import {
  addMonths,
  emptyPersonalSchedule,
  emptyPlanning,
  invoice,
  type PersonalSchedule,
  type Planning,
} from "./planning";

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
  /** Scheduled by the viewer as personal: kept in their preferences, never shown to others. */
  personal?: boolean;
};

/** Due date for a monthly day, clamped to the month's last day (day 31 in February → 28/29). */
export function dueDate(month: string, day: number) {
  const last = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

/** A recurring bill's due date in `month`, unless it was moved that month. */
export const billDate = (
  b: { day: number; moved?: Record<string, number> },
  month: string,
) => dueDate(month, b.moved?.[month] ?? b.day);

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
export function inflowsOfMonth(
  planning: Pick<Planning, "inflows">,
  month: string,
) {
  return (planning.inflows ?? []).flatMap((i) => {
    const first = i.date.slice(0, 7);
    const date =
      i.repeat === "once"
        ? first === month
          ? i.date
          : null
        : month >= first
          ? dueDate(month, i.moved?.[month] ?? Number(i.date.slice(8)))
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
    const date = billDate(b, month);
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
  const personal = state.personalSchedule ?? emptyPersonalSchedule();
  for (const p of personal.payments)
    if (p.date.startsWith(month))
      entries.push({
        id: `mine-payment-${p.id}`,
        kind: "payment",
        sourceId: p.id,
        name: p.name,
        amount: p.amount,
        date: p.date,
        status: paymentStatus(p.date, p.paid, today),
        personal: true,
      });
  for (const i of inflowsOfMonth(personal, month))
    entries.push({
      id: `mine-inflow-${i.sourceId}`,
      kind: "inflow",
      sourceId: i.sourceId,
      name: i.name,
      amount: i.amount,
      date: i.date,
      status: paymentStatus(i.date, i.received, today),
      personal: true,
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
    // The category it was launched with; otherwise "Rendimentos" unless a rule says otherwise.
    const suggested = classify(inflow.name, state.rules),
      category =
        inflow.category &&
        state.categories.some((c) => c.id === inflow.category)
          ? inflow.category
          : suggested !== "other" &&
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
        account: inflow.account ?? "Conta principal",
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
  const date = payment ? payment.date : billDate(bill!, month),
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
  // The category it was launched with (or the bill's own) wins; otherwise the rules decide.
  const own = payment?.category ?? bill?.category,
    suggested =
      own && state.categories.some((c) => c.id === own)
        ? own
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
      account: payment?.account ?? "Conta principal",
      externalId: `${prefix}${options.uuid}`,
      ...(payment?.paidBy ? { paidBy: payment.paidBy } : {}),
      ...(bill ? { recurringBillId: bill.id } : {}),
    },
  };
}

/**
 * Marks a household or a personal item. A personal item lives in the viewer's
 * preferences, and what it records is a personal entry, never shared.
 */
export function setScheduledPaid(
  state: State,
  item: { kind: MarkableKind; sourceId: string; date: string; personal?: boolean },
  paid: boolean,
  options: { record: boolean; today: string; id: string; uuid: string },
):
  | {
      planning?: Planning;
      personalSchedule?: PersonalSchedule;
      add?: Transaction;
      remove: string[];
    }
  | null {
  if (!item.personal) return setCalendarPaid(state, item, paid, options);
  if (item.kind === "bill") return null;
  const schedule = state.personalSchedule ?? emptyPersonalSchedule();
  const result = setCalendarPaid(
    {
      ...state,
      planning: {
        ...emptyPlanning(),
        payments: schedule.payments,
        inflows: schedule.inflows,
      },
    },
    item,
    paid,
    options,
  );
  if (!result) return null;
  let add: Transaction | undefined;
  if (result.add) {
    const { paidBy: _paidBy, ...rest } = result.add;
    add = { ...rest, owner: "me" };
  }
  return {
    personalSchedule: {
      payments: (result.planning.payments ?? []).map(
        ({ paidBy: _p, ...p }) => p,
      ),
      inflows: result.planning.inflows ?? [],
    },
    ...(add ? { add } : {}),
    remove: result.remove,
  };
}

/**
 * Entries already launched in `month` that the calendar shows on their day.
 * Transfers and card payments are left out (they move money, not spend it),
 * and so are entries a calendar item recorded or a bill matched: the item
 * itself already shows them as paid.
 */
export function launchedOfMonth(state: State, month: string) {
  return state.transactions
    .filter(
      (t) =>
        t.date.startsWith(month) &&
        isEconomic(t) &&
        t.kind !== "transfer_out" &&
        !t.recurringBillId &&
        !t.externalId?.startsWith("calendar:"),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.description.localeCompare(b.description),
    );
}

/** Warranties of the household's goods that end in `month`. */
export function warrantiesOfMonth(state: State, month: string) {
  // Only warranties the couple asked to see there: purchase plans stay out
  // of the calendar unless chosen.
  return (state.planning?.purchases ?? []).flatMap((p) =>
    p.bought?.remindWarranty && p.bought.warrantyUntil?.startsWith(month)
      ? [{ id: `warranty-${p.id}`, sourceId: p.id, name: p.name, date: p.bought.warrantyUntil }]
      : [],
  );
}

/**
 * Turns an entry launched with a future date into a calendar item: a
 * scheduled payment for spending, an expected income for money coming in. A
 * shared entry goes to the household calendar; a personal one to the viewer's
 * own schedule. It counts in the balance once marked as paid or received.
 */
export function scheduleFutureEntry(
  state: State,
  entry: {
    description: string;
    amount: number;
    date: string;
    category: string;
    account: string;
    owner: "me" | "shared";
    paidBy?: 1 | 2;
  },
  id: string,
):
  | { target: "household"; planning: Planning }
  | { target: "personal"; personalSchedule: PersonalSchedule } {
  const name = entry.description.trim().slice(0, 80),
    common = {
      id,
      name,
      amount: Math.abs(entry.amount),
      date: entry.date,
      category: entry.category,
      account: entry.account,
    };
  const payment = { ...common, paid: false },
    inflow = { ...common, repeat: "once" as const, received: [] };
  if (entry.owner === "me") {
    const schedule = state.personalSchedule ?? emptyPersonalSchedule();
    return {
      target: "personal",
      personalSchedule:
        entry.amount > 0
          ? { ...schedule, inflows: [...schedule.inflows, inflow] }
          : { ...schedule, payments: [...schedule.payments, payment] },
    };
  }
  const planning = state.planning ?? emptyPlanning();
  return {
    target: "household",
    planning:
      entry.amount > 0
        ? { ...planning, inflows: [...(planning.inflows ?? []), inflow] }
        : {
            ...planning,
            payments: [
              ...(planning.payments ?? []),
              { ...payment, ...(entry.paidBy ? { paidBy: entry.paidBy } : {}) },
            ],
          },
  };
}
