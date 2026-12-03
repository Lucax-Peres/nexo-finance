import { isEconomic, type State, type Transaction } from "./domain";
import { addMonths, emptyPlanning } from "./planning";
import { inflowsOfMonth } from "./calendar";
import { isPlannedLaunch } from "./planned";

export const daysInMonth = (month: string) => {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
};

/**
 * Spending that is a fixed commitment rather than day-to-day: linked to a
 * recurring bill, paid from the calendar, or a card installment. It stays out
 * of the daily average so it is not projected twice.
 */
const isCommitment = (t: Transaction) =>
  Boolean(
    t.recurringBillId ||
    t.externalId?.startsWith("calendar:") ||
    (t.installments ?? 1) > 1,
  );
const spending = (rows: Transaction[]) =>
  rows.reduce((sum, t) => sum + (t.amount < 0 ? -t.amount : 0), 0);

/**
 * Where the month is heading: what came in and went out so far, the income
 * still expected, unpaid bills of the calendar and an estimate of day-to-day
 * spending for the days left. `rows` is what the viewer is looking at (the
 * owner filter applies), `today` is a YYYY-MM-DD date.
 */
export function monthEndForecast(
  state: State,
  rows: Transaction[],
  month: string,
  today: string,
) {
  const planning = state.planning ?? emptyPlanning(),
    days = daysInMonth(month),
    current = today.slice(0, 7);
  const status: "past" | "current" | "future" =
    month < current ? "past" : month > current ? "future" : "current";
  const elapsed =
    status === "past" ? days : status === "future" ? 0 : Number(today.slice(8));
  const remainingDays = days - elapsed;

  const ofMonth = (m: string) =>
    rows.filter((t) => t.date.startsWith(m) && isEconomic(t));
  const allMonthRows = ofMonth(month);
  // Entries dated after today have not happened yet: they are still to pay or
  // to receive, next to the calendar's items.
  const planned = allMonthRows.filter((t) => isPlannedLaunch(t, today)),
    monthRows = allMonthRows.filter((t) => !isPlannedLaunch(t, today));
  const received = monthRows.reduce(
    (sum, t) => sum + (t.amount > 0 ? t.amount : 0),
    0,
  );
  const spent = spending(monthRows);
  const expectedIncome = planning.expectedIncome ?? 0;
  // Income scheduled in the calendar and not received yet.
  const inflows =
    status === "past"
      ? []
      : [
          ...inflowsOfMonth(planning, month),
          // The viewer's own expected income counts too (only they see it).
          ...inflowsOfMonth(state.personalSchedule ?? { inflows: [] }, month),
        ]
          .filter((i) => !i.received)
          .map((i) => ({
            id: i.sourceId,
            name: i.name,
            amount: i.amount,
            date: i.date,
          }))
          .concat(
            planned
              .filter((t) => t.amount > 0)
              .map((t) => ({
                id: t.id,
                name: t.description,
                amount: t.amount,
                date: t.date,
              })),
          )
          .sort((a, b) => a.date.localeCompare(b.date));
  const inflowsPending = inflows.reduce((sum, i) => sum + i.amount, 0);
  // The monthly estimate and the scheduled entries usually describe the same
  // money (the salary is in both), so the larger one counts, never the sum.
  const incomePending =
    status === "past"
      ? 0
      : Math.max(0, expectedIncome - received, inflowsPending);

  // Calendar entries still to pay this month (late ones included: they are still owed).
  const bills =
    status === "past"
      ? []
      : [
          ...planning.bills
            .filter(
              (b) =>
                !b.paidMonths.includes(month) &&
                !monthRows.some((t) => t.recurringBillId === b.id),
            )
            .map((b) => ({
              id: b.id,
              name: b.name,
              amount: b.amount,
              date: `${month}-${String(Math.min(b.day, days)).padStart(2, "0")}`,
            })),
          ...[
            ...(planning.payments ?? []),
            ...(state.personalSchedule?.payments ?? []),
          ]
            .filter((p) => !p.paid && p.date.startsWith(month))
            .map((p) => ({
              id: p.id,
              name: p.name,
              amount: p.amount,
              date: p.date,
            })),
          ...planned
            .filter((t) => t.amount < 0)
            .map((t) => ({
              id: t.id,
              name: t.description,
              amount: -t.amount,
              date: t.date,
            })),
        ].sort((a, b) => a.date.localeCompare(b.date));
  const billsPending = bills.reduce((sum, b) => sum + b.amount, 0);

  // Day-to-day pace: the last three months that had spending, or this month's
  // own pace once a few days have passed.
  const history = [1, 2, 3]
    .map((back) => addMonths(`${month}-01`, -back).slice(0, 7))
    .map((m) => ({
      month: m,
      total: spending(ofMonth(m).filter((t) => !isCommitment(t))),
    }))
    .filter((m) => m.total > 0);
  let daily = 0;
  let basis: "history" | "pace" | "none" = "none";
  if (history.length) {
    daily =
      history.reduce((sum, m) => sum + m.total / daysInMonth(m.month), 0) /
      history.length;
    basis = "history";
  } else if (elapsed >= 5) {
    daily =
      spending(monthRows.filter((t) => !isCommitment(t))) /
      Math.max(1, elapsed);
    basis = "pace";
  }
  const variable = status === "past" ? 0 : Math.round(daily * remainingDays);

  return {
    month,
    status,
    days,
    elapsed,
    remainingDays,
    received,
    expectedIncome,
    inflows,
    inflowsPending,
    incomePending,
    spent,
    bills,
    billsPending,
    daily: Math.round(daily),
    basis,
    variable,
    projected: received + incomePending - spent - billsPending - variable,
  };
}
