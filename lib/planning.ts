import { z } from "zod";
import { dateSchema, type Transaction } from "./domain";
const cents = z.number().int().safe().min(0).max(100000000000);
const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
/**
 * What an entry launched with a future date keeps until it is paid or
 * received: the category and account it will be recorded with. Optional, as
 * items scheduled in the calendar itself have neither.
 */
const recordedAs = {
  category: z.string().max(80).optional(),
  account: z.string().trim().min(1).max(80).optional(),
};
/**
 * A monthly item moved to another day in some months only ("2026-12" → 7),
 * dragged in the calendar. The usual day stays for every other month.
 */
export const movedDaysSchema = z
  .record(monthSchema, z.number().int().min(1).max(31))
  .refine((v) => Object.keys(v).length <= 240, "Muitas datas alteradas.")
  .optional();
export const scheduledPaymentSchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(1).max(80),
  amount: cents.refine((v) => v > 0),
  date: dateSchema,
  paid: z.boolean(),
  ...recordedAs,
  paidBy: z.union([z.literal(1), z.literal(2)]).optional(),
});
export const scheduledInflowSchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(1).max(80),
  amount: cents.refine((v) => v > 0),
  date: dateSchema,
  repeat: z.enum(["once", "monthly"]),
  received: z.array(monthSchema).max(1200),
  moved: movedDaysSchema,
  ...recordedAs,
});
/** Only web addresses: a link is opened by the other person too. */
const webLink = z
  .string()
  .trim()
  .max(500)
  .refine((v) => /^https?:\/\/[^\s]+$/i.test(v), "Use um link https://");
export const purchaseSchema = z.object({
  id: z.string().max(100),
  name: z.string().trim().min(1).max(80),
  price: cents.refine((v) => v > 0),
  priority: z.enum(["high", "medium", "low"]),
  // 0: both want it; 1 or 2: the member who asked for it.
  wantedBy: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  saved: cents,
  link: webLink.optional(),
  notes: z.string().trim().max(300).optional(),
  targetDate: dateSchema.optional(),
  createdAt: dateSchema,
  bought: z
    .object({
      date: dateSchema,
      price: cents.refine((v) => v > 0),
      store: z.string().trim().max(80).optional(),
      warrantyUntil: dateSchema.optional(),
      // false: kept only in Planos de compra, not as spending in Transações.
      // Missing on older items, which were always recorded.
      recorded: z.boolean().optional(),
      // Paid in parts, controlled here month by month.
      installments: z.number().int().min(2).max(48).optional(),
      installmentsPaid: z.number().int().min(0).max(48).optional(),
      firstDue: dateSchema.optional(),
      // The end of the warranty shows in the Calendário only when asked.
      remindWarranty: z.boolean().optional(),
    })
    .refine(
      (b) => (b.installmentsPaid ?? 0) <= (b.installments ?? 1),
      "Parcelas pagas acima do total.",
    )
    .optional(),
});
export type Purchase = z.infer<typeof purchaseSchema>;
/**
 * Scheduled payments and income of one person, kept in their own preferences:
 * the other members never receive them.
 */
export const personalScheduleSchema = z.object({
  payments: z.array(scheduledPaymentSchema.omit({ paidBy: true })).max(500),
  inflows: z.array(scheduledInflowSchema).max(200),
});
export type PersonalSchedule = z.infer<typeof personalScheduleSchema>;
export const emptyPersonalSchedule = (): PersonalSchedule => ({
  payments: [],
  inflows: [],
});
export const planningSchema = z.object({
  incomes: z.tuple([cents, cents]),
  expectedIncome: cents.optional(),
  goals: z
    .array(
      z.object({
        id: z.string().max(100),
        name: z.string().trim().min(1).max(80),
        target: cents.refine((v) => v > 0),
        saved: cents,
        deadline: dateSchema,
      }),
    )
    .max(100),
  bills: z
    .array(
      z.object({
        id: z.string().max(100),
        name: z.string().trim().min(1).max(80),
        amount: cents.refine((v) => v > 0),
        day: z.number().int().min(1).max(31),
        paidMonths: z
          .array(z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/))
          .max(1200),
        // Optional for bills saved before: they count as fixed bills with no category.
        type: z.enum(["subscription", "bill"]).optional(),
        category: z.string().max(80).optional(),
        moved: movedDaysSchema,
      }),
    )
    .max(100),
  cards: z
    .array(
      z.object({
        id: z.string().max(100),
        name: z.string().trim().min(1).max(80),
        closingDay: z.number().int().min(1).max(31),
        dueDay: z.number().int().min(1).max(31),
        limit: cents,
      }),
    )
    .max(20),
  // One-off future payments; optional so settings saved before the calendar still parse.
  payments: z.array(scheduledPaymentSchema).max(500).optional(),
  // Money expected to come in (salary, freelance, a sale). A monthly one repeats from its
  // first date on; `received` lists the months already received. Optional for older settings.
  inflows: z.array(scheduledInflowSchema).max(200).optional(),
  // The couple's planned purchases and, once bought, the household's goods.
  purchases: z.array(purchaseSchema).max(300).optional(),
  // How shared spending is divided; optional so older settings still parse (they split by income).
  split: z
    .object({
      mode: z.enum(["equal", "income", "custom"]),
      share: z.number().int().min(0).max(100),
    })
    .optional(),
});
export type Planning = z.infer<typeof planningSchema>;
export const emptyPlanning = (): Planning => ({
  incomes: [0, 0],
  goals: [],
  bills: [],
  cards: [],
  payments: [],
});
export function addMonths(date: string, count: number) {
  const [year, month, day] = date.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1 + count, 1, 12));
  const last = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return first.toISOString().slice(0, 10);
}
export function statementMonth(date: string, closingDay: number) {
  return (Number(date.slice(8)) > closingDay ? addMonths(date, 1) : date).slice(
    0,
    7,
  );
}
export function cardInstallments(
  base: Transaction,
  count: number,
  closingDay: number,
): Transaction[] {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 48 ||
    base.amount >= 0 ||
    Math.abs(base.amount) < count
  )
    throw Error("Parcelamento inválido.");
  const total = -base.amount,
    each = Math.floor(total / count),
    remainder = total % count;
  return Array.from({ length: count }, (_, i) => {
    const date = addMonths(base.date, i);
    return {
      ...base,
      id: crypto.randomUUID(),
      date,
      description: `${base.description} (${i + 1}/${count})`,
      amount: -(each + (i < remainder ? 1 : 0)),
      kind: "card_purchase",
      installment: i + 1,
      installments: count,
      statementMonth: statementMonth(date, closingDay),
    };
  });
}
export function proportionalSplit(
  amount: number,
  incomes: [number, number],
): [number, number] {
  const sum = incomes[0] + incomes[1];
  const first = sum
    ? Math.round((amount * incomes[0]) / sum)
    : Math.round(amount / 2);
  return [first, amount - first];
}
export function invoice(
  txs: Transaction[],
  cardId: string,
  month: string,
  closingDay: number,
) {
  const purchases = Math.abs(
    txs
      .filter(
        (t) =>
          t.cardId === cardId &&
          t.kind === "card_purchase" &&
          (t.statementMonth ?? statementMonth(t.date, closingDay)) === month,
      )
      .reduce((sum, t) => sum + t.amount, 0),
  );
  const paid = Math.abs(
    txs
      .filter(
        (t) =>
          t.cardId === cardId &&
          t.kind === "card_payment" &&
          (t.statementMonth ?? t.date.slice(0, 7)) === month,
      )
      .reduce((sum, t) => sum + t.amount, 0),
  );
  return { purchases, paid, outstanding: Math.max(0, purchases - paid) };
}

export function goalProjection(goal: Planning["goals"][number], today: string) {
  const remaining = Math.max(0, goal.target - goal.saved);
  if (!remaining) {
    return { remaining: 0, months: 0, monthly: 0, deadlineMet: true };
  }
  const deadline = new Date(`${goal.deadline}T12:00:00Z`);
  const now = new Date(`${today.slice(0, 7)}-01T12:00:00Z`);
  const months = Math.max(
    1,
    (deadline.getUTCFullYear() - now.getUTCFullYear()) * 12 +
      deadline.getUTCMonth() -
      now.getUTCMonth(),
  );
  const monthly = Math.ceil(remaining / months);
  return {
    remaining,
    months,
    monthly,
    deadlineMet: false,
  };
}
