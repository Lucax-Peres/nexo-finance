import { categories as builtIn, isEconomic, summarize, type State, type Transaction } from "./domain";
import { addMonths } from "./planning";
import { groupOf } from "./categories";
import { realized } from "./planned";
import { brl } from "./money";

/**
 * "Retrospectiva do mês": the month that ended, told in a few cards. It is
 * computed from the viewer's own state, so each person only ever sees (and
 * shares) what the app already shows them: shared entries and their own
 * personal ones.
 */
export type CategoryMove = {
  id: string;
  name: string;
  color: string;
  current: number;
  previous: number;
  /** Positive when spending went up. */
  change: number;
  /** Change over the month before, in percent (null when it had nothing). */
  percent: number | null;
};
export type MonthRecap = {
  month: string;
  previousMonth: string;
  /** Entries that count (income and spending) in the month. */
  entries: number;
  income: number;
  expenses: number;
  balance: number;
  previousExpenses: number;
  biggest: {
    description: string;
    amount: number;
    date: string;
    categoryName: string;
    categoryId: string;
    color: string;
  } | null;
  /** Whether the month before had spending to compare with. */
  comparable: boolean;
  up: CategoryMove | null;
  down: CategoryMove | null;
  nearest: {
    kind: "goal" | "purchase";
    name: string;
    saved: number;
    target: number;
    progress: number;
    missing: number;
  } | null;
  line: string;
};

const names = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];
/** "novembro" for "2026-11". */
export const recapMonthName = (month: string) =>
  names[Number(month.slice(5, 7)) - 1] ?? month;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The month's entries that count, without what is dated after today. */
function monthRows(state: State, month: string, today: string) {
  return realized(
    state.transactions.filter((t) => t.date.startsWith(month) && isEconomic(t)),
    today,
  );
}

function spendingByGroup(rows: Transaction[], state: State) {
  const totals = new Map<string, number>();
  for (const t of rows)
    if (t.amount < 0) {
      const id = groupOf(t.category, state.categories);
      totals.set(id, (totals.get(id) ?? 0) - t.amount);
    }
  return totals;
}

/** A short, kind line to close the story, from how the month went. */
function encouragement(
  month: string,
  entries: number,
  balance: number,
  expenses: number,
  previousExpenses: number,
) {
  const name = recapMonthName(month),
    next = recapMonthName(addMonths(`${month}-01`, 1).slice(0, 7)),
    before = recapMonthName(addMonths(`${month}-01`, -1).slice(0, 7)),
    spentLess = previousExpenses > 0 && expenses < previousExpenses;
  if (!entries)
    return `Nada anotado em ${name}. Que tal começar ${next} registrando tudo?`;
  if (balance > 0 && spentLess)
    return `Saiu menos que em ${before} e ainda sobrou dinheiro. Mandou bem!`;
  if (balance > 0)
    return `${capital(name)} fechou no azul. Bora repetir em ${next}!`;
  if (balance === 0)
    return `${capital(name)} fechou no zero a zero. ${capital(next)} pode render mais.`;
  if (spentLess)
    return `Saiu mais do que entrou, mas menos que em ${before}. Seguimos no caminho!`;
  return `${capital(name)} foi apertado. Acontece: ${next} é uma página nova.`;
}

/** The retrospective of `month` from what the viewer can see. */
export function monthRecap(
  state: State,
  month: string,
  today: string,
): MonthRecap {
  const previousMonth = addMonths(`${month}-01`, -1).slice(0, 7),
    rows = monthRows(state, month, today),
    before = monthRows(state, previousMonth, today),
    totals = summarize(rows),
    previousExpenses = summarize(before).expenses;
  const category = (id: string) =>
    state.categories.find((c) => c.id === id) ?? {
      ...builtIn.find((c) => c.id === "other")!,
      id,
    };
  const spent = rows
    .filter((t) => t.amount < 0)
    .sort((a, b) => a.amount - b.amount || a.date.localeCompare(b.date))[0];
  const now = spendingByGroup(rows, state),
    then = spendingByGroup(before, state),
    comparable = previousExpenses > 0 && totals.expenses > 0;
  const moves: CategoryMove[] = comparable
    ? [...new Set([...now.keys(), ...then.keys()])].map((id) => {
        const current = now.get(id) ?? 0,
          previous = then.get(id) ?? 0,
          c = category(id);
        return {
          id,
          name: c.name,
          color: c.color,
          current,
          previous,
          change: current - previous,
          percent: previous
            ? Math.round(((current - previous) / previous) * 100)
            : null,
        };
      })
    : [];
  const up = moves
      .filter((m) => m.change > 0)
      .sort((a, b) => b.change - a.change)[0],
    down = moves
      .filter((m) => m.change < 0)
      .sort((a, b) => a.change - b.change)[0];
  // The goal or purchase plan closest to done: highest share saved, then the
  // smallest amount still missing.
  const nearest = [
    ...(state.planning?.goals ?? []).map((g) => ({
      kind: "goal" as const,
      name: g.name,
      saved: Math.min(g.saved, g.target),
      target: g.target,
    })),
    ...(state.planning?.purchases ?? [])
      .filter((p) => !p.bought)
      .map((p) => ({
        kind: "purchase" as const,
        name: p.name,
        saved: Math.min(p.saved, p.price),
        target: p.price,
      })),
  ]
    .filter((x) => x.target > 0 && x.saved < x.target)
    .map((x) => ({
      ...x,
      progress: Math.floor((x.saved / x.target) * 100),
      missing: x.target - x.saved,
    }))
    .sort(
      (a, b) =>
        b.saved / b.target - a.saved / a.target || a.missing - b.missing,
    )[0];
  return {
    month,
    previousMonth,
    entries: rows.length,
    income: totals.income,
    expenses: totals.expenses,
    balance: totals.balance,
    previousExpenses,
    biggest: spent
      ? {
          description: spent.description,
          amount: -spent.amount,
          date: spent.date,
          categoryName: category(groupOf(spent.category, state.categories))
            .name,
          categoryId: groupOf(spent.category, state.categories),
          color: category(groupOf(spent.category, state.categories)).color,
        }
      : null,
    comparable,
    up: up ?? null,
    down: down ?? null,
    nearest: nearest ?? null,
    line: encouragement(
      month,
      rows.length,
      totals.balance,
      totals.expenses,
      previousExpenses,
    ),
  };
}

/**
 * The month to offer on the overview: the one that just ended, during the
 * first seven days of the new month, when it has anything to tell.
 */
export function recapToOffer(state: State, today: string) {
  if (Number(today.slice(8, 10)) > 7) return null;
  const month = addMonths(`${today.slice(0, 7)}-01`, -1).slice(0, 7);
  return monthRows(state, month, today).length ? month : null;
}

/** Past months with entries, newest first (Relatórios lets any of them be seen). */
export function recapMonths(state: State, today: string) {
  const current = today.slice(0, 7);
  return [
    ...new Set(
      state.transactions
        .filter((t) => isEconomic(t) && t.date.slice(0, 7) < current)
        .map((t) => t.date.slice(0, 7)),
    ),
  ]
    .sort()
    .reverse();
}

/** The story as a message, for sharing. Amounts follow discreet mode. */
export function recapText(recap: MonthRecap) {
  const name = recapMonthName(recap.month);
  return [
    `Meu ${name} no Oika`,
    `Entrou ${brl(recap.income)} · Saiu ${brl(recap.expenses)} · ${recap.balance >= 0 ? `Sobrou ${brl(recap.balance)}` : `Faltou ${brl(-recap.balance)}`}`,
    recap.biggest
      ? `Maior gasto: ${recap.biggest.description}, ${brl(recap.biggest.amount)}`
      : "",
    recap.up ? `Mais subiu: ${recap.up.name} (+${brl(recap.up.change)})` : "",
    recap.down
      ? `Mais caiu: ${recap.down.name} (−${brl(-recap.down.change)})`
      : "",
    recap.nearest
      ? `Mais perto: ${recap.nearest.name}, ${recap.nearest.progress}% (faltam ${brl(recap.nearest.missing)})`
      : "",
    recap.line,
  ]
    .filter(Boolean)
    .join("\n");
}
