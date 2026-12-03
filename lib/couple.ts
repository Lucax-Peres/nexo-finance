import { isEconomic, type State, type Transaction } from "./domain";
import { addMonths, proportionalSplit, type Planning } from "./planning";

export type Slot = 1 | 2;
export type SplitMode = "equal" | "income" | "custom";
/** How the couple splits shared spending. `share` is member 1's percentage, used by "custom". */
export type SplitRule = { mode: SplitMode; share: number };

/** Households created before the rule existed keep the previous behavior: split by income. */
export function splitRule(planning?: Planning): SplitRule {
  return planning?.split ?? { mode: "income", share: 50 };
}

/** Each member's part of `total` cents; the two parts always add up to `total`. */
export function splitTotal(
  total: number,
  rule: SplitRule,
  incomes: [number, number],
): [number, number] {
  if (rule.mode === "custom") {
    const first = Math.round((total * rule.share) / 100);
    return [first, total - first];
  }
  return proportionalSplit(total, rule.mode === "equal" ? [1, 1] : incomes);
}

/** Member 1's percentage under the rule (incomes of zero split in half). */
export function memberOneShare(rule: SplitRule, incomes: [number, number]) {
  if (rule.mode === "custom") return rule.share;
  if (rule.mode === "equal") return 50;
  const sum = incomes[0] + incomes[1];
  return sum ? Math.round((incomes[0] / sum) * 100) : 50;
}

/** Shared spending of the month: what the couple divides. */
export function sharedExpenses(state: State, month: string) {
  return state.transactions.filter(
    (t) =>
      t.owner === "shared" &&
      t.date.startsWith(month) &&
      t.amount < 0 &&
      isEconomic(t),
  );
}

/**
 * Who owes whom for the month's shared spending.
 *
 * `memberOneOwes` is positive when member 1 must pay member 2 and negative the
 * other way round. It only counts expenses whose payer is known, so it is
 * provisional while `unassigned` is above zero. Settlements already made
 * (a transfer from member 1 to member 2 raises member 1's contribution) are
 * taken into account.
 */
export function coupleSettlement(state: State, month: string) {
  const rule = splitRule(state.planning),
    incomes = state.planning?.incomes ?? [0, 0],
    rows = sharedExpenses(state, month);
  const total = rows.reduce((sum, t) => sum - t.amount, 0);
  const paid: [number, number] = [0, 0];
  let unassigned = 0;
  for (const t of rows)
    if (t.paidBy) paid[t.paidBy - 1] -= t.amount;
    else unassigned -= t.amount;
  const settlements = (state.settlements ?? []).filter((s) =>
    s.date.startsWith(month),
  );
  const adjustment = settlements.reduce(
    (sum, s) => sum + (s.from === 1 ? s.amount : -s.amount),
    0,
  );
  let plannedShares: [number, number] = [0, 0];
  for (const t of rows) {
    const amount = -t.amount;
    const first =
      t.splitShare !== undefined
        ? Math.round((amount * t.splitShare) / 100)
        : splitTotal(amount, rule, incomes)[0];
    plannedShares[0] += first;
  }
  plannedShares[1] = total - plannedShares[0];
  let assignedShares: [number, number] = [0, 0];
  for (const t of rows) {
    if (!t.paidBy) continue;
    const amount = -t.amount;
    assignedShares[0] +=
      t.splitShare !== undefined
        ? Math.round((amount * t.splitShare) / 100)
        : splitTotal(amount, rule, incomes)[0];
  }
  assignedShares[1] = Math.max(
    0,
    rows
      .filter((t) => t.paidBy)
      .reduce((sum, t) => sum - t.amount, 0) - assignedShares[0],
  );
  return {
    month,
    rule,
    rows,
    total,
    shares: plannedShares,
    paid,
    unassigned,
    settlements,
    settled: settlements.reduce((sum, s) => sum + s.amount, 0),
    memberOneOwes: assignedShares[0] - paid[0] - adjustment,
  };
}

/** The settlement as "who pays whom how much"; null when the month is even. */
export function settlementDirection(memberOneOwes: number) {
  if (memberOneOwes === 0) return null;
  return memberOneOwes > 0
    ? { from: 1 as Slot, to: 2 as Slot, amount: memberOneOwes }
    : { from: 2 as Slot, to: 1 as Slot, amount: -memberOneOwes };
}

/** Recent months that had shared spending or a settlement, newest first. */
export function settlementHistory(state: State, month: string, count = 6) {
  return Array.from({ length: count }, (_, i) =>
    coupleSettlement(state, addMonths(`${month}-01`, -i).slice(0, 7)),
  ).filter((m) => m.total > 0 || m.settlements.length > 0);
}

/** "Você" for the person using the app; the partner's first name otherwise. */
export function memberLabel(state: State, slot: Slot) {
  const viewer = (state.viewerSlot ?? 1) as Slot;
  if (slot === viewer) return "Você";
  const name = state.members
    ?.find((m) => m.slot === slot)
    ?.name.trim()
    .split(/\s+/)[0];
  // Accounts provisioned without a real name are called "Você": never show that for the partner.
  return name && name.toLocaleLowerCase("pt-BR") !== "você"
    ? name
    : "Parceiro(a)";
}

/** Only shared spending carries a payer; anything else drops it. */
export function withPayer(
  t: Transaction,
  paidBy: Slot | null | undefined,
): Transaction {
  const next = { ...t };
  if (t.owner === "shared" && t.amount < 0) {
    if (paidBy) next.paidBy = paidBy;
    else delete next.paidBy;
  } else {
    delete next.paidBy;
    delete next.splitShare;
  }
  return next;
}

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const monthTitle = (month: string) => {
  const label = new Date(`${month}-15T12:00:00Z`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
};

/**
 * The couple's month in one place: shared spending and how much each one
 * paid, the settlement still due, the change from the month before, the
 * largest shared categories, the goal closest to its date and the next
 * planned purchase. `text` is the same summary, ready to send in a message.
 */
export function coupleMonthSummary(state: State, month: string, today: string) {
  const current = coupleSettlement(state, month),
    previousMonth = addMonths(`${month}-01`, -1).slice(0, 7),
    previous = coupleSettlement(state, previousMonth),
    direction = settlementDirection(current.memberOneOwes);
  const byCategory = new Map<string, number>();
  for (const t of current.rows)
    byCategory.set(t.category, (byCategory.get(t.category) ?? 0) - t.amount);
  const categories = [...byCategory.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, amount]) => ({
      id,
      name: state.categories.find((c) => c.id === id)?.name ?? "Outros",
      amount,
    }));
  const goal = (state.planning?.goals ?? [])
    .filter((g) => g.saved < g.target)
    .sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  const purchase = (state.planning?.purchases ?? [])
    .filter((p) => !p.bought)
    .sort(
      (a, b) =>
        ({ high: 0, medium: 1, low: 2 })[a.priority] -
          ({ high: 0, medium: 1, low: 2 })[b.priority] ||
        (a.targetDate ?? "9999").localeCompare(b.targetDate ?? "9999"),
    )[0];
  const name = (slot: Slot) => memberLabel(state, slot);
  const summary = {
    month,
    total: current.total,
    paid: current.paid,
    unassigned: current.unassigned,
    settled: current.settled,
    direction,
    previousTotal: previous.total,
    change: current.total - previous.total,
    categories,
    goal: goal
      ? {
          name: goal.name,
          saved: goal.saved,
          target: goal.target,
          deadline: goal.deadline,
          progress: Math.round((goal.saved / goal.target) * 100),
        }
      : null,
    purchase: purchase
      ? {
          name: purchase.name,
          price: purchase.price,
          saved: purchase.saved,
          progress: Math.round((purchase.saved / purchase.price) * 100),
        }
      : null,
    closed: month < today.slice(0, 7),
  };
  const lines = [
    `Oikonomos · Fechamento do casal · ${monthTitle(month)}`,
    `Despesas compartilhadas: ${brl(summary.total)}${
      summary.previousTotal
        ? ` (${summary.change >= 0 ? "+" : "−"}${brl(Math.abs(summary.change))} em relação ao mês anterior)`
        : ""
    }`,
    `${name(1)} pagou ${brl(summary.paid[0])} · ${name(2)} pagou ${brl(summary.paid[1])}`,
    summary.unassigned
      ? `Sem pagador definido: ${brl(summary.unassigned)}`
      : "",
    direction
      ? `Acerto: ${name(direction.from)} → ${name(direction.to)}: ${brl(direction.amount)}`
      : "Acerto: tudo certo, ninguém deve nada.",
    categories.length
      ? `Maiores gastos: ${categories.map((c) => `${c.name} ${brl(c.amount)}`).join(", ")}`
      : "",
    summary.goal
      ? `Meta mais próxima: ${summary.goal.name} · ${summary.goal.progress}% (${brl(summary.goal.saved)} de ${brl(summary.goal.target)})`
      : "",
    summary.purchase
      ? `Próxima compra: ${summary.purchase.name} · ${brl(summary.purchase.saved)} de ${brl(summary.purchase.price)} guardados`
      : "",
  ].filter(Boolean);
  return { ...summary, text: lines.join("\n") };
}
