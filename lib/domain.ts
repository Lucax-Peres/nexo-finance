import { z } from "zod";
import { defaultCategoryColor } from "./chart-colors";

export const categorySchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(50),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  // A subcategory names the category it belongs to (one level only).
  parent: z.string().max(80).optional(),
});
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v + "T12:00:00Z");
    return !isNaN(+d) && d.toISOString().slice(0, 10) === v;
  }, "Data inválida");
/** A tag as stored: lowercase, no "#", words joined by "-". */
export const tagSchema = z
  .string()
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]{0,29}$/u, "Etiqueta inválida");
/**
 * Tags typed by a person ("#Viagem Floripa, reforma") as stored tags
 * (["viagem-floripa", "reforma"]): commas or "#" separate them.
 */
export function parseTags(text: string) {
  const tags = text
    .split(/[,#\n]/)
    .map((t) =>
      t
        .trim()
        .toLocaleLowerCase("pt-BR")
        .replace(/\s+/g, "-")
        .replace(/[^\p{L}\p{N}_-]/gu, "")
        .replace(/^[-_]+/, "")
        .slice(0, 30),
    )
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 8);
}
export const transactionSchema = z.object({
  id: z.string().max(100),
  date: dateSchema,
  description: z.string().trim().min(1).max(200),
  amount: z
    .number()
    .int()
    .safe()
    .refine((v) => v !== 0 && Math.abs(v) <= 100000000000, "Valor inválido"),
  category: z.string().max(80),
  owner: z.enum(["me", "partner", "shared"]),
  account: z.string().trim().min(1).max(80),
  kind: z
    .enum([
      "income",
      "expense",
      "transfer",
      "transfer_out",
      "card_purchase",
      "card_payment",
    ])
    .optional(),
  cardId: z.string().max(100).optional(),
  installment: z.number().int().min(1).max(48).optional(),
  installments: z.number().int().min(1).max(48).optional(),
  statementMonth: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  paidBy: z.union([z.literal(1), z.literal(2)]).optional(),
  splitShare: z.number().int().min(0).max(100).optional(),
  reconciliationId: z.string().max(100).optional(),
  recurringBillId: z.string().max(100).optional(),
  // Photo of the receipt, stored apart (finance_receipt) and served only to
  // household members who can see this entry.
  receiptId: z.string().max(100).optional(),
  externalId: z.string().max(150).optional(),
  // Free labels across categories ("viagem-floripa", "reforma") and a note.
  tags: z.array(tagSchema).max(8).optional(),
  note: z.string().trim().max(500).optional(),
  statementBalance: z
    .number()
    .int()
    .safe()
    .refine((v) => Math.abs(v) <= 100000000000, "Saldo inválido")
    .optional(),
});
export type Transaction = z.infer<typeof transactionSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Rule = { id: string; keyword: string; category: string };
export type State = {
  transactions: Transaction[];
  categories: Category[];
  budgets: Record<string, number>;
  rules: Rule[];
  planning?: import("./planning").Planning;
  importProfiles?: import("./preferences").ImportProfile[];
  settlements?: import("zod").infer<
    typeof import("./preferences").settlementSchema
  >[];
  viewerSlot?: number;
  // Household members' display names, read at request time; never stored in settings.
  members?: { slot: 1 | 2; name: string }[];
  notificationSettings?: {
    emailAlerts: boolean;
    monthlySummary: boolean;
    /** Sunday push with the week's totals and the next week's dues. */
    weeklySummary?: boolean;
  };
  // Private to the viewer: stored in their own preferences, never in household settings.
  personalBudget?: import("./personal-budget").PersonalBudget;
  // Also private to the viewer: payments and income they scheduled as personal.
  personalSchedule?: import("./planning").PersonalSchedule;
  // Also private: searches the viewer saved in Transações.
  savedFilters?: import("./transaction-filters").SavedFilter[];
  // Also private: forecast assumptions the viewer switched off.
  forecastAssumptions?: import("./month-end").ForecastAssumptions;
  // Household setting: each member's Pix key, seen by both (never by a guest).
  pixKeys?: import("./pix").PixKeyEntry[];
  // Local space only (no accounts): the two names typed once in this browser.
  coupleNames?: [string, string];
};
export const categories: Category[] = [
  { id: "home", name: "Moradia", color: defaultCategoryColor("home") },
  { id: "food", name: "Alimentação", color: defaultCategoryColor("food") },
  { id: "transport", name: "Transporte", color: defaultCategoryColor("transport") },
  { id: "shopping", name: "Compras", color: defaultCategoryColor("shopping") },
  { id: "leisure", name: "Lazer", color: defaultCategoryColor("leisure") },
  { id: "health", name: "Saúde", color: defaultCategoryColor("health") },
  { id: "sporadic", name: "Gastos esporádicos", color: defaultCategoryColor("sporadic") },
  { id: "income", name: "Rendimentos", color: defaultCategoryColor("income") },
  { id: "other", name: "Outros", color: defaultCategoryColor("other") },
];
/**
 * Adds built-in categories a household created before they existed (for
 * example "Gastos esporádicos"), right before "Outros". Categories cannot be
 * deleted in the app, so nothing the person removed comes back.
 */
export function withDefaultCategories(current: Category[]): Category[] {
  const missing = categories.filter(
    (c) => !current.some((existing) => existing.id === c.id),
  );
  if (!missing.length) return current;
  const other = current.findIndex((c) => c.id === "other");
  const at = other === -1 ? current.length : other;
  return [
    ...current.slice(0, at),
    ...missing.filter((c) => c.id !== "other").map((c) => ({ ...c })),
    ...current.slice(at),
    ...missing.filter((c) => c.id === "other").map((c) => ({ ...c })),
  ];
}
export const defaultRules: Rule[] = [
  { id: "r1", keyword: "mercado", category: "food" },
  { id: "r2", keyword: "uber", category: "transport" },
  { id: "r3", keyword: "aluguel", category: "home" },
  { id: "r4", keyword: "salário", category: "income" },
  { id: "r5", keyword: "netflix", category: "leisure" },
];
export function normalize(v: string) {
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}
export function classify(description: string, rules: Rule[]) {
  return (
    rules.find((r) => normalize(description).includes(normalize(r.keyword)))
      ?.category ?? "other"
  );
}
export function fingerprint(t: Transaction) {
  return JSON.stringify([
    t.account,
    t.owner,
    t.externalId
      ? `id:${t.externalId}`
      : `row:${t.date}:${t.amount}:${normalize(t.description)}${t.statementBalance === undefined ? "" : `:balance:${t.statementBalance}`}`,
  ]);
}
export function deduplicate(incoming: Transaction[], existing: Transaction[]) {
  const seen = new Set(existing.map(fingerprint));
  const fresh: Transaction[] = [];
  let duplicates = 0;
  for (const t of incoming) {
    const key = fingerprint(t);
    if (seen.has(key)) duplicates++;
    else {
      seen.add(key);
      fresh.push(t);
    }
  }
  return { fresh, duplicates };
}
/**
 * Whether an entry is real income or spending. "transfer" is money moved
 * between the household's own accounts and a card bill payment only settles
 * purchases already counted, so neither counts. "transfer_out" (a transfer
 * sent to someone else, the "Transferência de saída" option) is spending and
 * lowers the balance.
 */
export function isEconomic(t: Transaction) {
  return t.kind !== "transfer" && t.kind !== "card_payment";
}
export function summarize(txs: Transaction[]) {
  txs = txs.filter(isEconomic);
  const income = txs
    .filter((t) => t.amount > 0)
    .reduce((s, t) => s + t.amount, 0);
  const expenses = Math.abs(
    txs.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0),
  );
  return {
    income,
    expenses,
    balance: income - expenses,
    savings: income ? Math.round(((income - expenses) / income) * 100) : 0,
  };
}
export function emptyState(): State {
  return {
    transactions: [],
    categories: categories.map((c) => ({ ...c })),
    rules: defaultRules.map((rule) => ({ ...rule })),
    budgets: {},
  };
}
export function demoState(): State {
  const rows: [string, string, number, string, Transaction["owner"]][] = [
    ["01", "Salário · Você", 850000, "income", "me"],
    ["02", "Salário · Cônjuge", 620000, "income", "shared"],
    ["03", "Aluguel do apartamento", -280000, "home", "shared"],
    ["04", "Mercado Natural", -43890, "food", "shared"],
    ["05", "Internet fibra", -12990, "home", "shared"],
    ["06", "Café do centro", -3250, "food", "me"],
    ["07", "Uber · viagem", -2870, "transport", "me"],
    ["08", "Farmácia Bem Viver", -15680, "health", "shared"],
    ["09", "Restaurante Quintal", -18600, "food", "shared"],
    ["10", "Livraria Cultura", -8990, "shopping", "me"],
    ["11", "Mercado Natural", -32780, "food", "shared"],
    ["12", "Cinema · dois ingressos", -7800, "leisure", "shared"],
    ["13", "Energia elétrica", -24780, "home", "shared"],
    ["14", "Combustível", -22000, "transport", "shared"],
    ["15", "Netflix", -5590, "leisure", "shared"],
    ["16", "Academia", -14990, "health", "me"],
    ["17", "Mercado Natural", -28950, "food", "shared"],
    ["18", "Jantar em casa", -13200, "food", "shared"],
    ["19", "Tênis de corrida", -32990, "shopping", "me"],
    ["20", "Uber · viagem", -3460, "transport", "me"],
    ["21", "Spotify Duo", -3490, "leisure", "shared"],
    ["22", "Feira orgânica", -12800, "food", "shared"],
    ["23", "Padaria artesanal", -4670, "food", "shared"],
    ["24", "Freelance · projeto", 125000, "income", "me"],
    ["25", "Restaurante Quintal", -21800, "food", "shared"],
    ["26", "Mercado Natural", -36750, "food", "shared"],
    ["27", "Consulta médica", -25000, "health", "shared"],
    ["28", "Estacionamento", -1800, "transport", "me"],
  ];
  const transactions: Transaction[] = rows.map((r, i) => ({
    id: `demo-${i}`,
    date: `2026-10-${r[0]}`,
    description: r[1],
    amount: r[2],
    category: r[3],
    owner: r[4],
    account: "Conta principal",
  }));
  for (let m = 5; m <= 9; m++)
    for (const [i, r] of rows.entries())
      transactions.push({
        id: `demo-${m}-${i}`,
        date: `2026-${String(m).padStart(2, "0")}-${r[0]}`,
        description: r[1],
        amount: Math.round(r[2] * (r[2] > 0 ? 0.94 : 0.82 + (m % 3) * 0.08)),
        category: r[3],
        owner: r[4],
        account: "Conta principal",
      });
  return {
    transactions,
    categories: [...categories],
    rules: [...defaultRules],
    budgets: {
      home: 380000,
      food: 200000,
      transport: 60000,
      shopping: 70000,
      leisure: 35000,
      health: 70000,
    },
  };
}
