import {
  classify,
  isEconomic,
  normalize,
  type Category,
  type Rule,
  type Transaction,
} from "./domain";
import { groupOf, orderedCategories } from "./categories";

/** "Saiu" or "Entrou": suggestions only learn from entries of the same side. */
export type Side = "expense" | "income";

/** The words that tell descriptions apart: "Uber · viagem 23" → "uber viagem". */
export function descriptionKey(text: string) {
  return normalize(text)
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const onSide = (t: Transaction, side: Side) =>
  isEconomic(t) && (side === "income" ? t.amount > 0 : t.amount < 0);

/** Whether a category belongs with money coming in ("Rendimentos" and its subcategories). */
const incomeCategory = (id: string, categories: Category[]) =>
  groupOf(id, categories) === "income";

/** The category used most in `list`; a tie goes to the most recent. */
function mostUsed(list: Transaction[]) {
  const uses = new Map<string, { n: number; last: string }>();
  for (const t of list) {
    const u = uses.get(t.category) ?? { n: 0, last: "" };
    u.n++;
    if (t.date > u.last) u.last = t.date;
    uses.set(t.category, u);
  }
  return (
    [...uses.entries()].sort(
      ([, a], [, b]) => b.n - a.n || b.last.localeCompare(a.last),
    )[0]?.[0] ?? null
  );
}

/**
 * The category for a description being typed: the one used most often for the
 * same description; else the household's rules; else the one used most for
 * similar descriptions ("Merc" and "Mercado Natural" are like "Mercado").
 * Null when nothing points anywhere.
 */
export function suggestCategory(
  history: Transaction[],
  description: string,
  side: Side,
  rules: Rule[],
  categories: Category[],
) {
  const key = descriptionKey(description);
  if (key.length < 2) return null;
  const known = new Set(categories.map((c) => c.id)),
    past = history.filter((t) => onSide(t, side) && known.has(t.category));
  const same = past.filter((t) => descriptionKey(t.description) === key);
  if (same.length) return mostUsed(same);
  const ruled = classify(description, rules);
  if (
    ruled !== "other" &&
    known.has(ruled) &&
    incomeCategory(ruled, categories) === (side === "income")
  )
    return ruled;
  if (key.length < 3) return null;
  const first = key.split(" ")[0];
  const similar = past.filter((t) => {
    const other = descriptionKey(t.description);
    return (
      other.startsWith(key) ||
      (first.length >= 3 && other.split(" ")[0] === first)
    );
  });
  return similar.length ? mostUsed(similar) : null;
}

/**
 * Category ids for the chips in "Novo lançamento": those that fit the side
 * first ("Rendimentos" only for "Entrou"), the most used in the last months
 * first, then the household's order with main categories before subcategories.
 */
export function categoriesByUse(
  history: Transaction[],
  side: Side,
  categories: Category[],
  today: string,
  days = 180,
) {
  const since = new Date(Date.parse(`${today}T12:00:00Z`) - days * 86400000)
    .toISOString()
    .slice(0, 10);
  const uses = new Map<string, number>();
  for (const t of history)
    if (t.date >= since && t.date <= today && onSide(t, side))
      uses.set(t.category, (uses.get(t.category) ?? 0) + 1);
  const known = new Set(categories.map((c) => c.id));
  return orderedCategories(categories)
    .map((c, i) => ({
      id: c.id,
      i,
      n: uses.get(c.id) ?? 0,
      fits: incomeCategory(c.id, categories) === (side === "income"),
      sub: Boolean(c.parent && known.has(c.parent)),
    }))
    .sort(
      (a, b) =>
        Number(b.fits) - Number(a.fits) ||
        b.n - a.n ||
        Number(a.sub) - Number(b.sub) ||
        a.i - b.i,
    )
    .map((c) => c.id);
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b),
    mid = sorted.length >> 1;
  return sorted.length % 2
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

/**
 * "6× o normal para Mercado": an amount far above what usually goes out (or
 * comes in) for the same description, from its last 12 entries; else for the
 * category in the last year, and then only beyond its largest entry, since a
 * category mixes small and big things. Null when it looks normal or there is
 * too little history to tell.
 */
export function unusualAmount(
  history: Transaction[],
  entry: { description: string; category: string; side: Side; amount: number },
  categories: Category[],
  today: string,
) {
  if (entry.amount <= 0) return null;
  const past = history.filter((t) => onSide(t, entry.side)),
    key = descriptionKey(entry.description);
  const named = key
    ? past
        .filter((t) => descriptionKey(t.description) === key)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 12)
    : [];
  let usual: number, label: string;
  if (named.length >= 3) {
    usual = median(named.map((t) => Math.abs(t.amount)));
    label = named[0].description.trim();
  } else {
    const yearAgo = `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`,
      group = past.filter(
        (t) => t.category === entry.category && t.date > yearAgo,
      ),
      name = categories.find((c) => c.id === entry.category)?.name;
    if (group.length < 5 || !name) return null;
    const amounts = group.map((t) => Math.abs(t.amount));
    if (entry.amount <= Math.max(...amounts)) return null;
    usual = median(amounts);
    label = name;
  }
  // At least three times the usual and R$ 20 more: a pricier coffee is no news.
  if (!usual || entry.amount < usual * 3 || entry.amount - usual < 2000)
    return null;
  return { times: Math.round(entry.amount / usual), usual, label };
}
