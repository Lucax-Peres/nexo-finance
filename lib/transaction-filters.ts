import {
  isEconomic,
  normalize,
  type Category,
  type Transaction,
} from "./domain";
import { inCategory } from "./categories";
import { z } from "zod";

/** How an entry affects the balance, as the "Tipo" filter shows it. */
export type EntryType = "expense" | "income" | "transfer_out" | "internal";
export type TypeFilter = "all" | EntryType;
export type SortKey = "date" | "amount" | "description" | "category";
export type Sort = { key: SortKey; dir: "asc" | "desc" };

export type TxFilters = {
  query: string;
  category: string;
  type: TypeFilter;
  account: string;
  /** Typed amounts in reais ("50" or "1.250,90"); empty means no limit. */
  min: string;
  max: string;
  /** Inclusive YYYY-MM-DD bounds; empty means no limit. */
  from: string;
  to: string;
};

export const emptyFilters: TxFilters = {
  query: "",
  category: "all",
  type: "all",
  account: "all",
  min: "",
  max: "",
  from: "",
  to: "",
};
/** A search kept by the person to open again with one tap (private to them). */
export const savedFilterSchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(1).max(40),
  filters: z.object({
    query: z.string().max(100),
    category: z.string().max(80),
    type: z.enum(["all", "expense", "income", "transfer_out", "internal"]),
    account: z.string().max(80),
    min: z.string().max(20),
    max: z.string().max(20),
    from: z.string().max(10),
    to: z.string().max(10),
  }),
});
export type SavedFilter = z.infer<typeof savedFilterSchema>;
export const savedFiltersSchema = z.array(savedFilterSchema).max(12);

export const defaultSort: Sort = { key: "date", dir: "desc" };

export const typeLabels: Record<TypeFilter, string> = {
  all: "Todos",
  expense: "Despesas",
  income: "Receitas",
  transfer_out: "Transferências de saída",
  internal: "Não conta no saldo",
};

export const sortOptions: { value: string; label: string; sort: Sort }[] = [
  {
    value: "date-desc",
    label: "Mais recentes",
    sort: { key: "date", dir: "desc" },
  },
  {
    value: "date-asc",
    label: "Mais antigos",
    sort: { key: "date", dir: "asc" },
  },
  {
    value: "amount-desc",
    label: "Maiores valores",
    sort: { key: "amount", dir: "desc" },
  },
  {
    value: "amount-asc",
    label: "Menores valores",
    sort: { key: "amount", dir: "asc" },
  },
  {
    value: "description-asc",
    label: "Descrição (A–Z)",
    sort: { key: "description", dir: "asc" },
  },
  {
    value: "description-desc",
    label: "Descrição (Z–A)",
    sort: { key: "description", dir: "desc" },
  },
  {
    value: "category-asc",
    label: "Categoria (A–Z)",
    sort: { key: "category", dir: "asc" },
  },
  {
    value: "category-desc",
    label: "Categoria (Z–A)",
    sort: { key: "category", dir: "desc" },
  },
];

/**
 * "Fora do saldo" covers what never counts as income or spending: transfers
 * between the household's own accounts and card bill payments.
 */
export function entryType(t: Transaction): EntryType {
  if (!isEconomic(t)) return "internal";
  if (t.kind === "transfer_out") return "transfer_out";
  return t.amount > 0 ? "income" : "expense";
}

/** Reais typed by a person ("50", "50,9", "1.250,90") into cents; null when empty or invalid. */
export function parseReais(text: string): number | null {
  const clean = text.trim().replace(/^R\$\s*/i, "");
  if (!clean) return null;
  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

const amountText = (cents: number) =>
  (Math.abs(cents) / 100).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * Applies every filter. The search ignores accents and case and looks at the
 * description, the category name, the account, the tags, the note and the
 * amount ("200" finds R$ 200,00 and R$ 1.200,00). "#viagem" searches the tags
 * only. A category also brings its subcategories.
 */
export function filterEntries(
  rows: Transaction[],
  filters: TxFilters,
  categories: Category[],
) {
  const query = normalize(filters.query),
    min = parseReais(filters.min),
    max = parseReais(filters.max),
    names = new Map(categories.map((c) => [c.id, normalize(c.name)]));
  return rows.filter((t) => {
    if (
      filters.category !== "all" &&
      !inCategory(t.category, filters.category, categories)
    )
      return false;
    if (filters.type !== "all" && entryType(t) !== filters.type) return false;
    if (filters.account !== "all" && t.account !== filters.account)
      return false;
    const cents = Math.abs(t.amount);
    if (min !== null && cents < min) return false;
    if (max !== null && cents > max) return false;
    if (filters.from && t.date < filters.from) return false;
    if (filters.to && t.date > filters.to) return false;
    if (!query) return true;
    // "#viagem" looks only at the tags.
    if (query.startsWith("#")) {
      const tag = query.slice(1).replace(/\s+/g, "-");
      return (t.tags ?? []).some((x) => normalize(x).startsWith(tag));
    }
    return (
      (t.tags ?? []).some((x) => normalize(x).includes(query)) ||
      normalize(t.note ?? "").includes(query) ||
      normalize(t.description).includes(query) ||
      (names.get(t.category) ?? "").includes(query) ||
      normalize(t.account).includes(query) ||
      (/\d/.test(query) && amountText(t.amount).includes(filters.query.trim()))
    );
  });
}

/** Stable sort; ties fall back to newest first, then description. */
export function sortEntries(
  rows: Transaction[],
  sort: Sort,
  categories: Category[],
) {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const sign = sort.dir === "asc" ? 1 : -1;
  const compare = (a: Transaction, b: Transaction) => {
    switch (sort.key) {
      case "amount":
        return Math.abs(a.amount) - Math.abs(b.amount);
      case "description":
        return a.description.localeCompare(b.description, "pt-BR", {
          sensitivity: "base",
        });
      case "category":
        return (names.get(a.category) ?? "Outros").localeCompare(
          names.get(b.category) ?? "Outros",
          "pt-BR",
          { sensitivity: "base" },
        );
      default:
        return a.date.localeCompare(b.date);
    }
  };
  return [...rows].sort(
    (a, b) =>
      sign * compare(a, b) ||
      b.date.localeCompare(a.date) ||
      a.description.localeCompare(b.description, "pt-BR"),
  );
}

/** Filters other than the search box and category, which are always on screen. */
export function extraFilterCount(filters: TxFilters) {
  return [
    filters.type !== "all",
    filters.account !== "all",
    Boolean(filters.min.trim() || filters.max.trim()),
    Boolean(filters.from || filters.to),
  ].filter(Boolean).length;
}

export function hasAnyFilter(filters: TxFilters) {
  return (
    Boolean(filters.query.trim()) ||
    filters.category !== "all" ||
    extraFilterCount(filters) > 0
  );
}

/** Consecutive rows of the same day, with what the day added up to. */
export function groupByDay(rows: Transaction[]) {
  const groups: {
    date: string;
    rows: Transaction[];
    expenses: number;
    income: number;
  }[] = [];
  for (const t of rows) {
    let group = groups[groups.length - 1];
    if (!group || group.date !== t.date) {
      group = { date: t.date, rows: [], expenses: 0, income: 0 };
      groups.push(group);
    }
    group.rows.push(t);
    if (isEconomic(t)) {
      if (t.amount < 0) group.expenses += -t.amount;
      else group.income += t.amount;
    }
  }
  return groups;
}

const shortWeekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const shortMonths = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/**
 * The divider above a day in Transações: "Hoje", "Ontem" or the short date
 * ("Ter, 27 out"), short enough for one line on a phone.
 */
export function dayLabel(date: string, today: string) {
  if (date === today) return "Hoje";
  const yesterday = new Date(`${today}T12:00:00Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  if (date === yesterday.toISOString().slice(0, 10)) return "Ontem";
  const d = new Date(`${date}T12:00:00Z`);
  return `${shortWeekdays[d.getUTCDay()]}, ${d.getUTCDate()} ${shortMonths[d.getUTCMonth()]}`;
}

/**
 * What a day added up to (income minus expenses), shown beside its divider
 * only when it has two entries or more: with one, the row already says it.
 * Null when there is nothing to add up.
 */
export function dayTotal(group: ReturnType<typeof groupByDay>[number]) {
  if (group.rows.length < 2 || (!group.expenses && !group.income)) return null;
  return group.income - group.expenses;
}
