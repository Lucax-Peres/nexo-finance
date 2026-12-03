import { calendarEntries } from "./calendar";
import { isEconomic, type State } from "./domain";
import { isPlannedLaunch } from "./planned";

/**
 * What the month still has to pay and to receive: unpaid calendar items
 * (scheduled payments, recurring bills, card invoices, expected income) plus
 * launches dated after today. The same numbers as the Calendário's "A pagar
 * no mês" and "A receber no mês".
 *
 * `owner` follows the overview's visibility filter: "me" keeps the viewer's
 * personal items, "shared" the household's.
 */
export function monthDues(
  state: State,
  month: string,
  today: string,
  owner: "all" | "me" | "shared" = "all",
) {
  const entries = calendarEntries(state, month, today).filter(
    (e) =>
      owner === "all" || (owner === "me" ? e.personal : !e.personal),
  );
  const planned = state.transactions.filter(
    (t) =>
      t.date.startsWith(month) &&
      isEconomic(t) &&
      isPlannedLaunch(t, today) &&
      (owner === "all" || t.owner === owner),
  );
  const outgoing = entries.filter((e) => e.kind !== "inflow"),
    open = outgoing.filter((e) => e.status !== "paid"),
    paid = outgoing.filter((e) => e.status === "paid"),
    incomingOpen = entries.filter(
      (e) => e.kind === "inflow" && e.status !== "paid",
    ),
    plannedOut = planned.filter((t) => t.amount < 0),
    plannedIn = planned.filter((t) => t.amount > 0);
  const toPay =
      open.reduce((s, e) => s + e.amount, 0) -
      plannedOut.reduce((s, t) => s + t.amount, 0),
    paidTotal = paid.reduce((s, e) => s + e.amount, 0);
  return {
    toPay,
    toPayCount: open.length + plannedOut.length,
    toReceive:
      incomingOpen.reduce((s, e) => s + e.amount, 0) +
      plannedIn.reduce((s, t) => s + t.amount, 0),
    toReceiveCount: incomingOpen.length + plannedIn.length,
    paidTotal,
    paidShare:
      paidTotal + toPay ? Math.round((paidTotal / (paidTotal + toPay)) * 100) : 0,
    overdue: open.filter((e) => e.status === "overdue").length,
  };
}
