import type { State, Transaction } from "./domain";
import { emptyPersonalSchedule, emptyPlanning } from "./planning";
import { scheduleFutureEntry } from "./calendar";

/**
 * A launched expense or income dated after today has not happened yet: it is
 * planned money ("a pagar" / "a receber"), not money that left or came in.
 * Card purchases stay out (their installments are paid with the invoice,
 * which the calendar already shows), and so do transfers, entries a calendar
 * item or a bill recorded, and reconciled ones.
 */
export function isPlannedLaunch(t: Transaction, today: string) {
  return (
    t.date > today &&
    (t.kind === undefined || t.kind === "expense" || t.kind === "income") &&
    !t.cardId &&
    !t.recurringBillId &&
    !t.reconciliationId &&
    !t.externalId?.startsWith("calendar:")
  );
}

/** What already happened: the planned launches are left out. */
export const realized = (rows: Transaction[], today: string) =>
  rows.filter((t) => !isPlannedLaunch(t, today));

/**
 * Turns planned launches into calendar items: an expense becomes a payment to
 * make, an income an expected inflow, each in the household calendar or in
 * the owner's personal one, with its category, account and payer. They count
 * in the balance once marked as paid or received ("Pagar e lançar"). Entries
 * that are not planned (or not found) are left as they are.
 */
export function moveToSchedule(
  state: State,
  ids: string[],
  today: string,
  uuid: () => string,
) {
  let planning = state.planning ?? emptyPlanning(),
    personalSchedule = state.personalSchedule ?? emptyPersonalSchedule();
  const moved: Transaction[] = [];
  for (const t of state.transactions) {
    if (!ids.includes(t.id) || !isPlannedLaunch(t, today)) continue;
    const plan = scheduleFutureEntry(
      { ...state, planning, personalSchedule },
      {
        description: t.description,
        amount: t.amount,
        date: t.date,
        category: t.category,
        account: t.account,
        owner: t.owner === "shared" ? "shared" : "me",
        ...(t.owner === "shared" && t.paidBy ? { paidBy: t.paidBy } : {}),
      },
      uuid(),
    );
    if (plan.target === "household") planning = plan.planning;
    else personalSchedule = plan.personalSchedule;
    moved.push(t);
  }
  return {
    moved,
    planning: moved.some((t) => t.owner === "shared") ? planning : undefined,
    personalSchedule: moved.some((t) => t.owner !== "shared")
      ? personalSchedule
      : undefined,
  };
}
