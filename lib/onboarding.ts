import type { State, Transaction } from "./domain";
import { emptyPlanning } from "./planning";

export type FirstStepId = "income" | "entry" | "bills";

/** Entries that came from a bank file (typed, calendar and purchase ones are marked). */
const imported = (t: Transaction) =>
  Boolean(t.externalId) &&
  !/^(manual|calendar|purchase):/.test(t.externalId ?? "");

/**
 * "Comece em 3 passos": how much comes in each month, the first entry, and
 * the fixed bills (or a bank statement, which brings them along). Shown while
 * a step is missing and the household is still new: with a real history the
 * forecast already learns the income and the bills by itself.
 */
export function firstSteps(
  state: State,
  /** The forecast already found a regular income (in the history, say). */
  incomeKnown = false,
) {
  const planning = state.planning ?? emptyPlanning(),
    personal = state.personalSchedule;
  const done: Record<FirstStepId, boolean> = {
    income:
      incomeKnown ||
      (planning.expectedIncome ?? 0) > 0 ||
      [...(planning.inflows ?? []), ...(personal?.inflows ?? [])].some(
        (i) => i.repeat === "monthly",
      ),
    entry: state.transactions.length > 0,
    bills:
      planning.bills.length > 0 ||
      (planning.payments ?? []).length > 0 ||
      (personal?.payments.length ?? 0) > 0 ||
      state.transactions.some(imported),
  };
  const count = Object.values(done).filter(Boolean).length;
  return {
    done,
    count,
    show: count < 3 && state.transactions.length < 20,
  };
}

/**
 * Whether there is anything to sum up yet: entries, calendar items or an
 * expected income. Until then the overview shows the first steps instead of
 * cards and charts full of zeros.
 */
export function hasFinanceData(state: State) {
  const planning = state.planning ?? emptyPlanning(),
    personal = state.personalSchedule;
  return (
    state.transactions.length > 0 ||
    (planning.expectedIncome ?? 0) > 0 ||
    planning.bills.length > 0 ||
    (planning.payments ?? []).length > 0 ||
    (planning.inflows ?? []).length > 0 ||
    (personal?.payments.length ?? 0) > 0 ||
    (personal?.inflows.length ?? 0) > 0
  );
}
