import type { State, Transaction } from "./domain";
import {
  addMonths,
  cardInstallments,
  emptyPlanning,
  statementMonth,
  type Planning,
  type Purchase,
} from "./planning";

const priorityOrder = { high: 0, medium: 1, low: 2 } as const;
export const priorityLabel = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
} as const;

const daysBetween = (from: string, to: string) =>
  Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86400000,
  );

/** Still to buy: highest priority first, then the nearest wanted date, then the oldest. */
export function plannedPurchases(planning?: Planning) {
  return (planning?.purchases ?? [])
    .filter((p) => !p.bought)
    .sort(
      (a, b) =>
        priorityOrder[a.priority] - priorityOrder[b.priority] ||
        (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999") ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

/** Bought goods, newest first. */
export function householdGoods(planning?: Planning) {
  return (planning?.purchases ?? [])
    .filter((p): p is Purchase & { bought: NonNullable<Purchase["bought"]> } =>
      Boolean(p.bought),
    )
    .sort((a, b) => b.bought.date.localeCompare(a.bought.date));
}

/**
 * How much to set aside each month to reach the price by the wanted date
 * (counting the current month). Null without a date, or once fully saved.
 */
export function savingPlan(p: Purchase, today: string) {
  const remaining = Math.max(0, p.price - p.saved);
  if (!remaining || !p.targetDate) return null;
  const months = Math.max(
    1,
    (Number(p.targetDate.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
      Number(p.targetDate.slice(5, 7)) -
      Number(today.slice(5, 7)) +
      1,
  );
  return {
    remaining,
    months,
    monthly: Math.ceil(remaining / months),
    late: p.targetDate < today,
  };
}

export type WarrantyState =
  | { kind: "none" }
  | { kind: "active"; until: string; daysLeft: number }
  | { kind: "ending"; until: string; daysLeft: number }
  | { kind: "ended"; until: string };

/** A warranty "ending" is one that finishes within 60 days. */
export function warrantyState(p: Purchase, today: string): WarrantyState {
  const until = p.bought?.warrantyUntil;
  if (!until) return { kind: "none" };
  const daysLeft = daysBetween(today, until);
  if (daysLeft < 0) return { kind: "ended", until };
  return daysLeft <= 60
    ? { kind: "ending", until, daysLeft }
    : { kind: "active", until, daysLeft };
}

/** End of a warranty that lasts `months` from the purchase date. */
export const warrantyFrom = (date: string, months: number) =>
  addMonths(date, months);

export function purchasesSummary(planning: Planning | undefined, today: string) {
  const planned = plannedPurchases(planning),
    goods = householdGoods(planning);
  return {
    plannedCount: planned.length,
    plannedTotal: planned.reduce((sum, p) => sum + p.price, 0),
    saved: planned.reduce((sum, p) => sum + Math.min(p.saved, p.price), 0),
    goodsCount: goods.length,
    goodsTotal: goods.reduce((sum, p) => sum + p.bought.price, 0),
    endingWarranties: goods.filter(
      (p) => warrantyState(p, today).kind === "ending",
    ),
    next: planned[0],
  };
}

export type BuyInput = {
  date: string;
  price: number;
  store?: string;
  warrantyUntil?: string;
  owner: "shared" | "me";
  paidBy?: 1 | 2;
  /** Paid from an account, or on a card in `installments` (1 = à vista). */
  payment: { method: "account" } | { method: "card"; cardId: string; installments: number };
};

/**
 * Records a planned purchase as bought: the household's goods keep it with
 * the price paid, and the spending goes to Transações (shared by default,
 * card installments split to the cent across invoices). Returns null when the
 * item is gone or already bought.
 */
export function buyPurchase(
  state: State,
  id: string,
  input: BuyInput,
  uuid: () => string,
): { planning: Planning; transactions: Transaction[] } | null {
  const planning = state.planning ?? emptyPlanning(),
    purchase = planning.purchases?.find((p) => p.id === id);
  if (!purchase || purchase.bought) return null;
  const category = state.categories.some((c) => c.id === "shopping")
    ? "shopping"
    : (state.categories.find((c) => c.id === "other") ?? state.categories[0]).id;
  const card =
    input.payment.method === "card"
      ? planning.cards.find((c) => c.id === (input.payment as { cardId: string }).cardId)
      : undefined;
  if (input.payment.method === "card" && !card) return null;
  const base: Transaction = {
    id: uuid(),
    date: input.date,
    description: purchase.name,
    amount: -input.price,
    category,
    owner: input.owner,
    account: card ? card.name : "Conta principal",
    kind: card ? "card_purchase" : "expense",
    externalId: `purchase:${purchase.id}:${uuid()}`,
    ...(input.owner === "shared" && input.paidBy ? { paidBy: input.paidBy } : {}),
    ...(card
      ? { cardId: card.id, statementMonth: statementMonth(input.date, card.closingDay) }
      : {}),
  };
  const installments =
    input.payment.method === "card" ? input.payment.installments : 1;
  const transactions =
    card && installments > 1
      ? cardInstallments(base, installments, card.closingDay).map((t, i) => ({
          ...t,
          id: i === 0 ? base.id : uuid(),
          externalId: `${base.externalId}:${i + 1}`,
        }))
      : [base];
  return {
    planning: {
      ...planning,
      purchases: (planning.purchases ?? []).map((p) =>
        p.id === id
          ? {
              ...p,
              bought: {
                date: input.date,
                price: input.price,
                ...(input.store?.trim() ? { store: input.store.trim() } : {}),
                ...(input.warrantyUntil ? { warrantyUntil: input.warrantyUntil } : {}),
              },
            }
          : p,
      ),
    },
    transactions,
  };
}
