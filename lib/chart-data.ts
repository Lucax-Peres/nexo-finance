/**
 * Data shaping for the editorial charts: the month as a cascade (what came
 * in, what each group of spending took, what was left), the month's spending
 * as a calendar heatmap, the year portrait's average, the investment time
 * axis and which side of a line its end label goes. Everything is in cents;
 * nothing here knows about colours or React.
 */
import { groupOf } from "./categories";
import { isEconomic, type Category, type Transaction } from "./domain";

export type WaterfallStep = {
  label: string;
  start: number;
  end: number;
  kind: "income" | "expense" | "total";
};

/**
 * The month as a cascade: income from zero up, then each category steps down
 * from where the previous one ended (largest first), and a last bar from zero
 * to the result, below zero when more went out than came in. Categories past
 * `maxBars` are summed into "Outros" (together with a category already called
 * that), so there are never more than `maxBars` spending bars. An empty month
 * (no income, no spending) has no steps.
 */
export function waterfallSteps(
  income: number,
  expensesByCategory: { id: string; label: string; cents: number }[],
  maxBars = 6,
): WaterfallStep[] {
  const spent = expensesByCategory
    .filter((c) => c.cents > 0)
    .sort((a, b) => b.cents - a.cents);
  if (income <= 0 && !spent.length) return [];
  const isOther = (c: { id: string; label: string }) =>
    c.id === "other" || c.label === "Outros";
  const named = spent.filter((c) => !isOther(c));
  let other = spent.filter(isOther).reduce((s, c) => s + c.cents, 0);
  const room = Math.max(1, maxBars);
  // Keep every named category when they fit; otherwise leave the last slot to "Outros".
  const fits = named.length + (other > 0 ? 1 : 0) <= room;
  const kept = fits ? named : named.slice(0, room - 1);
  if (!fits) other += named.slice(room - 1).reduce((s, c) => s + c.cents, 0);
  const bars = [...kept.map((c) => ({ label: c.label, cents: c.cents }))];
  if (other > 0) bars.push({ label: "Outros", cents: other });

  const steps: WaterfallStep[] = [];
  if (income > 0) steps.push({ label: "Entrou", start: 0, end: income, kind: "income" });
  let level = Math.max(income, 0);
  for (const b of bars) {
    steps.push({ label: b.label, start: level, end: level - b.cents, kind: "expense" });
    level -= b.cents;
  }
  steps.push({ label: level < 0 ? "Faltou" : "Sobrou", start: 0, end: level, kind: "total" });
  return steps;
}

export type HeatmapDay = { date: string; cents: number; level: 0 | 1 | 2 | 3 | 4 };

/** Days in a "YYYY-MM" month. */
export function daysInMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/**
 * One item per day of the month with what went out that day. Days with
 * spending take a level from 1 to 4 by quartile among those days (ties share
 * the higher level, so a single day, or all-equal days, read as 4); a day
 * without spending is 0. Amounts from other months are ignored.
 */
export function heatmapDays(
  month: string,
  expenses: { date: string; cents: number }[],
): HeatmapDay[] {
  const total = new Map<string, number>();
  for (const e of expenses) {
    if (!e.date.startsWith(`${month}-`) || !Number.isFinite(e.cents)) continue;
    const day = e.date.slice(0, 10);
    total.set(day, (total.get(day) ?? 0) + e.cents);
  }
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => {
    const date = `${month}-${String(i + 1).padStart(2, "0")}`;
    return { date, cents: Math.max(0, total.get(date) ?? 0) };
  });
  const spent = days.map((d) => d.cents).filter((c) => c > 0).sort((a, b) => a - b);
  const levelOf = (cents: number): HeatmapDay["level"] => {
    if (cents <= 0 || !spent.length) return 0;
    let atOrBelow = 0;
    while (atOrBelow < spent.length && spent[atOrBelow] <= cents) atOrBelow++;
    return Math.min(4, Math.max(1, Math.ceil((4 * atOrBelow) / spent.length))) as HeatmapDay["level"];
  };
  return days.map((d) => ({ ...d, level: levelOf(d.cents) }));
}

const at = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`);
const longDay = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});
const longMonth = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "quinta-feira, 12 de março": the date a chart tooltip writes out. */
export const fullDate = (date: string) => longDay.format(at(date));

/** "março de 2026", for a monthly point. */
export const fullMonth = (month: string) => longMonth.format(at(`${month.slice(0, 7)}-15`));

/**
 * What went out per category group (subcategories added to their group),
 * largest first; only entries that count as spending (see `isEconomic`). An
 * entry whose category no longer exists is counted under "Outros", so the
 * groups always add up to the month's "Saiu".
 */
export function spendingByGroup(rows: Transaction[], categories: Category[]) {
  const sums = new Map<string, number>();
  for (const t of rows) {
    if (t.amount >= 0 || !isEconomic(t)) continue;
    const group = groupOf(t.category, categories);
    const id = categories.some((c) => c.id === group) ? group : "other";
    sums.set(id, (sums.get(id) ?? 0) - t.amount);
  }
  return [...sums]
    .map(([id, cents]) => ({
      id,
      label: categories.find((c) => c.id === id)?.name ?? "Outros",
      cents,
    }))
    .sort((a, b) => b.cents - a.cents);
}

/** What went out each day (entries that count as spending), for `heatmapDays`. */
export function dailySpending(rows: Transaction[]) {
  const sums = new Map<string, number>();
  for (const t of rows) {
    if (t.amount >= 0 || !isEconomic(t)) continue;
    const day = t.date.slice(0, 10);
    sums.set(day, (sums.get(day) ?? 0) - t.amount);
  }
  return [...sums].map(([date, cents]) => ({ date, cents })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Average spending per month of the year portrait, drawn as a light line
 * across its bars: only months already closed (the one running is partial)
 * and with entries count. With fewer than two of them there is nothing to
 * average, so no line (null).
 */
export function yearSpendingMean(
  months: { month: string; expenses: number; empty: boolean }[],
  current: string,
) {
  const closed = months.filter((m) => !m.empty && m.month < current);
  if (closed.length < 2) return null;
  return Math.round(closed.reduce((s, m) => s + m.expenses, 0) / closed.length);
}

/**
 * The time axis of the investment simulation, in one unit and evenly spaced:
 * from two years on, whole years ("0, 1a, 2a…", skipping 2, 5 or 10 at a time
 * so there are at most eleven labels) with light marks every quarter (every
 * half year past five years, every year when years are skipped); under two
 * years, months in steps of 1, 2, 3 or 6 with a light mark on each month in
 * between. `major` are labelled, `minor` are only marks.
 */
export function investAxis(months: number) {
  const total = Math.max(0, Math.floor(months));
  const range = (step: number) =>
    Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step);
  let step: number, minorStep: number, label: (month: number) => string;
  if (total < 24) {
    step = [1, 2, 3, 6].find((s) => total / s <= 8) ?? 6;
    minorStep = 1;
    label = (m) => `${m}m`;
  } else {
    const years = total / 12,
      yearStep = [1, 2, 5, 10].find((s) => years / s <= 10) ?? 10;
    step = yearStep * 12;
    minorStep = yearStep > 1 ? 12 : years <= 5 ? 3 : 6;
    label = (m) => `${m / 12}a`;
  }
  const major = range(step).map((month) => ({ month, label: month ? label(month) : "0" }));
  const minor = range(minorStep).filter((m) => m > 0 && m < total && m % step !== 0);
  return { major, minor };
}

/**
 * Room the "Fim do mês" label of "Saldo do mês, dia a dia" takes, as a share
 * of the plot height (170px on a computer, 130px on a phone): the leader puts
 * the label's near edge 14px from the point (`gap`, about 0.1) and the label
 * (about 17px tall) ends some 31px away (`reach`, 0.24 on the phone, the
 * tighter case). `stretch` is the share of the month's days under the label's
 * width: it is right-aligned and about 120px wide, some 40% of a phone's plot.
 */
export const END_LABEL_ROOM = { gap: 0.1, reach: 0.24, stretch: 0.4 };

/**
 * Which side of a line's last point its label goes, so the label does not sit
 * on the line. Heights run from 0 (top) to 1 (bottom); `stretch` is the line
 * under the label's width, `gap` how far the label's near edge sits from the
 * point (the leader) and `reach` its far edge. Above when it fits and the line
 * stays below the label there, else below on the same terms; when neither is
 * clear, the side with more room.
 */
export function endLabelSide(
  stretch: number[],
  end: number,
  { gap, reach }: { gap: number; reach: number },
): "above" | "below" {
  if (end - reach >= 0 && stretch.every((y) => y >= end - gap)) return "above";
  if (end + reach <= 1 && stretch.every((y) => y <= end + gap)) return "below";
  return end >= 1 - end ? "above" : "below";
}
