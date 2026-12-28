import { z } from "zod";
import { isEconomic, normalize, type State, type Transaction } from "./domain";
import { addMonths, emptyPlanning } from "./planning";
import { billDate, dueDate, inflowsOfMonth } from "./calendar";
import { isPlannedLaunch } from "./planned";

export const daysInMonth = (month: string) => {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).getUTCDate();
};

/**
 * The forecast assumptions the viewer switched off ("daily", or the id of a
 * detected income or bill). The household's ones are shared by both members;
 * one from personal entries stays private (see splitAssumptions).
 */
export const forecastAssumptionsSchema = z.object({
  off: z.array(z.string().trim().min(1).max(120)).max(100),
});
export type ForecastAssumptions = z.infer<typeof forecastAssumptionsSchema>;

/**
 * Who a switched-off assumption belongs to. The day-to-day estimate and the
 * series seen in the household's shared entries are the household's: both
 * members get the same forecast. A series found only in someone's personal
 * entries stays theirs, since its id carries a description the other member
 * must not see.
 */
export function splitAssumptions(off: string[], shared: Transaction[]) {
  const keys = new Set(shared.map((t) => seriesKey(t.description)));
  const household: string[] = [],
    personal: string[] = [];
  for (const id of new Set(off)) {
    const key = id.replace(/^(in|out):/, "").replace(/#\d+$/, "");
    (id === "daily" || keys.has(key) ? household : personal).push(id);
  }
  return { household, personal };
}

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
const dayOf = (date: string) => Number(date.slice(8, 10));

/**
 * What stays of a description from one month to the next: no accents, case,
 * digits or punctuation ("PIX Salário 11/2026" → "pix salario").
 */
export function seriesKey(description: string) {
  return normalize(description)
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Whether two names describe the same thing ("Aluguel" and "Aluguel do apto"). */
function nameScore(a: string, b: string) {
  if (!a || !b) return 0;
  if (a === b) return 3;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && ` ${long} `.includes(` ${short} `) ? 2 : 0;
}

/** A money movement that repeats every month on about the same day. */
export type Series = {
  /** Stable id, used by the on/off switch: "in:salario", "out:academia". */
  id: string;
  key: string;
  /** The description as last written. */
  name: string;
  /** Typical amount in cents (positive), on the safe side. */
  amount: number;
  /** Usual day of the month. */
  day: number;
  /** How many of the months looked at had it. */
  seen: number;
  /** The entries it was found in. */
  ids: string[];
  /** Calendar bills the entries were paid through, if any. */
  billIds: string[];
};

const median = (values: number[], high: boolean) => {
  const sorted = [...values].sort((a, b) => a - b),
    mid = (sorted.length - 1) / 2;
  return sorted[high ? Math.ceil(mid) : Math.floor(mid)];
};

/**
 * Income (sign 1) or spending (sign -1) that came in `months` at least twice,
 * about once a month, on similar days and with similar amounts: a salary, the
 * rent, a subscription. A description seen more than once in a month is
 * day-to-day (the market, Uber) and never a series, except income paid in two
 * parts (an advance on day 20 and the rest on day 5), which becomes two series.
 * Card installments are left out: they end, and the invoice shows them.
 */
export function detectSeries(
  rows: Transaction[],
  months: string[],
  sign: 1 | -1,
  /** Entries of the month being forecast, to tell day-to-day spending apart. */
  current: Transaction[] = [],
): Series[] {
  const fits = (t: Transaction) =>
    isEconomic(t) && Math.sign(t.amount) === sign && (t.installments ?? 1) <= 1;
  const byKey = new Map<string, Transaction[]>();
  for (const t of rows)
    if (months.includes(t.date.slice(0, 7)) && fits(t)) {
      const key = seriesKey(t.description);
      if (key) {
        const list = byKey.get(key);
        if (list) list.push(t);
        else byKey.set(key, [t]);
      }
    }
  const perMonth = sign > 0 ? 2 : 1;
  const out: Series[] = [];
  for (const [key, list] of byKey) {
    const counts = new Map<string, number>();
    for (const t of [
      ...list,
      ...current.filter((t) => fits(t) && seriesKey(t.description) === key),
    ])
      counts.set(t.date.slice(0, 7), (counts.get(t.date.slice(0, 7)) ?? 0) + 1);
    if ([...counts.values()].some((c) => c > perMonth)) continue;
    // Days close to each other (a week at most) form one series.
    const sorted = [...list].sort((a, b) => dayOf(a.date) - dayOf(b.date));
    const groups: Transaction[][] = [];
    for (const t of sorted) {
      const last = groups[groups.length - 1];
      if (last && dayOf(t.date) - dayOf(last[0].date) <= 7) last.push(t);
      else groups.push([t]);
    }
    if (groups.length > perMonth) continue;
    groups.forEach((group, i) => {
      const monthsSeen = new Set(group.map((t) => t.date.slice(0, 7)));
      if (monthsSeen.size < 2 || monthsSeen.size !== group.length) return;
      const amounts = group.map((t) => Math.abs(t.amount));
      // A salary moves a little; random transfers under one name do not repeat.
      if (Math.min(...amounts) < Math.max(...amounts) * (sign > 0 ? 0.6 : 0.4))
        return;
      const latest = group.reduce((a, b) => (b.date > a.date ? b : a));
      out.push({
        id: `${sign > 0 ? "in" : "out"}:${key}${i ? `#${i + 1}` : ""}`,
        key,
        name: latest.description.trim().slice(0, 60),
        // Income counts low and spending high, so the forecast does not promise too much.
        amount: median(amounts, sign < 0),
        day: median(
          group.map((t) => dayOf(t.date)),
          false,
        ),
        seen: monthsSeen.size,
        ids: group.map((t) => t.id),
        billIds: [
          ...new Set(
            group.flatMap((t) => (t.recurringBillId ? [t.recurringBillId] : [])),
          ),
        ],
      });
    });
  }
  return out.sort((a, b) => a.day - b.day || b.amount - a.amount);
}

type Cover = { name: string; amount: number; date: string; billId?: string };
/**
 * Pairs each series with what already covers it this month (an entry that
 * happened, or an item in the calendar), one to one and best match first: two
 * salaries are not both covered by one "Salário" in the calendar. Returns the
 * series left uncovered.
 */
function uncovered(series: Series[], items: Cover[]) {
  const pairs: { s: number; i: number; score: number }[] = [];
  series.forEach((s, si) =>
    items.forEach((item, ii) => {
      let score = nameScore(s.key, seriesKey(item.name));
      if (item.billId && s.billIds.includes(item.billId)) score = 4;
      // Same amount around the same day, under another name.
      if (
        !score &&
        Math.abs(item.amount - s.amount) <= s.amount * 0.1 &&
        Math.abs(dayOf(item.date) - s.day) <= 5
      )
        score = 1;
      // Closer to the usual day wins, for income paid in two parts.
      if (score)
        pairs.push({
          s: si,
          i: ii,
          score: score * 100 - Math.abs(dayOf(item.date) - s.day),
        });
    }),
  );
  const usedS = new Set<number>(),
    usedI = new Set<number>();
  for (const p of pairs.sort((a, b) => b.score - a.score))
    if (!usedS.has(p.s) && !usedI.has(p.i)) {
      usedS.add(p.s);
      usedI.add(p.i);
    }
  return series.filter((_, i) => !usedS.has(i));
}

export type ForecastItem = {
  id: string;
  name: string;
  amount: number;
  date: string;
  /** Repeats every month (a monthly calendar item or a detected series). */
  recurring?: boolean;
  /** Found in the history, not scheduled by anyone. */
  detected?: boolean;
};
/** A part of the forecast the viewer can switch off. */
export type Assumption = {
  id: string;
  kind: "income" | "bill" | "daily";
  name: string;
  amount: number;
  day?: number;
  on: boolean;
};

/**
 * Where the month is heading: what came in and went out so far, the income
 * still expected, unpaid bills of the calendar and an estimate of day-to-day
 * spending for the days left. Income and bills that repeat in the history but
 * are not in the calendar count too, on their usual day; each of them, and the
 * day-to-day estimate, can be switched off (`state.forecastAssumptions`).
 * `rows` is what the viewer is looking at (the owner filter applies), `today`
 * is a YYYY-MM-DD date.
 */
export function monthEndForecast(
  state: State,
  rows: Transaction[],
  month: string,
  today: string,
) {
  const planning = state.planning ?? emptyPlanning(),
    off = new Set(state.forecastAssumptions?.off ?? []),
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
  // Habits are read from the three months before (before this month, for a
  // month still ahead). A closed month needs none.
  const anchor = status === "future" ? current : month;
  const historyMonths = [1, 2, 3].map((back) =>
    addMonths(`${anchor}-01`, -back).slice(0, 7),
  );
  const looked = status === "past" ? [] : historyMonths;

  // Calendar income of the month, received or not.
  const calendarInflows =
    status === "past"
      ? []
      : [
          ...inflowsOfMonth(planning, month),
          // The viewer's own expected income counts too (only they see it).
          ...inflowsOfMonth(state.personalSchedule ?? { inflows: [] }, month),
        ];
  const allIncomeSeries = detectSeries(rows, looked, 1);
  // A salary that already came in, or is in the calendar, is not added again.
  const incomeSeries = uncovered(allIncomeSeries, [
    ...[...monthRows, ...planned]
      .filter((t) => t.amount > 0)
      .map((t) => ({ name: t.description, amount: t.amount, date: t.date })),
    ...calendarInflows,
  ]);
  const inflows: ForecastItem[] = [
    ...calendarInflows
      .filter((i) => !i.received)
      .map((i) => ({
        id: i.sourceId,
        name: i.name,
        amount: i.amount,
        date: i.date,
        recurring: i.repeat === "monthly",
      })),
    ...planned
      .filter((t) => t.amount > 0)
      .map((t) => ({
        id: t.id,
        name: t.description,
        amount: t.amount,
        date: t.date,
      })),
    ...incomeSeries
      .filter((s) => !off.has(s.id))
      .map((s) => ({
        id: s.id,
        name: s.name,
        amount: s.amount,
        date: dueDate(month, s.day),
        recurring: true,
        detected: true,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const inflowsPending = inflows.reduce((sum, i) => sum + i.amount, 0);
  // The monthly estimate and the scheduled entries usually describe the same
  // money (the salary is in both), so the larger one counts, never the sum.
  const incomePending =
    status === "past"
      ? 0
      : Math.max(0, expectedIncome - received, inflowsPending);
  /** Some regular income is known, so there is no need to ask for an estimate. */
  const incomeKnown =
    expectedIncome > 0 ||
    calendarInflows.some((i) => i.repeat === "monthly") ||
    allIncomeSeries.some((s) => !off.has(s.id));

  // Payments of the calendar this month, paid or not.
  const monthPayments = [
    ...(planning.payments ?? []),
    ...(state.personalSchedule?.payments ?? []),
  ].filter((p) => p.date.startsWith(month));
  const plannedOut = planned.filter((t) => t.amount < 0);
  const spendingSeries = detectSeries(rows, looked, -1, monthRows);
  // Repeating spending already paid this month or in the calendar is covered.
  const billSeries = uncovered(spendingSeries, [
    ...[...monthRows.filter((t) => t.amount < 0), ...plannedOut].map((t) => ({
      name: t.description,
      amount: -t.amount,
      date: t.date,
      billId: t.recurringBillId,
    })),
    ...planning.bills.map((b) => ({
      name: b.name,
      amount: b.amount,
      date: billDate(b, month),
      billId: b.id,
    })),
    ...monthPayments,
  ]);

  // Calendar entries still to pay this month (late ones included: they are still owed).
  const bills: ForecastItem[] =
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
              date: billDate(b, month),
              recurring: true,
            })),
          ...monthPayments
            .filter((p) => !p.paid)
            .map((p) => ({
              id: p.id,
              name: p.name,
              amount: p.amount,
              date: p.date,
            })),
          ...plannedOut.map((t) => ({
            id: t.id,
            name: t.description,
            amount: -t.amount,
            date: t.date,
          })),
          ...billSeries
            .filter((s) => !off.has(s.id))
            .map((s) => ({
              id: s.id,
              name: s.name,
              amount: s.amount,
              date: dueDate(month, s.day),
              recurring: true,
              detected: true,
            })),
        ].sort((a, b) => a.date.localeCompare(b.date));
  const billsPending = bills.reduce((sum, b) => sum + b.amount, 0);

  // Day-to-day pace: the last three months that had spending, or this month's
  // own pace once a few days have passed. Bills are counted on their own, so
  // what looks like one stays out: spending that repeats every month (unless
  // its switch is off, which makes it day-to-day again) and spending named
  // like a bill or payment of the calendar ("Aluguel" paid by hand before).
  const repeating = new Set(
    spendingSeries
      .filter((s) => !off.has(s.id) || !billSeries.includes(s))
      .flatMap((s) => s.ids),
  );
  const scheduledNames = [
    ...planning.bills.map((b) => b.name),
    ...monthPayments.map((p) => p.name),
    ...plannedOut.map((t) => t.description),
  ].map(seriesKey);
  const dayToDay = (list: Transaction[]) =>
    list.filter(
      (t) =>
        !isCommitment(t) &&
        !repeating.has(t.id) &&
        !scheduledNames.some((n) => nameScore(n, seriesKey(t.description))),
    );
  // A month with spending counts even if all of it was bills: its day-to-day was zero.
  const history = historyMonths
    .filter((m) => spending(ofMonth(m)) > 0)
    .map((m) => ({ month: m, total: spending(dayToDay(ofMonth(m))) }));
  let daily = 0;
  let basis: "history" | "pace" | "none" = "none";
  if (history.length) {
    daily =
      history.reduce((sum, m) => sum + m.total / daysInMonth(m.month), 0) /
      history.length;
    basis = "history";
  } else if (elapsed >= 5) {
    daily = spending(dayToDay(monthRows)) / Math.max(1, elapsed);
    basis = "pace";
  }
  const dailyOn = !off.has("daily");
  const estimate = status === "past" ? 0 : Math.round(daily * remainingDays);
  const variable = dailyOn ? estimate : 0;

  const assumptions: Assumption[] =
    status === "past"
      ? []
      : [
          ...incomeSeries.map((s) => ({
            id: s.id,
            kind: "income" as const,
            name: s.name,
            amount: s.amount,
            day: s.day,
            on: !off.has(s.id),
          })),
          ...billSeries.map((s) => ({
            id: s.id,
            kind: "bill" as const,
            name: s.name,
            amount: s.amount,
            day: s.day,
            on: !off.has(s.id),
          })),
          ...(basis === "none" || !remainingDays
            ? []
            : [
                {
                  id: "daily",
                  kind: "daily" as const,
                  name: "Dia a dia estimado",
                  amount: estimate,
                  on: dailyOn,
                },
              ]),
        ];

  return {
    month,
    status,
    days,
    elapsed,
    remainingDays,
    received,
    expectedIncome,
    incomeKnown,
    inflows,
    inflowsPending,
    incomePending,
    spent,
    bills,
    billsPending,
    daily: Math.round(daily),
    basis,
    dailyOn,
    variable,
    assumptions,
    projected: received + incomePending - spent - billsPending - variable,
  };
}
export type MonthForecast = ReturnType<typeof monthEndForecast>;

/**
 * How the result reads: "pos" when money is left; "warn" when it may be short
 * but the month's income is still unconfirmed (expected and not in yet, or not
 * known at all); "neg" only when the income is in and it is still short.
 */
export function forecastTone(f: MonthForecast): "pos" | "warn" | "neg" {
  if (f.projected >= 0) return "pos";
  if (f.status === "past") return "neg";
  return f.incomePending > 0 || (!f.received && !f.incomeKnown)
    ? "warn"
    : "neg";
}

/**
 * "Quanto dá para gastar hoje": the day-to-day spending per day, from today to
 * the end of the month, that still closes the month at zero. It is what came
 * in and is still expected, minus what went out and the bills still open, over
 * the days left. The app does not know the bank balance carried from earlier
 * months, so a "money in hand until the salary" figure would read "no room"
 * at the start of almost every month; the tight days before an income show in
 * the timeline ("Dia mais apertado") instead. Whole reais, rounded down. Only
 * for the month running today.
 */
export function dailyAllowance(f: MonthForecast, today: string) {
  if (f.status !== "current") return null;
  const days = f.days - dayOf(today) + 1;
  const available = f.received + f.incomePending - f.spent - f.billsPending;
  const perDay = Math.max(0, Math.floor(available / days / 100) * 100);
  return {
    perDay,
    /** Kept for callers: the amount always holds until the end of the month. */
    until: null as string | null,
    untilName: null as string | null,
    /** Days the amount is for, today included. */
    days,
    /** Money for the day to day until the end of the month (negative: short). */
    available,
    limitedBy: "month" as const,
    /** The usual day-to-day spending, to compare with (0 without history). */
    usual: f.basis === "none" ? 0 : f.daily,
    /** 0 to 1: how much of a usual day fits (1 with room and no history). */
    share:
      perDay <= 0
        ? 0
        : f.basis !== "none" && f.daily > 0
          ? Math.min(1, perDay / f.daily)
          : 1,
  };
}
export type DailyAllowance = NonNullable<ReturnType<typeof dailyAllowance>>;
