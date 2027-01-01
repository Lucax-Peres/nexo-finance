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
  /** Show the end of the warranty in the Calendário. */
  remindWarranty?: boolean;
  /**
   * Also record the spending in Transações (and card invoices). Off by
   * default: a plan stays in Planos de compra unless the couple asks.
   */
  record?: boolean;
  /** Paid in parts (kept here when not recorded): count, first due date, already paid. */
  installments?: number;
  firstDue?: string;
  installmentsPaid?: number;
  owner: "shared" | "me";
  paidBy?: 1 | 2;
  /** When recorded: from an account, or on a card in `installments` (1 = à vista). */
  payment: { method: "account" } | { method: "card"; cardId: string; installments: number };
};

/**
 * Records a planned purchase as bought. The household's goods keep it with the
 * price paid and, when paid in parts, how many and how many are paid. The
 * spending goes to Transações (card installments split to the cent across
 * invoices) only when `record` is on. Returns null when the item is gone or
 * already bought.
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
  const record = input.record === true;
  const category = state.categories.some((c) => c.id === "shopping")
    ? "shopping"
    : (state.categories.find((c) => c.id === "other") ?? state.categories[0]).id;
  const card =
    input.payment.method === "card"
      ? planning.cards.find((c) => c.id === (input.payment as { cardId: string }).cardId)
      : undefined;
  if (record && input.payment.method === "card" && !card) return null;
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
  const cardParts =
    input.payment.method === "card" ? input.payment.installments : 1;
  // Parts for the control here: the card's when recorded on a card, otherwise
  // the ones typed in.
  const parts = Math.min(
    48,
    Math.max(1, record && card ? cardParts : (input.installments ?? 1)),
  );
  const installments = cardParts;
  const transactions = !record
    ? []
    : card && installments > 1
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
        p.id === id ? { ...p, bought: boughtFrom(input, record, parts) } : p,
      ),
    },
    transactions,
  };
}

type Bought = NonNullable<Purchase["bought"]>;

/**
 * What a good keeps of its purchase: date, price, store, warranty, whether it
 * was recorded in Transações and, paid in `parts` (2 or more), the control of
 * the parts.
 */
function boughtFrom(
  input: Pick<BuyInput, "date" | "price" | "store" | "warrantyUntil" | "remindWarranty" | "installmentsPaid" | "firstDue">,
  record: boolean,
  parts: number,
): Bought {
  return {
    date: input.date,
    price: input.price,
    ...(input.store?.trim() ? { store: input.store.trim() } : {}),
    ...(input.warrantyUntil ? { warrantyUntil: input.warrantyUntil } : {}),
    ...(input.warrantyUntil && input.remindWarranty ? { remindWarranty: true } : {}),
    recorded: record,
    ...(parts > 1
      ? {
          installments: parts,
          installmentsPaid: Math.min(parts, Math.max(0, input.installmentsPaid ?? 0)),
          firstDue: input.firstDue ?? addMonths(input.date, 1),
        }
      : {}),
  };
}

export type GoodInput = Pick<
  BuyInput,
  "date" | "price" | "store" | "warrantyUntil" | "remindWarranty" | "installments" | "installmentsPaid" | "firstDue"
>;

/**
 * A good the couple already had (or bought outside the plans), added straight
 * to the household's goods. It never counts as spending in Transações; paid
 * in parts, the parts are controlled here like any other good.
 */
export function newGood(name: string, input: GoodInput, id: string, today: string): Purchase {
  return {
    id,
    name: name.trim(),
    price: input.price,
    priority: "medium",
    wantedBy: 0,
    saved: input.price,
    createdAt: today,
    bought: boughtFrom(input, false, Math.min(48, Math.max(1, input.installments ?? 1))),
  };
}


/**
 * An item paid in parts, month by month: the value of each part (cents split
 * so the parts add up to the price), how many are paid, what is late and what
 * falls in the current month. Null for items paid at once.
 */
export function installmentPlan(p: Purchase, today: string) {
  const b = p.bought as Bought | undefined;
  if (!b || !b.installments || b.installments < 2) return null;
  const n = b.installments,
    base = Math.floor(b.price / n),
    extra = b.price - base * n,
    first = b.firstDue ?? addMonths(b.date, 1),
    parts = Array.from({ length: n }, (_, i) => ({
      index: i + 1,
      amount: base + (i < extra ? 1 : 0),
      date: addMonths(first, i),
    }));
  const paid = Math.min(n, Math.max(0, b.installmentsPaid ?? 0)),
    month = today.slice(0, 7),
    open = parts.slice(paid);
  const dueByToday = parts.filter((x) => x.date <= today).length,
    late = Math.max(0, dueByToday - paid),
    // Still to pay this month: the late ones and the one due in the month.
    thisMonth = open.filter((x) => x.date.slice(0, 7) <= month);
  const paidAmount = parts.slice(0, paid).reduce((s, x) => s + x.amount, 0);
  return {
    count: n,
    paid,
    amount: parts[0].amount,
    paidAmount,
    remaining: b.price - paidAmount,
    late,
    next: open[0] ?? null,
    thisMonth: thisMonth.reduce((s, x) => s + x.amount, 0),
    thisMonthCount: thisMonth.length,
    done: paid >= n,
  };
}

/**
 * The couple's monthly control of their purchases: what the parts due this
 * month add up to, what is still to pay and what is already paid, what all the
 * goods cost, plus what is set aside for (and still missing from) the plans.
 * Nothing here counts as spending in
 * Transações unless an item was recorded there.
 */
export function purchasesMonth(planning: Planning | undefined, today: string) {
  const goods = householdGoods(planning),
    plans = goods
      .map((p) => ({ p, plan: installmentPlan(p, today) }))
      .filter((x): x is { p: Purchase & { bought: Bought }; plan: NonNullable<ReturnType<typeof installmentPlan>> } => Boolean(x.plan));
  const active = plans.filter((x) => !x.plan.done),
    planned = plannedPurchases(planning),
    saved = planned.reduce((s, p) => s + Math.min(p.saved, p.price), 0),
    plannedTotal = planned.reduce((s, p) => s + p.price, 0);
  return {
    dueThisMonth: active.reduce((s, x) => s + x.plan.thisMonth, 0),
    dueCount: active.reduce((s, x) => s + x.plan.thisMonthCount, 0),
    late: active.reduce((s, x) => s + x.plan.late, 0),
    remaining: active.reduce((s, x) => s + x.plan.remaining, 0),
    paid: plans.reduce((s, x) => s + x.plan.paidAmount, 0),
    activeCount: active.length,
    saved,
    plannedTotal,
    // Everything the goods cost, parts still to pay included.
    spent: goods.reduce((s, p) => s + p.bought.price, 0),
    spentCount: goods.length,
    // Still to set aside for the plans in line.
    toSave: Math.max(0, plannedTotal - saved),
  };
}

/** The entries a purchase recorded in Transações when it was bought. */
export const purchaseEntries = (state: State, id: string) =>
  state.transactions
    .filter((t) => t.externalId?.startsWith(`purchase:${id}:`))
    .sort((a, b) => a.date.localeCompare(b.date));

/**
 * Takes a bought item out of Transações (and so out of the balance and the
 * Calendário): the entries its purchase recorded go away and the item stays in
 * Planos de compra only. Items bought before this choice existed were always
 * recorded; their card installments become the item's own parts, the ones
 * already due counted as paid, so the control keeps "N de M pagas".
 */
export function unrecordPurchase(state: State, id: string, today: string) {
  const planning = state.planning ?? emptyPlanning(),
    purchase = planning.purchases?.find((p) => p.id === id);
  if (!purchase?.bought || purchase.bought.recorded === false) return null;
  const linked = purchaseEntries(state, id),
    parts =
      !purchase.bought.installments && linked.length > 1
        ? {
            installments: Math.min(48, linked.length),
            installmentsPaid: Math.min(
              48,
              linked.filter((t) => t.date <= today).length,
            ),
            firstDue: linked[0].date,
          }
        : {};
  return {
    planning: {
      ...planning,
      purchases: (planning.purchases ?? []).map((p) =>
        p.id === id && p.bought
          ? { ...p, bought: { ...p.bought, ...parts, recorded: false } }
          : p,
      ),
    },
    remove: linked.map((t) => t.id),
  };
}

/**
 * Entries a purchase recorded whose item is no longer a bought good: the good
 * was removed (or planned again) and the spending stayed behind. They still
 * count in the balance and show in the Calendário.
 */
export function orphanPurchaseEntries(state: State) {
  const goods = new Set(householdGoods(state.planning).map((p) => p.id));
  return state.transactions
    .filter((t) => {
      const id = t.externalId?.match(/^purchase:(.+):[^:]+$/)?.[1];
      return id !== undefined && !goods.has(id);
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
