import { isEconomic, type Category, type State, type Transaction } from "./domain";
import { addMonths } from "./planning";
import { groupOf } from "./categories";
import { daysInMonth, monthEndForecast } from "./month-end";
import { realized } from "./planned";

const spendingOf = (t: Transaction) =>
  isEconomic(t) && t.amount < 0 ? -t.amount : 0;

/**
 * The month's running result, day by day: what came in minus what went out.
 * Up to today it uses what happened; after today, the forecast (open bills,
 * expected income and the usual day-to-day spending). `low` is the tightest
 * day: when the most money has gone out compared with what came in.
 */
export function monthTimeline(
  state: State,
  rows: Transaction[],
  month: string,
  today: string,
) {
  const f = monthEndForecast(state, rows, month, today),
    days = daysInMonth(month),
    happened = realized(
      rows.filter((t) => t.date.startsWith(month) && isEconomic(t)),
      today,
    ),
    change = new Array<number>(days + 1).fill(0);
  const dayOf = (date: string) =>
    Math.min(days, Math.max(1, Number(date.slice(8, 10)) || 1));
  for (const t of happened) change[dayOf(t.date)] += t.amount;
  if (f.status !== "past") {
    // Overdue items are still owed: they land on the first day ahead.
    const ahead = (date: string) => Math.max(dayOf(date), f.elapsed + 1);
    for (const b of f.bills) change[Math.min(days, ahead(b.date))] -= b.amount;
    for (const i of f.inflows) change[Math.min(days, ahead(i.date))] += i.amount;
    // The monthly income estimate has no date: it counts at the end.
    change[days] += f.incomePending - f.inflowsPending;
    for (let d = f.elapsed + 1; d <= days; d++)
      change[d] -= Math.round(f.variable / Math.max(1, f.remainingDays));
  }
  let running = 0;
  const points = Array.from({ length: days }, (_, i) => {
    running += change[i + 1];
    return {
      day: i + 1,
      date: `${month}-${String(i + 1).padStart(2, "0")}`,
      value: running,
      forecast: i + 1 > f.elapsed,
    };
  });
  // The rounding of the daily estimate must not move the end of the line.
  if (f.status !== "past" && points.length)
    points[points.length - 1].value = f.projected;
  const low = points.reduce((min, p) => (p.value < min.value ? p : min), points[0]);
  return { points, low, projected: f.projected, elapsed: f.elapsed, status: f.status };
}

/**
 * Round values for a chart's axis that cover `min`..`max` and zero: about
 * `target` of them, in steps of 1, 2, 2.5 or 5 times a power of ten.
 */
export function axisTicks(min: number, max: number, target = 4) {
  const lo = Math.min(0, min),
    hi = Math.max(0, max),
    // Cents: never finer than R$ 1.
    raw = Math.max(100, (hi - lo) / Math.max(1, target - 1)),
    power = 10 ** Math.floor(Math.log10(raw)),
    step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step; v += step) {
    ticks.push(Math.round(v));
    if (v >= hi) break;
  }
  // A flat line still gets a scale.
  if (ticks.length < 2) ticks.push(ticks[0] + step);
  return ticks;
}

/**
 * Spending per category group this month next to the average of the three
 * months before (only months that have entries count, so a new household is
 * not compared with empty months). While the month is still running, both
 * sides stop at the same day: day 2 is compared with days 1 and 2 of the
 * months before, not with their whole month.
 */
export function categoryVsAverage(
  rows: Transaction[],
  categories: Category[],
  month: string,
  today: string,
) {
  const happened = realized(rows, today);
  const previous = [1, 2, 3]
    .map((back) => addMonths(`${month}-01`, -back).slice(0, 7))
    .filter((m) => happened.some((t) => t.date.startsWith(m)));
  const upTo = month === today.slice(0, 7) ? Number(today.slice(8, 10)) : 31;
  const totals = (m: string) => {
    const sums = new Map<string, number>();
    for (const t of happened)
      if (
        t.date.startsWith(m) &&
        Number(t.date.slice(8, 10)) <= upTo &&
        spendingOf(t)
      ) {
        const g = groupOf(t.category, categories);
        sums.set(g, (sums.get(g) ?? 0) + spendingOf(t));
      }
    return sums;
  };
  const current = totals(month),
    before = previous.map(totals);
  return categories
    .filter((c) => groupOf(c.id, categories) === c.id)
    .map((c) => {
      const now = current.get(c.id) ?? 0,
        average = previous.length
          ? Math.round(
              before.reduce((s, m) => s + (m.get(c.id) ?? 0), 0) /
                previous.length,
            )
          : 0;
      return {
        id: c.id,
        name: c.name,
        color: c.color,
        current: now,
        average,
        /** Percent above (positive) or below the average; null without history. */
        change: average ? Math.round(((now - average) / average) * 100) : null,
      };
    })
    .filter((c) => c.current > 0 || c.average > 0)
    .sort((a, b) => Math.max(b.current, b.average) - Math.max(a.current, a.average))
    .map((c) => ({
      ...c,
      months: previous.length,
      /** The day both sides stop at, while the month is running. */
      upTo: upTo < 31 ? upTo : null,
    }));
}

/**
 * The year month by month: what came in, went out and was left. The month
 * still running is shown but not ranked as the best or the worst.
 */
export function yearPortrait(rows: Transaction[], year: number, today: string) {
  const happened = realized(rows, today).filter(isEconomic);
  const months = Array.from({ length: 12 }, (_, i) => {
    const month = `${year}-${String(i + 1).padStart(2, "0")}`,
      ofMonth = happened.filter((t) => t.date.startsWith(month)),
      income = ofMonth.reduce((s, t) => s + (t.amount > 0 ? t.amount : 0), 0),
      expenses = ofMonth.reduce((s, t) => s + spendingOf(t), 0);
    return {
      month,
      income,
      expenses,
      balance: income - expenses,
      empty: ofMonth.length === 0,
    };
  });
  const used = months.filter((m) => !m.empty),
    closed = used.filter((m) => m.month < today.slice(0, 7));
  const best = closed.length
    ? closed.reduce((a, b) => (b.balance > a.balance ? b : a))
    : null;
  const worst = closed.length > 1
    ? closed.reduce((a, b) => (b.balance < a.balance ? b : a))
    : null;
  const income = used.reduce((s, m) => s + m.income, 0),
    expenses = used.reduce((s, m) => s + m.expenses, 0);
  return {
    year,
    months,
    income,
    expenses,
    balance: income - expenses,
    averageLeft: used.length ? Math.round((income - expenses) / used.length) : 0,
    best,
    worst: worst && best && worst.month !== best.month ? worst : null,
  };
}

/** Every tag in use, with its totals across all months. */
export function tagTotals(rows: Transaction[], today: string) {
  const tags = new Map<
    string,
    { tag: string; spent: number; received: number; rows: Transaction[] }
  >();
  for (const t of rows)
    for (const tag of t.tags ?? []) {
      const item = tags.get(tag) ?? { tag, spent: 0, received: 0, rows: [] };
      item.rows.push(t);
      if (isEconomic(t) && t.date <= today) {
        if (t.amount < 0) item.spent += -t.amount;
        else item.received += t.amount;
      }
      tags.set(tag, item);
    }
  return [...tags.values()]
    .map((item) => {
      const sorted = [...item.rows].sort((a, b) => b.date.localeCompare(a.date));
      return {
        ...item,
        rows: sorted,
        first: sorted[sorted.length - 1].date,
        last: sorted[0].date,
      };
    })
    .sort((a, b) => b.spent - a.spent || a.tag.localeCompare(b.tag));
}
