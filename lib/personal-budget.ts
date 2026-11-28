import { z } from "zod";
import { isEconomic, type State } from "./domain";

export type BucketId = "needs" | "wants" | "savings";
export type SpendingBucket = Exclude<BucketId, "savings">;

const percent = z.number().int().min(0).max(100);
export const personalBudgetSchema = z.object({
  income: z.number().int().safe().min(0).max(100000000000),
  split: z
    .object({ needs: percent, wants: percent, savings: percent })
    .refine(
      (s) => s.needs + s.wants + s.savings === 100,
      "A soma das porcentagens deve ser 100%.",
    ),
  // Overrides of the default bucket for each expense category.
  categories: z
    .record(z.string().max(80), z.enum(["needs", "wants"]))
    .refine((r) => Object.keys(r).length <= 200),
  includeShared: z.boolean(),
});
export type PersonalBudget = z.infer<typeof personalBudgetSchema>;

export const defaultSplit = { needs: 50, wants: 30, savings: 20 };
export const emptyPersonalBudget = (): PersonalBudget => ({
  income: 0,
  split: { ...defaultSplit },
  categories: {},
  includeShared: false,
});
export const bucketLabels: Record<BucketId, string> = {
  needs: "Necessidades essenciais",
  wants: "Desejos e estilo de vida",
  savings: "Metas e poupança",
};

const essential = new Set(["home", "food", "transport", "health"]);
export const bucketOf = (
  budget: PersonalBudget,
  categoryId: string,
): SpendingBucket =>
  budget.categories[categoryId] ??
  (essential.has(categoryId) ? "needs" : "wants");

/** Amounts for each part; savings takes the rounding remainder so the parts add up to the income. */
export function plannedAmounts(income: number, split: PersonalBudget["split"]) {
  const needs = Math.round((income * split.needs) / 100),
    wants = Math.round((income * split.wants) / 100);
  return { needs, wants, savings: income - needs - wants };
}

/**
 * The viewer's spending in `month`: their personal expenses, plus shared ones
 * when `includeShared` is on. Transfers and card payments are not spending.
 */
export function personalBudgetSummary(
  state: State,
  budget: PersonalBudget,
  month: string,
) {
  const spent = { needs: 0, wants: 0 };
  for (const t of state.transactions) {
    if (!t.date.startsWith(month) || t.amount >= 0 || !isEconomic(t)) continue;
    if (t.owner === "shared" ? !budget.includeShared : t.owner !== "me")
      continue;
    spent[bucketOf(budget, t.category)] += -t.amount;
  }
  return {
    planned: plannedAmounts(budget.income, budget.split),
    spent,
    // What is left of this month's income for goals and savings so far.
    left: budget.income - spent.needs - spent.wants,
  };
}

export function personalBudgetHistory(
  state: State,
  budget: PersonalBudget,
  month: string,
) {
  const [year, number] = month.split("-").map(Number);
  const months = Array.from({ length: 3 }, (_, index) =>
    new Date(Date.UTC(year, number - 1 - (2 - index), 1, 12))
      .toISOString()
      .slice(0, 7),
  );
  const totals = months.map((m) => personalBudgetSummary(state, budget, m));
  const average = (kind: "needs" | "wants") =>
    Math.round(
      totals.reduce((sum, item) => sum + item.spent[kind], 0) /
        months.length,
    );
  const needs = average("needs"),
    wants = average("wants");
  return {
    needs,
    wants,
    income: budget.income,
    available: budget.income - needs - wants,
  };
}
