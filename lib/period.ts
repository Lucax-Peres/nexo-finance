import type { State } from "./domain";
import { addMonths } from "./planning";

/** The month `by` months away from `month` ("2026-12", 1 → "2027-01"). */
export const shiftMonth = (month: string, by: number) =>
  addMonths(`${month}-01`, by).slice(0, 7);

/**
 * The months the period can show: every month from the oldest with data (and
 * at least twelve months back) to the calendar's horizon (June of next year), without gaps, so stepping one
 * month at a time never skips one. Grouped as the select shows them: the
 * current month first, then the months ahead ("Planejar", nearest first) and
 * the months before ("Anteriores", most recent first).
 */
export function periodMonths(
  dataMonths: string[],
  current: string,
  selected: string,
) {
  const horizon = `${Number(current.slice(0, 4)) + 1}-06`,
    // A year back is always there, with or without data, to look at the past.
    yearBack = shiftMonth(current, -12);
  const known = [...dataMonths, current, selected, horizon, yearBack].sort();
  const all: string[] = [];
  for (
    let m = known[0];
    m <= known[known.length - 1];
    m = shiftMonth(m, 1)
  )
    all.push(m);
  return {
    first: all[0],
    last: all[all.length - 1],
    ahead: all.filter((m) => m > current),
    before: all.filter((m) => m < current).reverse(),
  };
}

/** "Dezembro" in the current year, "Dezembro de 2025" in any other. */
export function periodLabel(month: string, current: string) {
  const name = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    timeZone: "UTC",
  });
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  return month.slice(0, 4) === current.slice(0, 4)
    ? label
    : `${label} de ${month.slice(0, 4)}`;
}

/**
 * Every month with something recorded: entries in Transações, items of the
 * Calendário (the household's and the viewer's own) and purchases bought.
 * The period list reaches back to the oldest of them.
 */
export function recordedMonths(state: State) {
  const dates = [
    ...state.transactions.map((t) => t.date),
    ...(state.planning?.payments ?? []).map((p) => p.date),
    ...(state.planning?.inflows ?? []).map((i) => i.date),
    ...(state.personalSchedule?.payments ?? []).map((p) => p.date),
    ...(state.personalSchedule?.inflows ?? []).map((i) => i.date),
    ...(state.planning?.purchases ?? []).flatMap((p) =>
      p.bought ? [p.bought.date] : [],
    ),
  ];
  return [
    ...new Set(
      dates.filter((d) => /^\d{4}-\d{2}/.test(d ?? "")).map((d) => d.slice(0, 7)),
    ),
  ];
}
